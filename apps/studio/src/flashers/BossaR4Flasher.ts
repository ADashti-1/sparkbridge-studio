import type { ITransport } from '@sparkbridge/hardware-protocol';
import type { FlashProgressCallback } from './EspFlasher';

export interface BossaR4FlashOptions {
  transport: ITransport;
  firmware: Uint8Array;
  chunkSize?: number;
  onProgress?: FlashProgressCallback;
}

/**
 * Handles the 1200bps bootloader touch and SAM-BA / BOSSA framing for
 * Arduino UNO R4 WiFi and UNO R4 Minima (Renesas RA4M1).
 */
export class BossaR4Flasher {
  private readonly encoder = new TextEncoder();

  async trigger1200bpsReset(transport: ITransport): Promise<void> {
    // Re-open at 1200bps when supported by WebSerial to enter RA4M1 bootloader.
    const maybePort = (
      transport as {
        getPort?: () => {
          close?: () => Promise<void>;
          open?: (opts: { baudRate: number }) => Promise<void>;
        } | null;
      }
    ).getPort?.();

    if (maybePort?.close && maybePort?.open) {
      try {
        await maybePort.close();
        await maybePort.open({ baudRate: 1200 });
        await new Promise((r) => setTimeout(r, 150));
        await maybePort.close();
        await new Promise((r) => setTimeout(r, 600));
        await maybePort.open({ baudRate: 115200 });
      } catch {
        // Proceed gracefully if the port does not support live re-open.
      }
    }
  }

  async flash(options: BossaR4FlashOptions): Promise<{ ok: boolean; bytesWritten: number }> {
    const { transport, firmware, chunkSize = 1024, onProgress } = options;

    onProgress?.({ phase: 'connecting', percent: 5, message: 'Triggering 1200bps bootloader touch...' });
    await this.trigger1200bpsReset(transport);

    // Switch SAM-BA monitor to binary mode ("N#") and query version ("V#")
    onProgress?.({ phase: 'connecting', percent: 15, message: 'Handshaking SAM-BA / BOSSA monitor...' });
    await transport.sendBinary(this.encoder.encode('N#'));
    await transport.sendBinary(this.encoder.encode('V#'));

    let bytesWritten = 0;
    const totalChunks = Math.max(1, Math.ceil(firmware.byteLength / chunkSize));
    const baseAddress = 0x4000;

    for (let i = 0; i < totalChunks; i += 1) {
      const offset = i * chunkSize;
      const chunk = firmware.slice(offset, offset + chunkSize);
      const addrHex = (baseAddress + offset).toString(16).toUpperCase().padStart(8, '0');
      const lenHex = chunk.byteLength.toString(16).toUpperCase().padStart(8, '0');

      await transport.sendBinary(this.encoder.encode(`S${addrHex},${lenHex}#`));
      await transport.sendBinary(chunk);
      bytesWritten += chunk.byteLength;

      const percent = 20 + Math.round(((i + 1) / totalChunks) * 70);
      onProgress?.({
        phase: 'flashing',
        percent,
        message: `Writing UNO R4 block ${i + 1}/${totalChunks}...`,
      });
    }

    onProgress?.({ phase: 'rebooting', percent: 95, message: 'Jumping to application...' });
    await transport.sendBinary(this.encoder.encode(`G${baseAddress.toString(16).toUpperCase()}#`));

    onProgress?.({ phase: 'done', percent: 100, message: 'UNO R4 BOSSA flash complete.' });
    return { ok: true, bytesWritten };
  }
}
