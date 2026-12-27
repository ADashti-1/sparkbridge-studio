import { describe, expect, it } from 'vitest';
import {
  BINARY_SYNC_0,
  BINARY_SYNC_1,
  BinaryFrameDecoder,
  BinaryFrameType,
  decodeBinaryFrame,
  decodeJoystickPayload,
  decodeJsonLine,
  encodeBinaryFrame,
  encodeDigitalFrame,
  encodeJoystickFrame,
  encodeJsonLine,
  encodeLedMatrix12x8Frame,
  packLedMatrix12x8,
  unpackLedMatrix12x8,
} from '../src/protocol.js';

describe('JSON line protocol', () => {
  it('round-trips ctrl, tel, mtx, and game packets', () => {
    const packets = [
      { t: 'ctrl' as const, id: 'joy1', v: [0.5, -0.25] as [number, number] },
      { t: 'tel' as const, id: 'temp', v: 24.5, unit: 'C' },
      { t: 'mtx' as const, id: 'mtx1', frame: 'ff00ff00ff00ff00ff00ff00' },
      { t: 'game' as const, id: 'g1', game: 'pong', state: { score: 3, ballX: 6 } },
    ];

    for (const pkt of packets) {
      const line = encodeJsonLine(pkt);
      expect(line.endsWith('\n')).toBe(true);
      expect(decodeJsonLine(line)).toEqual(pkt);
    }
  });

  it('rejects malformed lines', () => {
    expect(decodeJsonLine('not json')).toBeNull();
    expect(decodeJsonLine('{"foo":"bar"}')).toBeNull();
    expect(decodeJsonLine('')).toBeNull();
  });
});

describe('60Hz binary frame protocol', () => {
  it('round-trips a joystick frame with sync header 0xAA 0x55', () => {
    const frame = encodeJoystickFrame(3, 0.75, -0.5);
    expect(frame[0]).toBe(BINARY_SYNC_0);
    expect(frame[1]).toBe(BINARY_SYNC_1);

    const decoded = decodeBinaryFrame(frame);
    expect(decoded.error).toBeUndefined();
    expect(decoded.frame).not.toBeNull();
    expect(decoded.frame!.type).toBe(BinaryFrameType.JOYSTICK_I16);
    expect(decoded.frame!.channelId).toBe(3);

    const joy = decodeJoystickPayload(decoded.frame!.payload);
    expect(joy.x).toBeCloseTo(0.75, 3);
    expect(joy.y).toBeCloseTo(-0.5, 3);
  });

  it('rejects frames with corrupted CRC-8 checksum', () => {
    const frame = encodeDigitalFrame(1, true);
    const corrupted = new Uint8Array(frame);
    corrupted[corrupted.length - 1] = corrupted[corrupted.length - 1]! ^ 0xff;

    const decoded = decodeBinaryFrame(corrupted);
    expect(decoded.frame).toBeNull();
    expect(decoded.error).toBe('crc_mismatch');
  });

  it('decodes fragmented chunks via BinaryFrameDecoder', () => {
    const f1 = encodeDigitalFrame(1, true);
    const f2 = encodeJoystickFrame(2, -1, 1);
    const combined = new Uint8Array(f1.length + f2.length);
    combined.set(f1, 0);
    combined.set(f2, f1.length);

    const decoder = new BinaryFrameDecoder();
    const out1 = decoder.push(combined.slice(0, 3));
    const out2 = decoder.push(combined.slice(3, 9));
    const out3 = decoder.push(combined.slice(9));

    const all = [...out1, ...out2, ...out3];
    expect(all).toHaveLength(2);
    expect(all[0]!.channelId).toBe(1);
    expect(all[1]!.channelId).toBe(2);
  });

  it('packs, encodes, decodes, and unpacks 12x8 LED matrix frames (12 bytes = 96 LEDs)', () => {
    const pixels = new Array<boolean>(96).fill(false);
    pixels[0] = true; // top-left
    pixels[11] = true; // top-right
    pixels[84] = true; // bottom-left
    pixels[95] = true; // bottom-right

    const packed = packLedMatrix12x8(pixels);
    expect(packed.length).toBe(12);

    const frame = encodeLedMatrix12x8Frame(9, packed);
    const decoded = decodeBinaryFrame(frame);
    expect(decoded.frame).not.toBeNull();
    expect(decoded.frame!.type).toBe(BinaryFrameType.LED_MATRIX_12X8);
    expect(decoded.frame!.payload.length).toBe(12);

    const unpacked = unpackLedMatrix12x8(decoded.frame!.payload);
    expect(unpacked).toEqual(pixels);
  });
});
