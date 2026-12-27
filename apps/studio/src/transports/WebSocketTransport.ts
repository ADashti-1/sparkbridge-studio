import type {
  ConnectionState,
  DiscoveredDevice,
  ITransport,
  TransportStats,
  Unsubscribe,
} from '@sparkbridge/hardware-protocol';

export class WebSocketTransport implements ITransport {
  readonly id = 'wifi-ota-ws';
  readonly type = 'wifi-ota' as const;

  private ws: WebSocket | null = null;
  private state: ConnectionState = 'disconnected';
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastPingAt: number | null = null;
  private readonly encoder = new TextEncoder();
  private readonly dataHandlers = new Set<(chunk: string | Uint8Array) => void>();
  private readonly statusHandlers = new Set<(state: ConnectionState, error?: Error) => void>();
  private stats: TransportStats = {
    latencyMs: 0,
    txBytes: 0,
    rxBytes: 0,
    connectedAt: null,
  };

  static isAvailable(): boolean {
    return typeof WebSocket !== 'undefined';
  }

  isAvailable(): boolean {
    return WebSocketTransport.isAvailable();
  }

  async connect(device?: DiscoveredDevice): Promise<void> {
    if (!WebSocketTransport.isAvailable()) {
      const err = new Error('WebSocket API is not available in this environment.');
      this.setState('error', err);
      throw err;
    }

    const host = device?.address ?? '192.168.4.1';
    const port = device?.port ?? 81;
    const url = host.startsWith('ws://') || host.startsWith('wss://')
      ? host
      : `ws://${host}:${port}/`;

    this.setState('connecting');

    await new Promise<void>((resolve, reject) => {
      const socket = new WebSocket(url);
      socket.binaryType = 'arraybuffer';
      this.ws = socket;

      const handleOpen = (): void => {
        this.stats = {
          rssiDbm: device?.rssiDbm,
          latencyMs: 0,
          txBytes: 0,
          rxBytes: 0,
          connectedAt: Date.now(),
        };
        this.setState('connected');
        this.startPingLoop();
        resolve();
      };

      const handleError = (): void => {
        const err = new Error(`Failed to connect WebSocket to ${url}`);
        this.setState('error', err);
        reject(err);
      };

      socket.addEventListener('open', handleOpen, { once: true });
      socket.addEventListener('error', handleError, { once: true });

      socket.addEventListener('message', (event: MessageEvent) => {
        const payload = event.data;
        if (typeof payload === 'string') {
          this.stats.rxBytes += this.encoder.encode(payload).byteLength;
          if (payload === 'PONG' || payload.includes('"pong"')) {
            if (this.lastPingAt !== null) {
              this.stats.latencyMs = Math.max(1, Date.now() - this.lastPingAt);
              this.lastPingAt = null;
            }
          }
          for (const handler of this.dataHandlers) {
            handler(payload);
          }
        } else if (payload instanceof ArrayBuffer) {
          const bytes = new Uint8Array(payload);
          this.stats.rxBytes += bytes.byteLength;
          for (const handler of this.dataHandlers) {
            handler(bytes);
          }
        }
      });

      socket.addEventListener('close', () => {
        this.stopPingLoop();
        this.stats.connectedAt = null;
        if (this.state !== 'error') {
          this.setState('disconnected');
        }
      });
    });
  }

  async disconnect(): Promise<void> {
    this.stopPingLoop();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.stats.connectedAt = null;
    this.setState('disconnected');
  }

  async send(data: string): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocketTransport is not connected.');
    }
    this.ws.send(data);
    this.stats.txBytes += this.encoder.encode(data).byteLength;
  }

  async sendBinary(frame: Uint8Array): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocketTransport is not connected.');
    }
    this.ws.send(frame);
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

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.lastPingAt = Date.now();
        this.ws.send('PING');
      }
    }, 3000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.lastPingAt = null;
  }

  private setState(state: ConnectionState, error?: Error): void {
    this.state = state;
    for (const handler of this.statusHandlers) {
      handler(state, error);
    }
  }
}
