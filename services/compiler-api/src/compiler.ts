import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { getBoard, type ArtifactFormat } from "./boards";
import { parseDiagnostics, type CompilerDiagnostic } from "./diagnostics";
import { wrapSketchWithOta, type OtaConfig } from "./otaWrapper";

const execFileAsync = promisify(execFile);

export type CompilerMode = "arduino-cli" | "mock";

export interface CompileFile {
  name: string;
  content: string;
}

export interface CompileRequest {
  fqbn: string;
  sketch: string;
  files?: CompileFile[];
  keepOtaEnabled?: boolean;
  otaConfig?: OtaConfig;
}

export interface CompileResult {
  ok: boolean;
  mode: CompilerMode;
  fqbn: string;
  format: ArtifactFormat;
  flashOffset: number;
  artifactBase64?: string;
  artifactSizeBytes?: number;
  otaInjected: boolean;
  otaReason?: string;
  diagnostics: CompilerDiagnostic[];
  stdout: string;
  stderr: string;
  durationMs: number;
}

export interface CompilerEnvironment {
  mode: CompilerMode;
  version: string;
  installedCores: string[];
}

export async function detectCompilerEnvironment(): Promise<CompilerEnvironment> {
  if (process.env.MOCK_COMPILER === "true") {
    return {
      mode: "mock",
      version: "sparkbridge-mock-1.0.0",
      installedCores: [
        "arduino:avr",
        "arduino:renesas_uno",
        "esp32:esp32",
        "esp8266:esp8266",
      ],
    };
  }

  try {
    const { stdout: verOut } = await execFileAsync("arduino-cli", ["version"], {
      timeout: 5000,
    });
    const version = verOut.trim() || "arduino-cli";
    let installedCores: string[] = [];
    try {
      const { stdout: coreOut } = await execFileAsync(
        "arduino-cli",
        ["core", "list", "--format", "json"],
        { timeout: 8000 }
      );
      const parsed = JSON.parse(coreOut) as
        | Array<{ id?: string }>
        | { platforms?: Array<{ id?: string }> };
      const list = Array.isArray(parsed) ? parsed : parsed.platforms ?? [];
      installedCores = list
        .map((c) => c.id)
        .filter((id): id is string => Boolean(id));
    } catch {
      installedCores = [];
    }
    return { mode: "arduino-cli", version, installedCores };
  } catch {
    return {
      mode: "mock",
      version: "sparkbridge-mock-1.0.0",
      installedCores: [
        "arduino:avr",
        "arduino:renesas_uno",
        "esp32:esp32",
        "esp8266:esp8266",
      ],
    };
  }
}

function buildMockIntelHex(label: string): Buffer {
  // Minimal valid Intel HEX file with a short data record + EOF record
  const payload = Buffer.from(`SB:${label}`.slice(0, 16), "ascii");
  const len = payload.length;
  const addrHi = 0x00;
  const addrLo = 0x00;
  const recordType = 0x00;
  let sum = len + addrHi + addrLo + recordType;
  for (const byte of payload) sum += byte;
  const checksum = (-sum) & 0xff;

  const dataLine =
    ":" +
    len.toString(16).padStart(2, "0") +
    "0000" +
    "00" +
    payload.toString("hex") +
    checksum.toString(16).padStart(2, "0");

  return Buffer.from(`${dataLine.toUpperCase()}\n:00000001FF\n`, "ascii");
}

function buildMockBin(fqbn: string, sketchLength: number): Buffer {
  const header = Buffer.from(
    `SPARKBRIDGE_MOCK_BIN|${fqbn}|len=${sketchLength}|`,
    "ascii"
  );
  const pad = Buffer.alloc(Math.max(0, 256 - header.length), 0xff);
  return Buffer.concat([header, pad]);
}

