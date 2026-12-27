import React, { useCallback, useRef, useState } from 'react';
import type { JoystickWidget as JoystickSchema } from '@sparkbridge/hardware-protocol';
import { encodeJoystickFrame } from '@sparkbridge/hardware-protocol';

export interface JoystickWidgetProps {
  widget: JoystickSchema;
  disabled?: boolean;
  onEmit?: (payload: {
    id: string;
    channelId: number;
    value: [number, number];
    binary?: Uint8Array;
  }) => void;
}

export const JoystickWidget: React.FC<JoystickWidgetProps> = ({
  widget,
  disabled = false,
  onEmit,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const lastEmitRef = useRef<number>(0);
  const draggingRef = useRef(false);
  const [pos, setPos] = useState<[number, number]>([0, 0]);

  const deadzone = widget.deadzone ?? 0.08;
  const autoCenter = widget.autoCenter ?? true;
  const rateHz = widget.rateHz ?? 60;
  const minIntervalMs = 1000 / Math.max(1, rateHz);

  const emitValue = useCallback(
    (x: number, y: number, force = false) => {
      const now = performance.now();
      if (!force && now - lastEmitRef.current < minIntervalMs) return;
      lastEmitRef.current = now;
      const clampedX = Math.max(-1, Math.min(1, Number(x.toFixed(3))));
      const clampedY = Math.max(-1, Math.min(1, Number(y.toFixed(3))));
      const binary = encodeJoystickFrame(widget.channelId, clampedX, clampedY);
      onEmit?.({
        id: widget.id,
        channelId: widget.channelId,
        value: [clampedX, clampedY],
        binary,
      });
    },
    [minIntervalMs, onEmit, widget.channelId, widget.id],
  );

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number, force = false) => {
      const el = padRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const radius = Math.max(1, Math.min(rect.width, rect.height) / 2 - 20);
      let dx = (clientX - cx) / radius;
      let dy = (clientY - cy) / radius;
      const mag = Math.hypot(dx, dy);
      if (mag > 1) {
        dx /= mag;
        dy /= mag;
      }
      if (mag < deadzone) {
        dx = 0;
        dy = 0;
      }
      // Invert Y so up is +1
      const vx = dx;
      const vy = -dy;
      setPos([vx, vy]);
      emitValue(vx, vy, force);
    },
    [deadzone, emitValue],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    updateFromPointer(e.clientX, e.clientY, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || disabled) return;
    e.stopPropagation();
    updateFromPointer(e.clientX, e.clientY, false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture already released
    }
    if (autoCenter) {
      setPos([0, 0]);
      emitValue(0, 0, true);
    }
  };

  const accent = widget.color ?? '#22d3ee';

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-2 select-none">
      <div
        ref={padRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative flex aspect-square h-full max-h-[180px] w-full max-w-[180px] touch-none items-center justify-center rounded-full border border-zinc-700/80 bg-zinc-950/80 shadow-inner"
      >
        <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-zinc-800" />
        <div className="pointer-events-none absolute h-px w-full bg-zinc-800/70" />
        <div className="pointer-events-none absolute h-full w-px bg-zinc-800/70" />
        <div
          className="pointer-events-none h-11 w-11 rounded-full border-2 shadow-lg transition-transform duration-75"
          style={{
            borderColor: accent,
            backgroundColor: `${accent}33`,
            transform: `translate(${pos[0] * 48}px, ${-pos[1] * 48}px)`,
            boxShadow: `0 0 16px ${accent}55`,
          }}
        />
      </div>
      <div className="font-mono text-[11px] text-zinc-400">
        X: <span className="text-zinc-200">{pos[0].toFixed(2)}</span> · Y:{' '}
        <span className="text-zinc-200">{pos[1].toFixed(2)}</span> · {rateHz}Hz
      </div>
    </div>
  );
};
