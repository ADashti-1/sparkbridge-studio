import React, { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import type { DpadWidget as DpadSchema } from '@sparkbridge/hardware-protocol';

export interface DPadWidgetProps {
  widget: DpadSchema;
  disabled?: boolean;
  onEmit?: (payload: { id: string; channelId: number; value: string }) => void;
}

type Direction = 'up' | 'down' | 'left' | 'right' | 'center';

export const DPadWidget: React.FC<DPadWidgetProps> = ({
  widget,
  disabled = false,
  onEmit,
}) => {
  const [active, setActive] = useState<Direction>('center');
  const accent = widget.color ?? '#38bdf8';

  const trigger = (dir: Direction) => {
    if (disabled) return;
    setActive(dir);
    onEmit?.({ id: widget.id, channelId: widget.channelId, value: dir });
  };

  const btnCls = (dir: Direction) =>
    `flex min-h-[44px] min-w-[44px] touch-none items-center justify-center rounded-xl border transition-colors ${
      active === dir
        ? 'border-cyan-400 bg-cyan-500/30 text-white'
        : 'border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:bg-zinc-700/80'
    }`;

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-2 select-none">
      <div className="grid grid-cols-3 gap-1.5">
        <div />
        <button
          type="button"
          className={btnCls('up')}
          aria-label="Up"
          onPointerDown={(e) => {
            e.stopPropagation();
            trigger('up');
          }}
          onPointerUp={() => trigger('center')}
          onPointerLeave={() => active === 'up' && trigger('center')}
        >
          <ArrowUp className="h-5 w-5" />
        </button>
        <div />
        <button
          type="button"
          className={btnCls('left')}
          aria-label="Left"
          onPointerDown={(e) => {
            e.stopPropagation();
            trigger('left');
          }}
          onPointerUp={() => trigger('center')}
          onPointerLeave={() => active === 'left' && trigger('center')}
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950/90 font-mono text-[10px] uppercase text-zinc-400"
          style={{ color: active === 'center' ? undefined : accent }}
        >
          {active}
        </div>
        <button
          type="button"
          className={btnCls('right')}
          aria-label="Right"
          onPointerDown={(e) => {
            e.stopPropagation();
            trigger('right');
          }}
          onPointerUp={() => trigger('center')}
          onPointerLeave={() => active === 'right' && trigger('center')}
        >
          <ArrowRight className="h-5 w-5" />
        </button>
        <div />
        <button
          type="button"
          className={btnCls('down')}
          aria-label="Down"
          onPointerDown={(e) => {
            e.stopPropagation();
            trigger('down');
          }}
          onPointerUp={() => trigger('center')}
          onPointerLeave={() => active === 'down' && trigger('center')}
        >
          <ArrowDown className="h-5 w-5" />
        </button>
        <div />
      </div>
    </div>
  );
};
