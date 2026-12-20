import { useNavigate } from 'react-router-dom';
import { useLabelGate } from '@/components/item-labels/useLabelGate';
import { useTranslation } from '@/i18n';
import { useChangeItemWork } from '@/modules/item-works';
import { useStartPackaging, type NextJob } from '@/modules/orders';

/**
 * «Tugatib, dazmolni boshlash»: keyingi ishi ham o'ziniki bo'lgan xodim buyumni
 * navbatdan qayta izlamaydi (egasi, 2026-12-20). Ikki alohida amal ketma-ket:
 * ikkinchisi rad etilsa ham (davomat, tarif) birinchisi haqiqatan tugagan.
 */
export function useNextJob(handPath?: string) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const work = useChangeItemWork();
  const pack = useStartPackaging();
  const gate = useLabelGate();

  const nameOf = (job: NextJob) => (job.kind === 'pack' ? t('washLines.job.pack') : (job.name ?? '')).toLowerCase();

  /** `finish` muvaffaqiyatsiz bo'lsa `false` qaytaradi — keyingi ish boshlanmaydi. */
  const run = (item: { orderId: string; itemId: string }, job: NextJob, finish: () => Promise<boolean>) => {
    const both = async () => {
      if (!(await finish())) return;
      try {
        if (job.kind === 'pack') await pack.mutateAsync({ itemId: item.itemId });
        else if (job.workId) await work.mutateAsync({ itemId: item.itemId, workId: job.workId, step: 'start' });
        if (handPath) navigate(handPath);
      } catch {
        // Sababi xabarda chiqdi (`onError`); buyum keyingi ish navbatida turibdi.
      }
    };
    if (job.kind !== 'pack') return void both();
    // Yorliq skaneri majburiy bo'lsa — avval skaner: keyin rad etilsa ish yarim qolardi.
    void gate.guard({ ...item, step: 'pack_start' }, () => void both());
  };

  return {
    run,
    nameOf,
    label: (job: NextJob) =>
      job.kind === 'pack' ? t('itemWorks.finishAndPack') : t('itemWorks.finishAndStart', { name: nameOf(job) }),
    busy: work.isPending || pack.isPending,
    gate: gate.gate,
  };
}
