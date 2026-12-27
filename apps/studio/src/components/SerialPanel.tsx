import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Trash2, Send, Activity, Terminal } from 'lucide-react';
import { useTransportStore } from '../store/useTransportStore';

const SERIES_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb923c'];

function parseTelemetryLine(line: string): Record<string, number> | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // JSON format: {"temp":24.5,"humidity":55}
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
      }
      return Object.keys(out).length > 0 ? out : null;
    } catch {
      // fall through
    }
  }

  // key:value pairs (e.g. temp:24.1,humidity:55.0)
  if (trimmed.includes(':')) {
    const out: Record<string, number> = {};
    for (const part of trimmed.split(',')) {
      const idx = part.indexOf(':');
      if (idx > 0) {
        const key = part.slice(0, idx).trim();
        const num = Number(part.slice(idx + 1).trim());
        if (key && Number.isFinite(num)) out[key] = num;
      }
    }
    if (Object.keys(out).length > 0) return out;
  }

  // Numeric CSV (e.g. 12.3, 45.6, 78.9)
  const parts = trimmed.split(/[,\s]+/).filter(Boolean);
  if (parts.length > 0 && parts.every((p) => Number.isFinite(Number(p)))) {
    const out: Record<string, number> = {};
    parts.forEach((p, i) => {
      out[`ch${i + 1}`] = Number(p);
    });
    return out;
  }

  return null;
}

export const SerialPanel: React.FC = () => {
  const { serialLines, appendSerial, clearSerial } = useTransportStore();
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'terminal' | 'plotter'>('terminal');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const seriesData = useMemo(() => {
    const map: Record<string, number[]> = {};
    for (const line of serialLines) {
      if (line.dir !== 'rx') continue;
      const parsed = parseTelemetryLine(line.text);
      if (!parsed) continue;
      for (const [k, v] of Object.entries(parsed)) {
        if (!map[k]) map[k] = [];
        map[k].push(v);
        if (map[k].length > 100) map[k].shift();
      }
    }
    return map;
  }, [serialLines]);

  useEffect(() => {
    if (mode === 'terminal') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [serialLines, mode]);

  useEffect(() => {
    if (mode !== 'plotter') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const keys = Object.keys(seriesData);
    if (keys.length === 0) {
      ctx.fillStyle = '#71717a';
      ctx.font = '13px monospace';
      ctx.fillText('Waiting for numeric CSV, key:value, or JSON telemetry...', 16, h / 2);
      return;
    }

    const allVals = keys.flatMap((k) => seriesData[k]);
    const min = Math.min(...allVals);
    const max = Math.max(...allVals);
    const span = max - min || 1;

    keys.forEach((key, idx) => {
      const vals = seriesData[key];
      ctx.strokeStyle = SERIES_COLORS[idx % SERIES_COLORS.length];
      ctx.lineWidth = 2;
      ctx.beginPath();
      vals.forEach((v, i) => {
        const x = (i / Math.max(1, vals.length - 1)) * (w - 16) + 8;
        const y = h - 12 - ((v - min) / span) * (h - 24);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  }, [seriesData, mode]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    appendSerial(trimmed, 'tx');
    setInput('');
  };

  return (
    <div className="flex flex-col h-full bg-zinc-950 border-t md:border-t-0 md:border-l border-zinc-800 min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-zinc-900 border-b border-zinc-800 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMode('terminal')}
            className={`min-h-[36px] px-3 rounded-md text-xs font-medium flex items-center gap-1.5 ${
              mode === 'terminal' ? 'bg-zinc-800 text-sky-400' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Terminal
          </button>
          <button
            type="button"
            onClick={() => setMode('plotter')}
            className={`min-h-[36px] px-3 rounded-md text-xs font-medium flex items-center gap-1.5 ${
              mode === 'plotter' ? 'bg-zinc-800 text-sky-400' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            Plotter
          </button>
        </div>
        <button
          type="button"
          title="Clear serial"
          onClick={clearSerial}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      {mode === 'terminal' ? (
        <div className="flex-1 overflow-y-auto px-3 py-2 font-mono text-xs space-y-1 min-h-0">
          {serialLines.map((line) => (
            <div
              key={line.id}
              className={
                line.dir === 'tx'
                  ? 'text-sky-400'
                  : line.dir === 'sys'
                  ? 'text-zinc-500 italic'
                  : 'text-zinc-200'
              }
            >
              {line.dir === 'tx' ? '> ' : ''}
              {line.text}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      ) : (
        <div className="flex-1 flex flex-col p-3 gap-2 min-h-0">
          <div className="flex flex-wrap gap-3 text-xs font-mono">
            {Object.keys(seriesData).map((k, idx) => (
              <span key={k} style={{ color: SERIES_COLORS[idx % SERIES_COLORS.length] }}>
                ● {k}: {seriesData[k][seriesData[k].length - 1]}
              </span>
            ))}
          </div>
          <canvas
            ref={canvasRef}
            width={640}
            height={220}
            className="w-full flex-1 rounded-lg border border-zinc-800 bg-zinc-950"
          />
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSend} className="flex items-center gap-2 p-2 bg-zinc-900 border-t border-zinc-800 shrink-0">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Send serial command..."
          className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-3 min-h-[44px] text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-sky-500"
        />
        <button
          type="submit"
          className="touch-btn flex items-center justify-center rounded-lg bg-sky-600 hover:bg-sky-500 text-white px-4"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
