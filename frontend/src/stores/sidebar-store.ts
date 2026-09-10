import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SidebarState {
  collapsed: boolean;
  toggle: () => void;
  setCollapsed: (collapsed: boolean) => void;
}

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set) => ({
      collapsed: false,
      toggle: () => set((s) => ({ collapsed: !s.collapsed })),
      setCollapsed: (collapsed) => set({ collapsed }),
    }),
    // Kalit ataylab 'smartwash-' bo'lib qoladi: brend nomi o'zgargani bilan
    // uni almashtirish saqlangan holatni yo'qotadi (CLAUDE.md — «Brend nomi»).
    { name: 'smartwash-sidebar' },
  ),
);

export const SIDEBAR_WIDTH_EXPANDED = 252;
export const SIDEBAR_WIDTH_COLLAPSED = 72;
