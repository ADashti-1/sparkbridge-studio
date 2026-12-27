import type {
  ConnectionState,
  DiscoveredDevice,
  ITransport,
  TransportStats,
  Unsubscribe,
} from '@sparkbridge/hardware-protocol';

/** Nordic UART Service (NUS) UUIDs */
export const NUS_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const NUS_RX_CHAR_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
export const NUS_TX_CHAR_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';

interface WebBluetoothCharacteristicLike {
  value?: DataView | null;
  writeValue?(value: BufferSource): Promise<void>;
  writeValueWithoutResponse?(value: BufferSource): Promise<void>;
  startNotifications(): Promise<WebBluetoothCharacteristicLike>;
  stopNotifications(): Promise<WebBluetoothCharacteristicLike>;
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
}

interface WebBluetoothDeviceLike {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<{
      getPrimaryService(uuid: string): Promise<{
        getCharacteristic(uuid: string): Promise<WebBluetoothCharacteristicLike>;
      }>;
    }>;
    disconnect(): void;
  };
  addEventListener(type: string, listener: () => void): void;
}

interface WebBluetoothApi {
  requestDevice(options: {
    filters?: Array<{ services?: string[]; namePrefix?: string }>;
    optionalServices?: string[];
  }): Promise<WebBluetoothDeviceLike>;
}

interface CapacitorBlePluginLike {
  initialize(): Promise<void>;
  requestDevice(options: { services?: string[] }): Promise<{ deviceId: string; name?: string }>;
  connect(options: { deviceId: string; onDisconnect?: () => void }): Promise<void>;
  disconnect(options: { deviceId: string }): Promise<void>;
  write(options: {
    deviceId: string;
    service: string;
    characteristic: string;
    value: DataView;
  }): Promise<void>;
  startNotifications(
    options: { deviceId: string; service: string; characteristic: string },
    callback: (value: DataView) => void,
  ): Promise<void>;
}

function getWebBluetoothApi(): WebBluetoothApi | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as unknown as { bluetooth?: WebBluetoothApi }).bluetooth;
}

function getCapacitorBlePlugin(): CapacitorBlePluginLike | undefined {
  if (typeof window === 'undefined') return undefined;
  const cap = (window as unknown as { Capacitor?: { Plugins?: { BluetoothLe?: CapacitorBlePluginLike } } }).Capacitor;
  return cap?.Plugins?.BluetoothLe;
}

export class WebBleTransport implements ITransport {
  readonly id = 'web-ble';
  readonly type = 'ble' as const;

  private state: ConnectionState = 'disconnected';
  private webDevice: WebBluetoothDeviceLike | null = null;
  private rxChar: WebBluetoothCharacteristicLike | null = null;
  private txChar: WebBluetoothCharacteristicLike | null = null;
  private capacitorDeviceId: string | null = null;
  private readonly encoder = new TextEncoder();
  private readonly dataHandlers = new Set<(chunk: string | Uint8Array) => void>();
  private readonly statusHandlers = new Set<(state: ConnectionState, error?: Error) => void>();
  private stats: TransportStats = {
    latencyMs: 0,
    txBytes: 0,
    rxBytes: 0,
    connectedAt: null,
  };

  private readonly onNotification = (event: Event): void => {
    const target = event.target as unknown as WebBluetoothCharacteristicLike | null;
    const view = target?.value;
    if (!view) return;
    const chunk = new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
    this.emitData(chunk);
  };

  private readonly onWebDisconnect = (): void => {
    this.stats.connectedAt = null;
    this.setState('disconnected');
  };

  static isAvailable(): boolean {
    return Boolean(getCapacitorBlePlugin() || getWebBluetoothApi());
  }

  isAvailable(): boolean {
    return WebBleTransport.isAvailable();
  }

