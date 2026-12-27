import React, { useCallback, useEffect, useState } from 'react';
import {
  Code2,
  Maximize2,
  Minimize2,
  PencilRuler,
  Play,
  Trash2,
} from 'lucide-react';
import type { WidgetSchema, WidgetType } from '@sparkbridge/hardware-protocol';
import { useStudioStore } from '../../store/useStudioStore';
import { useTransportStore } from '../../store/useTransportStore';
import { WidgetPalette } from './WidgetPalette';
import { CanvasGrid } from './CanvasGrid';
import { CodeSyncDrawer } from './CodeSyncDrawer';

type StudioMode = 'design' | 'play' | 'code';

const PRESETS: Record<string, { label: string; widgets: WidgetSchema[] }> = {
  'unor4-matrix-game': {
    label: 'UNO R4 Matrix Game',
    widgets: [
      {
        id: 'matrix1',
        type: 'led-matrix-12x8',
        label: 'UNO R4 12×8 Matrix',
        channelId: 10,
        width: 12,
        height: 8,
        interactive: true,
        mirrorHardware: true,
        layout: { x: 0, y: 0, w: 6, h: 4 },
      },
      {
        id: 'pong1',
        type: 'game-canvas',
        label: 'Hardware Pong',
        channelId: 20,
        game: 'pong',
        layout: { x: 6, y: 0, w: 6, h: 4 },
      },
      {
        id: 'joy1',
        type: 'joystick',
        label: 'Paddle Joystick',
        channelId: 1,
        rateHz: 60,
        autoCenter: true,
        layout: { x: 0, y: 4, w: 4, h: 3 },
      },
      {
        id: 'btn_reset',
        type: 'button',
        label: 'Fire / Reset',
        channelId: 2,
        momentary: true,
        layout: { x: 4, y: 4, w: 4, h: 2 },
      },
      {
        id: 'log1',
        type: 'log',
        label: 'Packet Log',
        channelId: 99,
        maxLines: 20,
        layout: { x: 8, y: 4, w: 4, h: 3 },
      },
    ],
  },
  'ble-gamepad': {
    label: 'BLE Gamepad',
    widgets: [
      {
        id: 'dpad1',
        type: 'dpad',
        label: 'D-Pad',
        channelId: 1,
        layout: { x: 0, y: 0, w: 4, h: 3 },
      },
      {
        id: 'joy_r',
        type: 'joystick',
        label: 'Right Stick',
        channelId: 2,
        rateHz: 60,
        layout: { x: 4, y: 0, w: 4, h: 3 },
      },
      {
        id: 'btn_a',
        type: 'button',
        label: 'Button A',
        channelId: 3,
        color: '#10b981',
        layout: { x: 8, y: 0, w: 2, h: 2 },
      },
      {
        id: 'btn_b',
        type: 'button',
        label: 'Button B',
        channelId: 4,
        color: '#ef4444',
        layout: { x: 10, y: 0, w: 2, h: 2 },
      },
    ],
  },
  'rc-car': {
    label: 'RC Car',
    widgets: [
      {
        id: 'drive_joy',
        type: 'joystick',
        label: 'Drive & Steer',
        channelId: 1,
        rateHz: 60,
        autoCenter: true,
        layout: { x: 0, y: 0, w: 5, h: 4 },
      },
      {
        id: 'tilt1',
        type: 'tilt',
        label: 'Tilt Steering',
        channelId: 2,
        sensitivity: 1,
        layout: { x: 5, y: 0, w: 4, h: 3 },
      },
      {
        id: 'headlights',
        type: 'toggle',
        label: 'Headlights',
        channelId: 3,
        defaultValue: false,
        pin: 13,
        layout: { x: 9, y: 0, w: 3, h: 2 },
      },
      {
        id: 'speed_cap',
        type: 'slider',
        label: 'Max Throttle',
        channelId: 4,
        min: 0,
        max: 255,
        defaultValue: 180,
        unit: ' PWM',
        layout: { x: 5, y: 3, w: 7, h: 2 },
      },
    ],
  },
  'sensor-dashboard': {
    label: 'Sensor Dashboard',
    widgets: [
      {
        id: 'temp_gauge',
        type: 'gauge',
        label: 'Temperature',
        channelId: 1,
        min: 0,
        max: 100,
        unit: '°C',
        layout: { x: 0, y: 0, w: 4, h: 3 },
      },
      {
        id: 'imu_graph',
        type: 'graph',
        label: 'Live Telemetry',
        channelId: 2,
        min: 0,
        max: 100,
        unit: 'u',
        layout: { x: 4, y: 0, w: 5, h: 3 },
      },
      {
        id: 'rgb_status',
        type: 'rgb',
        label: 'Status NeoPixel',
        channelId: 3,
        layout: { x: 9, y: 0, w: 3, h: 3 },
      },
      {
        id: 'status_led',
        type: 'led',
        label: 'Link LED',
        channelId: 4,
        onColor: '#22c55e',
        layout: { x: 0, y: 3, w: 3, h: 2 },
      },
      {
        id: 'tel_log',
        type: 'log',
        label: 'Serial Telemetry',
        channelId: 99,
        maxLines: 30,
        layout: { x: 3, y: 3, w: 9, h: 2 },
      },
    ],
  },
};

