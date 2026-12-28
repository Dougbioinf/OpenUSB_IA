//go:build windows

package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	"unsafe"
)

var (
	kernel32                 = syscall.NewLazyDLL("kernel32.dll")
	user32                   = syscall.NewLazyDLL("user32.dll")
	ntdll                    = syscall.NewLazyDLL("ntdll.dll")
	procGlobalMemoryStatusEx = kernel32.NewProc("GlobalMemoryStatusEx")
	procCreateJobObjectW     = kernel32.NewProc("CreateJobObjectW")
	procSetInfoJobObject     = kernel32.NewProc("SetInformationJobObject")
	procAssignProcessToJob   = kernel32.NewProc("AssignProcessToJobObject")
	procMessageBoxW          = user32.NewProc("MessageBoxW")
	procRtlGetVersion        = ntdll.NewProc("RtlGetVersion")
)

const (
	mbOK                       = 0x00000000
	mbYesNo                    = 0x00000004
	mbIconError                = 0x00000010
	mbIconWarning              = 0x00000030
	idYes                      = 6
	createNoWindow             = 0x08000000
	jobObjectExtendedLimitInfo = 9
	jobObjectLimitKillOnClose  = 0x00002000
	processTerminate           = 0x0001
	processSetQuota            = 0x0100
)

type memoryStatusEx struct {
	Length               uint32
	MemoryLoad           uint32
	TotalPhys            uint64
	AvailPhys            uint64
	TotalPageFile        uint64
	AvailPageFile        uint64
	TotalVirtual         uint64
	AvailVirtual         uint64
	AvailExtendedVirtual uint64
}

type osVersionInfoExW struct {
	OSVersionInfoSize uint32
	MajorVersion      uint32
	MinorVersion      uint32
	BuildNumber       uint32
	PlatformId        uint32
	CSDVersion        [128]uint16
	ServicePackMajor  uint16
	ServicePackMinor  uint16
	SuiteMask         uint16
	ProductType       byte
	Reserved          byte
}

type jobObjectBasicLimitInfo struct {
	PerProcessUserTimeLimit int64
	PerJobUserTimeLimit     int64
	LimitFlags              uint32
	MinimumWorkingSetSize   uintptr
	MaximumWorkingSetSize   uintptr
	ActiveProcessLimit      uint32
	Affinity                uintptr
	PriorityClass           uint32
	SchedulingClass         uint32
}

type ioCounters struct {
	ReadOperationCount  uint64
	WriteOperationCount uint64
	OtherOperationCount uint64
	ReadTransferCount   uint64
	WriteTransferCount  uint64
	OtherTransferCount  uint64
}

type jobObjectExtendedLimit struct {
	BasicLimitInformation jobObjectBasicLimitInfo
	IoInfo                ioCounters
	ProcessMemoryLimit    uintptr
	JobMemoryLimit        uintptr
	PeakProcessMemoryUsed uintptr
	PeakJobMemoryUsed     uintptr
}

type OpenUSBConfig struct {
	AppName  string `json:"appName"`
	Version  string `json:"version"`
	Language string `json:"language"`
	UI       struct {
		Theme string `json:"theme"`
	} `json:"ui"`
	Runtime struct {
		Engine             string `json:"engine"`
		BinaryPath         string `json:"binaryPath"`
		Host               string `json:"host"`
		Port               int    `json:"port"`
		UIPort             int    `json:"uiPort"`
		AutoDetectHardware bool   `json:"autoDetectHardware"`
		ConnectionMode     string `json:"connectionMode"`
	} `json:"runtime"`
	Model struct {
		DisplayName  string  `json:"displayName"`
		Repo         string  `json:"repo"`
		FilePath     string  `json:"filePath"`
		Quantization string  `json:"quantization"`
		FileSizeGB   float64 `json:"fileSizeGB"`
		ContextSize  int     `json:"contextSize"`
		Threads      int     `json:"threads"`
		GpuLayers    int     `json:"gpuLayers"`
		Temperature  float64 `json:"temperature"`
		TopP         float64 `json:"topP"`
		MaxTokens    int     `json:"maxTokens"`
		SystemPrompt string  `json:"systemPrompt"`
	} `json:"model"`
	Privacy struct {
		BindLocalhostOnly      bool   `json:"bindLocalhostOnly"`
		Telemetry              bool   `json:"telemetry"`
		AllowOptionalWebSearch bool   `json:"allowOptionalWebSearch"`
		DataDirectory          string `json:"dataDirectory"`
	} `json:"privacy"`
}

type tailBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (t *tailBuffer) Write(p []byte) (int, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.buf.Len()+len(p) > 4096 {
		t.buf.Reset()
	}
	return t.buf.Write(p)
}

func (t *tailBuffer) String() string {
	t.mu.Lock()
	defer t.mu.Unlock()
	return strings.TrimSpace(t.buf.String())
}

func showMessageBox(title, text string, flags uintptr) int {
	tPtr, _ := syscall.UTF16PtrFromString(title)
	mPtr, _ := syscall.UTF16PtrFromString(text)
	ret, _, _ := procMessageBoxW.Call(0, uintptr(unsafe.Pointer(mPtr)), uintptr(unsafe.Pointer(tPtr)), flags)
	return int(ret)
}

func getSystemMemoryGB() (totalGB, availGB float64) {
	var mem memoryStatusEx
	mem.Length = uint32(unsafe.Sizeof(mem))
	ret, _, _ := procGlobalMemoryStatusEx.Call(uintptr(unsafe.Pointer(&mem)))
	if ret == 0 {
		return 0, 0
	}
	return float64(mem.TotalPhys) / (1024 * 1024 * 1024), float64(mem.AvailPhys) / (1024 * 1024 * 1024)
}

func isWindows10Or11x64() bool {
	if runtime.GOARCH != "amd64" {
		return false
	}
	var info osVersionInfoExW
	info.OSVersionInfoSize = uint32(unsafe.Sizeof(info))
	ret, _, _ := procRtlGetVersion.Call(uintptr(unsafe.Pointer(&info)))
	if ret != 0 {
		return true
	}
	return info.MajorVersion >= 10
}

func detectNvidiaGPU() bool {
	cmd := exec.Command("nvidia-smi", "--query-gpu=name", "--format=csv,noheader")
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: createNoWindow}
	out, err := cmd.Output()
	return err == nil && len(strings.TrimSpace(string(out))) > 0
}

func findFreePort(host string, startPort int) int {
	if startPort <= 0 {
		startPort = 8080
	}
	for p := startPort; p < startPort+50; p++ {
		if ln, err := net.Listen("tcp", fmt.Sprintf("%s:%d", host, p)); err == nil {
			_ = ln.Close()
			return p
		}
	}
	if ln, err := net.Listen("tcp", fmt.Sprintf("%s:0", host)); err == nil {
		defer ln.Close()
		if addr, ok := ln.Addr().(*net.TCPAddr); ok {
			return addr.Port
		}
	}
	return startPort
}

func createKillOnCloseJob() syscall.Handle {
	job, _, _ := procCreateJobObjectW.Call(0, 0)
	if job == 0 {
		return 0
	}
	var info jobObjectExtendedLimit
	info.BasicLimitInformation.LimitFlags = jobObjectLimitKillOnClose
	procSetInfoJobObject.Call(job, jobObjectExtendedLimitInfo, uintptr(unsafe.Pointer(&info)), unsafe.Sizeof(info))
	return syscall.Handle(job)
}

func assignProcessToJob(job syscall.Handle, pid int) {
	if job == 0 || pid <= 0 {
		return
	}
	h, err := syscall.OpenProcess(processSetQuota|processTerminate, false, uint32(pid))
	if err != nil {
		return
	}
	defer syscall.CloseHandle(h)
	procAssignProcessToJob.Call(uintptr(job), uintptr(h))
}

