export interface OpenUSBConfig {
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

export const DEFAULT_OPENUSB_CONFIG: OpenUSBConfig = {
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

export interface HardwareInfo {
  ramTotalGB: number;
  ramFreeGB: number;
  cpuCores: number;
  cpuModel: string;
  arch: string;
  platform: string;
}

export interface RuntimeStatus {
  status: 'ready' | 'loading' | 'offline' | 'error';
  details: string;
  engineUrl: string;
  loadedModel: string;
  configuredModel: OpenUSBConfig['model'];
  availableModels?: string[];
  modelFileExists: boolean;
  runtimeFileExists: boolean;
  rootDir: string;
  localOnly: boolean;
  hardware: HardwareInfo;
}

export interface AttachmentItem {
  id: string;
  name: string;
  size: number;
  type: string;
  extractedText?: string;
  isImage?: boolean;
}

export interface WebSource {
  title: string;
  url: string;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  attachments?: Array<{ name: string; size: number; type: string }>;
  webSources?: WebSource[];
  tokensPerSecond?: number;
  isError?: boolean;
  launchCommand?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  modelName: string;
  messages: ChatMessage[];
}

export interface PackageFileEntry {
  path: string;
  size: number;
  category: string;
}
