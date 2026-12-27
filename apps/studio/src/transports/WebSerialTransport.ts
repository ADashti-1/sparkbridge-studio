import type {
  ConnectionState,
  DiscoveredDevice,
  ITransport,
  TransportStats,
  Unsubscribe,
} from '@sparkbridge/hardware-protocol';

interface WebSerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  setSignals?(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  getInfo?(): { usbVendorId?: number; usbProductId?: number };
}

interface WebSerialApi {
  requestPort(options?: { filters?: Array<{ usbVendorId?: number; usbProductId?: number }> }): Promise<WebSerialPortLike>;
  getPorts(): Promise<WebSerialPortLike[]>;
}

function getWebSerialApi(): WebSerialApi | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as unknown as { serial?: WebSerialApi }).serial;
}

export class WebSerialTransport implements ITransport {
  readonly id = 'web-serial';
  readonly type = 'usb' as const;

  private port: WebSerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private state: ConnectionState = 'disconnected';
  private readLoopActive = false;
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
    return Boolean(getWebSerialApi());
  }

  isAvailable(): boolean {
    return WebSerialTransport.isAvailable();
  }

  async connect(device?: DiscoveredDevice): Promise<void> {
    const serial = getWebSerialApi();
    if (!serial) {
      const err = new Error('Web Serial API is not supported in this browser.');
      this.setState('error', err);
      throw err;
    }

    this.setState('connecting');
    try {
      const baudRate =
        typeof device?.metadata?.baudRate === 'number' ? device.metadata.baudRate : 115200;

      const port = await serial.requestPort();
      await port.open({ baudRate });

      this.port = port;
      this.writer = port.writable ? port.writable.getWriter() : null;
      this.stats = {
        latencyMs: 0,
        txBytes: 0,
        rxBytes: 0,
        connectedAt: Date.now(),
      };
      this.setState('connected');
      void this.startReadLoop();
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.setState('error', err);
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    this.readLoopActive = false;
    try {
      if (this.reader) {
        await this.reader.cancel();
        this.reader.releaseLock();
        this.reader = null;
      }
      if (this.writer) {
        this.writer.releaseLock();
        this.writer = null;
      }
      if (this.port) {
        await this.port.close();
        this.port = null;
      }
    } finally {
      this.stats.connectedAt = null;
      this.setState('disconnected');
    }
  }

  async send(data: string): Promise<void> {
    await this.sendBinary(this.encoder.encode(data));
  }

  async sendBinary(frame: Uint8Array): Promise<void> {
    if (!this.writer || this.state !== 'connected') {
      throw new Error('WebSerialTransport is not connected.');
    }
    await this.writer.write(frame);
    this.stats.txBytes += frame.byteLength;
  }

  getPort(): WebSerialPortLike | null {
    return this.port;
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

  private async startReadLoop(): Promise<void> {
    if (!this.port?.readable || this.readLoopActive) return;
    this.readLoopActive = true;
    const reader = this.port.readable.getReader();
    this.reader = reader;

    try {
      while (this.readLoopActive) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          this.stats.rxBytes += value.byteLength;
          for (const handler of this.dataHandlers) {
            handler(value);
          }
        }
      }
    } catch (error) {
      if (this.readLoopActive) {
        const err = error instanceof Error ? error : new Error(String(error));
        this.setState('error', err);
      }
    } finally {
      this.readLoopActive = false;
      try {
        reader.releaseLock();
      } catch {
        // Ignore already released lock
      }
      if (this.reader === reader) {
        this.reader = null;
      }
    }
  }

  private setState(state: ConnectionState, error?: Error): void {
    this.state = state;
    for (const handler of this.statusHandlers) {
      handler(state, error);
    }
  }
}
