import React, { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, undo, redo } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { oneDark } from '@codemirror/theme-one-dark';
import { autocompletion, type CompletionContext } from '@codemirror/autocomplete';
import { linter, lintGutter, type Diagnostic } from '@codemirror/lint';
import { FileCode2 } from 'lucide-react';
import { useIdeStore, type CompilerDiagnostic } from '../store/useIdeStore';
import { SKETCH_TEMPLATES } from '../templates';
import { KeyboardAccessoryBar } from './KeyboardAccessoryBar';

const ARDUINO_COMPLETIONS = [
  { label: 'setup', type: 'function', info: 'void setup() — runs once on boot' },
  { label: 'loop', type: 'function', info: 'void loop() — runs repeatedly' },
  { label: 'pinMode', type: 'function', apply: 'pinMode(${1:pin}, ${2:OUTPUT});' },
  { label: 'digitalWrite', type: 'function', apply: 'digitalWrite(${1:pin}, ${2:HIGH});' },
  { label: 'digitalRead', type: 'function', apply: 'digitalRead(${1:pin})' },
  { label: 'analogWrite', type: 'function', apply: 'analogWrite(${1:pin}, ${2:128});' },
  { label: 'analogRead', type: 'function', apply: 'analogRead(${1:A0})' },
  { label: 'Serial.begin', type: 'method', apply: 'Serial.begin(115200);' },
  { label: 'Serial.println', type: 'method', apply: 'Serial.println(${1:""});' },
  { label: 'Serial.print', type: 'method', apply: 'Serial.print(${1:""});' },
  { label: 'SparkBridge', type: 'class', info: 'SparkBridge protocol helper' },
  { label: 'sparkBridge.sendTelemetry', type: 'method', apply: 'sparkBridge.sendTelemetry("${1:key}", ${2:value});' },
  { label: 'sparkBridge.renderMatrix', type: 'method', apply: 'sparkBridge.renderMatrix(frame);' },
  { label: 'Arduino_LED_Matrix', type: 'class', info: 'UNO R4 WiFi 12x8 LED Matrix driver' },
  { label: 'matrix.begin', type: 'method', apply: 'matrix.begin();' },
  { label: 'matrix.renderBitmap', type: 'method', apply: 'matrix.renderBitmap(frame, 8, 12);' },
];

function arduinoAutocomplete(context: CompletionContext) {
  const word = context.matchBefore(/[\w.]*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;
  return {
    from: word.from,
    options: ARDUINO_COMPLETIONS,
  };
}

function toCodeMirrorDiagnostics(view: EditorView, diags: CompilerDiagnostic[]): Diagnostic[] {
  const doc = view.state.doc;
  return diags.map((d) => {
    const lineNum = Math.max(1, Math.min(doc.lines, d.line || 1));
    const line = doc.line(lineNum);
    const col = Math.max(0, Math.min(line.length, (d.column || 1) - 1));
    const from = line.from + col;
    const to = Math.min(line.to, Math.max(from + 1, line.to));
    return {
      from,
      to,
      severity: d.severity === 'warning' ? 'warning' : d.severity === 'info' ? 'info' : 'error',
      message: d.message,
    };
  });
}

export const IdePane: React.FC = () => {
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const diagnosticsRef = useRef<CompilerDiagnostic[]>([]);

  const { code, sketchName, fontSize, diagnostics, setCode, setFontSize, loadTemplate } = useIdeStore();
  diagnosticsRef.current = diagnostics;

  useEffect(() => {
    if (!editorContainerRef.current) return;

    const state = EditorState.create({
      doc: code,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        lintGutter(),
        cpp(),
        oneDark,
        autocompletion({ override: [arduinoAutocomplete] }),
        linter((view) => toCodeMirrorDiagnostics(view, diagnosticsRef.current)),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            setCode(update.state.doc.toString());
          }
        }),
        EditorView.theme({
          '&': { height: '100%', backgroundColor: '#09090b' },
          '.cm-gutters': { backgroundColor: '#18181b', borderRight: '1px solid #27272a' },
        }),
      ],
    });

    const view = new EditorView({ state, parent: editorContainerRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external code changes (e.g. loading a template)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== code) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: code },
      });
    }
  }, [code]);

  const handleInsert = (text: string) => {
    const view = viewRef.current;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length },
    });
    view.focus();
  };

  return (
    <div className="flex flex-col h-full bg-zinc-950 min-h-0">
      {/* Sub-header: active sketch + template switcher */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-zinc-900/80 border-b border-zinc-800 shrink-0">
        <div className="flex items-center gap-2 text-xs text-zinc-300 font-mono truncate">
          <FileCode2 className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="truncate">{sketchName}</span>
          {diagnostics.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 text-[11px]">
              {diagnostics.length} issue{diagnostics.length === 1 ? '' : 's'}
            </span>
          )}
        </div>
        <select
          aria-label="Load template"
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) {
              loadTemplate(e.target.value);
              e.target.value = '';
            }
          }}
          className="bg-zinc-950 border border-zinc-700 rounded-md text-xs text-zinc-200 px-2 py-1.5 min-h-[36px] focus:outline-none"
        >
          <option value="" disabled>
            Templates…
          </option>
          {SKETCH_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id} className="bg-zinc-900">
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {/* CodeMirror surface */}
      <div
        ref={editorContainerRef}
        className="flex-1 min-h-0 overflow-hidden"
        style={{ fontSize: `${fontSize}px` }}
      />

      {/* Android-first accessory bar */}
      <KeyboardAccessoryBar
        onInsert={handleInsert}
        onUndo={() => viewRef.current && undo(viewRef.current)}
        onRedo={() => viewRef.current && redo(viewRef.current)}
        fontSize={fontSize}
        onFontSizeChange={setFontSize}
      />
    </div>
  );
};
