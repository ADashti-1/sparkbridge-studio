import React, { useMemo, useState } from 'react';
import { Check, Copy, FileCode2, Sparkles } from 'lucide-react';
import {
  generateSketchCallbacks,
  generateSparkBridgeHeader,
  type WidgetSchema,
} from '@sparkbridge/hardware-protocol';
import { useIdeStore } from '../../store/useIdeStore';

export interface CodeSyncDrawerProps {
  widgets: WidgetSchema[];
}

export const CodeSyncDrawer: React.FC<CodeSyncDrawerProps> = ({ widgets }) => {
  const boardFqbn = useIdeStore((s) => s.boardFqbn);
  const setCode = useIdeStore((s) => s.setCode);
  const setStatusMessage = useIdeStore((s) => s.setStatusMessage);

  const [tab, setTab] = useState<'header' | 'sketch'>('header');
  const [copied, setCopied] = useState(false);

  const headerCode = useMemo(
    () => generateSparkBridgeHeader(widgets, boardFqbn),
    [widgets, boardFqbn],
  );
  const sketchCode = useMemo(
    () => generateSketchCallbacks(widgets, boardFqbn),
    [widgets, boardFqbn],
  );

  const activeCode = tab === 'header' ? headerCode : sketchCode;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors in restricted environments
    }
  };

  const handleInsertIntoSketch = () => {
    setCode(sketchCode);
    setStatusMessage(`Inserted ${widgets.length} SparkBridge widget callbacks into sketch`);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-zinc-950">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('header')}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
              tab === 'header'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" /> SparkBridge.h
          </button>
          <button
            type="button"
            onClick={() => setTab('sketch')}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
              tab === 'sketch'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> Sketch Callbacks
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 text-xs text-zinc-200 hover:bg-zinc-700"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleInsertIntoSketch}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Sparkles className="h-3.5 w-3.5" /> Insert into Sketch
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3">
        <pre className="whitespace-pre font-mono text-[12px] leading-relaxed text-zinc-200">
          {activeCode}
        </pre>
      </div>
    </div>
  );
};
