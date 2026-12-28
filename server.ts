import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const LOCAL_ONLY = process.env.OPENUSB_LOCAL_ONLY === '1';
const BIND_HOST = LOCAL_ONLY ? '127.0.0.1' : '0.0.0.0';
const ROOT_DIR = process.env.OPENUSB_ROOT_DIR || __dirname;

const CONFIG_PATH = path.join(ROOT_DIR, 'config', 'openusb.json');
const DATA_DIR = path.join(ROOT_DIR, 'dados');
const MODELS_DIR = path.join(ROOT_DIR, 'models');
const CONVERSATIONS_PATH = path.join(DATA_DIR, 'conversas.json');

interface OpenUSBConfig {
  appName: string;
  version: string;
  language: string;
  ui?: {
    theme: 'dark' | 'light';
  };
  runtime: {
    engine: string;
    binaryPath: string;
    host: string;
    port: number;
    uiPort: number;
    autoDetectHardware: boolean;
    connectionMode: 'auto' | 'proxy' | 'direct';
  };
  model: {
    displayName: string;
    repo: string;
    filePath: string;
    quantization: string;
    fileSizeGB: number;
    contextSize: number;
    threads: number;
    gpuLayers: number;
    temperature: number;
    topP: number;
    maxTokens: number;
    systemPrompt: string;
  };
  privacy: {
    bindLocalhostOnly: boolean;
    telemetry: boolean;
    allowOptionalWebSearch: boolean;
    dataDirectory: string;
  };
}

interface StoredMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  attachments?: Array<{ name: string; size: number; type: string }>;
  webSources?: Array<{ title: string; url: string; snippet: string }>;
  tokensPerSecond?: number;
}

interface StoredConversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  modelName: string;
  messages: StoredMessage[];
}

const DEFAULT_CONFIG: OpenUSBConfig = {
  appName: 'OpenUSB IA',
  version: '1.0.0',
  language: 'pt-BR',
  ui: {
    theme: 'dark',
  },
  runtime: {
    engine: 'llamafile',
    binaryPath: 'runtime/llamafile.exe',
    host: '127.0.0.1',
    port: 8080,
    uiPort: 3000,
    autoDetectHardware: true,
    connectionMode: 'auto',
  },
  model: {
    displayName: 'Gemma-4-E2B Uncensored (Q4_K_P)',
    repo: 'HauhauCS/Gemma-4-E2B-Uncensored-HauhauCS-Aggressive',
    filePath: 'models/Gemma-4-E2B-Uncensored-HauhauCS-Aggressive-Q4_K_P.gguf',
    quantization: 'Q4_K_P',
    fileSizeGB: 2.5,
    contextSize: 4096,
    threads: 0,
    gpuLayers: 0,
    temperature: 0.8,
    topP: 0.95,
    maxTokens: 2048,
    systemPrompt:
      'Você é o OpenUSB IA, um assistente de inteligência artificial portátil, privado e 100% local executado diretamente de um pendrive USB. Responda sempre em português brasileiro de forma clara, direta e útil, entregando imediatamente a resposta final sem exibir raciocínio interno ou planos de resposta. Nunca invente datas ou cotações: use sempre a data do sistema e as fontes de pesquisa fornecidas.',
  },
  privacy: {
    bindLocalhostOnly: true,
    telemetry: false,
    allowOptionalWebSearch: false,
    dataDirectory: 'dados',
  },
};

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    }
  } catch {
    // Fallback if missing or malformed
  }
  return fallback;
}

