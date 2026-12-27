export type DiagnosticSeverity = "error" | "warning" | "note";

export interface CompilerDiagnostic {
  file: string;
  line: number;
  column: number;
  severity: DiagnosticSeverity;
  message: string;
  raw: string;
}

// Matches GCC / arduino-cli style diagnostics:
//   /path/to/sketch.ino:12:5: error: 'foo' was not declared in this scope
//   sketch.ino:12:5: fatal error: missing.h: No such file or directory
//   sketch.ino:12: warning: unused variable 'x'
const GCC_DIAG_RE =
  /^(.*?):(\d+)(?::(\d+))?:\s*(?:fatal\s+)?(error|warning|note):\s*(.+)$/;

export function parseDiagnostics(stderr: string): CompilerDiagnostic[] {
  if (!stderr) return [];
  const diagnostics: CompilerDiagnostic[] = [];

  for (const rawLine of stderr.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const match = GCC_DIAG_RE.exec(trimmed);
    if (!match) continue;

    const [, filePath, lineStr, colStr, severity, message] = match;
    const line = Math.max(1, Number.parseInt(lineStr, 10) || 1);
    const column = Math.max(1, colStr ? Number.parseInt(colStr, 10) || 1 : 1);

    // Strip directory prefix so CodeMirror maps cleanly to sketch tab names
    const file = filePath.split(/[\\/]/).pop() || filePath;

    diagnostics.push({
      file,
      line,
      column,
      severity: severity as DiagnosticSeverity,
      message: message.trim(),
      raw: trimmed,
    });
  }

  return diagnostics;
}
