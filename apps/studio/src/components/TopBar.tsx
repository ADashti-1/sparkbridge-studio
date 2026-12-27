import React from 'react';
import {
  SUPPORTED_BOARDS,
  isOtaCapable,
  type TransportType,
} from '@sparkbridge/hardware-protocol';
import {
  Cpu,
  Play,
  Upload,
  Wifi,
  Usb,
  Bluetooth,
  Radio,
  RefreshCw,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useIdeStore } from '../store/useIdeStore';
import { useTransportStore } from '../store/useTransportStore';

interface TopBarProps {
  onOpenDevices: () => void;
  onOpenOtaWizard: () => void;
  onFlash: () => void;
}

const TRANSPORT_LABELS: Record<TransportType, string> = {
  usb: 'USB',
  'wifi-ota': 'Wi-Fi OTA',
  ble: 'BLE',
  'classic-bt': 'Classic BT',
  'wifi-direct': 'Wi-Fi Direct',
};

function TransportIcon({ type }: { type: TransportType }) {
  switch (type) {
    case 'usb':
      return <Usb className="w-3.5 h-3.5" />;
    case 'wifi-ota':
    case 'wifi-direct':
      return <Wifi className="w-3.5 h-3.5" />;
    case 'ble':
    case 'classic-bt':
      return <Bluetooth className="w-3.5 h-3.5" />;
    default:
      return <Radio className="w-3.5 h-3.5" />;
  }
}

export const TopBar: React.FC<TopBarProps> = ({
  onOpenDevices,
  onOpenOtaWizard,
  onFlash,
}) => {
  const {
    boardFqbn,
    keepOtaEnabled,
    isCompiling,
    isFlashing,
    statusMessage,
    setBoardFqbn,
    setKeepOtaEnabled,
    compile,
  } = useIdeStore();

  const {
    activeTransport,
    connectionState,
    activeDevice,
    stats,
    reconnect,
  } = useTransportStore();

  const otaSupported = isOtaCapable(boardFqbn);

  const statusColor =
    connectionState === 'connected'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : connectionState === 'connecting' || connectionState === 'reconnecting'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
      : 'bg-zinc-800 text-zinc-300 border-zinc-700';

  return (
    <header className="flex flex-wrap items-center gap-2 bg-zinc-900 border-b border-zinc-800 px-3 py-2 shrink-0">
      {/* Brand */}
      <div className="flex items-center gap-2 mr-1">
        <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="leading-tight hidden sm:block">
          <div className="text-sm font-semibold text-zinc-100">SparkBridge</div>
          <div className="text-[10px] text-zinc-400 truncate max-w-[160px]">{statusMessage}</div>
        </div>
      </div>

      {/* Board selector */}
      <div className="flex items-center gap-1.5 bg-zinc-950 border border-zinc-800 rounded-lg px-2 min-h-[44px]">
        <Cpu className="w-4 h-4 text-sky-400 shrink-0" />
        <select
          aria-label="Board selector"
          value={boardFqbn}
          onChange={(e) => setBoardFqbn(e.target.value)}
          className="bg-transparent text-zinc-100 text-sm focus:outline-none max-w-[180px] py-2"
        >
          {SUPPORTED_BOARDS.map((b) => (
            <option key={b.fqbn} value={b.fqbn} className="bg-zinc-900 text-zinc-100">
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {/* Device / Transport pill */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onOpenDevices}
          className={`touch-btn flex items-center gap-1.5 px-3 rounded-lg border text-xs font-medium transition-colors ${statusColor}`}
        >
          <TransportIcon type={activeTransport} />
          <span>{TRANSPORT_LABELS[activeTransport]}</span>
          {stats.rssiDbm !== undefined && (
            <span className="text-[11px] opacity-80">{stats.rssiDbm}dBm</span>
          )}
          {connectionState === 'connected' && stats.latencyMs > 0 && (
            <span className="text-[11px] opacity-80">{stats.latencyMs}ms</span>
          )}
        </button>
        {activeDevice && connectionState !== 'connected' && (
          <button
            type="button"
            title="Reconnect"
            onClick={reconnect}
            className="touch-btn flex items-center justify-center rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5"
          >
            <RefreshCw className={`w-4 h-4 ${connectionState === 'reconnecting' ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* Keep Wireless OTA Enabled toggle */}
      {otaSupported && (
        <label className="touch-btn flex items-center gap-2 px-2.5 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer text-xs text-zinc-200 select-none">
          <input
            type="checkbox"
            checked={keepOtaEnabled}
            onChange={(e) => setKeepOtaEnabled(e.target.checked)}
            className="accent-sky-500 w-4 h-4"
          />
          <span className="whitespace-nowrap">Keep Wireless OTA</span>
        </label>
      )}

      <div className="flex-1 min-w-[4px]" />

      {/* Action buttons */}
      <button
        type="button"
        onClick={onOpenOtaWizard}
        className="touch-btn flex items-center gap-1.5 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 text-xs font-medium"
      >
        <Wifi className="w-4 h-4 text-sky-400" />
        <span className="hidden md:inline">Setup Wireless Mode</span>
        <span className="md:hidden">OTA</span>
      </button>

      <button
        type="button"
        disabled={isCompiling}
        onClick={() => void compile()}
        className="touch-btn flex items-center gap-1.5 px-3.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-semibold"
      >
        {isCompiling ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
        <span>Compile</span>
      </button>

      <button
        type="button"
        disabled={isFlashing || isCompiling}
        onClick={onFlash}
        className="touch-btn flex items-center gap-1.5 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold"
      >
        {isFlashing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
        <span>Flash</span>
      </button>
    </header>
  );
};
