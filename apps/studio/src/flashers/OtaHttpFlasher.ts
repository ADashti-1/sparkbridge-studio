import type { FlashProgressCallback } from './EspFlasher';

export interface OtaHttpFlashOptions {
  host: string;
  port?: number;
  firmware: Uint8Array;
  endpoint?: string;
  autoReconnect?: boolean;
  onProgress?: FlashProgressCallback;
}

export class OtaHttpFlasher {
  async flash(options: OtaHttpFlashOptions): Promise<{ ok: boolean; status: number; message: string }> {
    const {
      host,
      port = 80,
      firmware,
      endpoint = '/update',
      autoReconnect = true,
      onProgress,
    } = options;

    const cleanHost = host.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const url = `http://${cleanHost}${port === 80 ? '' : `:${port}`}${endpoint}`;

    onProgress?.({ phase: 'connecting', percent: 5, message: `Connecting to ${url}...` });

    const formData = new FormData();
    const copy = new Uint8Array(firmware.byteLength);
    copy.set(firmware);
    formData.append('firmware', new Blob([copy], { type: 'application/octet-stream' }), 'firmware.bin');

    const result = await new Promise<{ ok: boolean; status: number; message: string }>((resolve, reject) => {
      if (typeof XMLHttpRequest !== 'undefined') {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url, true);

        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            const percent = 5 + Math.round((evt.loaded / evt.total) * 85);
            onProgress?.({
              phase: 'flashing',
              percent,
              message: `Uploading OTA firmware (${Math.round((evt.loaded / evt.total) * 100)}%)...`,
            });
          }
        };

        xhr.onload = () => {
          resolve({
            ok: xhr.status >= 200 && xhr.status < 300,
            status: xhr.status,
            message: xhr.responseText || xhr.statusText || 'OTA upload complete',
          });
        };

        xhr.onerror = () => {
          reject(new Error(`OTA HTTP upload failed for ${url}`));
        };

        xhr.send(formData);
        return;
      }

      fetch(url, { method: 'POST', body: formData })
        .then(async (res) => {
          resolve({
            ok: res.ok,
            status: res.status,
            message: await res.text().catch(() => res.statusText),
          });
        })
        .catch(reject);
    });

    if (result.ok && autoReconnect) {
      onProgress?.({ phase: 'rebooting', percent: 94, message: 'Device rebooting, waiting to reconnect...' });
      await new Promise((r) => setTimeout(r, 1500));
    }

    onProgress?.({
      phase: 'done',
      percent: 100,
      message: result.ok ? 'Wireless OTA update complete.' : `OTA failed (${result.status}).`,
    });

    return result;
  }
}
