import { useEffect, useRef, useState } from 'react';
import { useTranslation } from '@/i18n';
import { usePrintLocale } from './use-print-locale';
import { getErrorMessage } from '@/lib/app-toast';
import { printItemLabels } from '@/lib/print-item-labels';
import { scanSound } from '@/lib/scan-sound';
import {
  itemLabelsApi,
  useLabelScan,
  useReissueLabel,
  type IntakeCheck,
  type IntakeCheckItem,
  type LabelScanMethod,
} from '@/modules/item-labels';

type Review =
  | { kind: 'check'; code: string; method: LabelScanMethod; result: IntakeCheck }
  | {
      kind: 'mismatch';
      code: string;
      method: LabelScanMethod;
      item: IntakeCheckItem;
      reprinted: boolean;
    };

/**
 * Sexga qabulda skaner — o'qish va QABUL alohida. Kod o'qilganda server hech
 * narsa yozmaydi, ekranda buyum kartasi chiqadi: odam qo'lidagi gilam
 * yorliqdagiga mosligini ko'radi va «Ha, shu buyum» yoki «Mos emas» bosadi.
 * Yorliqni haydovchi mijoz uyida yopishtiradi — boshqa gilamga yopishgani
 * faqat shu yerda ushlanadi. Keyingi bosqichlar (`useLabelGate`) tasdiqsiz.
 */
export function useIntakeReview(orderId: string) {
  const { t } = useTranslation();
  const printLocale = usePrintLocale();
  const scan = useLabelScan(orderId, 'intake');
  const reissue = useReissueLabel(orderId);
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<string | null>(null);
  const lastAccepted = useRef<string | null>(null);

  useEffect(() => {
    if (!accepted) return;
    const id = window.setTimeout(() => setAccepted(null), 3000);
    return () => window.clearTimeout(id);
  }, [accepted]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      scanSound('warn');
      setError(getErrorMessage(e) ?? t('itemLabels.cameraBad'));
    } finally {
      setBusy(false);
    }
  };

  return {
    review,
    busy,
    error,
    accepted,
    /** Kod topilmasa xato chaqiruvchiga — u o'z maydoni ostida ko'rsatadi. */
    check: async (code: string, method: LabelScanMethod) => {
      try {
        const result = await itemLabelsApi.intakeCheck(orderId, code, method);
        // Hozirgina qabul qilingan yorliq ramkada qolgan — karta chiqarmaymiz.
        if (result.status === 'already' && result.item.itemId === lastAccepted.current) return;
        scanSound(result.status === 'ok' ? 'ok' : 'warn');
        setError(null);
        setAccepted(null);
        setReview({ kind: 'check', code, method, result });
      } catch (e) {
        scanSound('warn');
        throw e;
      }
    },
    confirm: () =>
      run(async () => {
        if (review?.kind !== 'check' || review.result.status !== 'ok') return;
        const done = await scan.mutateAsync({ code: review.code, method: review.method });
        lastAccepted.current = done.itemId;
        setAccepted(done.shortId);
        setReview(null);
      }),
    mismatch: () =>
      run(async () => {
        if (review?.kind !== 'check' || review.result.status !== 'ok') return;
        await itemLabelsApi.intakeMismatch(orderId, review.code, review.method);
        setReview({
          kind: 'mismatch',
          code: review.code,
          method: review.method,
          item: review.result.item,
          reprinted: false,
        });
      }),
    reprint: () =>
      run(async () => {
        if (review?.kind !== 'mismatch') return;
        const labels = await reissue.mutateAsync({
          itemId: review.item.itemId,
          reason: t('itemLabels.review.mismatchReason'),
        });
        await printItemLabels(labels, printLocale);
        setReview({ ...review, reprinted: true });
      }),
    /** «Mos emas» xato bosilgan bo'lsa — kartaga qaytadi. */
    back: () => {
      if (review?.kind !== 'mismatch' || review.reprinted) return;
      setError(null);
      setReview({
        kind: 'check',
        code: review.code,
        method: review.method,
        result: { status: 'ok', item: review.item },
      });
    },
    dismiss: () => {
      setReview(null);
      setError(null);
    },
  };
}

export type IntakeReviewState = ReturnType<typeof useIntakeReview>;
