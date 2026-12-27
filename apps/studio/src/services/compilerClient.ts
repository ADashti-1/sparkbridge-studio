import type { BoardDefinition } from '@sparkbridge/hardware-protocol';

export interface CompilerHealthResponse {
  ok: boolean;
  service: string;
  mode: string;
  version: string;
  installedCores: string[];
  boardCount: number;
}

export interface CompilerBoardsResponse {
  boards: BoardDefinition[];
}

export interface OtaTemplateConfig {
  mode: 'sta' | 'ap';
  ssid?: string;
  password?: string;
  deviceName?: string;
  hostname?: string;
}

export interface CompileRequestPayload {
  fqbn: string;
  sketch: string;
  files?: Array<{ name: string; content: string }>;
  keepOtaEnabled?: boolean;
  otaConfig?: OtaTemplateConfig;
}

export interface CompileResponsePayload {
  ok: boolean;
  fqbn?: string;
  binaryBase64?: string;
  sizeBytes?: number;
  stdout?: string;
  stderr?: string;
  error?: string;
  templateMode?: 'sta' | 'ap';
  sketch?: string;
}

export const DEFAULT_COMPILER_URL = 'http://localhost:4010';

export class CompilerClient {
  private baseUrl: string;

  constructor(baseUrl: string = DEFAULT_COMPILER_URL) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  setBaseUrl(baseUrl: string): void {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  async health(): Promise<CompilerHealthResponse> {
    const res = await fetch(`${this.baseUrl}/health`);
    if (!res.ok) {
      throw new Error(`Compiler health check failed (${res.status})`);
    }
    return (await res.json()) as CompilerHealthResponse;
  }

  async getBoards(): Promise<CompilerBoardsResponse> {
    const res = await fetch(`${this.baseUrl}/boards`);
    if (!res.ok) {
      throw new Error(`Failed to fetch boards (${res.status})`);
    }
    return (await res.json()) as CompilerBoardsResponse;
  }

  async compile(payload: CompileRequestPayload): Promise<CompileResponsePayload> {
    const res = await fetch(`${this.baseUrl}/compile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return (await res.json()) as CompileResponsePayload;
  }

  async createOtaBase(
    fqbn: string,
    config: OtaTemplateConfig,
  ): Promise<CompileResponsePayload> {
    const res = await fetch(`${this.baseUrl}/templates/ota-base`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fqbn, ...config }),
    });
    return (await res.json()) as CompileResponsePayload;
  }
}

export function decodeBase64Firmware(base64?: string): Uint8Array {
  if (!base64) return new Uint8Array(0);
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export const compilerClient = new CompilerClient();
