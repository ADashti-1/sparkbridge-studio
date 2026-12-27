import { create } from 'zustand';
import type { WidgetSchema } from '@sparkbridge/hardware-protocol';

interface StudioState {
  widgets: WidgetSchema[];
  editMode: boolean;
  setEditMode: (editMode: boolean) => void;
  addWidget: (widget: WidgetSchema) => void;
  removeWidget: (id: string) => void;
  setWidgets: (widgets: WidgetSchema[]) => void;
}

export const useStudioStore = create<StudioState>((set) => ({
  widgets: [],
  editMode: true,
  setEditMode: (editMode) => set({ editMode }),
  addWidget: (widget) => set((s) => ({ widgets: [...s.widgets, widget] })),
  removeWidget: (id) => set((s) => ({ widgets: s.widgets.filter((w) => w.id !== id) })),
  setWidgets: (widgets) => set({ widgets }),
}));
