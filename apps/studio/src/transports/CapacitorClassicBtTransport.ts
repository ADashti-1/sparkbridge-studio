import type {
  ConnectionState,
  DiscoveredDevice,
  ITransport,
  TransportStats,
  Unsubscribe,
} from '@sparkbridge/hardware-protocol';

interface ClassicBluetoothPluginLike {
  listPaired(): Promise<{ devices: Array<{ address: string; name?: string }> }>;
  connect(options: { address: string }): Promise<void>;
  disconnect(): Promise<void>;
  write(options: { data: string; encoding?: 'utf8' | 'base64' }): Promise<void>;
  addListener(
    eventName: 'data' | 'status',
    listener: (payload: { data?: string; state?: ConnectionState; error?: string }) => void,
  ): Promise<{ remove(): Promise<void> }>;
}

function getClassicBtPlugin(): ClassicBluetoothPluginLike | undefined {
  if (typeof window === 'undefined') return undefined;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: { ClassicBluetooth?: ClassicBluetoothPluginLike } };
  }).Capacitor;
  return cap?.Plugins?.ClassicBluetooth;
}

export class CapacitorClassicBtTransport implements ITransport {
  readonly id = 'capacitor-classic-bt';
  readonly type = 'classic-bt' as const;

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

  /** Always returns false on Web so UI can show "Available in Android App". */
  static isAvailable(): boolean {
    return Boolean(getClassicBtPlugin());
  }

  isAvailable(): boolean {
    return CapacitorClassicBtTransport.isAvailable();
  }

  async listPairedDevices(): Promise<DiscoveredDevice[]> {
    const plugin = getClassicBtPlugin();
    if (!plugin) return [];
    const { devices } = await plugin.listPaired();
    return devices.map((d) => ({
      id: d.address,
      name: d.name ?? `BT Device ${d.address}`,
      address: d.address,
      transport: 'classic-bt',
    }));
  }

  async connect(device?: DiscoveredDevice): Promise<void> {
    const plugin = getClassicBtPlugin();
    if (!plugin) {
      const err = new Error('Classic Bluetooth SPP is available in the Android App.');
      this.setState('error', err);
      throw err;
    }

    const address = device?.address ?? device?.id;
    if (!address) {
      const err = new Error('A Bluetooth MAC address is required to connect.');
      this.setState('error', err);
      throw err;
    }

    this.setState('connecting');
    try {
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

      await plugin.connect({ address });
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
    const plugin = getClassicBtPlugin();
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
    const plugin = getClassicBtPlugin();
    if (!plugin || this.state !== 'connected') {
      throw new Error('CapacitorClassicBtTransport is not connected.');
    }
    await plugin.write({ data, encoding: 'utf8' });
    this.stats.txBytes += this.encoder.encode(data).byteLength;
  }

  async sendBinary(frame: Uint8Array): Promise<void> {
    const plugin = getClassicBtPlugin();
    if (!plugin || this.state !== 'connected') {
      throw new Error('CapacitorClassicBtTransport is not connected.');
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
