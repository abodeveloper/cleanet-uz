import { useLocation } from 'react-router-dom';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useAssistantUiStore } from '@/stores/assistant-ui-store';
import { useSidebarStore } from '@/stores/sidebar-store';

const PANEL_WIDTH = 416;
const PANEL_WIDTH_EXPANDED = 704;
const SIDEBAR_WIDTH = 280;
const SIDEBAR_WIDTH_COLLAPSED = 72;
/** Sahifaga shundan kam joy qolsa panel yoniga emas, ustiga ochiladi. */
const MIN_CONTENT_WIDTH = 720;

/**
 * AI paneli kompyuterda o'ng chetda, header ostida. Joy yetsa sahifa TORAYADI
 * (`docked`): odam ko'pincha ekrandagi raqam haqida so'raydi, suzuvchi oyna
 * esa aynan jadvalning o'ng ustunlarini yopardi (rahbar, 2026-12-18).
 */
export function useAssistantDock() {
  const { pathname } = useLocation();
  const open = useAssistantUiStore((s) => s.open);
  const expanded = useAssistantUiStore((s) => s.expanded);
  const collapsed = useSidebarStore((s) => s.collapsed);
  const width = expanded ? PANEL_WIDTH_EXPANDED : PANEL_WIDTH;
  const sidebar = collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH;
  const fits = useMediaQuery(
    `(min-width: ${sidebar + width + MIN_CONTENT_WIDTH}px)`,
  );
  const docked = open && fits && !pathname.startsWith('/assistant');
  return { width, docked };
}
