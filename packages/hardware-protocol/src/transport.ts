export type TransportType = 'usb' | 'wifi-ota' | 'ble' | 'classic-bt' | 'wifi-direct';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface TransportStats {
  rssiDbm?: number;
  latencyMs: number;
  txBytes: number;
  rxBytes: number;
  connectedAt: number | null;
}

export interface DiscoveredDevice {
  id: string;
  name: string;
  transport: TransportType;
  boardFqbn?: string;
  address?: string;
  port?: number;
  rssiDbm?: number;
  metadata?: Record<string, string | number | boolean>;
}

export type Unsubscribe = () => void;

export interface ITransport {
  readonly id: string;
  readonly type: TransportType;
  connect(device?: DiscoveredDevice): Promise<void>;
  disconnect(): Promise<void>;
  send(data: string): Promise<void>;
  sendBinary(frame: Uint8Array): Promise<void>;
  onData(handler: (chunk: string | Uint8Array) => void): Unsubscribe;
  onStatus(handler: (state: ConnectionState, error?: Error) => void): Unsubscribe;
  getStats(): TransportStats;
}
