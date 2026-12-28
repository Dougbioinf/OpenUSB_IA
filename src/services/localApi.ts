import type {
  Conversation,
  OpenUSBConfig,
  PackageFileEntry,
  RuntimeStatus,
  WebSource,
} from '../types/openusb';

export async function fetchConfig(): Promise<OpenUSBConfig> {
  const resp = await fetch('/api/config');
  if (!resp.ok) throw new Error('Falha ao carregar configurações locais.');
  return resp.json();
}

export async function saveConfig(cfg: OpenUSBConfig): Promise<OpenUSBConfig> {
  const resp = await fetch('/api/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cfg),
  });
  const data = await resp.json();
  if (!resp.ok) throw new Error(data.error || 'Erro ao salvar configurações.');
  return data;
}

export async function fetchRuntimeStatus(config?: OpenUSBConfig): Promise<RuntimeStatus> {
  const resp = await fetch('/api/runtime/status');
  if (!resp.ok) throw new Error('Falha ao consultar o motor local.');
  const statusData = (await resp.json()) as RuntimeStatus;

  // If running in browser-direct mode and backend reported offline, also try direct 127.0.0.1 probe from user's PC
  if (
    statusData.status === 'offline' &&
    config?.runtime.connectionMode === 'direct'
  ) {
    const directUrl = `http://${config.runtime.host}:${config.runtime.port}`;
    try {
      const directHealth = await fetch(`${directUrl}/health`, {
        signal: AbortSignal.timeout(1000),
      });
      if (directHealth.ok) {
        return {
          ...statusData,
          status: 'ready',
          engineUrl: directUrl,
          details: `Conectado diretamente do navegador ao motor local ${directUrl}`,
        };
      }
    } catch {
      // Remain offline
    }
  }

  return statusData;
}

export async function fetchConversationsFromDisk(): Promise<Conversation[]> {
  try {
    const resp = await fetch('/api/conversations');
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function persistConversationToDisk(conv: Conversation): Promise<void> {
  await fetch('/api/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(conv),
  }).catch(() => {});
}

export async function deleteConversationOnDisk(id: string): Promise<void> {
  await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  }).catch(() => {});
}

export async function clearAllConversationsOnDisk(): Promise<void> {
  await fetch('/api/conversations', {
    method: 'DELETE',
  }).catch(() => {});
}

export async function performLocalWebSearch(query: string): Promise<WebSource[]> {
  const resp = await fetch('/api/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, enabled: true }),
  });
  const data = (await resp.json()) as { results?: WebSource[]; error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Erro ao consultar pesquisa na internet.');
  }
  return data.results || [];
}

export async function shutdownLocalApp(): Promise<{ ok: boolean; mode: string; message: string }> {
  const resp = await fetch('/api/system/shutdown', { method: 'POST' });
  return resp.json();
}

export async function fetchPackageFiles(): Promise<PackageFileEntry[]> {
  const resp = await fetch('/api/package/files');
  if (!resp.ok) return [];
  const data = (await resp.json()) as { files?: PackageFileEntry[] };
  return data.files || [];
}

export async function fetchPackageFileContent(filePath: string): Promise<string> {
  const resp = await fetch(`/api/package/file?path=${encodeURIComponent(filePath)}`);
  if (!resp.ok) throw new Error('Não foi possível ler o arquivo.');
  const data = (await resp.json()) as { content: string };
  return data.content;
}

export interface StreamCallbacks {
  onUpdate: (cleanText: string) => void;
  onComplete: (metrics: { finalText: string; tokensPerSecond?: number }) => void;
}

export class LocalEngineOfflineError extends Error {
  launchCommand: string;
  engineUrl: string;
  constructor(message: string, launchCommand: string, engineUrl: string) {
    super(message);
    this.name = 'LocalEngineOfflineError';
    this.launchCommand = launchCommand;
    this.engineUrl = engineUrl;
  }
}

function buildLaunchCmd(config: OpenUSBConfig): string {
  return `${config.runtime.binaryPath} --server --jinja --reasoning-budget 0 -m ${config.model.filePath} --host ${config.runtime.host} --port ${config.runtime.port} -c ${config.model.contextSize} -ngl ${config.model.gpuLayers}`;
}

export function sanitizeAssistantText(raw: string): string {
  return raw
    .replace(/<\|channel>thought[\s\S]*?<channel\|>/g, '')
    .replace(/<\|channel>thought[\s\S]*$/g, '')
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/<think>[\s\S]*$/g, '')
    .replace(/^\s+/, '');
}

export async function streamChatCompletion(
  messages: Array<{ role: string; content: string }>,
  config: OpenUSBConfig,
  callbacks: StreamCallbacks,
  signal: AbortSignal
): Promise<void> {
  const endpoint =
    config.runtime.connectionMode === 'direct'
      ? `http://${config.runtime.host}:${config.runtime.port}/v1/chat/completions`
      : '/api/chat/completions';

  let resp: Response;
  try {
    resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model.filePath,
        messages,
        temperature: config.model.temperature,
        max_tokens: config.model.maxTokens,
        stream: true,
        chat_template_kwargs: { enable_thinking: false },
      }),
      signal,
    });
  } catch {
    if (signal.aborted) return;
    throw new LocalEngineOfflineError(
      `Não foi possível conectar ao motor local em ${config.runtime.host}:${config.runtime.port}.`,
      buildLaunchCmd(config),
      `http://${config.runtime.host}:${config.runtime.port}`
    );
  }

  if (!resp.ok) {
    const errBody = await resp.json().catch(() => ({}));
    if (resp.status === 503 && errBody.code === 'LOCAL_ENGINE_OFFLINE') {
      throw new LocalEngineOfflineError(
        errBody.details || 'Motor local desconectado.',
        errBody.launchCommand || buildLaunchCmd(config),
        errBody.engineUrl || `http://${config.runtime.host}:${config.runtime.port}`
      );
    }
    throw new Error(errBody.error || `Erro HTTP ${resp.status} do motor local.`);
  }

  if (!resp.body) {
    throw new Error('Resposta sem fluxo de dados do motor local.');
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let rawReply = '';
  let tokenCount = 0;
  const startedAt = performance.now();

  const finish = () => {
    const elapsedSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
    callbacks.onComplete({
      finalText: sanitizeAssistantText(rawReply),
      tokensPerSecond: tokenCount > 0 ? Number((tokenCount / elapsedSec).toFixed(1)) : undefined,
    });
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') {
          finish();
          return;
        }
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string }; text?: string }>;
          };
          const delta = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.text ?? '';
          if (delta) {
            tokenCount += 1;
            rawReply += delta;
            callbacks.onUpdate(sanitizeAssistantText(rawReply));
          }
        } catch {
          // Ignore partial SSE JSON fragments
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  finish();
}
