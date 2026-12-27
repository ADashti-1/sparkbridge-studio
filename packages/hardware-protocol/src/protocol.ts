// Compact JSON Line Protocol + Low-Latency 60Hz Binary Frame Protocol

export interface ControlPacket {
  t: 'ctrl';
  id: string;
  v: number | boolean | string | [number, number] | [number, number, number];
  ts?: number;
}

export interface TelemetryPacket {
  t: 'tel';
  id: string;
  v: number | boolean | string;
  unit?: string;
  ts?: number;
}

export interface MatrixPacket {
  t: 'mtx';
  id: string;
  /** 12 bytes (96 LEDs packed row-major, MSB first) encoded as 24-char hex or number[] */
  frame: string | number[];
  ts?: number;
}

export interface GamePacket {
  t: 'game';
  id: string;
  game: 'pong' | 'space-dodger' | string;
  state: Record<string, number | boolean | string>;
  ts?: number;
}

export type SparkBridgePacket = ControlPacket | TelemetryPacket | MatrixPacket | GamePacket;

export function encodeJsonLine(packet: SparkBridgePacket): string {
  return `${JSON.stringify(packet)}\n`;
}

export function decodeJsonLine(line: string): SparkBridgePacket | null {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<SparkBridgePacket>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.t !== 'string' || typeof parsed.id !== 'string') {
      return null;
    }
    if (parsed.t === 'ctrl' && 'v' in parsed) return parsed as ControlPacket;
    if (parsed.t === 'tel' && 'v' in parsed) return parsed as TelemetryPacket;
    if (parsed.t === 'mtx' && 'frame' in parsed) return parsed as MatrixPacket;
    if (parsed.t === 'game' && typeof parsed.game === 'string' && parsed.state && typeof parsed.state === 'object') {
      return parsed as GamePacket;
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================================================
// 60Hz Binary Frame Protocol
// Frame layout:
// [0xAA, 0x55, typeByte, channelId, payloadLength, ...payloadBytes, crc8]
// CRC-8 (poly 0x07, init 0x00) computed over [typeByte, channelId, payloadLength, ...payloadBytes]
// ============================================================================

export const BINARY_SYNC_0 = 0xaa;
export const BINARY_SYNC_1 = 0x55;
export const BINARY_HEADER_SIZE = 5; // sync0, sync1, type, channelId, length
export const BINARY_MAX_PAYLOAD = 240;

export const enum BinaryFrameType {
  DIGITAL = 0x01,
  ANALOG_F32 = 0x02,
  JOYSTICK_I16 = 0x03,
  RGB = 0x04,
  TELEMETRY_F32 = 0x05,
  LED_MATRIX_12X8 = 0x10,
  GAME_STATE = 0x20,
  PING = 0xfe,
  PONG = 0xff,
}

export interface BinaryFrame {
  type: BinaryFrameType | number;
  channelId: number;
  payload: Uint8Array;
}

export function computeCrc8(data: Uint8Array, offset = 0, length = data.length - offset): number {
  let crc = 0x00;
  for (let i = offset; i < offset + length; i++) {
    crc ^= data[i]!;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x80) !== 0) {
        crc = ((crc << 1) ^ 0x07) & 0xff;
      } else {
        crc = (crc << 1) & 0xff;
      }
    }
  }
  return crc;
}

export function encodeBinaryFrame(type: BinaryFrameType | number, channelId: number, payload: Uint8Array): Uint8Array {
  if (payload.length > BINARY_MAX_PAYLOAD) {
    throw new RangeError(`Binary payload length ${payload.length} exceeds max ${BINARY_MAX_PAYLOAD}`);
  }
  const frame = new Uint8Array(BINARY_HEADER_SIZE + payload.length + 1);
  frame[0] = BINARY_SYNC_0;
  frame[1] = BINARY_SYNC_1;
  frame[2] = type & 0xff;
  frame[3] = channelId & 0xff;
  frame[4] = payload.length & 0xff;
  frame.set(payload, BINARY_HEADER_SIZE);
  frame[frame.length - 1] = computeCrc8(frame, 2, 3 + payload.length);
  return frame;
}

export interface DecodeBinaryResult {
  frame: BinaryFrame | null;
  bytesConsumed: number;
  error?: 'crc_mismatch' | 'incomplete';
}

export function decodeBinaryFrame(buffer: Uint8Array, offset = 0): DecodeBinaryResult {
  const available = buffer.length - offset;
  if (available < BINARY_HEADER_SIZE + 1) {
    return { frame: null, bytesConsumed: 0, error: 'incomplete' };
  }

  // Scan for sync header 0xAA 0x55
  let start = offset;
  while (start + 1 < buffer.length) {
    if (buffer[start] === BINARY_SYNC_0 && buffer[start + 1] === BINARY_SYNC_1) {
      break;
    }
    start++;
  }

  if (start + 1 >= buffer.length) {
    return { frame: null, bytesConsumed: Math.max(0, start - offset), error: 'incomplete' };
  }

  const remaining = buffer.length - start;
  if (remaining < BINARY_HEADER_SIZE + 1) {
    return { frame: null, bytesConsumed: start - offset, error: 'incomplete' };
  }

  const type = buffer[start + 2]!;
  const channelId = buffer[start + 3]!;
  const payloadLength = buffer[start + 4]!;
  const totalFrameSize = BINARY_HEADER_SIZE + payloadLength + 1;

  if (remaining < totalFrameSize) {
    return { frame: null, bytesConsumed: start - offset, error: 'incomplete' };
  }

  const expectedCrc = computeCrc8(buffer, start + 2, 3 + payloadLength);
  const actualCrc = buffer[start + BINARY_HEADER_SIZE + payloadLength]!;

  if (expectedCrc !== actualCrc) {
    return {
      frame: null,
      bytesConsumed: (start - offset) + 1, // Advance 1 byte to resync
      error: 'crc_mismatch',
    };
  }

  const payload = buffer.slice(start + BINARY_HEADER_SIZE, start + BINARY_HEADER_SIZE + payloadLength);
  return {
    frame: { type, channelId, payload },
    bytesConsumed: (start - offset) + totalFrameSize,
  };
}

