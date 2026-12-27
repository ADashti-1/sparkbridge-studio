import React from 'react';
import {
  Activity,
  Compass,
  Gauge,
  Gamepad2,
  Grid3x3,
  Lightbulb,
  Palette,
  Power,
  ScrollText,
  SlidersHorizontal,
  SquareDot,
  ToggleRight,
} from 'lucide-react';
import type { WidgetType } from '@sparkbridge/hardware-protocol';

interface PaletteItem {
  type: WidgetType;
  label: string;
  icon: React.FC<{ className?: string }>;
  group: 'Control' | 'Display';
}

const PALETTE_ITEMS: PaletteItem[] = [
  { type: 'joystick', label: 'Joystick', icon: Gamepad2, group: 'Control' },
  { type: 'dpad', label: 'D-Pad', icon: Compass, group: 'Control' },
  { type: 'button', label: 'Button', icon: SquareDot, group: 'Control' },
  { type: 'toggle', label: 'Toggle', icon: ToggleRight, group: 'Control' },
  { type: 'slider', label: 'Slider', icon: SlidersHorizontal, group: 'Control' },
  { type: 'rgb', label: 'RGB Wheel', icon: Palette, group: 'Control' },
  { type: 'tilt', label: 'Tilt IMU', icon: Power, group: 'Control' },
  { type: 'led', label: 'LED', icon: Lightbulb, group: 'Display' },
  { type: 'gauge', label: 'Gauge', icon: Gauge, group: 'Display' },
  { type: 'graph', label: 'Graph', icon: Activity, group: 'Display' },
  { type: 'log', label: 'Text Log', icon: ScrollText, group: 'Display' },
  { type: 'led-matrix-12x8', label: '12×8 Matrix', icon: Grid3x3, group: 'Display' },
  { type: 'game-canvas', label: 'Arcade Game', icon: Gamepad2, group: 'Display' },
];

export interface WidgetPaletteProps {
  onAdd: (type: WidgetType) => void;
}

export const WidgetPalette: React.FC<WidgetPaletteProps> = ({ onAdd }) => {
  return (
    <div className="flex w-full items-center gap-1.5 overflow-x-auto border-b border-zinc-800 bg-zinc-900/90 px-3 py-2">
      {PALETTE_ITEMS.map(({ type, label, icon: Icon }) => (
        <button
          key={type}
          type="button"
          onClick={() => onAdd(type)}
          className="flex min-h-[44px] shrink-0 touch-manipulation items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/80 px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-cyan-500/60 hover:bg-zinc-700 active:scale-95"
        >
          <Icon className="h-4 w-4 text-cyan-400" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
};
