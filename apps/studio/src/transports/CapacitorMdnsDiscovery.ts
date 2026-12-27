import type { DiscoveredDevice } from '@sparkbridge/hardware-protocol';

export const SPARKBRIDGE_MDNS_SERVICE = '_sparkbridge._tcp.';
export const ARDUINO_MDNS_SERVICE = '_arduino._tcp.';

interface MdnsServiceRecord {
  name: string;
  host: string;
  port: number;
  serviceType: string;
  txt?: Record<string, string>;
}

interface MdnsDiscoveryPluginLike {
  discover(options: {
    serviceTypes: string[];
    timeoutMs?: number;
  }): Promise<{ services: MdnsServiceRecord[] }>;
}

function getMdnsPlugin(): MdnsDiscoveryPluginLike | undefined {
  if (typeof window === 'undefined') return undefined;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: { MdnsDiscovery?: MdnsDiscoveryPluginLike } };
  }).Capacitor;
  return cap?.Plugins?.MdnsDiscovery;
}

export class CapacitorMdnsDiscovery {
  static isAvailable(): boolean {
    return Boolean(getMdnsPlugin());
  }

  isAvailable(): boolean {
    return CapacitorMdnsDiscovery.isAvailable();
  }

  async discover(timeoutMs = 3000): Promise<DiscoveredDevice[]> {
    const plugin = getMdnsPlugin();
    if (!plugin) {
      return [];
    }

    const { services } = await plugin.discover({
      serviceTypes: [SPARKBRIDGE_MDNS_SERVICE, ARDUINO_MDNS_SERVICE],
      timeoutMs,
    });

    return services.map((svc) => ({
      id: `${svc.host}:${svc.port}`,
      name: svc.name || svc.host,
      transport: 'wifi-ota',
      address: svc.host,
      port: svc.port,
      boardFqbn: svc.txt?.fqbn ?? svc.txt?.board,
      metadata: {
        serviceType: svc.serviceType,
        ...(svc.txt ?? {}),
      },
    }));
  }
}
