# SparkBridge Studio

A **cross-device** IDE, cloud compiler, and visual hardware control studio for Arduino, ESP32, and ESP8266 boards—supporting **Web/PWA**, **Android**, **iOS**, and **Desktop (Windows, macOS, Linux)**—with first-class support for **Arduino UNO R4 WiFi 12×8 LED Matrix** gaming and **1-Click Wireless OTA** flashing.

## Cross-Device Support Matrix

| Platform | Target | Build / Run |
| --- | --- | --- |
| **Web / PWA** | Any modern desktop, tablet, or mobile browser | `npm run dev:studio` or deploy `apps/studio/dist` |
| **Android** | Capacitor 6 native app (USB OTG, BLE, Classic BT, Wi-Fi Direct, mDNS) | `npm run cap:android --workspace=apps/studio` |
| **iOS** | Capacitor 6 native app (BLE + Wi-Fi OTA; add `NSBluetoothAlwaysUsageDescription` to `Info.plist`) | `npm run cap:ios --workspace=apps/studio` (macOS + Xcode) |
| **Windows / macOS / Linux** | Electron desktop wrapper (`apps/desktop`) with Web Serial & BLE | `npm run dev:desktop` / `npm run build:desktop:{win,mac,linux}` |
| **Compiler API (Docker)** | Cross-OS `arduino-cli` backend | `docker build -t sparkbridge-compiler services/compiler-api` |

## Architecture

SparkBridge Studio is a TypeScript npm-workspaces monorepo:

| Package / App | Path | Purpose |
| --- | --- | --- |
| `@sparkbridge/hardware-protocol` | `packages/hardware-protocol` | Shared binary packet protocol (`0xAA 0x55` framed packets + CRC-8), board catalog (7 boards), widget schemas, and C++ sketch/matrix codegen. Tested with Vitest. |
| `@sparkbridge/compiler-api` | `services/compiler-api` | Express API wrapping `arduino-cli` (with deterministic mock fallback when `arduino-cli` is not installed). Exposes `/health`, `/boards`, and `/compile` with optional OTA injection (`keepOtaEnabled`). |
| `@sparkbridge/studio` | `apps/studio` | React + Vite + Tailwind + Zustand IDE, Serial/Plotter, Visual Control Studio, multi-transport layer (USB Serial, Wi-Fi OTA, BLE, Classic BT, Wi-Fi Direct), and Capacitor 6 Android project. |

## Features

- **Android-first IDE**: Responsive layout with portrait bottom navigation (`Code`, `Serial`, `Studio`, `Devices`) and landscape/desktop split pane.
- **Visual Control Studio**: Drag-and-drop joysticks, D-pads, buttons, sliders, gauges, logs, live **Code Sync** drawer, and built-in presets (`UNO R4 Matrix Game`, `BLE Gamepad`).
- **Arduino UNO R4 12×8 LED Matrix Gaming**: Interactive 12×8 matrix mirror widget, hardware **Pong** canvas, 60 Hz paddle joystick control, and C++ frame generation.
- **Multi-Transport Native Android Plugins** (`apps/studio/android`):
  - `UsbSerialPlugin.kt` (USB OTG flashing & serial via `device_filter.xml`)
  - `ClassicBluetoothPlugin.kt` (SPP/RFCOMM)
  - `MdnsDiscoveryPlugin.kt` (discovering `sparkbridge-*.local` OTA devices)
  - `WifiDirectPlugin.kt` (peer-to-peer wireless link)
- **Live Serial Monitor & Plotter** with flash progress and compiler diagnostics.

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Run the Compiler API (mock fallback if `arduino-cli` is absent)
```bash
npm run dev:compiler
```
Listens on `http://localhost:4000`:
- `GET /health` — service status, mode (`mock` or `arduino-cli`), installed cores, board count
- `GET /boards` — supported board catalog
- `POST /compile` — `{ fqbn, sketch, keepOtaEnabled }`

To run with a real `arduino-cli` toolchain, use the Dockerfile in `services/compiler-api/`:
```bash
docker build -t sparkbridge-compiler services/compiler-api
docker run -p 4000:4000 sparkbridge-compiler
```

### 3. Run the Studio Web Dev Server
```bash
npm run dev:studio
```

### 4. Typecheck, Test, and Build
```bash
npm run typecheck
npm test
npm run build
```

## Android APK Build

1. Build the web bundle:
   ```bash
   npm run build --workspace=apps/studio
   ```
2. Sync Capacitor Android project:
   ```bash
   cd apps/studio
   npx cap sync android
   ```
3. Open `apps/studio/android` in **Android Studio** or build via Gradle:
   ```bash
   cd apps/studio/android
   ./gradlew assembleDebug
   ```

## 1-Click Wireless OTA Workflow

1. Open **Setup Wireless Mode** from the top bar (`OtaWizardModal`).
2. Connect your board via USB OTG and choose **STA** (existing Wi-Fi) or **AP** (`192.168.4.1`) mode.
3. Click to compile and flash the SparkBridge OTA base firmware over USB.
4. Once rebooted, the wizard discovers `sparkbridge-<id>.local:81` via mDNS and switches to cable-free Wi-Fi OTA flashing.
5. Keep `keepOtaEnabled: true` on subsequent compiles so future uploads remain wireless.

## Supported Boards (7)

| Board | FQBN | Bootloader | Format | OTA |
| --- | --- | --- | --- | --- |
| Arduino UNO (R3) | `arduino:avr:uno` | `stk500v1` | `hex` | No |
| Arduino Nano | `arduino:avr:nano` | `stk500v1` | `hex` | No |
| Arduino UNO R4 WiFi | `arduino:renesas_uno:unor4wifi` | `bossa` | `bin` | Yes |
| Arduino UNO R4 Minima | `arduino:renesas_uno:minima` | `bossa` | `bin` | No |
| ESP32 Dev Module | `esp32:esp32:esp32` | `esptool` | `bin` | Yes |
| ESP32-S3 Dev Module | `esp32:esp32:esp32s3` | `esptool` | `bin` | Yes |
| NodeMCU v2 (ESP8266) | `esp8266:esp8266:nodemcuv2` | `esptool-esp8266` | `bin` | Yes |
