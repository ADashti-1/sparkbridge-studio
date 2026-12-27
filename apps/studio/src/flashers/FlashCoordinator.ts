import { getBoardDefinition, type ITransport } from '@sparkbridge/hardware-protocol';
import { BossaR4Flasher } from './BossaR4Flasher';
import { EspFlasher, type FlashProgressCallback } from './EspFlasher';
import { OtaHttpFlasher } from './OtaHttpFlasher';
import { Stk500Flasher } from './Stk500Flasher';

export interface CoordinateFlashRequest {
  fqbn: string;
  transport: ITransport;
  firmware: Uint8Array;
  otaHost?: string;
  otaPort?: number;
  onProgress?: FlashProgressCallback;
}

export interface CoordinateFlashResult {
  ok: boolean;
  method: 'esptool' | 'avrdude' | 'bossac' | 'ota';
  message: string;
}

export class FlashCoordinator {
  private readonly espFlasher = new EspFlasher();
  private readonly stk500Flasher = new Stk500Flasher();
  private readonly bossaR4Flasher = new BossaR4Flasher();
  private readonly otaHttpFlasher = new OtaHttpFlasher();

  async flash(request: CoordinateFlashRequest): Promise<CoordinateFlashResult> {
    const { fqbn, transport, firmware, otaHost, otaPort, onProgress } = request;

    if (transport.type === 'wifi-ota' || transport.type === 'wifi-direct') {
      const host = otaHost ?? 'sparkbridge.local';
      const res = await this.otaHttpFlasher.flash({
        host,
        port: otaPort ?? 80,
        firmware,
        onProgress,
      });
      return { ok: res.ok, method: 'ota', message: res.message };
    }

    const board = getBoardDefinition(fqbn);
    const uploadMethod = board?.uploadMethod ?? 'esptool';

    if (uploadMethod === 'avrdude') {
      const res = await this.stk500Flasher.flash({ transport, firmware, onProgress });
      return { ok: res.ok, method: 'avrdude', message: `Wrote ${res.bytesWritten} bytes via STK500v1.` };
    }

    if (uploadMethod === 'bossac') {
      const res = await this.bossaR4Flasher.flash({ transport, firmware, onProgress });
      return { ok: res.ok, method: 'bossac', message: `Wrote ${res.bytesWritten} bytes via BOSSA/RA4M1.` };
    }

    const res = await this.espFlasher.flash({ transport, firmware, fqbn, onProgress });
    return {
      ok: res.ok,
      method: 'esptool',
      message: `Wrote ${res.bytesWritten} bytes via esptool (${res.mode}).`,
    };
  }
}

export const flashCoordinator = new FlashCoordinator();
