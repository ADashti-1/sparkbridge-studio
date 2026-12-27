import type { ITransport } from '@sparkbridge/hardware-protocol';
import type { FlashProgressCallback } from './EspFlasher';

/** STK500v1 constants for AVR (Arduino Uno / Nano) */
const STK_GET_SYNC = 0x30;
const CRC_EOP = 0x20;
const STK_ENTER_PROGMODE = 0x50;
const STK_LEAVE_PROGMODE = 0x51;
const STK_LOAD_ADDRESS = 0x55;
const STK_PROG_PAGE = 0x64;

export interface Stk500FlashOptions {
  transport: ITransport;
  firmware: Uint8Array;
  pageSize?: number;
  onProgress?: FlashProgressCallback;
}

export class Stk500Flasher {
  async flash(options: Stk500FlashOptions): Promise<{ ok: boolean; bytesWritten: number }> {
    const { transport, firmware, pageSize = 128, onProgress } = options;

    onProgress?.({ phase: 'connecting', percent: 5, message: 'Sending STK500v1 sync...' });
    await transport.sendBinary(new Uint8Array([STK_GET_SYNC, CRC_EOP]));

    onProgress?.({ phase: 'erasing', percent: 15, message: 'Entering programming mode...' });
    await transport.sendBinary(new Uint8Array([STK_ENTER_PROGMODE, CRC_EOP]));

    let bytesWritten = 0;
    const totalPages = Math.max(1, Math.ceil(firmware.byteLength / pageSize));

    for (let page = 0; page < totalPages; page += 1) {
      const offset = page * pageSize;
      const chunk = firmware.slice(offset, offset + pageSize);
      const wordAddr = offset >> 1;

      await transport.sendBinary(
        new Uint8Array([STK_LOAD_ADDRESS, wordAddr & 0xff, (wordAddr >> 8) & 0xff, CRC_EOP]),
      );

      const packet = new Uint8Array(chunk.byteLength + 5);
      packet[0] = STK_PROG_PAGE;
      packet[1] = (chunk.byteLength >> 8) & 0xff;
      packet[2] = chunk.byteLength & 0xff;
      packet[3] = 0x46; // 'F' for Flash
      packet.set(chunk, 4);
      packet[packet.byteLength - 1] = CRC_EOP;
      await transport.sendBinary(packet);

      bytesWritten += chunk.byteLength;
      const percent = 15 + Math.round(((page + 1) / totalPages) * 75);
      onProgress?.({
        phase: 'flashing',
        percent,
        message: `Flashing AVR page ${page + 1}/${totalPages}...`,
      });
    }

    onProgress?.({ phase: 'rebooting', percent: 95, message: 'Leaving programming mode...' });
    await transport.sendBinary(new Uint8Array([STK_LEAVE_PROGMODE, CRC_EOP]));

    onProgress?.({ phase: 'done', percent: 100, message: 'STK500v1 flash complete.' });
    return { ok: true, bytesWritten };
  }
}
