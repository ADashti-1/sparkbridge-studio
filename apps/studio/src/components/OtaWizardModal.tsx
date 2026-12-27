import React, { useState } from 'react';
import type { DiscoveredDevice } from '@sparkbridge/hardware-protocol';
import { flashCoordinator } from '../flashers/FlashCoordinator';
import { compilerClient, decodeBase64Firmware } from '../services/compilerClient';
import { transportManager } from '../transports/TransportManager';

export interface OtaWizardModalProps {
  open: boolean;
  fqbn: string;
  onClose: () => void;
  onSwitchToWireless?: (device: DiscoveredDevice) => void;
}

type WizardStep = 1 | 2 | 3;

export const OtaWizardModal: React.FC<OtaWizardModalProps> = ({
  open,
  fqbn,
  onClose,
  onSwitchToWireless,
}) => {
  const [step, setStep] = useState<WizardStep>(1);
  const [mode, setMode] = useState<'sta' | 'ap'>('sta');
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const [deviceId, setDeviceId] = useState('uno-r4');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('Connect your board via USB and pick a wireless mode.');
  const [discovered, setDiscovered] = useState<DiscoveredDevice[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleConnectAndFlash = async (): Promise<void> => {
    setError(null);
    setBusy(true);
    setStep(2);
    setProgress(5);
    setStatusMessage('Requesting USB Serial connection...');

    try {
      const usb = transportManager.setActive('usb');
      await usb.connect();

      setProgress(20);
      setStatusMessage(`Compiling SparkBridge OTA base firmware (${mode.toUpperCase()})...`);
      const compiled = await compilerClient.createOtaBase(fqbn, {
        mode,
        ssid: mode === 'sta' ? ssid : undefined,
        password: mode === 'sta' ? password : undefined,
        hostname: `sparkbridge-${deviceId}`,
      });

      if (!compiled.ok) {
        throw new Error(compiled.error ?? compiled.stderr ?? 'OTA base compilation failed.');
      }

      const firmware = decodeBase64Firmware(compiled.binaryBase64);
      const flashResult = await flashCoordinator.flash({
        fqbn,
        transport: usb,
        firmware,
        onProgress: (p) => {
          setProgress(p.percent);
          setStatusMessage(p.message);
        },
      });

      if (!flashResult.ok) {
        throw new Error(flashResult.message);
      }

      setStep(3);
      setProgress(100);
      setStatusMessage(`Scanning for sparkbridge-${deviceId}.local...`);
      const found = await transportManager.getMdnsDiscovery().discover(2500);
      if (found.length > 0) {
        setDiscovered(found);
      } else {
        setDiscovered([
          {
            id: `sparkbridge-${deviceId}.local:81`,
            name: `sparkbridge-${deviceId}.local`,
            transport: 'wifi-ota',
            address: mode === 'ap' ? '192.168.4.1' : `sparkbridge-${deviceId}.local`,
            port: 81,
            boardFqbn: fqbn,
          },
        ]);
      }
      setStatusMessage('Ready to switch to cable-free Wireless OTA mode.');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUseDevice = (device: DiscoveredDevice): void => {
    transportManager.setActive('wifi-ota');
    onSwitchToWireless?.(device);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 16,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 520,
          backgroundColor: '#0f172a',
          color: '#e2e8f0',
          border: '1px solid #334155',
          borderRadius: 12,
          padding: 20,
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>1-Click Setup Wireless Mode</h2>
          <button type="button" onClick={onClose} style={{ background: 'transparent', color: '#94a3b8', border: 'none', cursor: 'pointer', fontSize: 18 }}>
            ×
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16, fontSize: 12 }}>
          {(['1. Connect & Mode', '2. Compile & Flash', '3. Switch OTA'] as const).map((label, idx) => {
            const active = step === idx + 1;
            const done = step > idx + 1;
            return (
              <div
                key={label}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  borderRadius: 6,
                  textAlign: 'center',
                  backgroundColor: active ? '#1d4ed8' : done ? '#065f46' : '#1e293b',
                  color: '#f8fafc',
                }}
              >
                {label}
              </div>
            );
          })}
        </div>

        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => setMode('sta')}
                style={{
                  flex: 1,
                  padding: 10,
                  borderRadius: 8,
                  border: mode === 'sta' ? '1px solid #3b82f6' : '1px solid #334155',
                  backgroundColor: mode === 'sta' ? '#1e3a8a' : '#1e293b',
                  color: '#f8fafc',
                  cursor: 'pointer',
                }}
              >
                STA Wi-Fi (LAN)
              </button>
              <button
                type="button"
                onClick={() => setMode('ap')}
                style={{
                  flex: 1,
                  padding: 10,
                  borderRadius: 8,
                  border: mode === 'ap' ? '1px solid #3b82f6' : '1px solid #334155',
                  backgroundColor: mode === 'ap' ? '#1e3a8a' : '#1e293b',
                  color: '#f8fafc',
                  cursor: 'pointer',
                }}
              >
                Direct SoftAP Mode
              </button>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
              <span>Device ID (mDNS hostname: sparkbridge-{deviceId}.local)</span>
              <input
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value.trim() || 'device')}
                style={{ padding: 8, borderRadius: 6, border: '1px solid #334155', backgroundColor: '#1e293b', color: '#f8fafc' }}
              />
            </label>

            {mode === 'sta' && (
              <>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                  <span>Wi-Fi SSID</span>
                  <input
                    value={ssid}
                    onChange={(e) => setSsid(e.target.value)}
                    placeholder="MyNetwork"
                    style={{ padding: 8, borderRadius: 6, border: '1px solid #334155', backgroundColor: '#1e293b', color: '#f8fafc' }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                  <span>Wi-Fi Password</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    style={{ padding: 8, borderRadius: 6, border: '1px solid #334155', backgroundColor: '#1e293b', color: '#f8fafc' }}
                  />
                </label>
              </>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConnectAndFlash()}
              style={{
                marginTop: 4,
                padding: '10px 14px',
                borderRadius: 8,
                border: 'none',
                backgroundColor: '#2563eb',
                color: '#ffffff',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Connect USB &amp; Flash OTA Firmware
            </button>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 13, color: '#cbd5e1' }}>{statusMessage}</div>
            <div style={{ height: 10, borderRadius: 999, backgroundColor: '#1e293b', overflow: 'hidden' }}>
              <div style={{ width: `${progress}%`, height: '100%', backgroundColor: '#3b82f6', transition: 'width 200ms ease' }} />
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 13, color: '#cbd5e1' }}>{statusMessage}</div>
            {discovered.map((dev) => (
              <div
                key={dev.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 10,
                  borderRadius: 8,
                  backgroundColor: '#1e293b',
                  border: '1px solid #334155',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{dev.name}</div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    {dev.address}:{dev.port ?? 81}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleUseDevice(dev)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 6,
                    border: 'none',
                    backgroundColor: '#10b981',
                    color: '#022c22',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Switch to Wireless
                </button>
              </div>
            ))}
          </div>
        )}

        {error && (
          <div style={{ marginTop: 12, padding: 10, borderRadius: 8, backgroundColor: '#450a0a', color: '#fecaca', fontSize: 12 }}>
            {error}
          </div>
        )}
      </div>
    </div>
  );
};
