import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import { getErrorMessage } from '@/lib/app-toast';
import { scanSound } from '@/lib/scan-sound';
import { useCompanyBranding } from '@/modules/companies';
import {
  itemLabelsApi,
  type IntakeCheckItem,
  type LabelCheck,
  type LabelChecklistItem,
  type LabelProofStep,
  type LabelScanMethod,
} from '@/modules/item-labels';
import { CameraScanDialog } from './CameraScanDialog';
import { AcceptedRow, IntakeRemainingList, ScanStopCard } from './IntakeScanReview';

interface Target {
  orderId: string;
  /** Bitta buyum amali; berilmasa buyurtmaning hamma yorliqli buyumi. */
  itemId?: string;
  step: LabelProofStep;
}

interface Session extends Target {
  items: LabelChecklistItem[];
  need: string[];
  run: () => void;
}

/** «№ 10-1 skanerlandi» va «Bekor qilish» shuncha turadi. */
const UNDO_MS = 5000;

/**
 * Bosqich tugmasi oldidan skaner: odam buyumni skanerlaydi, keyin odatdagi oyna
 * ochiladi. Oyna ICHIDA emas, OLDIN: ochiq oyna kod maydoniga fokus bermasdi.
 * Yakuniy qaror serverda (`assertItemProof` / `assertOrderProof`), bu faqat yo'l.
 * Yorliq majburiy bo'lmagan buyurtmada `run` darhol ishlaydi.
 *
 * Qabuldan farqi: yorliq qabulda tekshirilgan, shuning uchun har buyumga «Ha»
 * bosilmaydi — kod tekshiriladi (`proof-check`, yozmaydi), mos bo'lsa darhol
 * yoziladi va bir necha soniya «Bekor qilish» turadi. Muammo (boshqa buyurtma,
 * boshqa buyum, chiqib ketgan buyum) — skaner to'xtaydi, odam o'qiydi.
 */
export function useLabelGate() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { data: branding } = useCompanyBranding();
  const [session, setSession] = useState<Session | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const doneRef = useRef<string[]>([]);
  const [stop, setStop] = useState<Exclude<LabelCheck, { status: 'ok' }> | null>(null);
  const [last, setLast] = useState<{ item: IntakeCheckItem; undone: boolean } | null>(null);
  const [undoing, setUndoing] = useState(false);

  useEffect(() => {
    if (!last) return;
    const id = window.setTimeout(() => setLast(null), UNDO_MS);
    return () => window.clearTimeout(id);
  }, [last]);

  const markDone = (next: string[]) => {
    doneRef.current = next;
    setDone(next);
  };

  const close = () => {
    setSession(null);
    setStop(null);
    setLast(null);
  };

  const guard = async (target: Target, run: () => void) => {
    if (branding?.itemLabelsEnabled !== true) return run();
    const data = await client.fetchQuery({
      queryKey: ['orders', 'labels', target.orderId],
      queryFn: () => itemLabelsApi.checklist(target.orderId),
      staleTime: 0,
    });
    const items = data.items.filter(
      (i) => i.printed && (!target.itemId || i.id === target.itemId),
    );
    if (!data.required || items.length === 0) return run();
    // Har amal oldidan YANGIDAN skaner: oldingi (bekor qilingan) urinishning
    // isboti hisobga olinmaydi — server ham isbotni bir marta ishlatadi.
    markDone([]);
    setStop(null);
    setLast(null);
    setSession({ ...target, items, need: items.map((i) => i.id), run });
  };

  const finishIfDone = (s: Session, next: string[]) => {
    if (next.length < s.need.length) return false;
    close();
    s.run();
    return true;
  };

  const onSubmit = async (code: string, method: LabelScanMethod) => {
    const s = session;
    if (!s) return;
    let check: LabelCheck;
    try {
      check = await itemLabelsApi.proofCheck(s.orderId, {
        code,
        step: s.step,
        itemId: s.itemId,
      });
    } catch (error) {
      scanSound('warn');
      throw error;
    }
    if (check.status === 'already' && doneRef.current.includes(check.item.itemId)) {
      // Shu oynada skanerlangan yorliq ramkada qolgan — jim.
      return;
    }
    // «already» — oldingi urinishdan qolgan isbot: hozir qo'lda skanerlandi,
    // demak bu yangi isbot (vaqti yangilanadi).
    if (check.status !== 'ok' && check.status !== 'already') {
      scanSound('warn');
      setLast(null);
      setStop(check);
      return;
    }
    const found = await itemLabelsApi.proof(s.orderId, {
      code,
      method,
      step: s.step,
      itemId: s.itemId,
    });
    scanSound('ok');
    const next = [...new Set([...doneRef.current, found.itemId])];
    if (finishIfDone(s, next)) return;
    markDone(next);
    setLast({ item: check.item, undone: false });
  };

  const undo = async () => {
    if (!session || !last || last.undone) return;
    setUndoing(true);
    try {
      await itemLabelsApi.proofUndo(session.orderId, {
        itemId: last.item.itemId,
        step: session.step,
      });
      markDone(doneRef.current.filter((id) => id !== last.item.itemId));
      setLast({ ...last, undone: true });
    } catch (error) {
      // Bekor qilib bo'lmadi — sababi skaner kartasida, isbot o'z joyida.
      scanSound('warn');
      setLast(null);
      setStop({
        status: 'problem',
        item: last.item,
        problem: getErrorMessage(error) ?? t('itemLabels.cameraBad'),
      });
    } finally {
      setUndoing(false);
    }
  };

  const expected = session?.itemId
    ? session.items.find((i) => i.id === session.itemId)?.shortId
    : undefined;

  const gate = session ? (
    <CameraScanDialog
      open
      closeAsCancel
      title={t(`itemLabels.step.${session.step}`)}
      progress={
        session.need.length > 1
          ? { done: done.length, total: session.need.length }
          : undefined
      }
      paused={!!stop}
      panel={
        stop ? (
          <ScanStopCard result={stop} expectedShortId={expected} onDismiss={() => setStop(null)} />
        ) : undefined
      }
      list={
        <>
          {last ? (
            <AcceptedRow
              item={last.item}
              undone={last.undone}
              busy={undoing}
              onUndo={() => void undo()}
            />
          ) : null}
          <IntakeRemainingList
            items={session.items.map((i) => ({ ...i, scanned: done.includes(i.id) }))}
          />
        </>
      }
      onClose={close}
      onSubmit={onSubmit}
    />
  ) : null;

  return { guard, gate };
}
