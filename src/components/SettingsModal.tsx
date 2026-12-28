import React, { useEffect, useState } from 'react';
import { X, Cpu, HardDrive, Shield, Save, RotateCcw, Sun, Moon } from 'lucide-react';
import type { OpenUSBConfig, RuntimeStatus } from '../types/openusb';
import { DEFAULT_OPENUSB_CONFIG } from '../types/openusb';

interface SettingsModalProps {
  isOpen: boolean;
  config: OpenUSBConfig;
  theme: 'dark' | 'light';
  runtimeStatus: RuntimeStatus | null;
  onThemeChange: (theme: 'dark' | 'light') => void;
  onClose: () => void;
  onSave: (updated: OpenUSBConfig) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  config,
  theme,
  runtimeStatus,
  onThemeChange,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<OpenUSBConfig>(config);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft({
      ...config,
      ui: { theme },
    });
    setErrorMsg(null);
    setSavedNotice(false);
  }, [config, theme, isOpen]);

  if (!isOpen) return null;

  const handleSelectTheme = (nextTheme: 'dark' | 'light') => {
    onThemeChange(nextTheme);
    setDraft((prev) => ({
      ...prev,
      ui: { theme: nextTheme },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(false);
    try {
      await onSave({
        ...draft,
        ui: { theme: draft.ui?.theme || theme },
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft({
      ...draft,
      runtime: { ...DEFAULT_OPENUSB_CONFIG.runtime },
      model: { ...DEFAULT_OPENUSB_CONFIG.model },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#11151B] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] px-6 py-4">
          <div>
            <h2
              id="settings-modal-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-white"
            >
              Configurações do OpenUSB IA
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Ajuste a aparência da interface, o modelo GGUF externo, a porta 127.0.0.1 e o uso de CPU/GPU.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Theme Appearance Switcher (Fundo Branco / Fundo Escuro) */}
          <section className="space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Aparência da Interface
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleSelectTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`flex items-center gap-3.5 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] ${
                  theme === 'dark'
                    ? 'border-[#10B981] bg-[#10B981]/10'
                    : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0B0E11] text-[#34D399]">
                  <Moon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    Fundo escuro
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Confortável para uso contínuo e baixa luz
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTheme('light')}
                aria-pressed={theme === 'light'}
                className={`flex items-center gap-3.5 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] ${
                  theme === 'light'
                    ? 'border-[#10B981] bg-[#10B981]/10'
                    : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-amber-600">
                  <Sun className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    Fundo branco
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Visual claro e nítido para ambientes iluminados
                  </div>
                </div>
              </button>
            </div>
          </section>

          {/* Detected Hardware Summary */}
          {runtimeStatus && (
            <div className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0B0E11] p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <Cpu className="h-4 w-4 text-[#10B981]" />
                <span>Hardware detectado neste computador</span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-slate-500">Memória RAM</div>
                  <div className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-200">
                    {runtimeStatus.hardware.ramFreeGB} / {runtimeStatus.hardware.ramTotalGB} GB
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Núcleos CPU</div>
                  <div className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-200">
                    {runtimeStatus.hardware.cpuCores} threads
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Arquitetura</div>
                  <div className="mt-0.5 font-mono text-slate-900 dark:text-slate-200">
                    {runtimeStatus.hardware.platform} · {runtimeStatus.hardware.arch}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Arquivo GGUF</div>
                  <div className="mt-0.5 font-mono text-slate-900 dark:text-slate-200">
                    {runtimeStatus.modelFileExists ? 'Presente no disco' : 'Aguardando USB'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Model Configuration */}
          <section className="space-y-3.5 border-t border-slate-200 dark:border-white/[0.07] pt-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <HardDrive className="h-4 w-4 text-[#10B981]" />
              <span>Modelo de Inteligência Artificial (GGUF Externo)</span>
            </div>

            {runtimeStatus?.availableModels && runtimeStatus.availableModels.length > 0 && (
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Modelos detectados na pasta models/ do pendrive
                </label>
                <select
                  value={
                    runtimeStatus.availableModels.includes(draft.model.filePath)
                      ? draft.model.filePath
                      : ''
                  }
                  onChange={(e) => {
                    const selected = e.target.value;
                    if (!selected) return;
                    const baseName = selected.replace(/^models\//, '').replace(/\.gguf$/i, '');
                    setDraft({
                      ...draft,
                      model: {
                        ...draft.model,
                        filePath: selected,
                        displayName: baseName,
                      },
                    });
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 font-mono text-xs text-slate-900 dark:text-white focus:border-[#10B981] focus:outline-none"
                >
                  <option value="">Selecionar arquivo .gguf detectado...</option>
                  {runtimeStatus.availableModels.map((modelPath) => (
                    <option key={modelPath} value={modelPath}>
                      {modelPath}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Nome exibido na interface
                </label>
                <input
                  type="text"
                  value={draft.model.displayName}
                  onChange={(e) =>
                    setDraft({ ...draft, model: { ...draft.model, displayName: e.target.value } })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Caminho relativo do GGUF no pendrive
                </label>
                <input
                  type="text"
                  value={draft.model.filePath}
                  onChange={(e) =>
                    setDraft({ ...draft, model: { ...draft.model, filePath: e.target.value } })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-200 focus:border-[#10B981] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Contexto (-c)
                </label>
                <select
                  value={draft.model.contextSize}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      model: { ...draft.model, contextSize: Number(e.target.value) },
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 font-mono text-xs text-slate-900 dark:text-white focus:border-[#10B981] focus:outline-none"
                >
                  <option value={2048}>2048 tokens</option>
                  <option value={4096}>4096 tokens</option>
                  <option value={8192}>8192 tokens</option>
                  <option value={16384}>16384 tokens</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Threads CPU (0 = auto)
                </label>
                <input
                  type="number"
                  min={0}
                  max={128}
                  value={draft.model.threads}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      model: { ...draft.model, threads: Number(e.target.value) },
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 font-mono text-xs tabular-nums text-slate-900 dark:text-white focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Camadas GPU (-ngl)
                </label>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={draft.model.gpuLayers}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      model: { ...draft.model, gpuLayers: Number(e.target.value) },
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 font-mono text-xs tabular-nums text-slate-900 dark:text-white focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Temperatura
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={2}
                  value={draft.model.temperature}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      model: { ...draft.model, temperature: Number(e.target.value) },
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 font-mono text-xs tabular-nums text-slate-900 dark:text-white focus:border-[#10B981] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                Instrução do sistema (System Prompt)
              </label>
              <textarea
                rows={3}
                value={draft.model.systemPrompt}
                onChange={(e) =>
                  setDraft({ ...draft, model: { ...draft.model, systemPrompt: e.target.value } })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-slate-200 focus:border-[#10B981] focus:outline-none"
              />
            </div>
          </section>

          {/* Local Runtime & Privacy */}
          <section className="space-y-3.5 border-t border-slate-200 dark:border-white/[0.07] pt-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Shield className="h-4 w-4 text-[#10B981]" />
              <span>Motor Local e Privacidade (127.0.0.1)</span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Endereço local
                </label>
                <input
                  type="text"
                  value={draft.runtime.host}
                  onChange={(e) =>
                    setDraft({ ...draft, runtime: { ...draft.runtime, host: e.target.value } })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-200 focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Porta llamafile
                </label>
                <input
                  type="number"
                  min={1024}
                  max={65535}
                  value={draft.runtime.port}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      runtime: { ...draft.runtime, port: Number(e.target.value) },
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 font-mono text-xs tabular-nums text-slate-900 dark:text-white focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Modo de conexão
                </label>
                <select
                  value={draft.runtime.connectionMode}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      runtime: {
                        ...draft.runtime,
                        connectionMode: e.target.value as 'auto' | 'proxy' | 'direct',
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#10B981] focus:outline-none"
                >
                  <option value="auto">Automático (API Local)</option>
                  <option value="direct">Direto do navegador (127.0.0.1)</option>
                </select>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Por segurança comercial e privacidade, conexões externas para inferência são bloqueadas.
              Use <span className="font-mono text-slate-700 dark:text-slate-300">-ngl 0</span> para máxima compatibilidade
              em PCs sem placa de vídeo dedicada ou aumente (ex.:{' '}
              <span className="font-mono text-slate-700 dark:text-slate-300">35</span>) em PCs com GPU compatível.
            </p>
          </section>

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          {savedNotice && (
            <div className="rounded-lg border border-[#10B981]/30 bg-emerald-50 dark:bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-[#34D399]">
              Configurações gravadas em config/openusb.json com sucesso.
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-white/[0.08] pt-4">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restaurar padrão CPU</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-[#06120E] hover:bg-[#34D399] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Salvando...' : 'Salvar configurações'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
