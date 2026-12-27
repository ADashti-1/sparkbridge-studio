export type BootloaderProtocol =
  | "stk500v1"
  | "bossa"
  | "esptool"
  | "esptool-esp8266";

export type ArtifactFormat = "hex" | "bin";

export interface BoardInfo {
  fqbn: string;
  name: string;
  vendor: string;
  architecture: "avr" | "renesas_uno" | "esp32" | "esp8266";
  core: string;
  bootloader: BootloaderProtocol;
  artifactFormat: ArtifactFormat;
  flashOffset: number;
  flashSizeBytes: number;
  baudRate: number;
  otaCapable: boolean;
  wifiCapable: boolean;
  usbIds?: Array<{ vid: string; pid: string }>;
}

export const SUPPORTED_BOARDS: BoardInfo[] = [
  {
    fqbn: "arduino:avr:uno",
    name: "Arduino UNO (R3)",
    vendor: "Arduino",
    architecture: "avr",
    core: "arduino:avr",
    bootloader: "stk500v1",
    artifactFormat: "hex",
    flashOffset: 0x0,
    flashSizeBytes: 32256,
    baudRate: 115200,
    otaCapable: false,
    wifiCapable: false,
    usbIds: [
      { vid: "0x2341", pid: "0x0043" },
      { vid: "0x2341", pid: "0x0001" },
      { vid: "0x1a86", pid: "0x7523" },
    ],
  },
  {
    fqbn: "arduino:avr:nano",
    name: "Arduino Nano",
    vendor: "Arduino",
    architecture: "avr",
    core: "arduino:avr",
    bootloader: "stk500v1",
    artifactFormat: "hex",
    flashOffset: 0x0,
    flashSizeBytes: 30720,
    baudRate: 115200,
    otaCapable: false,
    wifiCapable: false,
    usbIds: [
      { vid: "0x0403", pid: "0x6001" },
      { vid: "0x1a86", pid: "0x7523" },
    ],
  },
  {
    fqbn: "arduino:renesas_uno:unor4wifi",
    name: "Arduino UNO R4 WiFi",
    vendor: "Arduino",
    architecture: "renesas_uno",
    core: "arduino:renesas_uno",
    bootloader: "bossa",
    artifactFormat: "bin",
    flashOffset: 0x4000,
    flashSizeBytes: 262144,
    baudRate: 115200,
    otaCapable: true,
    wifiCapable: true,
    usbIds: [{ vid: "0x2341", pid: "0x1002" }],
  },
  {
    fqbn: "arduino:renesas_uno:minima",
    name: "Arduino UNO R4 Minima",
    vendor: "Arduino",
    architecture: "renesas_uno",
    core: "arduino:renesas_uno",
    bootloader: "bossa",
    artifactFormat: "bin",
    flashOffset: 0x4000,
    flashSizeBytes: 262144,
    baudRate: 115200,
    otaCapable: false,
    wifiCapable: false,
    usbIds: [{ vid: "0x2341", pid: "0x0069" }],
  },
  {
    fqbn: "esp32:esp32:esp32",
    name: "ESP32 Dev Module",
    vendor: "Espressif",
    architecture: "esp32",
    core: "esp32:esp32",
    bootloader: "esptool",
    artifactFormat: "bin",
    flashOffset: 0x10000,
    flashSizeBytes: 4194304,
    baudRate: 921600,
    otaCapable: true,
    wifiCapable: true,
    usbIds: [
      { vid: "0x10c4", pid: "0xea60" },
      { vid: "0x1a86", pid: "0x7523" },
    ],
  },
  {
    fqbn: "esp32:esp32:esp32s3",
    name: "ESP32-S3 Dev Module",
    vendor: "Espressif",
    architecture: "esp32",
    core: "esp32:esp32",
    bootloader: "esptool",
    artifactFormat: "bin",
    flashOffset: 0x10000,
    flashSizeBytes: 8388608,
    baudRate: 921600,
    otaCapable: true,
    wifiCapable: true,
    usbIds: [
      { vid: "0x303a", pid: "0x1001" },
      { vid: "0x10c4", pid: "0xea60" },
    ],
  },
  {
    fqbn: "esp8266:esp8266:nodemcuv2",
    name: "NodeMCU v2 (ESP8266)",
    vendor: "Espressif / NodeMCU",
    architecture: "esp8266",
    core: "esp8266:esp8266",
    bootloader: "esptool-esp8266",
    artifactFormat: "bin",
    flashOffset: 0x0,
    flashSizeBytes: 4194304,
    baudRate: 460800,
    otaCapable: true,
    wifiCapable: true,
    usbIds: [
      { vid: "0x10c4", pid: "0xea60" },
      { vid: "0x1a86", pid: "0x7523" },
    ],
  },
];

export const BOARD_MAP = new Map<string, BoardInfo>(
  SUPPORTED_BOARDS.map((b) => [b.fqbn, b])
);

export function getBoard(fqbn: string): BoardInfo | undefined {
  return BOARD_MAP.get(fqbn);
}

export function getRequiredCores(): string[] {
  return Array.from(new Set(SUPPORTED_BOARDS.map((b) => b.core)));
}
