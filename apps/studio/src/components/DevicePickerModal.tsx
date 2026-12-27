import React from 'react';
import { X, Usb, Wifi, Bluetooth, Radio } from 'lucide-react';
import type { DiscoveredDevice, TransportType } from '@sparkbridge/hardware-protocol';
import { useTransportStore } from '../store/useTransportStore';

interface DevicePickerModalProps {
  open: boolean;
  onClose: () => void;
}

const TRANSPORT_OPTIONS: Array<{ type: TransportType; label: string; desc: string }> = [
  { type: 'usb', label: 'USB Serial', desc: 'WebSerial / Android USB OTG' },
  { type: 'wifi-ota', label: 'Wi-Fi OTA', desc: 'LAN mDNS WebSocket & /update' },
  { type: 'ble', label: 'BLE', desc: 'Nordic UART Service' },
  { type: 'classic-bt', label: 'Classic BT', desc: 'Available in Android App (SPP)' },
  { type: 'wifi-direct', label: 'Wi-Fi Direct', desc: 'Direct SoftAP / P2P mode' },
];

export const DevicePickerModal: React.FC<DevicePickerModalProps> = ({ open, onClose }) => {
  const {
    activeTransport,
    discoveredDevices,
    setActiveTransport,
    setActiveDevice,
    setConnectionState,
    updateStats,
    appendSerial,
  } = useTransportStore();

  if (!open) return null;

  const handleSelectDevice = (device: DiscoveredDevice) => {
    setActiveDevice(device);
    setConnectionState('connected');
    updateStats({
      connectedAt: Date.now(),
      latencyMs: device.transport === 'usb' ? 4 : device.transport === 'wifi-ota' ? 14 : 22,
      rssiDbm: device.rssiDbm,
    });
    appendSerial(`Connected to ${device.name} via ${device.transport.toUpperCase()}`, 'sys');
    onClose();
  };

  const renderIcon = (t: TransportType) => {
    if (t === 'usb') return <Usb className="w-4 h-4 text-sky-400" />;
    if (t === 'wifi-ota' || t === 'wifi-direct') return <Wifi className="w-4 h-4 text-emerald-400" />;
    if (t === 'ble' || t === 'classic-bt') return <Bluetooth className="w-4 h-4 text-indigo-400" />;
    return <Radio className="w-4 h-4 text-zinc-400" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-zinc-900 border border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
          <h2 className="text-base font-semibold text-zinc-100">Devices & Transports</h2>
          <button
            type="button"
            onClick={onClose}
            className="touch-btn flex items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
          <div>
            <div className="text-xs font-medium text-zinc-400 uppercase tracking-wide mb-2">
              Transport
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TRANSPORT_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => setActiveTransport(opt.type)}
                  className={`touch-btn flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                    activeTransport === opt.type
                      ? 'bg-sky-500/15 border-sky-500/60 text-zinc-100'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  {renderIcon(opt.type)}
                  <div>
                    <div className="text-sm font-medium">{opt.label}</div>
                    <div className="text-[11px] text-zinc-400">{opt.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-zinc-400 uppercase tracking-wide mb-2">
              Discovered Devices
            </div>
            <div className="space-y-2">
              {discoveredDevices.map((dev) => (
                <button
                  key={dev.id}
                  type="button"
                  onClick={() => handleSelectDevice(dev)}
                  className="touch-btn w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-sky-500/50 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {renderIcon(dev.transport)}
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-zinc-100 truncate">{dev.name}</div>
                      <div className="text-xs text-zinc-400">{dev.boardFqbn ?? dev.transport}</div>
                    </div>
                  </div>
                  {dev.rssiDbm !== undefined && (
                    <span className="text-xs font-mono text-zinc-400 shrink-0">{dev.rssiDbm} dBm</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
