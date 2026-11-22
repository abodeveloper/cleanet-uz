import { useState } from 'react';
import { api } from '@/api';
import { queryClient } from '@/lib/query-client';
import { appToast } from '@/lib/app-toast';

export interface HandoverCheckState {
  check: 'ok' | 'objection' | null;
  itemIds: string[];
  reason: string;
  note: string;
}

const EMPTY: HandoverCheckState = { check: null, itemIds: [], reason: '', note: '' };

/**
 * Topshirishda mijoz e'tirozi — haydovchi, sexdan beruvchi va usta oynasida.
 * «Hammasi joyida» — faqat belgi, HECH NARSANI yopmaydi (bot bahosi va sifat
 * qo'ng'irog'i odatdagidek ketadi); «E'tirozi bor» — shikoyat DARHOL ochiladi.
 * Tanlov majburiy emas: topshirish to'xtamasin.
 */
export function useHandoverCheck(open: boolean) {
  const [state, setState] = useState<HandoverCheckState>(EMPTY);
  // Oyna har ochilganda — toza (effektsiz: oldingi holat bilan solishtirib).
  const [tried, setTried] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setState(EMPTY);
      setTried(false);
    }
  }
  const invalid = state.check === 'objection' && !state.reason && !state.note.trim();
  /** Yuborishdan oldin: e'tirozda sabab yo'q bo'lsa — xatoni ko'rsatib to'xtatadi. */
  const guard = () => {
    if (!invalid) return true;
    setTried(true);
    return false;
  };
  /** Xato faqat yuborishga urinilgandan keyin (bosilishi bilan emas). */
  const error = tried && invalid;
  /** Topshirish MUVAFFAQIYATLI bo'lgach chaqiriladi; xato topshirishni yiqitmaydi. */
  const send = async (orderId: string) => {
    if (state.check === 'ok') {
      await api.post('/quality-complaints/handover-ok', { orderId }).catch(() => undefined);
      return;
    }
    if (state.check !== 'objection') return;
    try {
      await api.post('/quality-complaints/staff', {
        orderId,
        kind: 'handover',
        ...(state.reason ? { reason: state.reason } : {}),
        ...(state.note.trim() ? { note: state.note.trim() } : {}),
        itemIds: state.itemIds,
      });
      void queryClient.invalidateQueries({ queryKey: ['quality-complaints'] });
      appToast.success('qualityComplaints.toast.handoverLogged');
    } catch (e) {
      appToast.fromError(e);
    }
  };
  return { state, setState, guard, error, send };
}

