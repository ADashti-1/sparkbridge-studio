import React, { useState } from 'react';
import { Code2, Terminal, LayoutGrid, Radio } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { IdePane } from './components/IdePane';
import { SerialPanel } from './components/SerialPanel';
import { DevicePickerModal } from './components/DevicePickerModal';
import { StudioWorkspace } from './components/studio/StudioWorkspace';
import { OtaWizardModal } from './components/OtaWizardModal';
import { useIdeStore } from './store/useIdeStore';
import { useTransportStore } from './store/useTransportStore';

type MobileTab = 'code' | 'serial' | 'studio' | 'devices';

export default function App() {
  const [mobileTab, setMobileTab] = useState<MobileTab>('code');
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  const [otaModalOpen, setOtaModalOpen] = useState(false);
  const [desktopRightPane, setDesktopRightPane] = useState<'serial' | 'studio'>('serial');

  const { boardFqbn, compile, setIsFlashing, setStatusMessage } = useIdeStore();
  const { appendSerial, activeTransport } = useTransportStore();

  const handleFlash = async () => {
    setIsFlashing(true);
    setStatusMessage('Compiling before flash...');
    const res = await compile();
    if (!res.ok) {
      setIsFlashing(false);
      return;
    }
    setStatusMessage(`Flashing ${boardFqbn} via ${activeTransport.toUpperCase()}...`);
    appendSerial(`Flash started (${res.format?.toUpperCase() ?? 'BIN'}, ${res.artifactSizeBytes ?? 0} B) via ${activeTransport}`, 'sys');
    setTimeout(() => {
      setIsFlashing(false);
      setStatusMessage('Flash complete');
      appendSerial('Flash complete!', 'sys');
    }, 600);
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-zinc-950 text-zinc-100 overflow-hidden">
      <TopBar
        onOpenDevices={() => setDeviceModalOpen(true)}
        onOpenOtaWizard={() => setOtaModalOpen(true)}
        onFlash={() => void handleFlash()}
      />

      {/* Desktop / Landscape Tablet Split View */}
      <main className="hidden md:flex flex-1 min-h-0">
        <section className="flex-[1.3] min-w-0 min-h-0">
          <IdePane />
        </section>
        <section className="flex-1 min-w-[320px] min-h-0 flex flex-col border-l border-zinc-800">
          <div className="flex items-center gap-1 px-2 py-1 bg-zinc-900 border-b border-zinc-800 shrink-0">
            <button
              type="button"
              onClick={() => setDesktopRightPane('serial')}
              className={`min-h-[36px] px-3 rounded-md text-xs font-medium flex items-center gap-1.5 ${
                desktopRightPane === 'serial' ? 'bg-zinc-800 text-sky-400' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              Serial & Plotter
            </button>
            <button
              type="button"
              onClick={() => setDesktopRightPane('studio')}
              className={`min-h-[36px] px-3 rounded-md text-xs font-medium flex items-center gap-1.5 ${
                desktopRightPane === 'studio' ? 'bg-zinc-800 text-sky-400' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Studio
            </button>
          </div>
          <div className="flex-1 min-h-0">
            {desktopRightPane === 'serial' ? <SerialPanel /> : <StudioWorkspace />}
          </div>
        </section>
      </main>

      {/* Portrait Android Phone Single-Pane View */}
      <main className="flex md:hidden flex-1 min-h-0 flex-col">
        {mobileTab === 'code' && <IdePane />}
        {mobileTab === 'serial' && <SerialPanel />}
        {mobileTab === 'studio' && <StudioWorkspace />}
        {mobileTab === 'devices' && (
          <div className="flex flex-col items-center justify-center h-full p-6 text-center gap-4">
            <Radio className="w-10 h-10 text-sky-400" />
            <p className="text-sm text-zinc-300">Manage USB Serial, Wi-Fi OTA, BLE, Classic BT, and Wi-Fi Direct connections.</p>
            <button
              type="button"
              onClick={() => setDeviceModalOpen(true)}
              className="touch-btn px-5 rounded-xl bg-sky-600 text-white text-sm font-semibold"
            >
              Open Device Picker
            </button>
          </div>
        )}
      </main>

      {/* Portrait Bottom Navigation Tabs */}
      <nav className="flex md:hidden items-center justify-around bg-zinc-900 border-t border-zinc-800 pb-safe shrink-0">
        {(
          [
            { id: 'code', label: 'Code', icon: Code2 },
            { id: 'serial', label: 'Serial', icon: Terminal },
            { id: 'studio', label: 'Studio', icon: LayoutGrid },
            { id: 'devices', label: 'Devices', icon: Radio },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobileTab(id)}
            className={`touch-btn flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
              mobileTab === id ? 'text-sky-400' : 'text-zinc-400'
            }`}
          >
            <Icon className="w-5 h-5" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <DevicePickerModal open={deviceModalOpen} onClose={() => setDeviceModalOpen(false)} />

      <OtaWizardModal
        open={otaModalOpen}
        fqbn={boardFqbn}
        onClose={() => setOtaModalOpen(false)}
      />
    </div>
  );
}