function validateSketchMock(sketch: string, fileName: string): string {
  const lines = sketch.split(/\r?\n/);
  const errors: string[] = [];

  // 1. Check #error directives
  lines.forEach((line, idx) => {
    const match = /^\s*#\s*error\s+(.*)$/.exec(line);
    if (match) {
      errors.push(`${fileName}:${idx + 1}:1: error: #error ${match[1].trim()}`);
    }
  });

  // 2. Check balanced braces
  let depth = 0;
  let lastOpenLine = 1;
  let inBlockComment = false;

  lines.forEach((rawLine, idx) => {
    let inString = false;
    let inChar = false;
    for (let i = 0; i < rawLine.length; i++) {
      const ch = rawLine[i];
      const next = rawLine[i + 1];

      if (inBlockComment) {
        if (ch === "*" && next === "/") {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (!inString && !inChar && ch === "/" && next === "/") break;
      if (!inString && !inChar && ch === "/" && next === "*") {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === '"' && !inChar && rawLine[i - 1] !== "\\") {
        inString = !inString;
        continue;
      }
      if (ch === "'" && !inString && rawLine[i - 1] !== "\\") {
        inChar = !inChar;
        continue;
      }
      if (inString || inChar) continue;

      if (ch === "{") {
        depth++;
        lastOpenLine = idx + 1;
      } else if (ch === "}") {
        depth--;
        if (depth < 0) {
          errors.push(
            `${fileName}:${idx + 1}:${i + 1}: error: unmatched closing brace '}'`
          );
          depth = 0;
        }
      }
    }
  });

  if (depth > 0) {
    errors.push(
      `${fileName}:${lastOpenLine}:1: error: expected '}' at end of input (unclosed '{')`
    );
  }

  // 3. Check required setup() and loop()
  if (!/\bvoid\s+setup\s*\(\s*\)/.test(sketch)) {
    errors.push(
      `${fileName}:1:1: error: undefined reference to 'setup()' (missing void setup())`
    );
  }
  if (!/\bvoid\s+loop\s*\(\s*\)/.test(sketch)) {
    errors.push(
      `${fileName}:1:1: error: undefined reference to 'loop()' (missing void loop())`
    );
  }

  return errors.join("\n");
}

async function runMockCompile(
  req: CompileRequest,
  effectiveSketch: string,
  otaInjected: boolean,
  otaReason: string | undefined,
  startMs: number
): Promise<CompileResult> {
  const board = getBoard(req.fqbn);
  const format: ArtifactFormat = board?.artifactFormat ?? "bin";
  const flashOffset = board?.flashOffset ?? 0;
  const stderr = validateSketchMock(effectiveSketch, "sketch.ino");
  const diagnostics = parseDiagnostics(stderr);
  const hasErrors = diagnostics.some((d) => d.severity === "error");

  if (hasErrors) {
    return {
      ok: false,
      mode: "mock",
      fqbn: req.fqbn,
      format,
      flashOffset,
      otaInjected,
      otaReason,
      diagnostics,
      stdout: "",
      stderr,
      durationMs: Date.now() - startMs,
    };
  }

  const artifact =
    format === "hex"
      ? buildMockIntelHex(req.fqbn)
      : buildMockBin(req.fqbn, effectiveSketch.length);

  return {
    ok: true,
    mode: "mock",
    fqbn: req.fqbn,
    format,
    flashOffset,
    artifactBase64: artifact.toString("base64"),
    artifactSizeBytes: artifact.length,
    otaInjected,
    otaReason,
    diagnostics,
    stdout: `[mock] Compiled sketch.ino for ${req.fqbn} (${artifact.length} bytes, format=${format})`,
    stderr: "",
    durationMs: Date.now() - startMs,
  };
}

export async function compileSketch(req: CompileRequest): Promise<CompileResult> {
  const startMs = Date.now();
  const board = getBoard(req.fqbn);
  const env = await detectCompilerEnvironment();

  const wrapped = wrapSketchWithOta(
    req.sketch,
    board,
    req.keepOtaEnabled,
    req.otaConfig
  );

  if (env.mode === "mock") {
    return runMockCompile(
      req,
      wrapped.sketch,
      wrapped.injected,
      wrapped.reason,
      startMs
    );
  }

  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "sparkbridge-"));
  const sketchName = path.basename(workDir);
  const sketchDir = path.join(workDir, sketchName);
  const outDir = path.join(workDir, "build");
  await fs.mkdir(sketchDir, { recursive: true });
  await fs.mkdir(outDir, { recursive: true });

  try {
    await fs.writeFile(
      path.join(sketchDir, `${sketchName}.ino`),
      wrapped.sketch,
      "utf8"
    );

    if (wrapped.headerFile) {
      await fs.writeFile(
        path.join(sketchDir, wrapped.headerFile.name),
        wrapped.headerFile.content,
        "utf8"
      );
    }

    for (const file of req.files ?? []) {
      const safeName = path.basename(file.name);
      await fs.writeFile(path.join(sketchDir, safeName), file.content, "utf8");
    }

    const { stdout, stderr } = await execFileAsync(
      "arduino-cli",
      [
        "compile",
        "--fqbn",
        req.fqbn,
        "--output-dir",
        outDir,
        sketchDir,
      ],
      { timeout: 120_000, maxBuffer: 10 * 1024 * 1024 }
    );

    const format: ArtifactFormat = board?.artifactFormat ?? "bin";
    const builtFiles = await fs.readdir(outDir);
    const targetExt = format === "hex" ? ".hex" : ".bin";
    const artifactName =
      builtFiles.find((f) => f.endsWith(targetExt) && !f.includes("with_bootloader")) ??
      builtFiles.find((f) => f.endsWith(targetExt));

    if (!artifactName) {
      return {
        ok: false,
        mode: "arduino-cli",
        fqbn: req.fqbn,
        format,
        flashOffset: board?.flashOffset ?? 0,
        otaInjected: wrapped.injected,
        otaReason: wrapped.reason,
        diagnostics: parseDiagnostics(stderr),
        stdout,
        stderr: stderr || `No ${targetExt} artifact produced in build output.`,
        durationMs: Date.now() - startMs,
      };
    }

    const artifact = await fs.readFile(path.join(outDir, artifactName));
    return {
      ok: true,
      mode: "arduino-cli",
      fqbn: req.fqbn,
      format,
      flashOffset: board?.flashOffset ?? 0,
      artifactBase64: artifact.toString("base64"),
      artifactSizeBytes: artifact.length,
      otaInjected: wrapped.injected,
      otaReason: wrapped.reason,
      diagnostics: parseDiagnostics(stderr),
      stdout,
      stderr,
      durationMs: Date.now() - startMs,
    };
  } catch (err) {
    const execErr = err as { stdout?: string; stderr?: string; message?: string };
    const stderr = execErr.stderr || execErr.message || "Compilation failed";
    return {
      ok: false,
      mode: "arduino-cli",
      fqbn: req.fqbn,
      format: board?.artifactFormat ?? "bin",
      flashOffset: board?.flashOffset ?? 0,
      otaInjected: wrapped.injected,
      otaReason: wrapped.reason,
      diagnostics: parseDiagnostics(stderr),
      stdout: execErr.stdout ?? "",
      stderr,
      durationMs: Date.now() - startMs,
    };
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}
