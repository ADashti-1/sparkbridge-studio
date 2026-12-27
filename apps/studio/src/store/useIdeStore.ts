import { create } from 'zustand';
import { isOtaCapable } from '@sparkbridge/hardware-protocol';
import { SKETCH_TEMPLATES } from '../templates';

export interface CompilerDiagnostic {
  file?: string;
  line: number;
  column: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
}

export interface CompileResult {
  ok: boolean;
  format?: 'hex' | 'bin';
  artifactBase64?: string;
  artifactSizeBytes?: number;
  otaInjected?: boolean;
  stdout?: string;
  stderr?: string;
  diagnostics: CompilerDiagnostic[];
  mode?: 'arduino-cli' | 'mock';
}

interface IdeState {
  boardFqbn: string;
  sketchName: string;
  code: string;
  fontSize: number;
  keepOtaEnabled: boolean;
  compilerUrl: string;
  isCompiling: boolean;
  isFlashing: boolean;
  diagnostics: CompilerDiagnostic[];
  lastCompile: CompileResult | null;
  statusMessage: string;
  setBoardFqbn: (fqbn: string) => void;
  setCode: (code: string) => void;
  setSketchName: (name: string) => void;
  loadTemplate: (templateId: string) => void;
  setFontSize: (size: number) => void;
  setKeepOtaEnabled: (enabled: boolean) => void;
  setCompilerUrl: (url: string) => void;
  setIsFlashing: (flashing: boolean) => void;
  setStatusMessage: (msg: string) => void;
  compile: () => Promise<CompileResult>;
}

const defaultTemplate = SKETCH_TEMPLATES[0];

export const useIdeStore = create<IdeState>((set, get) => ({
  boardFqbn: 'arduino:renesas_uno:unor4wifi',
  sketchName: 'blink.ino',
  code: defaultTemplate.code,
  fontSize: 14,
  keepOtaEnabled: true,
  compilerUrl: 'http://localhost:4010',
  isCompiling: false,
  isFlashing: false,
  diagnostics: [],
  lastCompile: null,
  statusMessage: 'Ready',

  setBoardFqbn: (fqbn) =>
    set({
      boardFqbn: fqbn,
      keepOtaEnabled: isOtaCapable(fqbn),
    }),

  setCode: (code) => set({ code }),
  setSketchName: (sketchName) => set({ sketchName }),

  loadTemplate: (templateId) => {
    const tpl = SKETCH_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    set({
      code: tpl.code,
      sketchName: `${tpl.id}.ino`,
      boardFqbn: tpl.recommendedBoard,
      keepOtaEnabled: isOtaCapable(tpl.recommendedBoard),
      diagnostics: [],
      statusMessage: `Loaded template: ${tpl.name}`,
    });
  },

  setFontSize: (size) => set({ fontSize: Math.max(11, Math.min(24, size)) }),
  setKeepOtaEnabled: (keepOtaEnabled) => set({ keepOtaEnabled }),
  setCompilerUrl: (compilerUrl) => set({ compilerUrl }),
  setIsFlashing: (isFlashing) => set({ isFlashing }),
  setStatusMessage: (statusMessage) => set({ statusMessage }),

  compile: async () => {
    const { compilerUrl, boardFqbn, code, keepOtaEnabled } = get();
    set({ isCompiling: true, statusMessage: 'Compiling...', diagnostics: [] });

    try {
      const response = await fetch(`${compilerUrl.replace(/\/$/, '')}/compile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fqbn: boardFqbn,
          sketch: code,
          keepOtaEnabled: isOtaCapable(boardFqbn) && keepOtaEnabled,
        }),
      });

      const data = await response.json();
      const diagnostics: CompilerDiagnostic[] = Array.isArray(data.diagnostics)
        ? data.diagnostics
        : [];

      const result: CompileResult = {
        ok: Boolean(data.ok),
        format: data.format,
        artifactBase64: data.artifactBase64 ?? data.artifact,
        artifactSizeBytes: data.artifactSizeBytes,
        otaInjected: data.otaInjected,
        stdout: data.stdout,
        stderr: data.stderr,
        diagnostics,
        mode: data.mode,
      };

      set({
        isCompiling: false,
        lastCompile: result,
        diagnostics,
        statusMessage: result.ok
          ? `Compiled OK (${result.format?.toUpperCase() ?? 'BIN'}${result.artifactSizeBytes ? `, ${result.artifactSizeBytes} B` : ''}${result.otaInjected ? ' + OTA' : ''})`
          : `Compile failed (${diagnostics.length} diagnostic${diagnostics.length === 1 ? '' : 's'})`,
      });
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach compiler API';
      const fallback: CompileResult = {
        ok: false,
        diagnostics: [{ line: 1, column: 1, severity: 'error', message: `Compiler API error: ${message}` }],
      };
      set({
        isCompiling: false,
        lastCompile: fallback,
        diagnostics: fallback.diagnostics,
        statusMessage: `Compiler offline (${compilerUrl})`,
      });
      return fallback;
    }
  },
}));