function createDefaultWidget(type: WidgetType, index: number): WidgetSchema {
  const id = `${type.replace(/-/g, '_')}_${index}`;
  const ch = index;
  const base = { id, channelId: ch, layout: { x: 0, y: 0, w: 4, h: 3 } };
  switch (type) {
    case 'joystick':
      return { ...base, type: 'joystick', label: `Joystick ${index}`, rateHz: 60, autoCenter: true };
    case 'dpad':
      return { ...base, type: 'dpad', label: `D-Pad ${index}` };
    case 'button':
      return { ...base, type: 'button', label: `Button ${index}`, momentary: true, layout: { x: 0, y: 0, w: 3, h: 2 } };
    case 'toggle':
      return { ...base, type: 'toggle', label: `Toggle ${index}`, defaultValue: false, layout: { x: 0, y: 0, w: 3, h: 2 } };
    case 'slider':
      return { ...base, type: 'slider', label: `Slider ${index}`, min: 0, max: 255, defaultValue: 128, layout: { x: 0, y: 0, w: 4, h: 2 } };
    case 'rgb':
      return { ...base, type: 'rgb', label: `RGB ${index}`, defaultColor: [34, 211, 238] };
    case 'tilt':
      return { ...base, type: 'tilt', label: `Tilt IMU ${index}`, sensitivity: 1 };
    case 'led':
      return { ...base, type: 'led', label: `LED ${index}`, onColor: '#22c55e', layout: { x: 0, y: 0, w: 3, h: 2 } };
    case 'gauge':
      return { ...base, type: 'gauge', label: `Gauge ${index}`, min: 0, max: 100, unit: '%' };
    case 'graph':
      return { ...base, type: 'graph', label: `Graph ${index}`, min: 0, max: 100, layout: { x: 0, y: 0, w: 6, h: 3 } };
    case 'log':
      return { ...base, type: 'log', label: `Log ${index}`, maxLines: 25, layout: { x: 0, y: 0, w: 6, h: 2 } };
    case 'led-matrix-12x8':
      return { ...base, type: 'led-matrix-12x8', label: '12×8 Matrix', width: 12, height: 8, interactive: true, layout: { x: 0, y: 0, w: 6, h: 4 } };
    case 'game-canvas':
      return { ...base, type: 'game-canvas', label: 'Arcade Game', game: 'pong', layout: { x: 0, y: 0, w: 6, h: 4 } };
  }
}

