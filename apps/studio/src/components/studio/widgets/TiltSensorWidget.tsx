import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import type { TiltWidget as TiltSchema } from '@sparkbridge/hardware-protocol';

export interface TiltSensorWidgetProps {
  widget: TiltSchema;
  disabled?: boolean;
  onEmit?: (payload: {
    id: string;
    channelId: number;
    value: [number, number];
  }) => void;
}

export const TiltSensorWidget: React.FC<TiltSensorWidgetProps> = ({
  widget,
  disabled = false,
  onEmit,
}) => {
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorSupported, setSensorSupported] = useState(
    typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
  );
  const [tilt, setTilt] = useState<[number, number]>([0, 0]);
  const sensitivity = widget.sensitivity ?? 1;

  useEffect(() => {
    if (!sensorActive || disabled) return;
    const handler = (e: DeviceOrientationEvent) => {
      const gx = Math.max(-1, Math.min(1, ((e.gamma ?? 0) / 45) * sensitivity));
      const gy = Math.max(-1, Math.min(1, ((e.beta ?? 0) / 45) * sensitivity));
      const x = Number(gx.toFixed(2));
      const y = Number(gy.toFixed(2));
      setTilt([x, y]);
      onEmit?.({ id: widget.id, channelId: widget.channelId, value: [x, y] });
    };
    window.addEventListener('deviceorientation', handler);
    return () => window.removeEventListener('deviceorientation', handler);
  }, [sensorActive, disabled, sensitivity, onEmit, widget.id, widget.channelId]);

  const toggleSensor = async () => {
    if (sensorActive) {
      setSensorActive(false);
      return;
    }
    const devOri = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOri?.requestPermission === 'function') {
      try {
        const res = await devOri.requestPermission();
        if (res === 'granted') {
          setSensorActive(true);
        } else {
          setSensorSupported(false);
        }
      } catch {
        setSensorSupported(false);
      }
    } else if ('DeviceOrientationEvent' in window) {
      setSensorActive(true);
    } else {
      setSensorSupported(false);
    }
  };

  const updateFallback = (axis: 0 | 1, val: number) => {
    const next: [number, number] = axis === 0 ? [val, tilt[1]] : [tilt[0], val];
    setTilt(next);
    onEmit?.({ id: widget.id, channelId: widget.channelId, value: next });
  };

  return (
    <div
      className="flex h-full w-full flex-col justify-center gap-2 p-2.5 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs text-zinc-300">
          <Smartphone className="h-4 w-4 text-cyan-400" />
          <span>{sensorActive ? 'IMU Live' : 'Fallback Sim'}</span>
        </div>
        <button
          type="button"
          disabled={disabled || !sensorSupported}
          onClick={toggleSensor}
          className={`min-h-[32px] rounded-lg px-2.5 text-xs font-medium ${
            sensorActive
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
              : 'bg-zinc-800 text-zinc-200 border border-zinc-700 hover:bg-zinc-700'
          }`}
        >
          {sensorActive ? 'Stop IMU' : sensorSupported ? 'Enable IMU' : 'No Sensor'}
        </button>
      </div>

      <div className="space-y-1.5 font-mono text-[11px] text-zinc-400">
        <label className="flex items-center gap-2">
          <span className="w-8">Roll</span>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.05}
            value={tilt[0]}
            disabled={disabled || sensorActive}
            onChange={(e) => updateFallback(0, Number(e.target.value))}
            className="flex-1 accent-cyan-400"
          />
          <span className="w-10 text-right text-zinc-200">{tilt[0].toFixed(2)}</span>
        </label>
        <label className="flex items-center gap-2">
          <span className="w-8">Pitch</span>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.05}
            value={tilt[1]}
            disabled={disabled || sensorActive}
            onChange={(e) => updateFallback(1, Number(e.target.value))}
            className="flex-1 accent-cyan-400"
          />
          <span className="w-10 text-right text-zinc-200">{tilt[1].toFixed(2)}</span>
        </label>
      </div>
    </div>
  );
};
