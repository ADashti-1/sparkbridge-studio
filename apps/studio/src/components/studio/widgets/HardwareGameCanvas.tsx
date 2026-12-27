import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2, Play, RotateCcw, Rocket } from 'lucide-react';
import type { GameCanvasWidget as GameCanvasSchema } from '@sparkbridge/hardware-protocol';

export interface HardwareGameCanvasProps {
  widget: GameCanvasSchema;
  /** Optional external hardware axis input in [-1, 1] */
  externalInputX?: number;
  externalInputY?: number;
  onEmitGameEvent?: (payload: {
    id: string;
    channelId: number;
    game: 'pong' | 'space-dodger';
    state: Record<string, number | boolean | string>;
  }) => void;
}

export const HardwareGameCanvas: React.FC<HardwareGameCanvasProps> = ({
  widget,
  externalInputX,
  externalInputY,
  onEmitGameEvent,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [game, setGame] = useState<'pong' | 'space-dodger'>(widget.game ?? 'pong');
  const [running, setRunning] = useState(true);
  const [score, setScore] = useState(0);
  const pointerPosRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 320;
    const H = 200;
    let rafId = 0;
    let currentScore = 0;
    let lastEmit = 0;

    // Pong state
    let pY = H / 2;
    let aiY = H / 2;
    let bx = W / 2;
    let by = H / 2;
    let bvx = 2.6;
    let bvy = 1.9;

    // Space Dodger state
    let shipX = W / 2;
    const meteors: { x: number; y: number; r: number; v: number }[] = [];

    const tick = (now: number) => {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, W, H);

      // subtle grid
      ctx.strokeStyle = 'rgba(39, 39, 42, 0.5)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }

      if (game === 'pong') {
        if (typeof externalInputY === 'number') {
          pY += -externalInputY * 4.5;
        } else {
          pY += (pointerPosRef.current.y * H - pY) * 0.25;
        }
        pY = Math.max(24, Math.min(H - 24, pY));

        if (running) {
          bx += bvx;
          by += bvy;
          aiY += (by - aiY) * 0.08;
          aiY = Math.max(24, Math.min(H - 24, aiY));

          if (by < 6 || by > H - 6) bvy *= -1;
          // Player paddle collision
          if (bx < 22 && bx > 10 && Math.abs(by - pY) < 28) {
            bvx = Math.abs(bvx) * 1.03;
            currentScore += 1;
            setScore(currentScore);
          }
          // AI paddle collision
          if (bx > W - 22 && bx < W - 10 && Math.abs(by - aiY) < 28) {
            bvx = -Math.abs(bvx);
          }
          if (bx < 0 || bx > W) {
            bx = W / 2;
            by = H / 2;
            bvx = 2.6 * (Math.random() > 0.5 ? 1 : -1);
            bvy = 1.9 * (Math.random() > 0.5 ? 1 : -1);
          }
        }

        // Draw center line
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = '#3f3f46';
        ctx.beginPath();
        ctx.moveTo(W / 2, 0);
        ctx.lineTo(W / 2, H);
        ctx.stroke();
        ctx.setLineDash([]);

        // Draw paddles & ball
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(10, pY - 24, 8, 48);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(W - 18, aiY - 24, 8, 48);
        ctx.fillStyle = '#f4f4f5';
        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, Math.PI * 2);
        ctx.fill();

        if (running && now - lastEmit > 200) {
          lastEmit = now;
          onEmitGameEvent?.({
            id: widget.id,
            channelId: widget.channelId,
            game: 'pong',
            state: {
              score: currentScore,
              bx: Math.round(bx),
              by: Math.round(by),
              py: Math.round(pY),
            },
          });
        }
      } else {
        // Space Dodger
        if (typeof externalInputX === 'number') {
          shipX += externalInputX * 5;
        } else {
          shipX += (pointerPosRef.current.x * W - shipX) * 0.25;
        }
        shipX = Math.max(14, Math.min(W - 14, shipX));

        if (running) {
          if (Math.random() < 0.06) {
            meteors.push({
              x: 12 + Math.random() * (W - 24),
              y: -10,
              r: 6 + Math.random() * 8,
              v: 1.8 + Math.random() * 2.2,
            });
          }
          for (let i = meteors.length - 1; i >= 0; i--) {
            const m = meteors[i]!;
            m.y += m.v;
            if (Math.hypot(m.x - shipX, m.y - (H - 22)) < m.r + 10) {
              currentScore = 0;
              setScore(0);
              meteors.splice(i, 1);
            } else if (m.y > H + 20) {
              meteors.splice(i, 1);
              currentScore += 1;
              setScore(currentScore);
            }
          }
        }

        // Draw ship
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.moveTo(shipX, H - 34);
        ctx.lineTo(shipX - 10, H - 14);
        ctx.lineTo(shipX + 10, H - 14);
        ctx.closePath();
        ctx.fill();

        // Draw meteors
        ctx.fillStyle = '#fb7185';
        for (const m of meteors) {
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }

        if (running && now - lastEmit > 250) {
          lastEmit = now;
          onEmitGameEvent?.({
            id: widget.id,
            channelId: widget.channelId,
            game: 'space-dodger',
            state: { score: currentScore, shipX: Math.round(shipX), threats: meteors.length },
          });
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [game, running, externalInputX, externalInputY, onEmitGameEvent, widget.channelId, widget.id]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerPosRef.current = {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  return (
    <div
      className="flex h-full w-full flex-col gap-2 p-2 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setGame('pong');
              setScore(0);
            }}
            className={`flex min-h-[30px] items-center gap-1 rounded-md px-2 text-[11px] font-medium ${
              game === 'pong'
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-500/50'
                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
            }`}
          >
            <Gamepad2 className="h-3 w-3" /> Pong
          </button>
          <button
            type="button"
            onClick={() => {
              setGame('space-dodger');
              setScore(0);
            }}
            className={`flex min-h-[30px] items-center gap-1 rounded-md px-2 text-[11px] font-medium ${
              game === 'space-dodger'
                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/50'
                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
            }`}
          >
            <Rocket className="h-3 w-3" /> Dodger
          </button>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-zinc-300">Score: {score}</span>
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="flex min-h-[28px] items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2 text-[11px] text-zinc-200"
          >
            {running ? <RotateCcw className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {running ? 'Pause' : 'Play'}
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={320}
        height={200}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerMove}
        className="w-full flex-1 touch-none rounded-lg border border-zinc-800 bg-zinc-950"
      />
    </div>
  );
};