export class BinaryFrameDecoder {
  private buffer: Uint8Array = new Uint8Array(0);

  push(chunk: Uint8Array): BinaryFrame[] {
    const combined = new Uint8Array(this.buffer.length + chunk.length);
    combined.set(this.buffer, 0);
    combined.set(chunk, this.buffer.length);
    this.buffer = combined;

    const frames: BinaryFrame[] = [];
    let offset = 0;

    while (offset < this.buffer.length) {
      const result = decodeBinaryFrame(this.buffer, offset);
      if (result.bytesConsumed === 0) {
        break;
      }
      offset += result.bytesConsumed;
      if (result.frame) {
        frames.push(result.frame);
      }
    }

    if (offset > 0) {
      this.buffer = this.buffer.slice(offset);
    }
    return frames;
  }

  reset(): void {
    this.buffer = new Uint8Array(0);
  }
}

// ============================================================================
// Typed Payload Helpers (including 12x8 LED Matrix = 12 bytes = 96 LEDs)
// ============================================================================

export const LED_MATRIX_WIDTH = 12;
export const LED_MATRIX_HEIGHT = 8;
export const LED_MATRIX_FRAME_BYTES = 12;

/**
 * Packs a 12x8 boolean grid (8 rows x 12 cols, or flat 96-element array) into 12 bytes (MSB first).
 */
export function packLedMatrix12x8(pixels: boolean[] | number[]): Uint8Array {
  if (pixels.length !== LED_MATRIX_WIDTH * LED_MATRIX_HEIGHT) {
    throw new RangeError(`Expected 96 pixels for 12x8 LED matrix, got ${pixels.length}`);
  }
  const bytes = new Uint8Array(LED_MATRIX_FRAME_BYTES);
  for (let i = 0; i < 96; i++) {
    if (pixels[i]) {
      const byteIndex = Math.floor(i / 8);
      const bitIndex = 7 - (i % 8);
      bytes[byteIndex] = (bytes[byteIndex]! | (1 << bitIndex)) & 0xff;
    }
  }
  return bytes;
}

/**
 * Unpacks a 12-byte 12x8 LED matrix frame into 96 boolean pixels.
 */
export function unpackLedMatrix12x8(bytes: Uint8Array): boolean[] {
  if (bytes.length !== LED_MATRIX_FRAME_BYTES) {
    throw new RangeError(`Expected 12 bytes for 12x8 LED matrix frame, got ${bytes.length}`);
  }
  const pixels: boolean[] = new Array(96);
  for (let i = 0; i < 96; i++) {
    const byteIndex = Math.floor(i / 8);
    const bitIndex = 7 - (i % 8);
    pixels[i] = Boolean((bytes[byteIndex]! >> bitIndex) & 1);
  }
  return pixels;
}

export function encodeLedMatrix12x8Frame(channelId: number, bytesOrPixels: Uint8Array | boolean[] | number[]): Uint8Array {
  const payload =
    bytesOrPixels instanceof Uint8Array
      ? bytesOrPixels
      : packLedMatrix12x8(bytesOrPixels);
  if (payload.length !== LED_MATRIX_FRAME_BYTES) {
    throw new RangeError(`LED matrix 12x8 payload must be exactly 12 bytes, got ${payload.length}`);
  }
  return encodeBinaryFrame(BinaryFrameType.LED_MATRIX_12X8, channelId, payload);
}

export function encodeJoystickFrame(channelId: number, x: number, y: number): Uint8Array {
  const payload = new Uint8Array(4);
  const view = new DataView(payload.buffer);
  const clampedX = Math.max(-1000, Math.min(1000, Math.round(x * 1000)));
  const clampedY = Math.max(-1000, Math.min(1000, Math.round(y * 1000)));
  view.setInt16(0, clampedX, true);
  view.setInt16(2, clampedY, true);
  return encodeBinaryFrame(BinaryFrameType.JOYSTICK_I16, channelId, payload);
}

export function decodeJoystickPayload(payload: Uint8Array): { x: number; y: number } {
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  return {
    x: view.getInt16(0, true) / 1000,
    y: view.getInt16(2, true) / 1000,
  };
}

export function encodeDigitalFrame(channelId: number, value: boolean): Uint8Array {
  return encodeBinaryFrame(BinaryFrameType.DIGITAL, channelId, new Uint8Array([value ? 1 : 0]));
}

export function encodeRgbFrame(channelId: number, r: number, g: number, b: number): Uint8Array {
  return encodeBinaryFrame(
    BinaryFrameType.RGB,
    channelId,
    new Uint8Array([r & 0xff, g & 0xff, b & 0xff]),
  );
}
