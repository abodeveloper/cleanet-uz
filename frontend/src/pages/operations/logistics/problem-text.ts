import { useFormatDate, useTranslation } from "@/i18n";
import {
  attentionText,
  type DeskProblem,
  type LogisticsProblemHolder,
  type ProblemGroup,
} from "@/modules/operations";
import { formatTimeOf } from "@/modules/attendance";
import { upperFirst } from "@/modules/text/join-text";
import { businessDayKey } from "@/modules/orders/utils/time-window";
import { L, useDuration } from "./logistics-hooks";

const S = `${L}.solve`;

/** Guruh sarlavhasi va qator matnlari — bitta joyda, uchala ko'rinish bir xil gapirsin. */
export function useProblemText() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const duration = useDuration();

  const longest = (g: ProblemGroup) => Math.max(...g.problems.map((p) => p.item?.minutes ?? 0));

  const group = (g: ProblemGroup) => ({
    title: t(`${S}.group.${g.kind}.title`, { count: g.problems.length }),
    hint: t(`${S}.group.${g.kind}.hint`, { duration: duration(longest(g)) }),
  });

  /**
   * Nima bo'lgani — bitta jumla. `alone` — qator guruhsiz turibdi: muammo nomi
   * sarlavhada yozilmagan, shuning uchun jumlaning o'ziga qo'shiladi.
   */
  const fact = (p: DeskProblem, alone: boolean): string => {
    if (p.failed) {
      const at = p.failed.failedAt;
      const today = businessDayKey(new Date(at)) === businessDayKey(new Date());
      const when = today
        ? t(`${S}.fact.visitedAt`, { time: formatTimeOf(at) })
        : t(`${S}.fact.visitedOn`, { when: formatDateTime(at) });
      return alone ? t(`${S}.fact.notFound`, { when }) : upperFirst(when);
    }
    const time = duration(p.item?.minutes ?? 0);
    switch (p.kind) {
      case "unassigned_overdue":
        return t(alone ? `${S}.fact.unassignedLate` : `${S}.fact.late`, { duration: time });
      case "driver_overdue":
        return t(`${S}.fact.late`, { duration: time });
      case "stuck_en_route":
        return t(`${S}.fact.onRoad`, { duration: time });
      case "stuck_in_van":
        return p.item?.overnight
          ? t(`${S}.fact.inVanOvernight`)
          : t(p.order?.phase === "delivery" ? `${S}.fact.inVanDelivery` : `${S}.fact.inVanPickup`, {
              duration: time,
            });
      case "stuck_handover":
        return t(p.item?.step === "returning" ? `${S}.fact.returning` : `${S}.fact.handedOver`, {
          duration: time,
        });
      case "return_request":
        return t(`${S}.fact.wantsBack`);
      case "missing_coords":
        return t(`${S}.fact.noPin`);
      case "absent_holds":
        // Raqamlar ro'yxati qatorga sig'maydi — ular haydovchi panelida.
        return t(`${S}.fact.holds`, { count: p.item?.orderNumbers?.length ?? 0 });
      default:
        return p.item ? attentionText(p.item, t, duration).detail : "";
    }
  };

  /** Haydovchi haqidagi muammoda sarlavha — kim va nima bo'lgani. */
  const driverTitle = (p: DeskProblem) => (p.item ? attentionText(p.item, t, duration).title : "");

  /** «Ofisda, 18 daqiqa» / «Sizda, 18 daqiqa» / «Haydovchiga 12 daqiqa oldin aytilgan». */
  const holder = (h: LogisticsProblemHolder) => {
    const who = h.me ? "me" : h.party;
    return h.minutes == null
      ? t(`${S}.holder.${who}`)
      : t(`${S}.holder.${who}For`, { duration: duration(h.minutes) });
  };

  return { group, fact, driverTitle, holder };
}
