
<p align="center">
  <img src="public/assets/openusb_logo.png" alt="Texto alternativo" width="200">
</p>

# OpenUSB_IA
OpenUSB IA, um assistente de inteligência artificial portátil, privado e 100% local executado diretamente de um pendrive USB. 

Principais funcionalidades:

- O chat funciona offline: utiliza IA local, sem internet.
- Anexos de texto: TXT, MD, CSV, JSON e código.
- Comandos de voz: permite falar e ouvir respostas.
- Modelos substituíveis: permite trocar o modelo de IA.
- Pesquisa na Web: busca informações na internet.
- Fontes consultadas: apresenta as fontes das pesquisas.

## Como instalar

### 1. Antes de começar

O script **não instala** o Node.js nem o Go. Instale os dois primeiro:

| Programa | Versão | Download |
|---|---|---|
| Node.js | 20 ou superior | [nodejs.org](https://nodejs.org/) |
| Go | 1.22 ou superior | [go.dev/dl](https://go.dev/dl/) |
| Google Chrome | atual | [google.com/chrome](https://www.google.com/chrome/) |

Você também precisa de Windows 10/11 de 64 bits, um pendrive e internet durante a instalação.

### 2. Baixar o projeto

[**Baixar o OpenUSB IA (ZIP)**](https://github.com/Dougbioinf/OpenUSB_IA/archive/refs/heads/main.zip)

Extraia o ZIP.

### 3. Montar o pendrive

Abra a pasta extraída (`OpenUSB_IA-main`), clique com o botão direito em um espaço vazio e escolha **Abrir no Terminal**. Rode o comando, trocando `E:\` pela letra do seu pendrive:

```powershell
powershell -ExecutionPolicy Bypass -File packaging\build-usb-package.ps1 -OutputDrive "E:\"
```

O script baixa o motor e o modelo de IA (cerca de 2,5 GB), então pode demorar.

### 4. Usar

No pendrive, abra `OpenUSB-IA\OpenUSB IA.exe`.

## Arquitetura do pendrive

```text
OpenUSB-IA/
├── OpenUSB IA.exe       # launcher em Go; abre a interface no Chrome
├── runtime/             # llamafile.exe
├── models/              # modelos *.gguf
├── interface/dist/      # interface web compilada
├── config/openusb.json  # modelo, parâmetros e portas
├── dados/               # histórico de conversas (conversas.json)
└── docs/                # manual e licenças

Observação: As pastas podem estar em modo oculto.
```

## O modelo de IA substituível 
```text
- Modelo padrão Gemma-4-E2B Uncensored, GGUF Q4_K_P (~2,5 GB) pode ser substituido.
- Copie o modelo de sua preferência na pasta "models" ele enconta " *nome_do_modelo.gguf "  se estiver em outro formato ele não acha! 
```

## Tecnologias

| Parte | Tecnologia |
|---|---|
| Interface | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Desenvolvimento | Node.js, Express (`server.ts`) |
| Launcher (`OpenUSB IA.exe`) | Go |
| Motor de IA | llamafile 0.10.7 (llama.cpp) |
| Modelo padrão | Gemma-4-E2B Uncensored, GGUF Q4_K_P (~2,5 GB) |

