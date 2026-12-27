import React, { useState } from 'react';
import {
  encodeDigitalFrame,
  type ButtonWidget as ButtonSchema,
  type ToggleWidget as ToggleSchema,
} from '@sparkbridge/hardware-protocol';

export interface ButtonToggleWidgetProps {
  widget: ButtonSchema | ToggleSchema;
  disabled?: boolean;
  onEmit?: (payload: {
    id: string;
    channelId: number;
    value: boolean;
    binary?: Uint8Array;
  }) => void;
}

export const ButtonToggleWidget: React.FC<ButtonToggleWidgetProps> = ({
  widget,
  disabled = false,
  onEmit,
}) => {
  const isToggle = widget.type === 'toggle';
  const [on, setOn] = useState(
    isToggle ? Boolean(widget.defaultValue) : false,
  );
  const accent = widget.color ?? (isToggle ? '#10b981' : '#f59e0b');

  const emit = (next: boolean) => {
    setOn(next);
    onEmit?.({
      id: widget.id,
      channelId: widget.channelId,
      value: next,
      binary: encodeDigitalFrame(widget.channelId, next),
    });
  };

  if (isToggle) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-2 select-none">
        <button
          type="button"
          disabled={disabled}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => emit(!on)}
          className="relative flex h-12 w-24 touch-manipulation items-center rounded-full border border-zinc-700 p-1 transition-colors"
          style={{ backgroundColor: on ? `${accent}44` : '#18181b' }}
        >
          <span
            className="h-9 w-9 rounded-full shadow transition-transform"
            style={{
              backgroundColor: on ? accent : '#52525b',
              transform: on ? 'translateX(48px)' : 'translateX(0px)',
            }}
          />
        </button>
        <span className="font-mono text-xs text-zinc-300">
          {on ? 'HIGH (1)' : 'LOW (0)'}
          {widget.pin !== undefined ? ` · D${widget.pin}` : ''}
        </span>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center p-2 select-none">
      <button
        type="button"
        disabled={disabled}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (!disabled) emit(true);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          if (!disabled) emit(false);
        }}
        onPointerLeave={() => {
          if (on) emit(false);
        }}
        onPointerCancel={() => {
          if (on) emit(false);
        }}
        className="flex min-h-[52px] w-full max-w-[180px] touch-manipulation items-center justify-center rounded-xl border-2 px-4 py-3 font-semibold text-zinc-100 transition-transform active:scale-95"
        style={{
          borderColor: accent,
          backgroundColor: on ? accent : `${accent}26`,
          color: on ? '#09090b' : '#f4f4f5',
          boxShadow: on ? `0 0 18px ${accent}66` : 'none',
        }}
      >
        {widget.label}
      </button>
    </div>
  );
};
