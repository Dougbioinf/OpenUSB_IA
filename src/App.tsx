import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Menu,
  CheckCircle2,
  Loader2,
  AlertCircle,
  RefreshCw,
  Settings,
  Power,
} from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { ChatMessageList } from './components/ChatMessageList';
import { ChatComposer } from './components/ChatComposer';
import { SettingsModal } from './components/SettingsModal';
import { UsbPackageModal } from './components/UsbPackageModal';
import {
  clearAllConversationsOnDisk,
  deleteConversationOnDisk,
  fetchConfig,
  fetchConversationsFromDisk,
  fetchRuntimeStatus,
  LocalEngineOfflineError,
  performLocalWebSearch,
  persistConversationToDisk,
  saveConfig,
  shutdownLocalApp,
  streamChatCompletion,
} from './services/localApi';
import {
  DEFAULT_OPENUSB_CONFIG,
  type AttachmentItem,
  type ChatMessage,
  type Conversation,
  type OpenUSBConfig,
  type RuntimeStatus,
  type WebSource,
} from './types/openusb';

const LOCAL_STORAGE_KEY = 'openusb_ia_conversations_v1';
const THEME_STORAGE_KEY = 'openusb_ia_theme_v1';

const makeId = (): string => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

function deriveTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Nova conversa';
  return cleaned.length > 44 ? `${cleaned.slice(0, 44)}...` : cleaned;
}

function patchMessageInConversation(
  list: Conversation[],
  convId: string,
  msgId: string,
  patch: Partial<ChatMessage>
): Conversation[] {
  return list.map((c) =>
    c.id === convId
      ? {
          ...c,
          updatedAt: Date.now(),
          messages: c.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)),
        }
      : c
  );
}

