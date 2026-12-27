import { create } from 'zustand';
import type {
  ConnectionState,
  DiscoveredDevice,
  TransportStats,
  TransportType,
} from '@sparkbridge/hardware-protocol';

export interface SerialLine {
  id: number;
  ts: number;
  dir: 'rx' | 'tx' | 'sys';
  text: string;
}

interface TransportState {
  activeTransport: TransportType;
  connectionState: ConnectionState;
  activeDevice: DiscoveredDevice | null;
  discoveredDevices: DiscoveredDevice[];
  stats: TransportStats;
  serialLines: SerialLine[];
  lastError: string | null;
  setActiveTransport: (type: TransportType) => void;
  setConnectionState: (state: ConnectionState, error?: string | null) => void;
  setActiveDevice: (device: DiscoveredDevice | null) => void;
  setDiscoveredDevices: (devices: DiscoveredDevice[]) => void;
  updateStats: (stats: Partial<TransportStats>) => void;
  appendSerial: (text: string, dir?: 'rx' | 'tx' | 'sys') => void;
  clearSerial: () => void;
  reconnect: () => void;
}

let nextSerialId = 1;

export const useTransportStore = create<TransportState>((set, get) => ({
  activeTransport: 'usb',
  connectionState: 'disconnected',
  activeDevice: null,
  discoveredDevices: [
    {
      id: 'demo-unor4-wifi',
      name: 'UNO R4 WiFi (sparkbridge-r4.local)',
      transport: 'wifi-ota',
      boardFqbn: 'arduino:renesas_uno:unor4wifi',
      address: 'sparkbridge-r4.local',
      port: 81,
      rssiDbm: -54,
    },
    {
      id: 'demo-esp32-ble',
      name: 'SparkBridge ESP32 (BLE)',
      transport: 'ble',
      boardFqbn: 'esp32:esp32:esp32',
      rssiDbm: -61,
    },
  ],
  stats: {
    latencyMs: 0,
    txBytes: 0,
    rxBytes: 0,
    connectedAt: null,
  },
  serialLines: [
    {
      id: nextSerialId++,
      ts: Date.now(),
      dir: 'sys',
      text: 'SparkBridge Studio terminal ready. Connect a device or stream telemetry.',
    },
  ],
  lastError: null,

  setActiveTransport: (activeTransport) => set({ activeTransport }),

  setConnectionState: (connectionState, error = null) =>
    set({ connectionState, lastError: error }),

  setActiveDevice: (activeDevice) =>
    set({
      activeDevice,
      activeTransport: activeDevice?.transport ?? get().activeTransport,
    }),

  setDiscoveredDevices: (discoveredDevices) => set({ discoveredDevices }),

  updateStats: (partial) =>
    set((s) => ({ stats: { ...s.stats, ...partial } })),

  appendSerial: (text, dir = 'rx') =>
    set((s) => {
      const next = [...s.serialLines, { id: nextSerialId++, ts: Date.now(), dir, text }];
      return {
        serialLines: next.length > 500 ? next.slice(next.length - 500) : next,
      };
    }),

  clearSerial: () => set({ serialLines: [] }),

  reconnect: () => {
    const dev = get().activeDevice;
    if (!dev) return;
    set({ connectionState: 'reconnecting', lastError: null });
    get().appendSerial(`Reconnecting to ${dev.name}...`, 'sys');
    setTimeout(() => {
      set({
        connectionState: 'connected',
        stats: {
          ...get().stats,
          connectedAt: Date.now(),
          latencyMs: dev.transport === 'usb' ? 4 : dev.transport === 'wifi-ota' ? 14 : 22,
          rssiDbm: dev.rssiDbm ?? (dev.transport === 'usb' ? undefined : -58),
        },
      });
      get().appendSerial(`Connected via ${dev.transport.toUpperCase()}`, 'sys');
    }, 450);
  },
}));
