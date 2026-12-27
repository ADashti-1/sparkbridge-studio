import React from 'react';
import type {
  GaugeWidget as GaugeSchema,
  GraphWidget as GraphSchema,
  LedWidget as LedSchema,
  LogWidget as LogSchema,
} from '@sparkbridge/hardware-protocol';

export const LedIndicatorWidget: React.FC<{
  widget: LedSchema;
  active?: boolean;
}> = ({ widget, active = false }) => {
  const onColor = widget.onColor ?? widget.color ?? '#22c55e';
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-2">
      <div
        className="h-12 w-12 rounded-full border-2 border-zinc-700 transition-all"
        style={{
          backgroundColor: active ? onColor : '#27272a',
          boxShadow: active ? `0 0 24px ${onColor}` : 'inset 0 2px 6px rgba(0,0,0,0.6)',
        }}
      />
      <span className="font-mono text-xs text-zinc-400">
        {active ? 'ON' : 'OFF'}
      </span>
    </div>
  );
};

export const GaugeWidget: React.FC<{
  widget: GaugeSchema;
  value?: number;
}> = ({ widget, value }) => {
  const min = widget.min ?? 0;
  const max = widget.max ?? 100;
  const current = value ?? (min + max) / 2;
  const pct = Math.max(0, Math.min(1, (current - min) / Math.max(1, max - min)));
  const angle = -135 + pct * 270;
  const accent = widget.color ?? '#38bdf8';

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2">
      <svg viewBox="0 0 120 80" className="h-24 w-36">
        <path
          d="M 20 70 A 45 45 0 1 1 100 70"
          fill="none"
          stroke="#27272a"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 20 70 A 45 45 0 1 1 100 70"
          fill="none"
          stroke={accent}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${pct * 198} 220`}
        />
        <g transform={`translate(60,55) rotate(${angle})`}>
          <line x1="0" y1="0" x2="0" y2="-32" stroke="#f4f4f5" strokeWidth="2.5" strokeLinecap="round" />
        </g>
        <circle cx="60" cy="55" r="4" fill="#f4f4f5" />
      </svg>
      <div className="font-mono text-sm font-semibold text-zinc-100">
        {current.toFixed(1)}
        {widget.unit ? ` ${widget.unit}` : ''}
      </div>
    </div>
  );
};

export const LiveGraphWidget: React.FC<{
  widget: GraphSchema;
  samples?: number[];
}> = ({ widget, samples = [12, 18, 15, 28, 32, 24, 41, 36, 48, 44, 52, 47] }) => {
  const min = widget.min ?? Math.min(0, ...samples);
  const max = widget.max ?? Math.max(100, ...samples);
  const accent = widget.color ?? '#22d3ee';
  const span = Math.max(1, max - min);
  const points = samples
    .map((v, i) => {
      const x = (i / Math.max(1, samples.length - 1)) * 200;
      const y = 70 - ((v - min) / span) * 60;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex h-full w-full flex-col justify-between p-2">
      <svg viewBox="0 0 200 80" className="h-full w-full">
        <line x1="0" y1="70" x2="200" y2="70" stroke="#27272a" strokeWidth="1" />
        <line x1="0" y1="40" x2="200" y2="40" stroke="#18181b" strokeWidth="1" strokeDasharray="3 3" />
        <line x1="0" y1="10" x2="200" y2="10" stroke="#18181b" strokeWidth="1" strokeDasharray="3 3" />
        <polyline
          fill="none"
          stroke={accent}
          strokeWidth="2.5"
          strokeLinejoin="round"
          points={points}
        />
      </svg>
      <div className="flex justify-between font-mono text-[10px] text-zinc-400">
        <span>min {min}{widget.unit ?? ''}</span>
        <span className="text-zinc-200">
          latest {(samples[samples.length - 1] ?? 0).toFixed(1)}{widget.unit ?? ''}
        </span>
        <span>max {max}{widget.unit ?? ''}</span>
      </div>
    </div>
  );
};

export const TextLogWidget: React.FC<{
  widget: LogSchema;
  lines?: string[];
}> = ({ widget, lines = [] }) => {
  const display = lines.slice(-(widget.maxLines ?? 30));
  return (
    <div className="h-full w-full overflow-y-auto rounded bg-zinc-950/90 p-2 font-mono text-[11px] leading-relaxed text-emerald-300/90">
      {display.length === 0 ? (
        <div className="text-zinc-500">Waiting for telemetry...</div>
      ) : (
        display.map((line, idx) => (
          <div key={`${idx}-${line.slice(0, 8)}`} className="whitespace-pre-wrap break-all">
            {line}
          </div>
        ))
      )}
    </div>
  );
};
