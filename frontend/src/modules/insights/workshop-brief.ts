import { formatDurationMinutes } from '@/lib/stage-duration';
import type { WorkshopAnalysis } from './types';

type T = (key: string, params?: Record<string, string | number>) => string;

/**
 * Bo'lim tahlili so'z bilan: qayerda kutyapti → qancha → nega → nima qilish
 * kerak. AI matni bo'lmasa (o'chiq, hisob tugagan, javob rad etilgan) karta shu
 * matnni ko'rsatadi, shuning uchun u o'zicha to'liq.
 */
export function workshopBriefText(analysis: WorkshopAnalysis, t: T): string {
  const B = 'workshopBrief';
  if (analysis.status === 'thin') return t(`${B}.thin`);
  const time = (minutes: number) => formatDurationMinutes(minutes, t);
  const { main, queue, absence, advice, days } = analysis;
  const base = {
    days,
    count: main.count,
    total: time(main.totalMinutes),
    kind: main.kindName,
    item: main.kindName.toLowerCase(),
  };
  const parts: string[] = [];
  if (queue?.few) {
    parts.push(
      t(`${B}.few.${queue.job.type}`, {
        kind: main.kindName,
        work: (queue.job.workName ?? '').toLowerCase(),
      }),
      t(`${B}.timeFew`, {
        ...base,
        few: queue.few.count,
        long: time(queue.few.waitMinutes),
        usual: time(queue.few.usualMinutes),
      }),
    );
  } else if (queue) {
    parts.push(
      t(`${B}.queue.${queue.job.type}`, {
        kind: main.kindName,
        work: (queue.job.workName ?? '').toLowerCase(),
      }),
      t(`${B}.timeQueue`, { ...base, part: time(queue.waitMinutes) }),
    );
  } else if (analysis.status === 'unclear') {
    parts.push(t(`${B}.time`, base), t(`${B}.unclear`, { part: time(main.dryingMinutes) }));
  } else {
    // Vaqtning yarmidan ko'pi quritish bo'lsa aytiladi: aks holda «nega uzoq»
    // degan savol ochiq qoladi.
    const drying =
      !main.dryingUnknown && main.dryingMinutes * 2 >= main.totalMinutes && main.dryingMinutes > 0;
    parts.push(
      t(`${B}.ok`),
      t(`${B}.${drying ? 'timeDrying' : 'time'}`, {
        ...base,
        part: time(main.dryingMinutes),
      }),
    );
  }
  if (analysis.workHoursOnly) parts.push(t(`${B}.noNight`));
  if (absence) {
    parts.push(
      t(`${B}.absence`, {
        name: absence.worker,
        away: time(absence.awayMinutes),
        other: time(absence.otherMinutes),
      }),
    );
  }
  if (advice?.type === 'set_drying') {
    parts.push(t(`${B}.setDrying`));
  } else if (advice) {
    parts.push(
      t(`${B}.only`, { name: advice.only }),
      advice.type === 'grant' ? t(`${B}.grant`, { name: advice.worker }) : t(`${B}.grantAny`),
    );
  }
  return parts.join(' ');
}
