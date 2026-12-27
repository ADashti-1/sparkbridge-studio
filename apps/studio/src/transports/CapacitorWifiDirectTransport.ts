import type {
  ConnectionState,
  DiscoveredDevice,
  ITransport,
  TransportStats,
  Unsubscribe,
} from '@sparkbridge/hardware-protocol';

interface WifiDirectPluginLike {
  discoverPeers(): Promise<{ peers: Array<{ deviceAddress: string; deviceName?: string }> }>;
  connect(options: { deviceAddress: string }): Promise<{ hostAddress: string; port?: number }>;
  disconnect(): Promise<void>;
  send(options: { data: string; encoding?: 'utf8' | 'base64' }): Promise<void>;
  addListener(
    eventName: 'data' | 'status',
    listener: (payload: { data?: string; state?: ConnectionState; error?: string }) => void,
  ): Promise<{ remove(): Promise<void> }>;
}

function getWifiDirectPlugin(): WifiDirectPluginLike | undefined {
  if (typeof window === 'undefined') return undefined;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: { WifiDirect?: WifiDirectPluginLike } };
  }).Capacitor;
  return cap?.Plugins?.WifiDirect;
}

export class CapacitorWifiDirectTransport implements ITransport {
  readonly id = 'capacitor-wifi-direct';
  readonly type = 'wifi-direct' as const;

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
    return Boolean(getWifiDirectPlugin());
  }

  isAvailable(): boolean {
    return CapacitorWifiDirectTransport.isAvailable();
  }

  async discoverPeers(): Promise<DiscoveredDevice[]> {
    const plugin = getWifiDirectPlugin();
    if (!plugin) return [];
    const { peers } = await plugin.discoverPeers();
    return peers.map((p) => ({
      id: p.deviceAddress,
      name: p.deviceName ?? `Wi-Fi Direct ${p.deviceAddress}`,
      address: p.deviceAddress,
      transport: 'wifi-direct',
    }));
  }

  async connect(device?: DiscoveredDevice): Promise<void> {
    const plugin = getWifiDirectPlugin();
    if (!plugin) {
      const err = new Error('Wi-Fi Direct P2P is available in the Android App.');
      this.setState('error', err);
      throw err;
    }

    const deviceAddress = device?.address ?? device?.id;
    if (!deviceAddress) {
      const err = new Error('A Wi-Fi Direct peer address is required.');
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

      await plugin.connect({ deviceAddress });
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
    const plugin = getWifiDirectPlugin();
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
    const plugin = getWifiDirectPlugin();
    if (!plugin || this.state !== 'connected') {
      throw new Error('CapacitorWifiDirectTransport is not connected.');
    }
    await plugin.send({ data, encoding: 'utf8' });
    this.stats.txBytes += this.encoder.encode(data).byteLength;
  }

  async sendBinary(frame: Uint8Array): Promise<void> {
    const plugin = getWifiDirectPlugin();
    if (!plugin || this.state !== 'connected') {
      throw new Error('CapacitorWifiDirectTransport is not connected.');
    }
    let binary = '';
    for (let i = 0; i < frame.byteLength; i += 1) {
      binary += String.fromCharCode(frame[i] ?? 0);
    }
    await plugin.send({ data: btoa(binary), encoding: 'base64' });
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
