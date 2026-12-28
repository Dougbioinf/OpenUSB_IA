import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Copy,
  Check,
  Volume2,
  VolumeX,
  FileText,
  Globe,
  AlertTriangle,
  Terminal,
  Settings,
} from 'lucide-react';
import type { ChatMessage } from '../types/openusb';

interface ChatMessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  modelDisplayName: string;
  speakingMessageId: string | null;
  onSpeakMessage: (message: ChatMessage) => void;
  onUsePrompt: (prompt: string) => void;
  onOpenSettings: () => void;
}

const STARTER_PROMPTS = [
  {
    title: 'Resumir documento local',
    prompt: 'Analise os pontos principais de um texto ou contrato que vou colar a seguir e liste riscos e recomendações em português.',
  },
  {
    title: 'Gerar código em Python ou PowerShell',
    prompt: 'Crie um script PowerShell para organizar arquivos por extensão em pastas sem sobrescrever arquivos existentes.',
  },
  {
    title: 'Redigir e-mail profissional',
    prompt: 'Escreva um e-mail formal e cordial em português apresentando uma proposta comercial para um cliente corporativo.',
  },
  {
    title: 'Explicar conceito técnico',
    prompt: 'Explique de forma simples como funciona a quantização Q4_K_P em modelos de IA locais GGUF e quanta memória RAM ela economiza.',
  },
];

const CodeBlock: React.FC<{ className?: string; children?: React.ReactNode }> = ({
  className,
  children,
}) => {
  const [copied, setCopied] = useState(false);
  const codeText = String(children ?? '').replace(/\n$/, '');
  const langMatch = /language-(\w+)/.exec(className || '');
  const language = langMatch ? langMatch[1] : 'código';

  const handleCopy = () => {
    navigator.clipboard?.writeText(codeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-slate-200 dark:border-white/[0.08] bg-[#0F172A] dark:bg-[#07090C]">
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#1E293B] dark:bg-[#0E1319] px-3.5 py-1.5 text-xs text-slate-300">
        <span className="font-mono">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed text-slate-100">
        <code className={className}>{codeText}</code>
      </pre>
    </div>
  );
};

export const ChatMessageList: React.FC<ChatMessageListProps> = ({
  messages,
  isStreaming,
  speakingMessageId,
  onSpeakMessage,
  onUsePrompt,
  onOpenSettings,
}) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [messages, isStreaming]);

  const handleCopyMessage = (msg: ChatMessage) => {
    navigator.clipboard?.writeText(msg.content);
    setCopiedId(msg.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl text-center">
          <div className="mx-auto mb-5 flex h-24 w-24 items-center justify-center">
            {!imgFailed ? (
              <img
                src="/assets/openusb_logo.png"
                alt="Identidade visual OpenUSB IA"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-contain drop-shadow-sm"
              />
            ) : (
              <Terminal className="h-10 w-10 text-[#10B981]" />
            )}
          </div>

          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Como posso ajudar hoje?
          </h1>

          <div className="mt-8 grid grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
            {STARTER_PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => onUsePrompt(item.prompt)}
                className="group rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#12171D] p-3.5 transition-colors hover:border-[#10B981]/50 hover:bg-slate-100/80 dark:hover:bg-[#161D25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
              >
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-slate-950 dark:group-hover:text-white">
                  {item.title}
                </div>
                <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.prompt}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const isSpeakingThis = speakingMessageId === msg.id;

          if (isUser) {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#18202A] px-4 py-3 text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 sm:max-w-[75%]">
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-2">
                      {msg.attachments.map((att, idx) => (
                        <div
                          key={`${att.name}-${idx}`}
                          className="flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0E1319] px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                          <span className="truncate max-w-[180px]">{att.name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                </div>
              </div>
            );
          }

          return (
            <div key={msg.id} className="flex items-start gap-3.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center">
                <img
                  src="/assets/openusb_logo.png"
                  alt="OpenUSB IA"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>

              <div className="min-w-0 flex-1">
                {msg.webSources && msg.webSources.length > 0 && (
                  <div className="mb-3 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#11161C] p-3">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Globe className="h-3.5 w-3.5 text-[#10B981]" />
                      <span>Fontes consultadas nesta resposta</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {msg.webSources.map((src, i) => (
                        <a
                          key={i}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block truncate rounded border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#0B0E11] px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:border-[#10B981]/50 hover:text-slate-950 dark:hover:text-white"
                        >
                          {src.title}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {msg.isError ? (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-50 dark:bg-[#171411] p-4 text-sm text-amber-950 dark:text-amber-100">
                    <div className="flex items-center gap-2 font-medium text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>Motor de inferência local aguardando conexão</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {msg.content}
                    </p>
                    {msg.launchCommand && (
                      <div className="mt-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-900 dark:bg-[#0B0E11] p-2.5">
                        <div className="text-[11px] text-slate-400 mb-1">
                          Comando executado automaticamente pelo OpenUSB IA.exe:
                        </div>
                        <code className="block font-mono text-xs text-[#34D399] break-all">
                          {msg.launchCommand}
                        </code>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.1]"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span>Verificar porta e configurações locais</span>
                    </button>
                  </div>
                ) : (
                  <div className="openusb-prose">
                    {msg.content ? (
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          code(props) {
                            const { className, children, ...rest } = props;
                            const isInline = !className && !String(children).includes('\n');
                            if (isInline) {
                              return (
                                <code className={className} {...rest}>
                                  {children}
                                </code>
                              );
                            }
                            return <CodeBlock className={className}>{children}</CodeBlock>;
                          },
                        }}
                      >
                        {msg.content}
                      </ReactMarkdown>
                    ) : (
                      <span className="text-sm text-slate-500 dark:text-slate-400">
                        Gerando resposta local...
                      </span>
                    )}
                  </div>
                )}

                {!msg.isError && msg.content && (
                  <div className="mt-2.5 flex items-center gap-3 text-xs text-slate-500">
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(msg)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                      title="Copiar resposta"
                    >
                      {copiedId === msg.id ? (
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedId === msg.id ? 'Copiado' : 'Copiar'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSpeakMessage(msg)}
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-1 transition-colors ${
                        isSpeakingThis
                          ? 'bg-[#10B981]/15 text-emerald-700 dark:text-[#34D399]'
                          : 'hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                      title={isSpeakingThis ? 'Parar leitura em áudio' : 'Transcrever texto em áudio'}
                    >
                      {isSpeakingThis ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                      <span>{isSpeakingThis ? 'Parar áudio' : 'Ouvir'}</span>
                    </button>

                    {typeof msg.tokensPerSecond === 'number' && (
                      <span className="tabular-nums text-slate-500">
                        · {msg.tokensPerSecond} tokens/s
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
