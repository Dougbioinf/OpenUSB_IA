import React, { useEffect, useState } from 'react';
import {
  X,
  FolderTree,
  Terminal,
  BookOpen,
  Download,
  Copy,
  Check,
  ShieldCheck,
  Cpu,
} from 'lucide-react';
import { fetchPackageFileContent, fetchPackageFiles } from '../services/localApi';
import type { PackageFileEntry } from '../types/openusb';

interface UsbPackageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ModalTab = 'architecture' | 'files' | 'manual';

export const UsbPackageModal: React.FC<UsbPackageModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('architecture');
  const [files, setFiles] = useState<PackageFileEntry[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [fileContent, setFileContent] = useState<string>('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    fetchPackageFiles().then((list) => {
      setFiles(list);
      if (list.length > 0 && !selectedFile) {
        const first = list.find((f) => f.path.includes('main.go')) || list[0];
        setSelectedFile(first.path);
      }
    });
  }, [isOpen, selectedFile]);

  useEffect(() => {
    if (!isOpen || !selectedFile) return;
    setLoadingFile(true);
    fetchPackageFileContent(selectedFile)
      .then((content) => setFileContent(content))
      .catch(() => setFileContent('Não foi possível carregar o conteúdo deste arquivo.'))
      .finally(() => setLoadingFile(false));
  }, [isOpen, selectedFile]);

  if (!isOpen) return null;

  const handleCopyContent = () => {
    navigator.clipboard?.writeText(fileContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadFile = () => {
    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedFile.split('/').pop() || 'arquivo.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const manualDoc = files.find((f) => f.path === 'docs/manual.html');
  const licenseDoc = files.find((f) => f.path === 'docs/licencas.html');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="usb-modal-title"
    >
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#11151B] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] px-6 py-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/openusb_logo.png"
              alt="OpenUSB IA"
              referrerPolicy="no-referrer"
              className="h-9 w-9 object-contain"
            />
            <div>
              <h2
                id="usb-modal-title"
                className="font-display text-lg font-semibold text-slate-900 dark:text-white"
              >
                Arquitetura Portátil USB, Inicializador Windows & Documentação
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Referência técnica baseada em mozilla-ai/llamafile e mozilla-ai/llamafile-builder
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de pacote USB"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0D1116] px-6 py-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('architecture')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'architecture'
                ? 'bg-white dark:bg-white/[0.09] text-slate-900 dark:text-white shadow-xs dark:shadow-none'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FolderTree className="h-3.5 w-3.5 text-[#10B981]" />
            <span>Estrutura do Pendrive</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('files')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'files'
                ? 'bg-white dark:bg-white/[0.09] text-slate-900 dark:text-white shadow-xs dark:shadow-none'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Terminal className="h-3.5 w-3.5 text-[#10B981]" />
            <span>Código Windows .exe & Scripts</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('manual')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'manual'
                ? 'bg-white dark:bg-white/[0.09] text-slate-900 dark:text-white shadow-xs dark:shadow-none'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 text-[#10B981]" />
            <span>Manual & Licenças</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'architecture' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Directory Tree */}
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] p-5">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Estrutura Comercial do Pendrive (exFAT / NTFS)
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Somente o executável principal fica visível ao comprador; as subpastas recebem atributo oculto do Windows (attrib +h).
                  </p>
                  <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-white/[0.06] bg-slate-900 dark:bg-[#07090C] p-4 font-mono text-xs leading-relaxed text-slate-200">
{`OpenUSB-IA/
├── OpenUSB IA.exe          ← Visível ao usuário (Launcher nativo Go x64 + Chrome)
├── runtime/   [oculto]
│   └── llamafile.exe       ← Motor mozilla-ai/llamafile v0.10.7 (sem GGUF embutido)
├── models/    [oculto]
│   └── *.gguf              ← Padrão: Gemma-4-E2B Q4_K_P (~2,5 GB) ou qualquer GGUF
├── interface/ [oculto]
│   └── dist/               ← Esta interface web compilada (HTML/JS/CSS)
├── config/    [oculto]
│   └── openusb.json        ← Configuração dinâmica de modelo, RAM, GPU e porta
├── dados/     [oculto]
│   └── conversas.json      ← Histórico local salvo no próprio pendrive
└── docs/      [oculto]
    ├── manual.html         ← Manual simplificado (imprimível em PDF)
    └── licencas.html       ← Atribuições Apache-2.0 / MIT / Gemma`}
                  </pre>
                </div>

                {/* Engineering Decisions */}
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <Cpu className="h-4 w-4 text-[#10B981]" />
                      <span>Modelo Compacto & Troca Livre na Pasta models/</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      O executável <span className="font-mono text-slate-900 dark:text-slate-200">OpenUSB IA.exe</span> permanece leve e inicia o{' '}
                      <span className="font-mono text-slate-900 dark:text-slate-200">llamafile.exe --server --jinja --reasoning-budget 0</span> com o modelo{' '}
                      <span className="font-mono text-slate-900 dark:text-slate-200">Gemma-4-E2B Q4_K_P</span> (~2,5 GB, ideal para pendrives de 16 GB) ou detecta automaticamente qualquer arquivo{' '}
                      <span className="font-mono text-slate-900 dark:text-slate-200">.gguf</span> colocado dentro de{' '}
                      <span className="font-mono text-slate-900 dark:text-slate-200">models/</span>.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                      <span>Google Chrome Rápido & Job Object</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      A interface abre instantaneamente no <span className="font-mono text-slate-900 dark:text-slate-200">Google Chrome</span> usando perfil temporário no disco local do PC (evitando lentidão de gravação no USB), vinculando o{' '}
                      <span className="font-mono text-slate-900 dark:text-slate-200">llamafile.exe</span> a um{' '}
                      <span className="font-mono text-slate-900 dark:text-slate-200">Windows Job Object (KILL_ON_JOB_CLOSE)</span>.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] p-4">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Compilação Rápida (com ou sem download de modelo)
                    </h4>
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 dark:bg-[#07090C] p-3 font-mono text-[11px] text-[#34D399]">
{`# Compilar pacote e baixar modelo padrao:
powershell -ExecutionPolicy Bypass -File .\\packaging\\build-usb-package.ps1

# Ou montar sem baixar modelo e colocar qualquer .gguf em OpenUSB-IA\\models\\:
powershell -ExecutionPolicy Bypass -File .\\packaging\\build-usb-package.ps1 -SkipModelDownload`}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'files' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 h-full">
              <div className="lg:col-span-4 space-y-1.5 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] p-3">
                <div className="px-2 pb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Arquivos do Projeto Portátil
                </div>
                {files.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => setSelectedFile(f.path)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                      selectedFile === f.path
                        ? 'bg-[#10B981]/15 text-emerald-700 dark:text-[#34D399] font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="truncate font-mono">{f.path}</span>
                    <span className="ml-2 shrink-0 tabular-nums text-[11px] text-slate-500">
                      {Math.max(1, Math.round(f.size / 1024))} KB
                    </span>
                  </button>
                ))}
              </div>

              <div className="lg:col-span-8 flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-900 dark:bg-[#07090C]">
                <div className="flex items-center justify-between border-b border-white/[0.08] bg-slate-800 dark:bg-[#0E1319] px-4 py-2.5">
                  <span className="font-mono text-xs text-slate-200">{selectedFile}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyContent}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1 text-xs text-slate-200 hover:bg-white/[0.08] hover:text-white"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-[#34D399]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copied ? 'Copiado' : 'Copiar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadFile}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#10B981] px-2.5 py-1 text-xs font-medium text-[#06120E] hover:bg-[#34D399]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Baixar</span>
                    </button>
                  </div>
                </div>
                <pre className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-200 max-h-[54vh]">
                  {loadingFile ? 'Carregando arquivo...' : fileContent}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'manual' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] p-5">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Manual Simplificado do Consumidor
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Guia ilustrado em português para usuários sem conhecimento técnico: requisitos mínimos (6 GB RAM / Windows 10 ou 11 x64),
                    como conectar o pendrive, iniciar com dois cliques e encerrar com segurança antes de ejetar o USB.
                  </p>
                  {manualDoc && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(manualDoc.path);
                        setActiveTab('files');
                      }}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-[#06120E] hover:bg-[#34D399]"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Visualizar / Baixar docs/manual.html</span>
                    </button>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] p-5">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Licenças e Transparência Open Source
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Documento de conformidade comercial contendo as licenças Apache 2.0 (llamafile), MIT (llama.cpp)
                    e termos do modelo Gemma-4-E2B-Uncensored-HauhauCS-Aggressive-Q4_K_P.
                  </p>
                  {licenseDoc && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(licenseDoc.path);
                        setActiveTab('files');
                      }}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.1]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                      <span>Visualizar / Baixar docs/licencas.html</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] p-5">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Checklist de Aceitação Comercial no Windows (Pendrive 16 GB)
                </h4>
                <ol className="mt-3 space-y-2 text-xs text-slate-700 dark:text-slate-300 list-decimal pl-5">
                  <li>Formatar pendrive USB 3.0+ (16 GB) em exFAT ou NTFS (suporte seguro a modelos maiores que 4 GB).</li>
                  <li>Copiar a pasta gerada <span className="font-mono text-slate-900 dark:text-slate-200">OpenUSB-IA/</span> (com qualquer arquivo <span className="font-mono text-slate-900 dark:text-slate-200">.gguf</span> dentro de <span className="font-mono text-slate-900 dark:text-slate-200">models/</span>) para a raiz do pendrive.</li>
                  <li>Conectar em outro computador Windows 10/11 64 bits com Google Chrome (ou navegador padrão).</li>
                  <li>Clicar duas vezes em <span className="font-mono text-slate-900 dark:text-slate-200">OpenUSB IA.exe</span> — sem terminal ou instalação.</li>
                  <li>Aguardar o indicador mudar para <span className="text-emerald-700 dark:text-[#34D399] font-medium">IA Disponível</span> e conversar sem internet.</li>
                  <li>Clicar em <strong>Encerrar aplicativo</strong> na barra lateral (ou fechar a janela do Chrome) antes de remover o pendrive USB.</li>
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
