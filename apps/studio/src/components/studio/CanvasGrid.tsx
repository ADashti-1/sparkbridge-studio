import React, { useRef } from 'react';
import { GripVertical, Trash2 } from 'lucide-react';
import type { WidgetSchema } from '@sparkbridge/hardware-protocol';
import { JoystickWidget } from './widgets/JoystickWidget';
import { DPadWidget } from './widgets/DPadWidget';
import { ButtonToggleWidget } from './widgets/ButtonToggleWidget';
import { SliderWidget } from './widgets/SliderWidget';
import { RgbWheelWidget } from './widgets/RgbWheelWidget';
import { TiltSensorWidget } from './widgets/TiltSensorWidget';
import {
  GaugeWidget,
  LedIndicatorWidget,
  LiveGraphWidget,
  TextLogWidget,
} from './widgets/DisplayWidgets';
import { LedMatrix12x8Widget } from './widgets/LedMatrix12x8Widget';
import { HardwareGameCanvas } from './widgets/HardwareGameCanvas';

export interface CanvasGridProps {
  widgets: WidgetSchema[];
  editMode: boolean;
  onRemove: (id: string) => void;
  onUpdateLayout: (id: string, layout: { x: number; y: number; w: number; h: number }) => void;
  onEmitPacket: (packet: Record<string, unknown>, binary?: Uint8Array) => void;
  telemetryLog: string[];
}

export const CanvasGrid: React.FC<CanvasGridProps> = ({
  widgets,
  editMode,
  onRemove,
  onUpdateLayout,
  onEmitPacket,
  telemetryLog,
}) => {
  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    orig: { x: number; y: number; w: number; h: number };
  } | null>(null);

  const CELL = 76;

  const startDrag = (
    e: React.PointerEvent,
    w: WidgetSchema,
    mode: 'move' | 'resize',
  ) => {
    if (!editMode) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      id: w.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...w.layout },
    };
  };

  const moveDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = Math.round((e.clientX - d.startX) / CELL);
    const dy = Math.round((e.clientY - d.startY) / CELL);
    if (d.mode === 'move') {
      onUpdateLayout(d.id, {
        ...d.orig,
        x: Math.max(0, Math.min(11, d.orig.x + dx)),
        y: Math.max(0, d.orig.y + dy),
      });
    } else {
      onUpdateLayout(d.id, {
        ...d.orig,
        w: Math.max(2, Math.min(12, d.orig.w + dx)),
        h: Math.max(2, Math.min(8, d.orig.h + dy)),
      });
    }
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const renderWidget = (w: WidgetSchema) => {
    switch (w.type) {
      case 'joystick':
        return (
          <JoystickWidget
            widget={w}
            disabled={editMode}
            onEmit={(p) =>
              onEmitPacket({ t: 'ctrl', id: p.id, v: p.value }, p.binary)
            }
          />
        );
      case 'dpad':
        return (
          <DPadWidget
            widget={w}
            disabled={editMode}
            onEmit={(p) => onEmitPacket({ t: 'ctrl', id: p.id, v: p.value })}
          />
        );
      case 'button':
      case 'toggle':
        return (
          <ButtonToggleWidget
            widget={w}
            disabled={editMode}
            onEmit={(p) =>
              onEmitPacket({ t: 'ctrl', id: p.id, v: p.value }, p.binary)
            }
          />
        );
      case 'slider':
        return (
          <SliderWidget
            widget={w}
            disabled={editMode}
            onEmit={(p) => onEmitPacket({ t: 'ctrl', id: p.id, v: p.value })}
          />
        );
      case 'rgb':
        return (
          <RgbWheelWidget
            widget={w}
            disabled={editMode}
            onEmit={(p) =>
              onEmitPacket({ t: 'ctrl', id: p.id, v: p.value }, p.binary)
            }
          />
        );
      case 'tilt':
        return (
          <TiltSensorWidget
            widget={w}
            disabled={editMode}
            onEmit={(p) => onEmitPacket({ t: 'ctrl', id: p.id, v: p.value })}
          />
        );
      case 'led':
        return <LedIndicatorWidget widget={w} active />;
      case 'gauge':
        return <GaugeWidget widget={w} />;
      case 'graph':
        return <LiveGraphWidget widget={w} />;
      case 'log':
        return <TextLogWidget widget={w} lines={telemetryLog} />;
      case 'led-matrix-12x8':
        return (
          <LedMatrix12x8Widget
            widget={w}
            disabled={editMode}
            onEmitFrame={(p) =>
              onEmitPacket({ t: 'mtx', id: p.id, frame: p.hex }, p.binary)
            }
          />
        );
      case 'game-canvas':
        return (
          <HardwareGameCanvas
            widget={w}
            onEmitGameEvent={(p) =>
              onEmitPacket({
                t: 'game',
                id: p.id,
                game: p.game,
                state: p.state,
              })
            }
          />
        );
      default:
        return null;
    }
  };

  if (widgets.length === 0) {
    return (
      <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-2 p-6 text-center text-zinc-500">
        <p className="text-sm font-medium text-zinc-300">
          Your wireless canvas is empty
        </p>
        <p className="text-xs">
          Tap a widget in the palette above or load a preset to start building.
        </p>
      </div>
    );
  }

  return (
    <div
      className="relative grid h-full w-full auto-rows-[minmax(82px,auto)] grid-cols-12 gap-3 overflow-y-auto p-3"
      style={{
        backgroundImage: editMode
          ? 'radial-gradient(rgba(82,82,91,0.45) 1px, transparent 1px)'
          : undefined,
        backgroundSize: editMode ? '24px 24px' : undefined,
      }}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {widgets.map((w) => (
        <div
          key={w.id}
          style={{
            gridColumn: `span ${Math.max(2, Math.min(12, w.layout.w))} / span ${Math.max(2, Math.min(12, w.layout.w))}`,
            gridRow: `span ${Math.max(2, Math.min(8, w.layout.h))} / span ${Math.max(2, Math.min(8, w.layout.h))}`,
          }}
          className={`relative flex flex-col overflow-hidden rounded-2xl border bg-zinc-900/90 shadow-lg transition-shadow ${
            editMode
              ? 'border-cyan-500/40 ring-1 ring-cyan-500/20'
              : 'border-zinc-800'
          }`}
        >
          <div
            onPointerDown={(e) => startDrag(e, w, 'move')}
            className={`flex items-center justify-between border-b border-zinc-800/80 px-2.5 py-1.5 text-xs ${
              editMode ? 'cursor-grab bg-zinc-800/70' : 'bg-zinc-900/80'
            }`}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              {editMode && <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-400" />}
              <span className="truncate font-medium text-zinc-200">{w.label}</span>
              <span className="font-mono text-[10px] text-zinc-500">ch{w.channelId}</span>
            </div>
            {editMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(w.id);
                }}
                aria-label={`Remove ${w.label}`}
                className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-red-500/20 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-hidden">{renderWidget(w)}</div>

          {editMode && (
            <div
              onPointerDown={(e) => startDrag(e, w, 'resize')}
              className="absolute bottom-1 right-1 h-4 w-4 cursor-se-resize rounded-sm border-b-2 border-r-2 border-cyan-400/70"
              title="Drag to resize"
            />
          )}
        </div>
      ))}
    </div>
  );
};
