import { create } from 'zustand';

/** The quick-add sheet is opened from the tab bar's centre ✚ (phones) or the floating ✚ (wide screens). */
export const useQuickAddStore = create<{ open: boolean; setOpen: (open: boolean) => void }>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));
