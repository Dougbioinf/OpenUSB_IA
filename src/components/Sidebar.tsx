import React, { useState } from 'react';
import {
  MessageSquarePlus,
  Search,
  Trash2,
  Settings,
  HardDrive,
  Power,
  MessageSquare,
  X,
  Check,
} from 'lucide-react';
import type { Conversation } from '../types/openusb';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  isOpen: boolean;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onClearHistory: () => void;
  onOpenSettings: () => void;
  onOpenUsbPackage: () => void;
  onShutdown: () => void;
}

function formatRelativeGroup(timestamp: number): string {
  const now = new Date();
  const target = new Date(timestamp);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOfWeek = startOfToday - 6 * 86400000;

  if (target.getTime() >= startOfToday) return 'Hoje';
  if (target.getTime() >= startOfYesterday) return 'Ontem';
  if (target.getTime() >= startOfWeek) return 'Últimos 7 dias';
  return 'Anteriores';
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  activeId,
  isOpen,
  onCloseMobile,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  onClearHistory,
  onOpenSettings,
  onOpenUsbPackage,
  onShutdown,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmShutdown, setConfirmShutdown] = useState(false);

  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const groups: Record<string, Conversation[]> = {};
  for (const conv of filtered) {
    const label = formatRelativeGroup(conv.updatedAt);
    if (!groups[label]) groups[label] = [];
    groups[label].push(conv);
  }

  const orderedGroupNames = ['Hoje', 'Ontem', 'Últimos 7 dias', 'Anteriores'].filter(
    (name) => groups[name]?.length
  );

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 dark:bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[272px] shrink-0 flex-col border-r border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#101419] transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Navegação de conversas"
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-white/[0.07]">
          <button
            type="button"
            onClick={onNewChat}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] rounded-lg"
          >
            <img
              src="/assets/openusb_logo.png"
              alt="OpenUSB IA"
              referrerPolicy="no-referrer"
              className="h-8 w-8 object-contain"
            />
            <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              OpenUSB IA
            </span>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white"
            aria-label="Fechar menu lateral"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* New Chat + Search */}
        <div className="px-3 pt-3 pb-2 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 py-2.5 text-sm font-medium text-[#06120E] transition-colors hover:bg-[#34D399] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] whitespace-nowrap"
          >
            <MessageSquarePlus className="h-4 w-4 shrink-0" />
            <span>Nova conversa</span>
          </button>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar no histórico..."
              aria-label="Buscar conversas no histórico"
              className="w-full rounded-lg border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#161B22] py-2 pl-8 pr-3 text-xs text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#10B981]/60 focus:outline-none"
            />
          </div>
        </div>

        {/* Conversation History List */}
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-4">
          {orderedGroupNames.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-slate-500 leading-relaxed">
                {searchQuery
                  ? 'Nenhuma conversa encontrada para esta busca.'
                  : 'Suas conversas ficam salvas localmente na pasta dados do pendrive.'}
              </p>
            </div>
          ) : (
            orderedGroupNames.map((groupName) => (
              <div key={groupName}>
                <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-500">
                  {groupName}
                </div>
                <ul className="space-y-0.5">
                  {groups[groupName].map((conv) => {
                    const isActive = conv.id === activeId;
                    return (
                      <li key={conv.id} className="group relative flex items-center">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectChat(conv.id);
                            onCloseMobile();
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 pr-8 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] ${
                            isActive
                              ? 'bg-slate-200/80 dark:bg-white/[0.08] text-slate-900 dark:text-white font-medium'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                          <span className="truncate">{conv.title}</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteChat(conv.id);
                          }}
                          title="Excluir conversa"
                          aria-label={`Excluir conversa ${conv.title}`}
                          className="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-md text-slate-400 dark:text-slate-500 opacity-0 transition-opacity hover:bg-slate-300/60 dark:hover:bg-white/[0.08] hover:text-rose-600 dark:hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>

        {/* Bottom Utility Actions */}
        <div className="border-t border-slate-200 dark:border-white/[0.08] p-2.5 space-y-1">
          {conversations.length > 0 && (
            <div>
              {!confirmClearAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-600 dark:text-slate-400 transition-colors hover:bg-slate-200/60 dark:hover:bg-white/[0.05] hover:text-rose-600 dark:hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">Apagar histórico</span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-2.5 py-1.5 text-xs text-rose-800 dark:text-rose-200">
                  <span>Limpar tudo?</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onClearHistory();
                        setConfirmClearAll(false);
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded bg-rose-600 text-white hover:bg-rose-500"
                      aria-label="Confirmar limpeza do histórico"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="flex h-7 w-7 items-center justify-center rounded bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-white/20"
                      aria-label="Cancelar limpeza do histórico"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onCloseMobile();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-700 dark:text-slate-300 transition-colors hover:bg-slate-200/60 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
          >
            <Settings className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
            <span className="whitespace-nowrap">Configurações do motor</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenUsbPackage();
              onCloseMobile();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-700 dark:text-slate-300 transition-colors hover:bg-slate-200/60 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
          >
            <HardDrive className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
            <span className="whitespace-nowrap">Pacote USB & Manual</span>
          </button>

          {!confirmShutdown ? (
            <button
              type="button"
              onClick={() => setConfirmShutdown(true)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-600 dark:text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300"
            >
              <Power className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">Encerrar aplicativo</span>
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1.5 text-xs text-amber-900 dark:text-amber-100">
              <span>Encerrar motor?</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmShutdown(false);
                    onShutdown();
                  }}
                  className="rounded bg-rose-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-rose-500"
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmShutdown(false)}
                  className="rounded bg-slate-200 dark:bg-white/10 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-white/20"
                >
                  Não
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
