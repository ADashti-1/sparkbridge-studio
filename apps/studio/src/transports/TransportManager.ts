import type { ITransport, TransportType } from '@sparkbridge/hardware-protocol';
import { CapacitorClassicBtTransport } from './CapacitorClassicBtTransport';
import { CapacitorMdnsDiscovery } from './CapacitorMdnsDiscovery';
import { CapacitorUsbSerialTransport } from './CapacitorUsbSerialTransport';
import { CapacitorWifiDirectTransport } from './CapacitorWifiDirectTransport';
import { WebBleTransport } from './WebBleTransport';
import { WebSerialTransport } from './WebSerialTransport';
import { WebSocketTransport } from './WebSocketTransport';

export interface TransportAvailability {
  type: TransportType;
  label: string;
  available: boolean;
  hint?: string;
}

export class TransportManager {
  private readonly transports = new Map<TransportType, ITransport>();
  private readonly mdns = new CapacitorMdnsDiscovery();
  private activeTransport: ITransport | null = null;

  constructor() {
    const usb: ITransport = CapacitorUsbSerialTransport.isAvailable()
      ? new CapacitorUsbSerialTransport()
      : new WebSerialTransport();

    this.transports.set('usb', usb);
    this.transports.set('wifi-ota', new WebSocketTransport());
    this.transports.set('ble', new WebBleTransport());
    this.transports.set('classic-bt', new CapacitorClassicBtTransport());
    this.transports.set('wifi-direct', new CapacitorWifiDirectTransport());
  }

  get(type: TransportType): ITransport | undefined {
    return this.transports.get(type);
  }

  getActive(): ITransport | null {
    return this.activeTransport;
  }

  setActive(type: TransportType): ITransport {
    const transport = this.transports.get(type);
    if (!transport) {
      throw new Error(`Unsupported transport type: ${type}`);
    }
    this.activeTransport = transport;
    return transport;
  }

  getMdnsDiscovery(): CapacitorMdnsDiscovery {
    return this.mdns;
  }

  listAvailability(): TransportAvailability[] {
    return [
      {
        type: 'usb',
        label: 'USB Serial',
        available: CapacitorUsbSerialTransport.isAvailable() || WebSerialTransport.isAvailable(),
        hint: !WebSerialTransport.isAvailable() && !CapacitorUsbSerialTransport.isAvailable()
          ? 'Requires Chrome/Edge or Android App'
          : undefined,
      },
      {
        type: 'wifi-ota',
        label: 'Wi-Fi / OTA',
        available: WebSocketTransport.isAvailable(),
      },
      {
        type: 'ble',
        label: 'BLE (NUS)',
        available: WebBleTransport.isAvailable(),
        hint: !WebBleTransport.isAvailable() ? 'Requires Web Bluetooth or Android App' : undefined,
      },
      {
        type: 'classic-bt',
        label: 'Classic BT (SPP)',
        available: CapacitorClassicBtTransport.isAvailable(),
        hint: !CapacitorClassicBtTransport.isAvailable() ? 'Available in Android App' : undefined,
      },
      {
        type: 'wifi-direct',
        label: 'Wi-Fi Direct',
        available: CapacitorWifiDirectTransport.isAvailable(),
        hint: !CapacitorWifiDirectTransport.isAvailable() ? 'Available in Android App' : undefined,
      },
    ];
  }
}

export const transportManager = new TransportManager();
