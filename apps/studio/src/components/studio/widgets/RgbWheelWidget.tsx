import React, { useState } from 'react';
import {
  encodeRgbFrame,
  type RgbWidget as RgbSchema,
} from '@sparkbridge/hardware-protocol';

export interface RgbWheelWidgetProps {
  widget: RgbSchema;
  disabled?: boolean;
  onEmit?: (payload: {
    id: string;
    channelId: number;
    value: [number, number, number];
    binary?: Uint8Array;
  }) => void;
}

const PRESETS: [string, [number, number, number]][] = [
  ['#ef4444', [239, 68, 68]],
  ['#f59e0b', [245, 158, 11]],
  ['#10b981', [16, 185, 129]],
  ['#22d3ee', [34, 211, 238]],
  ['#6366f1', [99, 102, 241]],
  ['#ec4899', [236, 72, 153]],
  ['#ffffff', [255, 255, 255]],
  ['#000000', [0, 0, 0]],
];

function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [r, g, b];
}

export const RgbWheelWidget: React.FC<RgbWheelWidgetProps> = ({
  widget,
  disabled = false,
  onEmit,
}) => {
  const [rgb, setRgb] = useState<[number, number, number]>(
    widget.defaultColor ?? [34, 211, 238],
  );

  const emitRgb = (next: [number, number, number]) => {
    setRgb(next);
    onEmit?.({
      id: widget.id,
      channelId: widget.channelId,
      value: next,
      binary: encodeRgbFrame(widget.channelId, next[0], next[1], next[2]),
    });
  };

  const hex = rgbToHex(rgb);

  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-2 p-2 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-3">
        <label className="relative flex h-16 w-16 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-zinc-600 shadow-inner">
          <input
            type="color"
            value={hex}
            disabled={disabled}
            onChange={(e) => emitRgb(hexToRgb(e.target.value))}
            className="h-24 w-24 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
        <div className="font-mono text-xs text-zinc-300">
          <div className="font-semibold text-white">{hex.toUpperCase()}</div>
          <div className="text-zinc-400">
            R:{rgb[0]} G:{rgb[1]} B:{rgb[2]}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5">
        {PRESETS.map(([colorHex, vals]) => (
          <button
            key={colorHex}
            type="button"
            disabled={disabled}
            onClick={() => emitRgb(vals)}
            className="h-7 w-7 rounded-full border border-zinc-600 transition-transform active:scale-90"
            style={{ backgroundColor: colorHex }}
            aria-label={`Set color ${colorHex}`}
          />
        ))}
      </div>
    </div>
  );
};
