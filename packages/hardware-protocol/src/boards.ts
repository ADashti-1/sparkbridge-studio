export type BoardArchitecture = 'avr' | 'renesas_uno' | 'esp32' | 'esp8266';

export type BoardUploadMethod = 'avrdude' | 'bossac' | 'esptool' | 'ota';

export interface LedMatrixSpec {
  width: number;
  height: number;
  totalLeds: number;
  frameBytes: number;
}

export interface BoardCapabilities {
  usbSerial: boolean;
  wifi: boolean;
  ble: boolean;
  classicBt: boolean;
  ota: boolean;
  softApDirect: boolean;
  ledMatrix?: LedMatrixSpec;
  coProcessor?: string;
}

export interface BoardDefinition {
  fqbn: string;
  id: string;
  name: string;
  shortName: string;
  manufacturer: string;
  architecture: BoardArchitecture;
  corePackage: string;
  mcu: string;
  clockMhz: number;
  flashKb: number;
  sramKb: number;
  defaultBaud: number;
  uploadMethod: BoardUploadMethod;
  reset1200bps: boolean;
  capabilities: BoardCapabilities;
  usbVidPids?: Array<{ vid: string; pid: string }>;
  notes?: string;
}

export const BOARD_DEFINITIONS: Record<string, BoardDefinition> = {
  'arduino:avr:uno': {
    fqbn: 'arduino:avr:uno',
    id: 'arduino:avr:uno',
    name: 'Arduino Uno R3',
    shortName: 'Uno R3',
    manufacturer: 'Arduino',
    architecture: 'avr',
    corePackage: 'arduino:avr',
    mcu: 'ATmega328P',
    clockMhz: 16,
    flashKb: 32,
    sramKb: 2,
    defaultBaud: 115200,
    uploadMethod: 'avrdude',
    reset1200bps: false,
    capabilities: {
      usbSerial: true,
      wifi: false,
      ble: false,
      classicBt: false,
      ota: false,
      softApDirect: false,
    },
    usbVidPids: [
      { vid: '0x2341', pid: '0x0043' },
      { vid: '0x2341', pid: '0x0001' },
      { vid: '0x1A86', pid: '0x7523' },
    ],
  },
  'arduino:avr:nano': {
    fqbn: 'arduino:avr:nano',
    id: 'arduino:avr:nano',
    name: 'Arduino Nano',
    shortName: 'Nano',
    manufacturer: 'Arduino',
    architecture: 'avr',
    corePackage: 'arduino:avr',
    mcu: 'ATmega328P',
    clockMhz: 16,
    flashKb: 32,
    sramKb: 2,
    defaultBaud: 115200,
    uploadMethod: 'avrdude',
    reset1200bps: false,
    capabilities: {
      usbSerial: true,
      wifi: false,
      ble: false,
      classicBt: false,
      ota: false,
      softApDirect: false,
    },
    usbVidPids: [
      { vid: '0x0403', pid: '0x6001' },
      { vid: '0x1A86', pid: '0x7523' },
    ],
  },
  'arduino:renesas_uno:unor4wifi': {
    fqbn: 'arduino:renesas_uno:unor4wifi',
    id: 'arduino:renesas_uno:unor4wifi',
    name: 'Arduino UNO R4 WiFi',
    shortName: 'UNO R4 WiFi',
    manufacturer: 'Arduino',
    architecture: 'renesas_uno',
    corePackage: 'arduino:renesas_uno',
    mcu: 'Renesas RA4M1 (ARM Cortex-M4)',
    clockMhz: 48,
    flashKb: 256,
    sramKb: 32,
    defaultBaud: 115200,
    uploadMethod: 'bossac',
    reset1200bps: true,
    capabilities: {
      usbSerial: true,
      wifi: true,
      ble: true,
      classicBt: false,
      ota: true,
      softApDirect: true,
      coProcessor: 'ESP32-S3',
      ledMatrix: {
        width: 12,
        height: 8,
        totalLeds: 96,
        frameBytes: 12,
      },
    },
    usbVidPids: [
      { vid: '0x2341', pid: '0x1002' },
      { vid: '0x2341', pid: '0x0069' },
    ],
    notes: 'Features onboard 12x8 LED Matrix, built-in Wi-Fi/BLE via ESP32-S3, BOSSA/1200bps reset, and OTA support.',
  },
  'arduino:renesas_uno:minima': {
    fqbn: 'arduino:renesas_uno:minima',
    id: 'arduino:renesas_uno:minima',
    name: 'Arduino UNO R4 Minima',
    shortName: 'UNO R4 Minima',
    manufacturer: 'Arduino',
    architecture: 'renesas_uno',
    corePackage: 'arduino:renesas_uno',
    mcu: 'Renesas RA4M1 (ARM Cortex-M4)',
    clockMhz: 48,
    flashKb: 256,
    sramKb: 32,
    defaultBaud: 115200,
    uploadMethod: 'bossac',
    reset1200bps: true,
    capabilities: {
      usbSerial: true,
      wifi: false,
      ble: false,
      classicBt: false,
      ota: false,
      softApDirect: false,
    },
    usbVidPids: [{ vid: '0x2341', pid: '0x0069' }],
  },
  'esp32:esp32:esp32': {
    fqbn: 'esp32:esp32:esp32',
    id: 'esp32:esp32:esp32',
    name: 'ESP32 Dev Module',
    shortName: 'ESP32',
    manufacturer: 'Espressif',
    architecture: 'esp32',
    corePackage: 'esp32:esp32',
    mcu: 'ESP32-D0WDQ6 (Dual-Core Xtensa LX6)',
    clockMhz: 240,
    flashKb: 4096,
    sramKb: 520,
    defaultBaud: 115200,
    uploadMethod: 'esptool',
    reset1200bps: false,
    capabilities: {
      usbSerial: true,
      wifi: true,
      ble: true,
      classicBt: true,
      ota: true,
      softApDirect: true,
    },
    usbVidPids: [
      { vid: '0x10C4', pid: '0xEA60' },
      { vid: '0x1A86', pid: '0x7523' },
    ],
  },
  'esp32:esp32:esp32s3': {
    fqbn: 'esp32:esp32:esp32s3',
    id: 'esp32:esp32:esp32s3',
    name: 'ESP32-S3 DevKitC',
    shortName: 'ESP32-S3',
    manufacturer: 'Espressif',
    architecture: 'esp32',
    corePackage: 'esp32:esp32',
    mcu: 'ESP32-S3 (Dual-Core Xtensa LX7)',
    clockMhz: 240,
    flashKb: 8192,
    sramKb: 512,
    defaultBaud: 115200,
    uploadMethod: 'esptool',
    reset1200bps: true,
    capabilities: {
      usbSerial: true,
      wifi: true,
      ble: true,
      classicBt: false,
      ota: true,
      softApDirect: true,
    },
    usbVidPids: [
      { vid: '0x303A', pid: '0x1001' },
      { vid: '0x10C4', pid: '0xEA60' },
    ],
  },
  'esp8266:esp8266:nodemcuv2': {
    fqbn: 'esp8266:esp8266:nodemcuv2',
    id: 'esp8266:esp8266:nodemcuv2',
    name: 'NodeMCU v2 (ESP8266)',
    shortName: 'NodeMCU v2',
    manufacturer: 'Espressif / NodeMCU',
    architecture: 'esp8266',
    corePackage: 'esp8266:esp8266',
    mcu: 'ESP8266EX (Xtensa L106)',
    clockMhz: 80,
    flashKb: 4096,
    sramKb: 80,
    defaultBaud: 115200,
    uploadMethod: 'esptool',
    reset1200bps: false,
    capabilities: {
      usbSerial: true,
      wifi: true,
      ble: false,
      classicBt: false,
      ota: true,
      softApDirect: true,
    },
    usbVidPids: [
      { vid: '0x10C4', pid: '0xEA60' },
      { vid: '0x1A86', pid: '0x7523' },
    ],
  },
};

export const SUPPORTED_BOARDS: BoardDefinition[] = Object.values(BOARD_DEFINITIONS);

export function getBoardDefinition(boardId: string): BoardDefinition | undefined {
  return BOARD_DEFINITIONS[boardId];
}

export function isOtaCapable(boardId: string): boolean {
  return Boolean(BOARD_DEFINITIONS[boardId]?.capabilities.ota);
}

export function hasLedMatrix12x8(boardId: string): boolean {
  const matrix = BOARD_DEFINITIONS[boardId]?.capabilities.ledMatrix;
  return Boolean(matrix && matrix.width === 12 && matrix.height === 8);
}