  async connect(device?: DiscoveredDevice): Promise<void> {
    this.setState('connecting');
    try {
      const capBle = getCapacitorBlePlugin();
      if (capBle) {
        await capBle.initialize();
        const deviceId =
          device?.address ??
          device?.id ??
          (await capBle.requestDevice({ services: [NUS_SERVICE_UUID] })).deviceId;
        this.capacitorDeviceId = deviceId;

        await capBle.connect({
          deviceId,
          onDisconnect: () => {
            this.stats.connectedAt = null;
            this.setState('disconnected');
          },
        });
        await capBle.startNotifications(
          {
            deviceId,
            service: NUS_SERVICE_UUID,
            characteristic: NUS_TX_CHAR_UUID,
          },
          (view) => {
            const chunk = new Uint8Array(
              view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength),
            );
            this.emitData(chunk);
          },
        );
      } else {
        const ble = getWebBluetoothApi();
        if (!ble) {
          throw new Error('Web Bluetooth is not supported in this environment.');
        }
        const btDevice = await ble.requestDevice({
          filters: [{ services: [NUS_SERVICE_UUID] }],
          optionalServices: [NUS_SERVICE_UUID],
        });
        if (!btDevice.gatt) {
          throw new Error('Selected BLE device does not expose a GATT server.');
        }
        btDevice.addEventListener('gattserverdisconnected', this.onWebDisconnect);
        const server = await btDevice.gatt.connect();
        const service = await server.getPrimaryService(NUS_SERVICE_UUID);
        const rx = await service.getCharacteristic(NUS_RX_CHAR_UUID);
        const tx = await service.getCharacteristic(NUS_TX_CHAR_UUID);

        tx.addEventListener('characteristicvaluechanged', this.onNotification);
        await tx.startNotifications();

        this.webDevice = btDevice;
        this.rxChar = rx;
        this.txChar = tx;
      }

      this.stats = {
        latencyMs: 0,
        txBytes: 0,
        rxBytes: 0,
        connectedAt: Date.now(),
      };
      this.setState('connected');
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.setState('error', err);
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    try {
      const capBle = getCapacitorBlePlugin();
      if (capBle && this.capacitorDeviceId) {
        await capBle.disconnect({ deviceId: this.capacitorDeviceId });
        this.capacitorDeviceId = null;
      }
      if (this.txChar) {
        this.txChar.removeEventListener('characteristicvaluechanged', this.onNotification);
        await this.txChar.stopNotifications().catch(() => undefined);
        this.txChar = null;
      }
      if (this.webDevice?.gatt?.connected) {
        this.webDevice.gatt.disconnect();
      }
      this.webDevice = null;
      this.rxChar = null;
    } finally {
      this.stats.connectedAt = null;
      this.setState('disconnected');
    }
  }

  async send(data: string): Promise<void> {
    await this.sendBinary(this.encoder.encode(data));
  }

  async sendBinary(frame: Uint8Array): Promise<void> {
    if (this.state !== 'connected') {
      throw new Error('WebBleTransport is not connected.');
    }

    const capBle = getCapacitorBlePlugin();
    if (capBle && this.capacitorDeviceId) {
      const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
      await capBle.write({
        deviceId: this.capacitorDeviceId,
        service: NUS_SERVICE_UUID,
        characteristic: NUS_RX_CHAR_UUID,
        value: view,
      });
      this.stats.txBytes += frame.byteLength;
      return;
    }

    if (!this.rxChar) {
      throw new Error('BLE RX characteristic is unavailable.');
    }

    // BLE NUS MTU chunking (20-byte safe default payload)
    const chunkSize = 20;
    for (let offset = 0; offset < frame.byteLength; offset += chunkSize) {
      const slice = frame.slice(offset, offset + chunkSize);
      if (this.rxChar.writeValueWithoutResponse) {
        await this.rxChar.writeValueWithoutResponse(slice);
      } else if (this.rxChar.writeValue) {
        await this.rxChar.writeValue(slice);
      }
      this.stats.txBytes += slice.byteLength;
    }
  }

  onData(handler: (chunk: string | Uint8Array) => void): Unsubscribe {
    this.dataHandlers.add(handler);
    return () => this.dataHandlers.delete(handler);
  }

  onStatus(handler: (state: ConnectionState, error?: Error) => void): Unsubscribe {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  getStats(): TransportStats {
    return { ...this.stats };
  }

  private emitData(chunk: Uint8Array): void {
    this.stats.rxBytes += chunk.byteLength;
    for (const handler of this.dataHandlers) {
      handler(chunk);
    }
  }

  private setState(state: ConnectionState, error?: Error): void {
    this.state = state;
    for (const handler of this.statusHandlers) {
      handler(state, error);
    }
  }
}
