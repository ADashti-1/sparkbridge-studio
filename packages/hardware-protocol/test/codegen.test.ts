import { describe, expect, it } from 'vitest';
import {
  generateSketchCallbacks,
  generateSparkBridgeHeader,
  generateSparkBridgeOtaHeader,
  hasLedMatrix12x8,
  isOtaCapable,
  SUPPORTED_BOARDS,
} from '../src/index.js';
import type { WidgetSchema } from '../src/widgets.js';

const sampleWidgets: WidgetSchema[] = [
  { id: 'joy1', type: 'joystick', label: 'Drive', channelId: 1, layout: { x: 0, y: 0, w: 3, h: 3 } },
  { id: 'btn1', type: 'button', label: 'Horn', channelId: 2, layout: { x: 3, y: 0, w: 2, h: 1 } },
  { id: 'sld1', type: 'slider', label: 'Speed', channelId: 3, min: 0, max: 255, layout: { x: 3, y: 1, w: 3, h: 1 } },
];

describe('Board definitions', () => {
  it('includes all 7 target boards with accurate UNO R4 WiFi capabilities', () => {
    expect(SUPPORTED_BOARDS.length).toBe(7);
    expect(hasLedMatrix12x8('arduino:renesas_uno:unor4wifi')).toBe(true);
    expect(isOtaCapable('arduino:renesas_uno:unor4wifi')).toBe(true);
    expect(isOtaCapable('arduino:avr:uno')).toBe(false);
    expect(isOtaCapable('esp32:esp32:esp32')).toBe(true);
  });
});

describe('C++ code generation', () => {
  it('generates SparkBridge.h for Arduino Uno without LED Matrix', () => {
    const header = generateSparkBridgeHeader(sampleWidgets, 'arduino:avr:uno');
    expect(header).toContain('#ifndef SPARKBRIDGE_H');
    expect(header).toContain('sparkBridge');
    expect(header).toContain('registerWidget("joy1", 1);');
    expect(header).not.toContain('Arduino_LED_Matrix.h');
  });

  it('generates SparkBridge.h for UNO R4 WiFi with Arduino_LED_Matrix helpers', () => {
    const header = generateSparkBridgeHeader(sampleWidgets, 'arduino:renesas_uno:unor4wifi');
    expect(header).toContain('#include "Arduino_LED_Matrix.h"');
    expect(header).toContain('void renderMatrix(const uint8_t frame12[12])');
  });

  it('generates SparkBridgeOTA.h for ESP32 and UNO R4 WiFi', () => {
    const espOta = generateSparkBridgeOtaHeader({
      boardId: 'esp32:esp32:esp32',
      deviceId: 'bot-01',
      mode: 'sta',
      ssid: 'MyWiFi',
      password: 'secret',
    });
    expect(espOta).toContain('sparkbridge-bot_01');
    expect(espOta).toContain('#include <WiFi.h>');

    const r4Ap = generateSparkBridgeOtaHeader({
      boardId: 'arduino:renesas_uno:unor4wifi',
      deviceId: 'r4-lab',
      mode: 'ap',
      ssid: 'SparkBridge-R4',
      password: 'password123',
    });
    expect(r4Ap).toContain('#include <WiFiS3.h>');
    expect(r4Ap).toContain('WiFi.beginAP');
  });

  it('generates setup/loop callbacks referencing widgets', () => {
    const sketch = generateSketchCallbacks(sampleWidgets, 'arduino:renesas_uno:unor4wifi');
    expect(sketch).toContain('sparkBridge.begin(Serial);');
    expect(sketch).toContain('sparkBridge.loop();');
    expect(sketch).toContain('sparkBridge.joystick("joy1")');
    expect(sketch).toContain('sparkBridge.button("btn1")');
    expect(sketch).toContain('sparkBridge.slider("sld1")');
    expect(sketch).toContain('renderMatrix');
  });
});