export const StudioWorkspace: React.FC = () => {
  const widgets = useStudioStore((s) => s.widgets);
  const addWidget = useStudioStore((s) => s.addWidget);
  const removeWidget = useStudioStore((s) => s.removeWidget);
  const setWidgets = useStudioStore((s) => s.setWidgets);
  const setEditMode = useStudioStore((s) => s.setEditMode);
  const appendSerial = useTransportStore((s) => s.appendSerial);
  const updateStats = useTransportStore((s) => s.updateStats);
  const txBytes = useTransportStore((s) => s.stats.txBytes);

  const [mode, setMode] = useState<StudioMode>('design');
  const [fullscreen, setFullscreen] = useState(false);
  const [telemetryLog, setTelemetryLog] = useState<string[]>([]);

  useEffect(() => {
    setEditMode(mode === 'design');
  }, [mode, setEditMode]);

  useEffect(() => {
    if (widgets.length === 0) {
      setWidgets(PRESETS['unor4-matrix-game']!.widgets);
    }
    // Load initial preset once when canvas is empty
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddWidget = (type: WidgetType) => {
    const next = createDefaultWidget(type, widgets.length + 1);
    addWidget(next);
  };

  const handleUpdateLayout = useCallback(
    (id: string, layout: { x: number; y: number; w: number; h: number }) => {
      setWidgets(
        widgets.map((w) => (w.id === id ? { ...w, layout } : w)),
      );
    },
    [setWidgets, widgets],
  );

  const handleEmitPacket = useCallback(
    (packet: Record<string, unknown>, binary?: Uint8Array) => {
      const json = JSON.stringify(packet);
      appendSerial(json, 'tx');
      const delta = binary ? binary.byteLength : json.length + 1;
      updateStats({ txBytes: txBytes + delta });
      setTelemetryLog((prev) => {
        const next = [...prev, `${new Date().toLocaleTimeString()} → ${json}`];
        return next.length > 40 ? next.slice(next.length - 40) : next;
      });
    },
    [appendSerial, txBytes, updateStats],
  );

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden bg-zinc-950 text-zinc-100 ${
        fullscreen ? 'fixed inset-0 z-50' : ''
      }`}
    >
      {/* Mode & Presets Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900 px-3 py-2">
        <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
          <button
            type="button"
            onClick={() => setMode('design')}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
              mode === 'design'
                ? 'bg-cyan-500/20 text-cyan-200'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <PencilRuler className="h-3.5 w-3.5" /> Design
          </button>
          <button
            type="button"
            onClick={() => setMode('play')}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
              mode === 'play'
                ? 'bg-emerald-500/20 text-emerald-200'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Play className="h-3.5 w-3.5" /> Play
          </button>
          <button
            type="button"
            onClick={() => setMode('code')}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
              mode === 'code'
                ? 'bg-purple-500/20 text-purple-200'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" /> Code
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {Object.entries(PRESETS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() => setWidgets(preset.widgets)}
              className="min-h-[36px] rounded-lg border border-zinc-700/80 bg-zinc-800 px-2.5 text-xs text-zinc-200 hover:border-cyan-500/50 hover:bg-zinc-700"
            >
              {preset.label}
            </button>
          ))}
          {mode === 'design' && widgets.length > 0 && (
            <button
              type="button"
              onClick={() => setWidgets([])}
              className="flex min-h-[36px] items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 text-xs text-red-300 hover:bg-red-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            aria-label={fullscreen ? 'Exit full screen' : 'Full screen play mode'}
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Add-Widget Palette (Design Mode only) */}
      {mode === 'design' && <WidgetPalette onAdd={handleAddWidget} />}

      {/* Main Content */}
      <div className="flex-1 overflow-hidden">
        {mode === 'code' ? (
          <CodeSyncDrawer widgets={widgets} />
        ) : (
          <CanvasGrid
            widgets={widgets}
            editMode={mode === 'design'}
            onRemove={removeWidget}
            onUpdateLayout={handleUpdateLayout}
            onEmitPacket={handleEmitPacket}
            telemetryLog={telemetryLog}
          />
        )}
      </div>
    </div>
  );
};
