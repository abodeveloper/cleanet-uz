import { useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { InfoCallout, UserAvatar } from '@/components/common';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { ALL_LINES, isSeparateLine, jobColumns, lineWorkers, useChangeWashLines, type WashLinesOverview } from '@/modules/services';
import { JOB_ICON, JOB_ON, type JobTone } from './job-tone';
import { WashLineWorkerDialog } from './WashLineWorkerDialog';

type Worker = WashLinesOverview['workers'][number];
type Grants = Pick<Worker, 'wash' | 'pack' | 'works'>;
type Job = { key: string; tone: JobTone; label: string; has: (w: Grants) => boolean; flip: (w: Grants) => Grants };

const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((x) => x !== key) : [...list, key]);

/**
 * Bo‘limdagi ishlar ish tartibida: yuvish, qo‘shimcha ishlar, qadoqlash.
 * Bo‘limsiz buyumlarda faqat qo‘shimcha ish — ularni yuvish/qadoqlash hammaga
 * ochiq (`jobColumns`). Bir xil nomli ish bir necha buyumda bo‘lsa, buyum
 * nomi qo‘shiladi: «Dazmol · parda».
 */
function columnJobs(data: WashLinesOverview, lineId: string | null, t: (k: string) => string): Job[] {
  const key = data.lines.length ? lineId : ALL_LINES;
  const column = jobColumns(data).find((c) => c.lineId === key);
  if (!column) return [];
  const same = (name: string) => column.works.filter((w) => w.name === name).length > 1;
  const side = (job: 'wash' | 'pack'): Job[] =>
    column.lineId
      ? [{
          key: job,
          tone: job,
          label: t(`washLines.job.${job}`),
          has: (w) => w[job].includes(column.lineId!),
          flip: (w) => ({ ...w, [job]: toggle(w[job], column.lineId!) }),
        }]
      : [];
  return [
    ...side('wash'),
    ...column.works.map((x): Job => ({
      key: x.grant,
      tone: 'work',
      label: same(x.name) ? `${x.name} (${x.kind.toLowerCase()})` : x.name,
      has: (w) => w.works.includes(x.grant),
      flip: (w) => ({ ...w, works: toggle(w.works, x.grant) }),
    })),
    ...side('pack'),
  ];
}

/**
 * Bo‘lim sahifasidagi «Xodimlar»: har xodim qatorida ishlari tugma bo‘lib
 * turadi, bosilsa shu zahoti saqlanadi (maket «Tsex sozlamalari», egasi
 * 2026-12-21). Ilgari har xodim uchun oyna ochilardi — bo‘limni bir qarashda
 * ko‘rib bo‘lmasdi. Server qoidasi o‘zgarmagan: «alohida» bo‘limda yangi
 * yuvish+qadoqlash jufti va hech ishi qolmagan xodim rad etiladi — bu yerda
 * so‘rov yuborilmay oldindan aytiladi.
 */
export function LineStaff({ data, lineId }: { data: WashLinesOverview; lineId: string | null }) {
  const { t } = useTranslation();
  const change = useChangeWashLines();
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null);
  const jobs = columnJobs(data, lineId, t);
  const workers = lineWorkers(data, lineId);
  const colId = data.lines.length ? lineId : ALL_LINES;
  const separate = colId ? isSeparateLine(data, colId) : false;

  const press = (worker: Worker, job: Job) => {
    const next = job.flip(worker);
    const pair = (g: Grants) => !!colId && g.wash.includes(colId) && g.pack.includes(colId);
    if (separate && pair(next) && !pair(worker)) {
      setNotice({ id: worker.id, text: t('washLines.policyPickOne') });
      return;
    }
    if (!next.wash.length && !next.pack.length && !next.works.length) {
      setNotice({ id: worker.id, text: t('washLines.lastJob') });
      return;
    }
    setNotice(null);
    change.mutate({ kind: 'worker', id: worker.id, ...next });
  };

  if (!workers.length) return <p className="text-sm text-muted-foreground">{t('washLines.nobody')}</p>;
  return (
    <ul className="-my-3 divide-y divide-border/70">
      {workers.map((w) => {
        const both = !!colId && w.wash.includes(colId) && w.pack.includes(colId);
        return (
          <li key={w.id} data-worker={w.fullName} className="space-y-2 py-3">
            <div className="space-y-2.5">
              <span className="flex min-w-0 flex-1 items-center gap-3">
                <UserAvatar fullName={w.fullName} avatarUrl={w.avatarUrl} className="size-9 shrink-0" />
                <span className="min-w-0 text-sm font-semibold">
                  {w.fullName}
                  {separate && both ? (
                    <span className="ml-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">{t('washLines.bothShort')}</span>
                  ) : null}
                </span>
              </span>
              {/* Tugmalar ism ostida: yonma-yon turganda tor ustunda ism ezilib qolardi.
                  Eni yozuviga qarab: teng ustunlarda «Qadoqlash» bo‘sh joy turib
                  «Qadoq…» bo‘lib kesilardi (egasi, 2026-12-23). Ishlar hamma
                  qatorda bir xil, shuning uchun tugmalar baribir tik tekis turadi. */}
              <div className="flex flex-wrap gap-1.5 sm:pl-12">
                {jobs.map((job) => {
                  const on = job.has(w);
                  const Icon = on ? Check : JOB_ICON[job.tone];
                  return (
                    <button
                      key={job.key}
                      type="button"
                      aria-pressed={on}
                      disabled={change.isPending}
                      onClick={() => press(w, job)}
                      className={cn(
                        'inline-flex min-h-10 min-w-24 max-w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60',
                        on ? JOB_ON[job.tone] : 'border-border bg-card text-muted-foreground hover:bg-muted/60',
                      )}
                    >
                      <Icon className="size-3.5 shrink-0" aria-hidden />
                      <span className="min-w-0 break-words">{job.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {notice?.id === w.id ? <InfoCallout tone="warning">{notice.text}</InfoCallout> : null}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * «Xodim qo‘shish»: bo‘limda hali ishi yo‘q tsex xodimlari. Tanlangani uchun
 * o‘sha xodim oynasi ochiladi — u yerda qaysi bo‘limda nima qilishi belgilanadi.
 */
export function AddLineWorkerDialog({
  data,
  lineId,
  onClose,
}: {
  data: WashLinesOverview;
  lineId: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<Worker | null>(null);
  const inLine = new Set(lineWorkers(data, lineId).map((w) => w.id));
  const others = data.workers.filter((w) => !inLine.has(w.id));
  if (picked) return <WashLineWorkerDialog data={data} worker={picked} onClose={onClose} />;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('washLines.addWorker')}</DialogTitle>
          <DialogDescription>{t('washLines.addWorkerHint')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {others.length ? (
            <ul className="-mx-2">
              {others.map((w) => (
                <li key={w.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(w)}
                    className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  >
                    <UserAvatar fullName={w.fullName} avatarUrl={w.avatarUrl} className="size-8 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{w.fullName}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t('washLines.everyoneHere')}</p>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