// Localiza o Google Chrome no Windows (App Paths, ProgramFiles e LocalAppData)
func findChromeExecutable() string {
	candidates := []string{
		filepath.Join(os.Getenv("ProgramFiles"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("LocalAppData"), "Google", "Chrome", "Application", "chrome.exe"),
	}
	for _, c := range candidates {
		if c != "" {
			if _, err := os.Stat(c); err == nil {
				return c
			}
		}
	}
	if p, err := exec.LookPath("chrome.exe"); err == nil {
		return p
	}
	return ""
}

// Lista arquivos .gguf validos na pasta models/ (ignorando arquivos auxiliares mmproj)
func listAvailableGGUF(rootDir string) []string {
	modelsDir := filepath.Join(rootDir, "models")
	entries, err := os.ReadDir(modelsDir)
	if err != nil {
		return nil
	}
	var models []string
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		name := e.Name()
		lower := strings.ToLower(name)
		if strings.HasSuffix(lower, ".gguf") && !strings.HasPrefix(lower, "mmproj") {
			models = append(models, "models/"+name)
		}
	}
	sort.Strings(models)
	return models
}

// Resolve automaticamente qualquer modelo GGUF colocado na pasta models/
func resolveModelFile(rootDir string, cfg *OpenUSBConfig) (string, float64, bool) {
	configured := filepath.Join(rootDir, filepath.FromSlash(cfg.Model.FilePath))
	if st, err := os.Stat(configured); err == nil && !st.IsDir() {
		return configured, float64(st.Size()) / (1024 * 1024 * 1024), true
	}

	available := listAvailableGGUF(rootDir)
	if len(available) == 0 {
		return configured, 0, false
	}

	picked := available[0]
	fullPath := filepath.Join(rootDir, filepath.FromSlash(picked))
	cfg.Model.FilePath = picked
	cfg.Model.DisplayName = strings.TrimSuffix(filepath.Base(picked), filepath.Ext(picked))
	if st, err := os.Stat(fullPath); err == nil {
		sizeGB := float64(st.Size()) / (1024 * 1024 * 1024)
		cfg.Model.FileSizeGB = float64(int(sizeGB*100)) / 100
		return fullPath, sizeGB, true
	}
	return fullPath, 0, true
}

