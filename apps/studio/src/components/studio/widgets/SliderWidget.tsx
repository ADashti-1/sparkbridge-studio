import React, { useState } from 'react';
import type { SliderWidget as SliderSchema } from '@sparkbridge/hardware-protocol';

export interface SliderWidgetProps {
  widget: SliderSchema;
  disabled?: boolean;
  onEmit?: (payload: { id: string; channelId: number; value: number }) => void;
}

export const SliderWidget: React.FC<SliderWidgetProps> = ({
  widget,
  disabled = false,
  onEmit,
}) => {
  const [value, setValue] = useState<number>(
    widget.defaultValue ?? Math.round((widget.min + widget.max) / 2),
  );
  const accent = widget.color ?? '#a855f7';

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    setValue(next);
    onEmit?.({ id: widget.id, channelId: widget.channelId, value: next });
  };

  return (
    <div
      className="flex h-full w-full flex-col justify-center gap-3 px-3 py-2 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between font-mono text-xs">
        <span className="text-zinc-400">
          {widget.min} – {widget.max}
          {widget.unit ? ` ${widget.unit}` : ''}
        </span>
        <span className="rounded bg-zinc-800 px-2 py-0.5 font-semibold text-zinc-100">
          {value}
          {widget.unit ?? ''}
        </span>
      </div>
      <input
        type="range"
        min={widget.min}
        max={widget.max}
        step={widget.step ?? 1}
        value={value}
        disabled={disabled}
        onChange={handleChange}
        className="h-3 w-full cursor-pointer appearance-none rounded-lg bg-zinc-800"
        style={{ accentColor: accent }}
      />
    </div>
  );
};