export default function App() {
  const [config, setConfig] = useState<OpenUSBConfig>(DEFAULT_OPENUSB_CONFIG);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage error
    }
    return 'dark';
  });

  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);

  const [conversations, setConversations] = useState<Conversation[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // Ignore invalid localStorage
    }
    return [];
  });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [autoSpeakEnabled, setAutoSpeakEnabled] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [usbPackageOpen, setUsbPackageOpen] = useState(false);
  const [isShutDown, setIsShutDown] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  const activeConversation = conversations.find((c) => c.id === activeId) || null;
  const messages = activeConversation?.messages || [];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const refreshStatus = useCallback(async (cfgOverride?: OpenUSBConfig) => {
    setCheckingStatus(true);
    try {
      setRuntimeStatus(await fetchRuntimeStatus(cfgOverride || config));
    } catch {
      // Keep previous status if probe failed
    } finally {
      setCheckingStatus(false);
    }
  }, [config]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const loadedCfg = await fetchConfig();
        if (!active) return;
        setConfig(loadedCfg);
        setWebSearchEnabled(Boolean(loadedCfg.privacy.allowOptionalWebSearch));

        const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
        if (!savedTheme && (loadedCfg.ui?.theme === 'light' || loadedCfg.ui?.theme === 'dark')) {
          setTheme(loadedCfg.ui.theme);
        }

        const st = await fetchRuntimeStatus(loadedCfg);
        if (active) setRuntimeStatus(st);
      } catch {
        // Default config stays active
      } finally {
        if (active) setCheckingStatus(false);
      }

      const diskConvs = await fetchConversationsFromDisk();
      if (active && diskConvs.length > 0) {
        setConversations(diskConvs);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isShutDown) return;
    const interval = setInterval(() => refreshStatus(), 8000);
    return () => clearInterval(interval);
  }, [isShutDown, refreshStatus]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(conversations));
    } catch {
      // Ignore storage quota errors
    }
  }, [conversations]);

  const speakText = useCallback((text: string, messageId?: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (messageId && speakingMessageId === messageId) {
      setSpeakingMessageId(null);
      return;
    }

    const clean = text.replace(/```[\s\S]*?```/g, ' bloco de código. ').replace(/[#*`>_]/g, '');
    if (!clean.trim()) return;

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'pt-BR';
    utterance.rate = 1.03;
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);

    if (messageId) setSpeakingMessageId(messageId);
    window.speechSynthesis.speak(utterance);
  }, [speakingMessageId]);

  const handleNewChat = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setActiveId(null);
    setInput('');
    setAttachments([]);
  };

  const handleDeleteChat = (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) setActiveId(null);
    deleteConversationOnDisk(id);
  };

  const handleClearHistory = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setConversations([]);
    setActiveId(null);
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    clearAllConversationsOnDisk();
  };

  const handleSaveSettings = async (updated: OpenUSBConfig) => {
    const saved = await saveConfig(updated);
    setConfig(saved);
    if (saved.ui?.theme === 'light' || saved.ui?.theme === 'dark') {
      setTheme(saved.ui.theme);
    }
    await refreshStatus(saved);
  };

  const handleShutdown = async () => {
    abortControllerRef.current?.abort();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    try {
      await shutdownLocalApp();
    } catch {
      // Server may have already closed socket
    }
    setIsShutDown(true);
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
  };

  const handleSend = async (promptOverride?: string) => {
    const rawText = (promptOverride ?? input).trim();
    if ((!rawText && attachments.length === 0) || isStreaming) return;

    const currentAttachments = [...attachments];
    if (!promptOverride) {
      setInput('');
      setAttachments([]);
    }

    const userMsg: ChatMessage = {
      id: makeId(),
      role: 'user',
      content: rawText || 'Analise o(s) arquivo(s) anexado(s).',
      timestamp: Date.now(),
      attachments: currentAttachments.map((a) => ({ name: a.name, size: a.size, type: a.type })),
    };

    const assistantId = makeId();
    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
    };

    let convId = activeId;
    let baseMessages: ChatMessage[] = [];

    if (!convId) {
      convId = makeId();
      const newConv: Conversation = {
        id: convId,
        title: deriveTitle(userMsg.content),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        modelName: config.model.displayName,
        messages: [userMsg, assistantPlaceholder],
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveId(convId);
      baseMessages = [userMsg];
    } else {
      const existing = conversations.find((c) => c.id === convId);
      baseMessages = [...(existing?.messages || []), userMsg];
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                title: c.messages.length === 0 ? deriveTitle(userMsg.content) : c.title,
                updatedAt: Date.now(),
                messages: [...c.messages, userMsg, assistantPlaceholder],
              }
            : c
        )
      );
    }

    let webSources: WebSource[] = [];
    if (webSearchEnabled && rawText) {
      try {
        webSources = await performLocalWebSearch(rawText);
      } catch {
        webSources = [];
      }
    }

    let augmentedUserContent = userMsg.content;
    if (currentAttachments.length > 0) {
      const fileBlocks = currentAttachments
        .map((a) => `--- Conteúdo do arquivo "${a.name}" ---\n${a.extractedText || ''}`)
        .join('\n\n');
      augmentedUserContent = `${augmentedUserContent}\n\n${fileBlocks}`;
    }

    if (webSources.length > 0) {
      const searchBlock = webSources
        .map((s, idx) => `[${idx + 1}] ${s.title} (${s.url}): ${s.snippet}`)
        .join('\n');
      augmentedUserContent = `${augmentedUserContent}\n\n--- Dados atualizados obtidos agora ---\nUse exclusivamente estas informações reais para responder diretamente à pergunta:\n${searchBlock}`;
    }

    const nowFormatted = new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(new Date());

    const llmMessages: Array<{ role: string; content: string }> = [
      {
        role: 'system',
        content: `${config.model.systemPrompt}\n\nData e hora atual do sistema: ${nowFormatted}.`,
      },
      ...baseMessages
        .slice(0, -1)
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: augmentedUserContent },
    ];

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);

    const targetConvId = convId;
    const sourcesOpt = webSources.length > 0 ? webSources : undefined;

    try {
      await streamChatCompletion(
        llmMessages,
        config,
        {
          onUpdate: (cleanText) => {
            setConversations((prev) =>
              patchMessageInConversation(prev, targetConvId, assistantId, {
                content: cleanText,
                webSources: sourcesOpt,
              })
            );
          },
          onComplete: ({ finalText, tokensPerSecond }) => {
            setConversations((prev) => {
              const updated = patchMessageInConversation(prev, targetConvId, assistantId, {
                content: finalText,
                tokensPerSecond,
                webSources: sourcesOpt,
              });
              const savedConv = updated.find((c) => c.id === targetConvId);
              if (savedConv) persistConversationToDisk(savedConv);
              return updated;
            });

            if (autoSpeakEnabled && finalText.trim()) {
              speakText(finalText, assistantId);
            }
          },
        },
        controller.signal
      );
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const errMessage =
        err instanceof Error ? err.message : 'Erro desconhecido ao consultar o motor local.';
      const launchCommand = err instanceof LocalEngineOfflineError ? err.launchCommand : undefined;

      setConversations((prev) =>
        patchMessageInConversation(prev, targetConvId, assistantId, {
          content: errMessage,
          isError: true,
          launchCommand,
        })
      );
      refreshStatus();
    } finally {
      setIsStreaming(false);
    }
  };

  if (isShutDown) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white dark:bg-[#0B0E11] px-4 text-center">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#11151B] p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0E11]">
            <Power className="h-6 w-6 text-[#10B981]" />
          </div>
          <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            OpenUSB IA encerrado com segurança
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            O servidor local em 127.0.0.1 e os processos de inferência foram finalizados.
            Se estiver utilizando no Windows, você já pode ejetar o pendrive USB.
          </p>
          <button
            type="button"
            onClick={() => {
              setIsShutDown(false);
              refreshStatus();
            }}
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-[#10B981] px-5 py-2.5 text-sm font-medium text-[#06120E] hover:bg-[#34D399]"
          >
            Reabrir interface
          </button>
        </div>
      </div>
    );
  }

  const engineState = runtimeStatus?.status || 'offline';

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white dark:bg-[#0B0E11] text-slate-900 dark:text-[#E8EDF2]">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        isOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectChat={(id) => setActiveId(id)}
        onDeleteChat={handleDeleteChat}
        onClearHistory={handleClearHistory}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenUsbPackage={() => setUsbPackageOpen(true)}
        onShutdown={handleShutdown}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 dark:border-white/[0.07] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir histórico de conversas"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-xs">
              {engineState === 'ready' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
              )}
              {engineState === 'loading' && (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-500 dark:text-amber-400" />
              )}
              {(engineState === 'offline' || engineState === 'error') && (
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              )}

              <span className="font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                {engineState === 'ready'
                  ? 'IA Disponível'
                  : engineState === 'loading'
                    ? 'Carregando modelo GGUF...'
                    : 'Motor local offline'}
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="truncate text-slate-600 dark:text-slate-400">
                {config.model.displayName}
              </span>
              <span className="hidden md:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="hidden md:inline font-mono tabular-nums text-slate-500 whitespace-nowrap">
                {config.runtime.host}:{config.runtime.port}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => refreshStatus()}
              title="Verificar disponibilidade do motor local"
              aria-label="Verificar disponibilidade do motor local"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#12171D] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-slate-300 dark:hover:border-white/20 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              <Settings className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span className="hidden sm:inline">Configurar</span>
            </button>
          </div>
        </header>

        <ChatMessageList
          messages={messages}
          isStreaming={isStreaming}
          modelDisplayName={config.model.displayName}
          speakingMessageId={speakingMessageId}
          onSpeakMessage={(msg) => speakText(msg.content, msg.id)}
          onUsePrompt={(prompt) => handleSend(prompt)}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <ChatComposer
          input={input}
          onChangeInput={setInput}
          attachments={attachments}
          onAddAttachments={(items) => setAttachments((prev) => [...prev, ...items])}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((item) => item.id !== id))
          }
          webSearchEnabled={webSearchEnabled}
          onToggleWebSearch={() => setWebSearchEnabled((v) => !v)}
          autoSpeakEnabled={autoSpeakEnabled}
          onToggleAutoSpeak={() => {
            if (autoSpeakEnabled && 'speechSynthesis' in window) {
              window.speechSynthesis.cancel();
              setSpeakingMessageId(null);
            }
            setAutoSpeakEnabled((v) => !v);
          }}
          onSpeakDraft={(text) => speakText(text)}
          isStreaming={isStreaming}
          onSend={() => handleSend()}
          onStop={handleStopStreaming}
        />
      </main>

      <SettingsModal
        isOpen={settingsOpen}
        config={config}
        theme={theme}
        runtimeStatus={runtimeStatus}
        onThemeChange={setTheme}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />

      <UsbPackageModal
        isOpen={usbPackageOpen}
        onClose={() => setUsbPackageOpen(false)}
      />
    </div>
  );
}
