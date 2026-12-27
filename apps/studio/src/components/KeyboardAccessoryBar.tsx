import React from 'react';
import { Undo2, Redo2, Minus, Plus } from 'lucide-react';

interface KeyboardAccessoryBarProps {
  onInsert: (text: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
}

const KEYS: Array<{ label: string; insert: string }> = [
  { label: '{', insert: '{' },
  { label: '}', insert: '}' },
  { label: '(', insert: '(' },
  { label: ')', insert: ')' },
  { label: ';', insert: ';' },
  { label: '=', insert: '=' },
  { label: '"', insert: '"' },
  { label: '//', insert: '// ' },
  { label: 'Tab', insert: '  ' },
];

export const KeyboardAccessoryBar: React.FC<KeyboardAccessoryBarProps> = ({
  onInsert,
  onUndo,
  onRedo,
  fontSize,
  onFontSizeChange,
}) => {
  return (
    <div className="flex items-center gap-1 overflow-x-auto bg-zinc-900 border-t border-zinc-800 px-2 py-1 shrink-0">
      {KEYS.map((k) => (
        <button
          key={k.label}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert(k.insert)}
          className="touch-btn px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 active:bg-sky-600 text-zinc-100 font-mono text-sm font-medium shrink-0 transition-colors"
        >
          {k.label}
        </button>
      ))}
      <div className="w-px h-7 bg-zinc-700 mx-1 shrink-0" />
      <button
        type="button"
        title="Undo"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onUndo}
        className="touch-btn flex items-center justify-center rounded-lg bg-zinc-800 hover:bg-zinc-700 active:bg-sky-600 text-zinc-200 shrink-0"
      >
        <Undo2 className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Redo"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onRedo}
        className="touch-btn flex items-center justify-center rounded-lg bg-zinc-800 hover:bg-zinc-700 active:bg-sky-600 text-zinc-200 shrink-0"
      >
        <Redo2 className="w-4 h-4" />
      </button>
      <div className="w-px h-7 bg-zinc-700 mx-1 shrink-0" />
      <button
        type="button"
        title="Decrease font size"
        onClick={() => onFontSizeChange(fontSize - 1)}
        className="touch-btn flex items-center justify-center rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 shrink-0"
      >
        <Minus className="w-4 h-4" />
      </button>
      <span className="text-xs font-mono text-zinc-400 px-1 shrink-0">{fontSize}px</span>
      <button
        type="button"
        title="Increase font size"
        onClick={() => onFontSizeChange(fontSize + 1)}
        className="touch-btn flex items-center justify-center rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 shrink-0"
      >
        <Plus className="w-4 h-4" />
      </button>
    </div>
  );
};