func main() {
	exePath, err := os.Executable()
	if err != nil {
		showMessageBox("OpenUSB IA", "Nao foi possivel identificar a unidade USB atual.", mbOK|mbIconError)
		os.Exit(1)
	}
	rootDir := filepath.Dir(exePath)

	if !isWindows10Or11x64() {
		showMessageBox("OpenUSB IA - Compatibilidade", "O OpenUSB IA requer Windows 10 ou Windows 11 de 64 bits (x86-64).", mbOK|mbIconError)
		os.Exit(1)
	}

	cfgPath := filepath.Join(rootDir, "config", "openusb.json")
	cfgBytes, err := os.ReadFile(cfgPath)
	if err != nil {
		showMessageBox("OpenUSB IA - Arquivo Ausente", "Arquivo de configuracao nao encontrado:\n"+cfgPath, mbOK|mbIconError)
		os.Exit(1)
	}

	var cfg OpenUSBConfig
	if err := json.Unmarshal(cfgBytes, &cfg); err != nil {
		showMessageBox("OpenUSB IA - Configuracao Invalida", "O arquivo config/openusb.json esta corrompido.", mbOK|mbIconError)
		os.Exit(1)
	}

	llamaPath := filepath.Join(rootDir, filepath.FromSlash(cfg.Runtime.BinaryPath))
	uiDistDir := filepath.Join(rootDir, "interface", "dist")
	dataDir := filepath.Join(rootDir, "dados")
	_ = os.MkdirAll(dataDir, 0755)
	_ = os.MkdirAll(filepath.Join(rootDir, "models"), 0755)

	modelPath, modelSizeGB, modelOK := resolveModelFile(rootDir, &cfg)

	missing := []string{}
	if _, err := os.Stat(llamaPath); err != nil {
		missing = append(missing, cfg.Runtime.BinaryPath)
	}
	if !modelOK {
		missing = append(missing, "Nenhum arquivo .gguf encontrado em models/")
	}
	if _, err := os.Stat(filepath.Join(uiDistDir, "index.html")); err != nil {
		missing = append(missing, "interface/dist/index.html")
	}
	if len(missing) > 0 {
		showMessageBox("OpenUSB IA - Arquivos Necessarios Ausentes", "Componentes ausentes no pendrive:\n\n- "+strings.Join(missing, "\n- "), mbOK|mbIconError)
		os.Exit(1)
	}

	// Verificacao dinamica de RAM proporcional ao tamanho do modelo GGUF
	totalRAM, availRAM := getSystemMemoryGB()
	minRecRAM := modelSizeGB + 1.5
	if minRecRAM < 3.8 {
		minRecRAM = 3.8
	}
	if totalRAM > 0 && totalRAM < minRecRAM {
		res := showMessageBox(
			"OpenUSB IA - Aviso de Memoria RAM",
			fmt.Sprintf("RAM total: %.1f GB (%.1f GB livres).\nRecomendado para este modelo: %.1f GB.\n\nDeseja iniciar mesmo assim?", totalRAM, availRAM, minRecRAM),
			mbYesNo|mbIconWarning,
		)
		if res != idYes {
			os.Exit(0)
		}
	}

	enginePort := findFreePort("127.0.0.1", cfg.Runtime.Port)
	uiPort := findFreePort("127.0.0.1", cfg.Runtime.UIPort)
	if uiPort == enginePort {
		uiPort = findFreePort("127.0.0.1", enginePort+1)
	}

	threads := cfg.Model.Threads
	if threads <= 0 {
		cores := runtime.NumCPU()
		if cores > 2 {
			threads = cores - 1
		} else {
			threads = cores
		}
	}

	gpuLayers := cfg.Model.GpuLayers
	if cfg.Runtime.AutoDetectHardware && gpuLayers == 0 && detectNvidiaGPU() {
		gpuLayers = 999
	}

	job := createKillOnCloseJob()
	defer func() {
		if job != 0 {
			_ = syscall.CloseHandle(job)
		}
	}()

	args := []string{
		"--server",
		"--jinja",
		"--reasoning-budget", "0",
		"-m", modelPath,
		"--host", "127.0.0.1",
		"--port", strconv.Itoa(enginePort),
		"-c", strconv.Itoa(cfg.Model.ContextSize),
		"-t", strconv.Itoa(threads),
		"-ngl", strconv.Itoa(gpuLayers),
	}

	var engineLogs tailBuffer
	llamaCmd := exec.Command(llamaPath, args...)
	llamaCmd.Dir = rootDir
	llamaCmd.Stderr = &engineLogs
	llamaCmd.Stdout = &engineLogs
	llamaCmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: createNoWindow}
	if err := llamaCmd.Start(); err != nil {
		showMessageBox("OpenUSB IA - Falha ao Iniciar Motor", fmt.Sprintf("Erro ao iniciar %s:\n%v", cfg.Runtime.BinaryPath, err), mbOK|mbIconError)
		os.Exit(1)
	}
	assignProcessToJob(job, llamaCmd.Process.Pid)

	var engineMu sync.RWMutex
	engineExited := false
	engineExitErr := ""

	go func() {
		waitErr := llamaCmd.Wait()
		engineMu.Lock()
		engineExited = true
		if waitErr != nil {
			engineExitErr = waitErr.Error()
		} else {
			engineExitErr = "processo encerrado"
		}
		engineMu.Unlock()
	}()

	var cfgMu sync.RWMutex
	shutdownCh := make(chan struct{})
	var shutdownOnce sync.Once
	triggerShutdown := func() {
		shutdownOnce.Do(func() {
			if llamaCmd.Process != nil {
				_ = llamaCmd.Process.Kill()
			}
			close(shutdownCh)
		})
	}

	mux := http.NewServeMux()
	engineBase := fmt.Sprintf("http://127.0.0.1:%d", enginePort)
	convFile := filepath.Join(dataDir, "conversas.json")

	mux.HandleFunc("/api/config", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method == http.MethodGet {
			cfgMu.RLock()
			defer cfgMu.RUnlock()
			_ = json.NewEncoder(w).Encode(cfg)
			return
		}
		if r.Method == http.MethodPut {
			var next OpenUSBConfig
			if err := json.NewDecoder(r.Body).Decode(&next); err != nil {
				http.Error(w, `{"error":"JSON invalido"}`, http.StatusBadRequest)
				return
			}
			next.Runtime.Host = "127.0.0.1"
			next.Privacy.BindLocalhostOnly = true
			next.Privacy.Telemetry = false
			cfgMu.Lock()
			cfg = next
			data, _ := json.MarshalIndent(cfg, "", "  ")
			_ = os.WriteFile(cfgPath, data, 0644)
			cfgMu.Unlock()
			_ = json.NewEncoder(w).Encode(cfg)
			return
		}
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
	})

	mux.HandleFunc("/api/runtime/status", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		cfgMu.RLock()
		currentCfg := cfg
		cfgMu.RUnlock()

		engineMu.RLock()
		exited := engineExited
		exitMsg := engineExitErr
		engineMu.RUnlock()

		status := "loading"
		details := "Carregando modelo GGUF..."

		if exited {
			status = "error"
			if logTail := engineLogs.String(); logTail != "" {
				details = fmt.Sprintf("Motor interrompido (%s): %s", exitMsg, logTail)
			} else {
				details = fmt.Sprintf("Motor interrompido (%s).", exitMsg)
			}
		} else {
			client := &http.Client{Timeout: 1200 * time.Millisecond}
			if resp, err := client.Get(engineBase + "/health"); err == nil {
				body, _ := io.ReadAll(resp.Body)
				_ = resp.Body.Close()
				if resp.StatusCode == 200 && !strings.Contains(string(body), "loading model") {
					status = "ready"
					details = fmt.Sprintf("Motor llamafile ativo em 127.0.0.1:%d", enginePort)
				}
			}
		}

		tRAM, aRAM := getSystemMemoryGB()
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":            status,
			"details":           details,
			"engineUrl":         engineBase,
			"loadedModel":       currentCfg.Model.DisplayName,
			"configuredModel":   currentCfg.Model,
			"availableModels":   listAvailableGGUF(rootDir),
			"modelFileExists":   true,
			"runtimeFileExists": true,
			"rootDir":           rootDir,
			"localOnly":         true,
			"hardware": map[string]any{
				"ramTotalGB": float64(int(tRAM*10)) / 10,
				"ramFreeGB":  float64(int(aRAM*10)) / 10,
				"cpuCores":   runtime.NumCPU(),
				"cpuModel":   "Windows x86-64",
				"arch":       runtime.GOARCH,
				"platform":   "win32",
			},
		})
	})

	mux.HandleFunc("/api/chat/completions", func(w http.ResponseWriter, r *http.Request) {
		bodyBytes, err := io.ReadAll(r.Body)
		if err != nil {
			http.Error(w, `{"error":"Leitura invalida"}`, http.StatusBadRequest)
			return
		}
		req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, engineBase+"/v1/chat/completions", bytes.NewReader(bodyBytes))
		if err != nil {
			http.Error(w, `{"error":"Erro interno"}`, http.StatusInternalServerError)
			return
		}
		req.Header.Set("Content-Type", "application/json")

		client := &http.Client{Timeout: 0}
		resp, err := client.Do(req)
		if err != nil {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = w.Write([]byte(`{"error":"Motor local indisponivel","code":"LOCAL_ENGINE_OFFLINE"}`))
			return
		}
		defer resp.Body.Close()

		for k, vals := range resp.Header {
			for _, v := range vals {
				w.Header().Add(k, v)
			}
		}
		w.WriteHeader(resp.StatusCode)
		flusher, canFlush := w.(http.Flusher)
		buf := make([]byte, 1024)
		for {
			n, readErr := resp.Body.Read(buf)
			if n > 0 {
				_, _ = w.Write(buf[:n])
				if canFlush {
					flusher.Flush()
				}
			}
			if readErr != nil {
				break
			}
		}
	})

	mux.HandleFunc("/api/search", handleSearch)

	mux.HandleFunc("/api/conversations", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.Method {
		case http.MethodGet:
			data, err := os.ReadFile(convFile)
			if err != nil {
				_, _ = w.Write([]byte("[]"))
				return
			}
			_, _ = w.Write(data)
		case http.MethodPost:
			var item map[string]any
			if err := json.NewDecoder(r.Body).Decode(&item); err != nil {
				http.Error(w, `{"error":"Invalido"}`, http.StatusBadRequest)
				return
			}
			var items []map[string]any
			if existing, err := os.ReadFile(convFile); err == nil {
				_ = json.Unmarshal(existing, &items)
			}
			id, _ := item["id"].(string)
			replaced := false
			for i, cur := range items {
				if curID, _ := cur["id"].(string); curID == id {
					items[i] = item
					replaced = true
					break
				}
			}
			if !replaced {
				items = append([]map[string]any{item}, items...)
			}
			out, _ := json.MarshalIndent(items, "", "  ")
			_ = os.WriteFile(convFile, out, 0644)
			_, _ = w.Write([]byte(`{"ok":true}`))
		case http.MethodDelete:
			_ = os.WriteFile(convFile, []byte("[]"), 0644)
			_, _ = w.Write([]byte(`{"ok":true}`))
		}
	})

	mux.HandleFunc("/api/conversations/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodDelete {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		targetID := strings.TrimPrefix(r.URL.Path, "/api/conversations/")
		var items []map[string]any
		if existing, err := os.ReadFile(convFile); err == nil {
			_ = json.Unmarshal(existing, &items)
		}
		filtered := make([]map[string]any, 0, len(items))
		for _, cur := range items {
			if curID, _ := cur["id"].(string); curID != targetID {
				filtered = append(filtered, cur)
			}
		}
		out, _ := json.MarshalIndent(filtered, "", "  ")
		_ = os.WriteFile(convFile, out, 0644)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":true}`))
	})

	mux.HandleFunc("/api/system/shutdown", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":true,"mode":"desktop-usb","message":"Encerrando OpenUSB IA com seguranca."}`))
		go func() {
			time.Sleep(250 * time.Millisecond)
			triggerShutdown()
		}()
	})

	mux.Handle("/", http.FileServer(http.Dir(uiDistDir)))

	srv := &http.Server{
		Addr:    fmt.Sprintf("127.0.0.1:%d", uiPort),
		Handler: mux,
	}
	go func() {
		_ = srv.ListenAndServe()
	}()

	// Abre no Google Chrome (perfil temporario no SSD local do PC para inicializacao instantanea)
	// ou cai para o navegador padrao do sistema caso o Chrome nao esteja instalado.
	uiURL := fmt.Sprintf("http://127.0.0.1:%d", uiPort)
	if chromeExe := findChromeExecutable(); chromeExe != "" {
		chromeProfileDir := filepath.Join(os.TempDir(), "OpenUSB-IA-Chrome")
		_ = os.MkdirAll(chromeProfileDir, 0755)
		browserCmd := exec.Command(
			chromeExe,
			"--app="+uiURL,
			"--user-data-dir="+chromeProfileDir,
			"--no-first-run",
			"--no-default-browser-check",
			"--disable-sync",
		)
		if err := browserCmd.Start(); err == nil {
			go func() {
				_ = browserCmd.Wait()
				triggerShutdown()
			}()
		} else {
			_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", uiURL).Start()
		}
	} else {
		_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", uiURL).Start()
	}

	<-shutdownCh
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}
