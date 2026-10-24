import { shiftDay } from "@/modules/driver-tracking";
import { useFormatDate, useTranslation } from "@/i18n";

/** «Bugun» / «Kecha» / sana — kun tanlovi ham, xarita yorlig'i ham bir xil aytsin. */
export function useDayLabel(day: string, today: string) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  if (day === today) return t("vehicles.day.today");
  if (day === shiftDay(today, -1)) return t("vehicles.day.yesterday");
  return formatDateAbsolute(day);
}
