import React, { useEffect, useRef, useState } from 'react';
import {
  Paperclip,
  Globe,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  ArrowUp,
  Square,
  X,
  FileText,
} from 'lucide-react';
import type { AttachmentItem } from '../types/openusb';

interface ChatComposerProps {
  input: string;
  onChangeInput: (val: string) => void;
  attachments: AttachmentItem[];
  onAddAttachments: (items: AttachmentItem[]) => void;
  onRemoveAttachment: (id: string) => void;
  webSearchEnabled: boolean;
  onToggleWebSearch: () => void;
  autoSpeakEnabled: boolean;
  onToggleAutoSpeak: () => void;
  onSpeakDraft: (text: string) => void;
  isStreaming: boolean;
  onSend: () => void;
  onStop: () => void;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  input,
  onChangeInput,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  webSearchEnabled,
  onToggleWebSearch,
  autoSpeakEnabled,
  onToggleAutoSpeak,
  onSpeakDraft,
  isStreaming,
  onSend,
  onStop,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const processed: AttachmentItem[] = [];
    for (const file of files) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const isTextLike =
        file.type.startsWith('text/') ||
        /\.(txt|md|csv|json|js|ts|tsx|jsx|py|ps1|sh|html|css|xml|yaml|yml|log|sql|go|rs)$/i.test(
          file.name
        );

      let extractedText = '';
      if (isTextLike) {
        try {
          extractedText = (await file.text()).slice(0, 18000);
        } catch {
          extractedText = '';
        }
      } else {
        extractedText = `[Arquivo anexado localmente: ${file.name} (${Math.ceil(
          file.size / 1024
        )} KB, tipo ${file.type || 'binário'})]`;
      }

      processed.push({
        id,
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        extractedText,
        isImage: file.type.startsWith('image/'),
      });
    }

    onAddAttachments(processed);
    e.target.value = '';
  };

  const handleToggleSpeechToText = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      setVoiceFeedback(null);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!RecognitionCtor) {
      setVoiceFeedback(
        'Reconhecimento de voz não disponível neste navegador. Use Google Chrome no Windows para ditar áudio em texto.'
      );
      setTimeout(() => setVoiceFeedback(null), 4000);
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.lang = 'pt-BR';
      recognition.continuous = true;
      recognition.interimResults = true;

      const baseText = input.trim();
      let finalTranscript = '';

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalTranscript += (finalTranscript ? ' ' : '') + piece.trim();
          } else {
            interim += piece;
          }
        }
        const combined = [baseText, finalTranscript, interim.trim()].filter(Boolean).join(' ');
        onChangeInput(combined);
      };

      recognition.onerror = () => {
        setIsRecording(false);
        setVoiceFeedback('Não foi possível acessar o microfone. Verifique a permissão no Windows.');
        setTimeout(() => setVoiceFeedback(null), 3500);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
      setVoiceFeedback('Ouvindo microfone em português (pt-BR)... clique novamente para parar.');
    } catch {
      setIsRecording(false);
      setVoiceFeedback('Falha ao iniciar captura de áudio.');
    }
  };

  const handleTextToSpeechClick = () => {
    if (input.trim().length > 0) {
      onSpeakDraft(input);
    } else {
      onToggleAutoSpeak();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && (input.trim() || attachments.length > 0)) {
        onSend();
      }
    }
  };

  const canSend = !isStreaming && (input.trim().length > 0 || attachments.length > 0);

  return (
    <div className="px-4 pb-4 pt-2 sm:px-6">
      <div className="mx-auto max-w-3xl">
        {voiceFeedback && (
          <div className="mb-2 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#141A21] px-3 py-2 text-xs text-slate-700 dark:text-slate-300">
            {voiceFeedback}
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#13181F] transition-colors focus-within:border-[#10B981]/70">
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-white/[0.06] px-3.5 py-2.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0E11] px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200"
                >
                  <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                  <span className="max-w-[160px] truncate">{att.name}</span>
                  <span className="tabular-nums text-slate-500">
                    {Math.max(1, Math.round(att.size / 1024))} KB
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    aria-label={`Remover ${att.name}`}
                    className="rounded p-0.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => onChangeInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Envie uma mensagem para o OpenUSB IA..."
            aria-label="Campo de mensagem para conversar com a IA"
            className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />

          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleFileChange}
            className="hidden"
            accept=".txt,.md,.csv,.json,.js,.ts,.tsx,.py,.ps1,.html,.css,.pdf,.png,.jpg,.jpeg"
          />

          <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            {/* Left Functional Icons */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Carregar arquivos locais"
                aria-label="Carregar arquivos locais"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 transition-colors hover:bg-slate-200/70 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
              >
                <Paperclip className="h-[18px] w-[18px]" />
              </button>

              <button
                type="button"
                onClick={onToggleWebSearch}
                title={
                  webSearchEnabled
                    ? 'Pesquisa na internet ativada (clique para voltar ao modo 100% offline)'
                    : 'Conectar pesquisa na internet (desativado por padrão para privacidade offline)'
                }
                aria-label="Alternar pesquisa na internet"
                aria-pressed={webSearchEnabled}
                className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] whitespace-nowrap ${
                  webSearchEnabled
                    ? 'bg-[#10B981]/15 text-emerald-700 dark:text-[#34D399]'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Globe className="h-[17px] w-[17px] shrink-0" />
                <span className="hidden sm:inline">
                  {webSearchEnabled ? 'Web conectada' : 'Offline'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleSpeechToText}
                title={
                  isRecording
                    ? 'Parar transcrição de áudio em texto'
                    : 'Transcrever áudio em texto (ditado por voz)'
                }
                aria-label="Transcrever áudio em texto"
                aria-pressed={isRecording}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] ${
                  isRecording
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isRecording ? (
                  <MicOff className="h-[18px] w-[18px]" />
                ) : (
                  <Mic className="h-[18px] w-[18px]" />
                )}
              </button>

              <button
                type="button"
                onClick={handleTextToSpeechClick}
                title={
                  input.trim()
                    ? 'Transcrever texto digitado em áudio'
                    : autoSpeakEnabled
                      ? 'Leitura automática das respostas ativada (clique para desativar)'
                      : 'Ativar leitura automática das respostas em áudio'
                }
                aria-label="Transcrever texto em áudio"
                aria-pressed={autoSpeakEnabled}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] ${
                  autoSpeakEnabled
                    ? 'bg-[#10B981]/15 text-emerald-700 dark:text-[#34D399]'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {autoSpeakEnabled ? (
                  <Volume2 className="h-[18px] w-[18px]" />
                ) : (
                  <VolumeX className="h-[18px] w-[18px]" />
                )}
              </button>
            </div>

            {/* Right Send / Stop Button */}
            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                title="Interromper geração"
                aria-label="Interromper geração"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 dark:bg-white text-white dark:text-[#0B0E11] transition-colors hover:bg-slate-700 dark:hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
              >
                <Square className="h-4 w-4 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSend}
                disabled={!canSend}
                title="Enviar mensagem"
                aria-label="Enviar mensagem"
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] ${
                  canSend
                    ? 'bg-[#10B981] text-[#06120E] hover:bg-[#34D399]'
                    : 'bg-slate-200 dark:bg-white/[0.06] text-slate-400 dark:text-slate-600 cursor-not-allowed'
                }`}
              >
                <ArrowUp className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-slate-500">
          Execução local em 127.0.0.1 · Sem telemetria ou nuvem · Verifique respostas críticas.
        </p>
      </div>
    </div>
  );
};
