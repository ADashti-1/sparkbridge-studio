import type {
  ConnectionState,
  DiscoveredDevice,
  ITransport,
  TransportStats,
  Unsubscribe,
} from '@sparkbridge/hardware-protocol';

interface UsbSerialPluginLike {
  listDevices(): Promise<{ devices: Array<{ id: string; name?: string; vid?: string; pid?: string }> }>;
  connect(options: { deviceId?: string; baudRate: number }): Promise<void>;
  disconnect(): Promise<void>;
  write(options: { data: string; encoding?: 'utf8' | 'base64' }): Promise<void>;
  addListener(
    eventName: 'data' | 'status',
    listener: (payload: { data?: string; state?: ConnectionState; error?: string }) => void,
  ): Promise<{ remove(): Promise<void> }>;
}

function getUsbSerialPlugin(): UsbSerialPluginLike | undefined {
  if (typeof window === 'undefined') return undefined;
  const cap = (window as unknown as { Capacitor?: { Plugins?: { UsbSerial?: UsbSerialPluginLike } } }).Capacitor;
  return cap?.Plugins?.UsbSerial;
}

export class CapacitorUsbSerialTransport implements ITransport {
  readonly id = 'capacitor-usb-serial';
  readonly type = 'usb' as const;

  private state: ConnectionState = 'disconnected';
  private readonly encoder = new TextEncoder();
  private readonly dataHandlers = new Set<(chunk: string | Uint8Array) => void>();
  private readonly statusHandlers = new Set<(state: ConnectionState, error?: Error) => void>();
  private listenerRemovers: Array<() => Promise<void>> = [];
  private stats: TransportStats = {
    latencyMs: 0,
    txBytes: 0,
    rxBytes: 0,
    connectedAt: null,
  };

  static isAvailable(): boolean {
    return Boolean(getUsbSerialPlugin());
  }

  isAvailable(): boolean {
    return CapacitorUsbSerialTransport.isAvailable();
  }

  async listDevices(): Promise<DiscoveredDevice[]> {
    const plugin = getUsbSerialPlugin();
    if (!plugin) return [];
    const { devices } = await plugin.listDevices();
    return devices.map((d) => ({
      id: d.id,
      name: d.name ?? `USB Device ${d.id}`,
      transport: 'usb',
      metadata: {
        ...(d.vid ? { vid: d.vid } : {}),
        ...(d.pid ? { pid: d.pid } : {}),
      },
    }));
  }

  async connect(device?: DiscoveredDevice): Promise<void> {
    const plugin = getUsbSerialPlugin();
    if (!plugin) {
      const err = new Error('USB Serial Capacitor plugin is available only in the Android App.');
      this.setState('error', err);
      throw err;
    }

    this.setState('connecting');
    try {
      const baudRate =
        typeof device?.metadata?.baudRate === 'number' ? device.metadata.baudRate : 115200;

      const dataHandle = await plugin.addListener('data', (payload) => {
        if (payload.data) {
          this.stats.rxBytes += this.encoder.encode(payload.data).byteLength;
          for (const handler of this.dataHandlers) {
            handler(payload.data);
          }
        }
      });
      const statusHandle = await plugin.addListener('status', (payload) => {
        if (payload.state) {
          this.setState(payload.state, payload.error ? new Error(payload.error) : undefined);
        }
      });
      this.listenerRemovers = [() => dataHandle.remove(), () => statusHandle.remove()];

      await plugin.connect({ deviceId: device?.id, baudRate });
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
    const plugin = getUsbSerialPlugin();
    try {
      for (const remove of this.listenerRemovers) {
        await remove().catch(() => undefined);
      }
      this.listenerRemovers = [];
      if (plugin) {
        await plugin.disconnect();
      }
    } finally {
      this.stats.connectedAt = null;
      this.setState('disconnected');
    }
  }

  async send(data: string): Promise<void> {
    const plugin = getUsbSerialPlugin();
    if (!plugin || this.state !== 'connected') {
      throw new Error('CapacitorUsbSerialTransport is not connected.');
    }
    await plugin.write({ data, encoding: 'utf8' });
    this.stats.txBytes += this.encoder.encode(data).byteLength;
  }

  async sendBinary(frame: Uint8Array): Promise<void> {
    const plugin = getUsbSerialPlugin();
    if (!plugin || this.state !== 'connected') {
      throw new Error('CapacitorUsbSerialTransport is not connected.');
    }
    let binary = '';
    for (let i = 0; i < frame.byteLength; i += 1) {
      binary += String.fromCharCode(frame[i] ?? 0);
    }
    await plugin.write({ data: btoa(binary), encoding: 'base64' });
    this.stats.txBytes += frame.byteLength;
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

  private setState(state: ConnectionState, error?: Error): void {
    this.state = state;
    for (const handler of this.statusHandlers) {
      handler(state, error);
    }
  }
}
