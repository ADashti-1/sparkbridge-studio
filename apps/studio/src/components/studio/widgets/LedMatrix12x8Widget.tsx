import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Pencil, Play, Square } from 'lucide-react';
import {
  LED_MATRIX_HEIGHT,
  LED_MATRIX_WIDTH,
  encodeLedMatrix12x8Frame,
  packLedMatrix12x8,
  type LedMatrix12x8Widget as LedMatrixSchema,
} from '@sparkbridge/hardware-protocol';

export interface LedMatrix12x8WidgetProps {
  widget: LedMatrixSchema;
  disabled?: boolean;
  onEmitFrame?: (payload: {
    id: string;
    channelId: number;
    frame12: Uint8Array;
    hex: string;
    binary: Uint8Array;
  }) => void;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const LedMatrix12x8Widget: React.FC<LedMatrix12x8WidgetProps> = ({
  widget,
  disabled = false,
  onEmitFrame,
}) => {
  const [pixels, setPixels] = useState<boolean[]>(() => {
    const init = new Array<boolean>(LED_MATRIX_WIDTH * LED_MATRIX_HEIGHT).fill(false);
    // Cute smiley default on UNO R4 WiFi 12x8 matrix
    const on = [
      [3, 1], [8, 1],
      [3, 2], [8, 2],
      [2, 5], [9, 5],
      [3, 6], [4, 6], [5, 6], [6, 6], [7, 6], [8, 6],
    ];
    for (const [x, y] of on) init[y * LED_MATRIX_WIDTH + x] = true;
    return init;
  });
  const [mode, setMode] = useState<'draw' | 'pong'>('draw');
  const paintingRef = useRef<boolean | null>(null);
  const pongRef = useRef({ bx: 5, by: 3, vx: 1, vy: 1 });

  const emit = (next: boolean[]) => {
    const frame12 = packLedMatrix12x8(next);
    const binary = encodeLedMatrix12x8Frame(widget.channelId, frame12);
    onEmitFrame?.({
      id: widget.id,
      channelId: widget.channelId,
      frame12,
      hex: bytesToHex(frame12),
      binary,
    });
  };

  useEffect(() => {
    if (mode !== 'pong' || disabled) return;
    const timer = window.setInterval(() => {
      const s = pongRef.current;
      s.bx += s.vx;
      s.by += s.vy;
      if (s.bx <= 1 || s.bx >= LED_MATRIX_WIDTH - 2) s.vx *= -1;
      if (s.by <= 0 || s.by >= LED_MATRIX_HEIGHT - 1) s.vy *= -1;

      const frame = new Array<boolean>(LED_MATRIX_WIDTH * LED_MATRIX_HEIGHT).fill(false);
      // Left & right paddles tracking ball Y
      const py = Math.max(1, Math.min(LED_MATRIX_HEIGHT - 2, s.by));
      frame[(py - 1) * LED_MATRIX_WIDTH] = true;
      frame[py * LED_MATRIX_WIDTH] = true;
      frame[(py + 1) * LED_MATRIX_WIDTH] = true;

      frame[(py - 1) * LED_MATRIX_WIDTH + (LED_MATRIX_WIDTH - 1)] = true;
      frame[py * LED_MATRIX_WIDTH + (LED_MATRIX_WIDTH - 1)] = true;
      frame[(py + 1) * LED_MATRIX_WIDTH + (LED_MATRIX_WIDTH - 1)] = true;

      // Ball
      frame[s.by * LED_MATRIX_WIDTH + s.bx] = true;
      setPixels(frame);
      emit(frame);
    }, 180);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, disabled, widget.channelId, widget.id]);

  const setPixel = (index: number, val: boolean) => {
    setPixels((prev) => {
      if (prev[index] === val) return prev;
      const next = prev.slice();
      next[index] = val;
      emit(next);
      return next;
    });
  };

  const clearAll = () => {
    setMode('draw');
    const empty = new Array<boolean>(LED_MATRIX_WIDTH * LED_MATRIX_HEIGHT).fill(false);
    setPixels(empty);
    emit(empty);
  };

  const hex = bytesToHex(packLedMatrix12x8(pixels));

  return (
    <div
      className="flex h-full w-full flex-col gap-2 p-2 select-none"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={() => {
        paintingRef.current = null;
      }}
      onPointerLeave={() => {
        paintingRef.current = null;
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setMode('draw')}
            className={`flex min-h-[32px] items-center gap-1 rounded-md px-2 text-[11px] font-medium ${
              mode === 'draw'
                ? 'bg-red-500/25 text-red-200 border border-red-500/50'
                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
            }`}
          >
            <Pencil className="h-3 w-3" /> Draw
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setMode(mode === 'pong' ? 'draw' : 'pong')}
            className={`flex min-h-[32px] items-center gap-1 rounded-md px-2 text-[11px] font-medium ${
              mode === 'pong'
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/50'
                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
            }`}
          >
            {mode === 'pong' ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            Pong Demo
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={clearAll}
            className="flex min-h-[32px] items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 text-[11px] text-zinc-300 hover:bg-zinc-700"
          >
            <Eraser className="h-3 w-3" /> Clear
          </button>
        </div>
        <span className="font-mono text-[10px] text-zinc-500">12×8 · 12B</span>
      </div>

      <div
        className="grid flex-1 touch-none gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-2"
        style={{ gridTemplateColumns: `repeat(${LED_MATRIX_WIDTH}, minmax(0, 1fr))` }}
      >
        {pixels.map((lit, idx) => (
          <div
            key={idx}
            onPointerDown={(e) => {
              if (disabled || mode !== 'draw') return;
              e.stopPropagation();
              const target = !lit;
              paintingRef.current = target;
              setPixel(idx, target);
            }}
            onPointerEnter={() => {
              if (disabled || mode !== 'draw' || paintingRef.current === null) return;
              setPixel(idx, paintingRef.current);
            }}
            className={`aspect-square rounded-full transition-colors ${
              lit
                ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.85)]'
                : 'bg-zinc-800/80 hover:bg-zinc-700'
            }`}
          />
        ))}
      </div>

      <div className="truncate font-mono text-[10px] text-zinc-500">
        mtx: {hex.toUpperCase()}
      </div>
    </div>
  );
};