function writeJsonFile(filePath: string, data: unknown): void {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function listAvailableGGUF(): string[] {
  try {
    if (!fs.existsSync(MODELS_DIR)) return [];
    return fs
      .readdirSync(MODELS_DIR, { withFileTypes: true })
      .filter((entry) => {
        if (!entry.isFile()) return false;
        const lower = entry.name.toLowerCase();
        return lower.endsWith('.gguf') && !lower.startsWith('mmproj');
      })
      .map((entry) => `models/${entry.name}`)
      .sort();
  } catch {
    return [];
  }
}

function readConfig(): OpenUSBConfig {
  const parsed = readJsonFile<Partial<OpenUSBConfig>>(CONFIG_PATH, {});
  const cfg: OpenUSBConfig = {
    ...DEFAULT_CONFIG,
    ...parsed,
    ui: {
      theme: parsed.ui?.theme === 'light' ? 'light' : 'dark',
    },
    runtime: { ...DEFAULT_CONFIG.runtime, ...(parsed.runtime || {}) },
    model: { ...DEFAULT_CONFIG.model, ...(parsed.model || {}) },
    privacy: { ...DEFAULT_CONFIG.privacy, ...(parsed.privacy || {}) },
  };

  // Auto-detect any .gguf placed in models/ if configured file is absent
  const configuredAbs = path.resolve(ROOT_DIR, cfg.model.filePath);
  if (!fs.existsSync(configuredAbs)) {
    const available = listAvailableGGUF();
    if (available.length > 0) {
      cfg.model.filePath = available[0];
      cfg.model.displayName = path.basename(available[0], path.extname(available[0]));
    }
  }
  return cfg;
}

function isAllowedLocalHost(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  return normalized === '127.0.0.1' || normalized === 'localhost' || normalized === '::1';
}

function getHardwareInfo() {
  const cpus = os.cpus();
  return {
    ramTotalGB: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
    ramFreeGB: Number((os.freemem() / 1024 ** 3).toFixed(1)),
    cpuCores: cpus.length || 4,
    cpuModel: cpus[0]?.model?.trim() || 'x86_64 CPU',
    arch: os.arch(),
    platform: os.platform(),
  };
}

function stripHtmlTags(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildLaunchCommand(cfg: OpenUSBConfig): string {
  return `${cfg.runtime.binaryPath} --server --jinja --reasoning-budget 0 -m ${cfg.model.filePath} --host ${cfg.runtime.host} --port ${cfg.runtime.port} -c ${cfg.model.contextSize} -ngl ${cfg.model.gpuLayers}`;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  ensureDir(path.dirname(CONFIG_PATH));
  ensureDir(DATA_DIR);
  ensureDir(MODELS_DIR);

  app.get('/api/config', (_req: Request, res: Response) => {
    res.json(readConfig());
  });

  app.put('/api/config', (req: Request, res: Response) => {
    const current = readConfig();
    const incoming = req.body as Partial<OpenUSBConfig>;

    const nextHost = incoming.runtime?.host ?? current.runtime.host;
    if (!isAllowedLocalHost(nextHost)) {
      res.status(400).json({
        error: 'Por segurança e privacidade, o motor de IA só pode usar 127.0.0.1 ou localhost.',
      });
      return;
    }

    const nextPort = Number(incoming.runtime?.port ?? current.runtime.port);
    if (!Number.isInteger(nextPort) || nextPort < 1024 || nextPort > 65535) {
      res.status(400).json({
        error: 'Porta local inválida. Informe um número entre 1024 e 65535.',
      });
      return;
    }

    const updated: OpenUSBConfig = {
      ...current,
      ui: {
        theme: incoming.ui?.theme === 'light' ? 'light' : 'dark',
      },
      runtime: {
        ...current.runtime,
        ...(incoming.runtime || {}),
        host: nextHost.trim(),
        port: nextPort,
      },
      model: {
        ...current.model,
        ...(incoming.model || {}),
        contextSize: Math.min(32768, Math.max(512, Number(incoming.model?.contextSize ?? current.model.contextSize))),
        threads: Math.min(128, Math.max(0, Number(incoming.model?.threads ?? current.model.threads))),
        gpuLayers: Math.min(999, Math.max(0, Number(incoming.model?.gpuLayers ?? current.model.gpuLayers))),
        temperature: Math.min(2, Math.max(0, Number(incoming.model?.temperature ?? current.model.temperature))),
        maxTokens: Math.min(8192, Math.max(128, Number(incoming.model?.maxTokens ?? current.model.maxTokens))),
      },
      privacy: {
        ...current.privacy,
        ...(incoming.privacy || {}),
        bindLocalhostOnly: true,
        telemetry: false,
      },
    };

    writeJsonFile(CONFIG_PATH, updated);
    res.json(updated);
  });

  app.get('/api/runtime/status', async (_req: Request, res: Response) => {
    const cfg = readConfig();
    const hardware = getHardwareInfo();
    const availableModels = listAvailableGGUF();
    const modelFileExists = fs.existsSync(path.resolve(ROOT_DIR, cfg.model.filePath));
    const runtimeFileExists = fs.existsSync(path.resolve(ROOT_DIR, cfg.runtime.binaryPath));
    const engineUrl = `http://${cfg.runtime.host}:${cfg.runtime.port}`;

    let status: 'ready' | 'loading' | 'offline' | 'error' = 'offline';
    let details = 'Motor local aguardando inicialização na porta configurada.';
    let loadedModelAlias: string | null = null;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1200);

    try {
      const healthResp = await fetch(`${engineUrl}/health`, { signal: controller.signal });
      if (healthResp.ok) {
        const bodyText = await healthResp.text();
        let healthJson: { status?: string } = {};
        try {
          healthJson = JSON.parse(bodyText);
        } catch {
          // Plain text "ok"
        }
        if (healthJson.status === 'loading model') {
          status = 'loading';
          details = 'Carregando modelo GGUF na memória RAM...';
        } else {
          status = 'ready';
          details = `Motor llamafile ativo em ${cfg.runtime.host}:${cfg.runtime.port}`;
        }

        try {
          const modelsResp = await fetch(`${engineUrl}/v1/models`, {
            signal: AbortSignal.timeout(800),
          });
          if (modelsResp.ok) {
            const modelsData = (await modelsResp.json()) as { data?: Array<{ id?: string }> };
            loadedModelAlias = modelsData.data?.[0]?.id || cfg.model.displayName;
          }
        } catch {
          loadedModelAlias = cfg.model.displayName;
        }
      } else if (healthResp.status === 503) {
        status = 'loading';
        details = 'Inicializando motor local e alocando contexto na memória...';
      } else {
        status = 'error';
        details = `Resposta inesperada do motor local (HTTP ${healthResp.status}).`;
      }
    } catch {
      status = 'offline';
      details = `Nenhum processo llamafile/llama.cpp escutando em ${engineUrl}.`;
    } finally {
      clearTimeout(timeout);
    }

    res.json({
      status,
      details,
      engineUrl,
      loadedModel: loadedModelAlias || cfg.model.displayName,
      configuredModel: cfg.model,
      availableModels,
      modelFileExists,
      runtimeFileExists,
      rootDir: ROOT_DIR,
      localOnly: LOCAL_ONLY,
      hardware,
    });
  });

  app.post('/api/chat/completions', async (req: Request, res: Response) => {
    const cfg = readConfig();
    const engineUrl = `http://${cfg.runtime.host}:${cfg.runtime.port}/v1/chat/completions`;
    const body = req.body as {
      messages?: Array<{ role: string; content: string }>;
      temperature?: number;
      max_tokens?: number;
      stream?: boolean;
    };

    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: 'Lista de mensagens inválida.' });
      return;
    }

    const wantStream = body.stream !== false;
    const payload = {
      model: cfg.model.filePath,
      messages: body.messages,
      temperature: typeof body.temperature === 'number' ? body.temperature : cfg.model.temperature,
      top_p: cfg.model.topP,
      max_tokens: typeof body.max_tokens === 'number' ? body.max_tokens : cfg.model.maxTokens,
      stream: wantStream,
      chat_template_kwargs: { enable_thinking: false },
    };

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });

    try {
      const upstream = await fetch(engineUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: abortController.signal,
      });

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        res.status(upstream.status).json({
          error: `O motor local retornou erro HTTP ${upstream.status}.`,
          details: errText || 'Verifique se o modelo GGUF foi carregado corretamente.',
        });
        return;
      }

      if (!wantStream || !upstream.body) {
        res.json(await upstream.json());
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) res.write(Buffer.from(value));
        }
      } finally {
        reader.releaseLock();
        res.end();
      }
    } catch (err: unknown) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const message = err instanceof Error ? err.message : 'Falha de conexão';
      res.status(503).json({
        error: 'Motor de inferência local indisponível',
        code: 'LOCAL_ENGINE_OFFLINE',
        engineUrl: `http://${cfg.runtime.host}:${cfg.runtime.port}`,
        launchCommand: buildLaunchCommand(cfg),
        details: `Não foi possível conectar ao servidor llamafile em ${cfg.runtime.host}:${cfg.runtime.port} (${message}).`,
      });
    }
  });

  // Web search: system clock, live FX/crypto rates, DuckDuckGo, Google News PT-BR, Wikipedia fallback
  app.post('/api/search', async (req: Request, res: Response) => {
    const { query, enabled } = req.body as { query?: string; enabled?: boolean };
    const cleanQuery = (query || '').trim();
    if (!enabled || !cleanQuery) {
      res.status(400).json({ error: 'Pesquisa desativada ou vazia.', results: [] });
      return;
    }

    const headers = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
    };
    const lower = cleanQuery.toLowerCase();
    const hasAny = (terms: string[]) => terms.some((t) => lower.includes(t));
    const results: Array<{ title: string; url: string; snippet: string }> = [];

    // 1. System clock for current date/time queries
    if (
      hasAny([
        'que dia',
        'dia é hoje',
        'dia e hoje',
        'data de hoje',
        'data atual',
        'que horas',
        'dia da semana',
      ])
    ) {
      const nowFormatted = new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'full',
        timeStyle: 'short',
      }).format(new Date());
      results.push({
        title: 'Data e Hora Atual do Sistema',
        url: 'http://127.0.0.1',
        snippet: `Hoje é ${nowFormatted}.`,
      });
    }

    // 2. Real-time currency & crypto rates
    if (
      hasAny([
        'dolar',
        'dólar',
        'usd',
        'euro',
        'eur',
        'libra',
        'gbp',
        'cotacao',
        'cotação',
        'cambio',
        'câmbio',
        'moeda',
        'bitcoin',
        'btc',
        'cripto',
      ])
    ) {
      try {
        let rates: Record<string, number> | null = null;
        let refDate = '';
        let sourceUrl = '';
        const erResp = await fetch('https://open.er-api.com/v6/latest/USD', {
          headers,
          signal: AbortSignal.timeout(5000),
        }).catch(() => null);
        if (erResp?.ok) {
          const er = (await erResp.json()) as {
            result?: string;
            time_last_update_utc?: string;
            rates?: Record<string, number>;
          };
          if (er.result === 'success' && er.rates?.BRL) {
            rates = er.rates;
            refDate = er.time_last_update_utc || '';
            sourceUrl = 'https://open.er-api.com/v6/latest/USD';
          }
        }
        if (!rates) {
          const ffResp = await fetch(
            'https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL,EUR,GBP',
            { headers, signal: AbortSignal.timeout(5000) }
          ).catch(() => null);
          if (ffResp?.ok) {
            const ff = (await ffResp.json()) as {
              date?: string;
              rates?: Record<string, number>;
            };
            if (ff.rates?.BRL) {
              rates = ff.rates;
              refDate = ff.date || '';
              sourceUrl = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL,EUR,GBP';
            }
          }
        }
        if (rates?.BRL) {
          const parts = [`1 Dólar (USD) = R$ ${rates.BRL.toFixed(2)}`];
          if (rates.EUR) parts.push(`1 Euro (EUR) = R$ ${(rates.BRL / rates.EUR).toFixed(2)}`);
          if (rates.GBP) parts.push(`1 Libra (GBP) = R$ ${(rates.BRL / rates.GBP).toFixed(2)}`);
          results.push({
            title: 'Cotação Atualizada de Moedas (USD / EUR / GBP em Reais)',
            url: sourceUrl,
            snippet: `${parts.join(' | ')}${refDate ? ` (atualização: ${refDate})` : ''}`,
          });
        }
      } catch {
        // Continue to web search
      }

      if (hasAny(['bitcoin', 'btc', 'ethereum', 'cripto'])) {
        try {
          const cgResp = await fetch(
            'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=brl,usd',
            { headers, signal: AbortSignal.timeout(5000) }
          );
          if (cgResp.ok) {
            const cg = (await cgResp.json()) as Record<string, { brl?: number; usd?: number }>;
            const cParts: string[] = [];
            if (cg.bitcoin?.brl) {
              cParts.push(`Bitcoin (BTC): R$ ${cg.bitcoin.brl.toFixed(0)} (US$ ${cg.bitcoin.usd?.toFixed(0) || ''})`);
            }
            if (cg.ethereum?.brl) {
              cParts.push(`Ethereum (ETH): R$ ${cg.ethereum.brl.toFixed(0)} (US$ ${cg.ethereum.usd?.toFixed(0) || ''})`);
            }
            if (cParts.length > 0) {
              results.push({
                title: 'Cotação Cripto em Tempo Real (CoinGecko)',
                url: 'https://www.coingecko.com/pt',
                snippet: cParts.join(' | '),
              });
            }
          }
        } catch {
          // Ignore crypto failure
        }
      }
    }

    // 3. DuckDuckGo HTML -> Google News PT-BR -> Wikipedia fallback
    const webHits: Array<{ title: string; url: string; snippet: string }> = [];
    try {
      const ddgResp = await fetch(
        `https://html.duckduckgo.com/html/?kl=br-pt&q=${encodeURIComponent(cleanQuery)}`,
        { headers, signal: AbortSignal.timeout(6000) }
      );
      if (ddgResp.ok) {
        const page = await ddgResp.text();
        const ddgRegex =
          /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<(?:a|div)[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/g;
        let match: RegExpExecArray | null;
        while ((match = ddgRegex.exec(page)) !== null && webHits.length < 4) {
          let link = match[1].replace(/&amp;/g, '&');
          if (link.startsWith('//')) link = `https:${link}`;
          try {
            const uddg = new URL(link, 'https://html.duckduckgo.com').searchParams.get('uddg');
            if (uddg) link = uddg;
          } catch {
            // Keep raw link
          }
          if (link.includes('duckduckgo.com/y.js')) continue;
          const title = stripHtmlTags(match[2]);
          const snippet = stripHtmlTags(match[3]);
          if (title && snippet) webHits.push({ title, url: link, snippet });
        }
      }
    } catch {
      // Try Google News RSS next
    }

    if (webHits.length === 0) {
      try {
        const gnewsResp = await fetch(
          `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`,
          { headers, signal: AbortSignal.timeout(6000) }
        );
        if (gnewsResp.ok) {
          const xml = await gnewsResp.text();
          const itemRegex =
            /<item><title>([\s\S]*?)<\/title><link>([\s\S]*?)<\/link>[\s\S]*?<pubDate>([\s\S]*?)<\/pubDate><description>([\s\S]*?)<\/description>/g;
          let m: RegExpExecArray | null;
          while ((m = itemRegex.exec(xml)) !== null && webHits.length < 4) {
            const title = stripHtmlTags(m[1]);
            const pub = stripHtmlTags(m[3]);
            const desc = stripHtmlTags(m[4]);
            if (title) {
              webHits.push({
                title,
                url: m[2].trim(),
                snippet: `${pub ? `[${pub}] ` : ''}${desc || title}`,
              });
            }
          }
        }
      } catch {
        // Try Wikipedia fallback below if still empty
      }
    }

    if (webHits.length === 0 && results.length === 0) {
      try {
        const wikiResp = await fetch(
          `https://pt.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=4&srsearch=${encodeURIComponent(cleanQuery)}`,
          { headers, signal: AbortSignal.timeout(6000) }
        );
        if (wikiResp.ok) {
          const data = (await wikiResp.json()) as {
            query?: { search?: Array<{ title: string; snippet: string }> };
          };
          for (const item of data.query?.search || []) {
            webHits.push({
              title: item.title,
              url: `https://pt.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
              snippet: stripHtmlTags(item.snippet),
            });
          }
        }
      } catch {
        // Ignore
      }
    }

    for (const hit of webHits) {
      if (results.length >= 4) break;
      results.push(hit);
    }

    res.json({ query: cleanQuery, results });
  });

  // Local conversation storage in dados/conversas.json
  app.get('/api/conversations', (_req: Request, res: Response) => {
    const items = readJsonFile<StoredConversation[]>(CONVERSATIONS_PATH, []);
    res.json(Array.isArray(items) ? items : []);
  });

  app.post('/api/conversations', (req: Request, res: Response) => {
    const incoming = req.body as StoredConversation;
    if (!incoming?.id) {
      res.status(400).json({ error: 'Conversa inválida.' });
      return;
    }
    const raw = readJsonFile<StoredConversation[]>(CONVERSATIONS_PATH, []);
    const items = Array.isArray(raw) ? raw : [];
    const idx = items.findIndex((c) => c.id === incoming.id);
    if (idx >= 0) items[idx] = incoming;
    else items.unshift(incoming);
    writeJsonFile(CONVERSATIONS_PATH, items.slice(0, 100));
    res.json({ ok: true });
  });

  app.delete('/api/conversations/:id', (req: Request, res: Response) => {
    const raw = readJsonFile<StoredConversation[]>(CONVERSATIONS_PATH, []);
    const items = Array.isArray(raw) ? raw.filter((c) => c.id !== req.params.id) : [];
    writeJsonFile(CONVERSATIONS_PATH, items);
    res.json({ ok: true });
  });

  app.delete('/api/conversations', (_req: Request, res: Response) => {
    writeJsonFile(CONVERSATIONS_PATH, []);
    res.json({ ok: true });
  });

  // Inspect project engineering deliverables (Windows launcher, packager, docs)
  const packageFolders = ['windows-launcher', 'packaging', 'docs', 'config'];

  app.get('/api/package/files', (_req: Request, res: Response) => {
    const files: Array<{ path: string; size: number; category: string }> = [];
    for (const folder of packageFolders) {
      const fullFolder = path.join(ROOT_DIR, folder);
      if (!fs.existsSync(fullFolder)) continue;
      for (const entry of fs.readdirSync(fullFolder)) {
        const stat = fs.statSync(path.join(fullFolder, entry));
        if (stat.isFile()) {
          files.push({ path: `${folder}/${entry}`, size: stat.size, category: folder });
        }
      }
    }
    res.json({ files });
  });

  app.get('/api/package/file', (req: Request, res: Response) => {
    const normalized = path.normalize(String(req.query.path || '')).replace(/^(\.\.[/\\])+/, '');
    const isAllowed = packageFolders.some(
      (prefix) => normalized.startsWith(prefix + path.sep) || normalized.startsWith(prefix + '/')
    );
    if (!isAllowed) {
      res.status(403).json({ error: 'Acesso negado a este caminho.' });
      return;
    }
    const target = path.join(ROOT_DIR, normalized);
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.status(404).json({ error: 'Arquivo não encontrado.' });
      return;
    }
    res.json({ path: normalized, content: fs.readFileSync(target, 'utf-8') });
  });

  // Safe local shutdown endpoint
  app.post('/api/system/shutdown', (_req: Request, res: Response) => {
    const runtimePid = Number(process.env.OPENUSB_RUNTIME_PID || 0);
    if (LOCAL_ONLY && runtimePid > 0) {
      try {
        process.kill(runtimePid, 'SIGTERM');
      } catch {
        // Process already exited
      }
    }

    res.json({
      ok: true,
      mode: LOCAL_ONLY ? 'desktop-usb' : 'web-session',
      message: 'Todos os processos locais do OpenUSB IA foram sinalizados para encerramento seguro.',
    });

    if (LOCAL_ONLY) {
      setTimeout(() => process.exit(0), 250);
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, BIND_HOST, () => {
    console.log(`OpenUSB IA ativo em http://${BIND_HOST}:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Erro fatal ao iniciar OpenUSB IA:', err);
  process.exit(1);
});
