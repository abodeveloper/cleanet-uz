import { formatPlate } from "@/modules/driver-tracking";
import { cn } from "@/lib/utils";

/**
 * Davlat raqami — O'zbekiston raqam LAVHASIDEK: oq fon, qora ramka, chapda
 * viloyat kodi, o'ngda bayroq va «UZ». Xom «85A141AA» kulrang matn bo'lib
 * nomdan ajralmasdi va o'qilmasdi (foydalanuvchi ko'rsatgan). Lavha har
 * mavzuda OQ — haqiqiy raqam ham shunday, ko'z uni darrov taniydi.
 * Tanilmagan shakl (eski, chet el) — oddiy ramkada, o'zgarmasdan.
 */
export function PlateNumber({
  value,
  size = "sm",
  className,
}: {
  value: string | null | undefined;
  size?: "sm" | "md";
  className?: string;
}) {
  const plate = formatPlate(value);
  if (!plate) return null;
  const md = size === "md";
  return (
    <span
      title={plate.text}
      className={cn(
        "inline-flex shrink-0 items-stretch overflow-hidden rounded-[5px] border border-neutral-800 bg-white font-mono font-bold leading-none text-neutral-900 shadow-sm",
        md ? "h-7 text-sm" : "h-5 text-[11px]",
        className,
      )}
    >
      {plate.region ? (
        <span
          className={cn(
            "flex items-center border-r border-neutral-800",
            md ? "px-1.5" : "px-1",
          )}
        >
          {plate.region}
        </span>
      ) : null}
      <span
        className={cn(
          "flex items-center whitespace-nowrap tracking-wide",
          md ? "px-2" : "px-1.5",
        )}
      >
        {plate.body}
      </span>
      {plate.region ? (
        <span
          className={cn(
            "flex flex-col items-center justify-center gap-px border-l border-neutral-800",
            md ? "px-1" : "px-0.5",
          )}
          aria-hidden
        >
          <Flag md={md} />
          <span className={md ? "text-[8px]" : "text-[6px]"}>UZ</span>
        </span>
      ) : null}
    </span>
  );
}

/** O'zbekiston bayrog'i — ko'k, oq, yashil (qizil chiziqlar shu o'lchamda ko'rinmaydi). */
function Flag({ md }: { md: boolean }) {
  return (
    <span
      className={cn(
        "flex flex-col overflow-hidden rounded-[1px] ring-1 ring-neutral-300",
        md ? "h-2 w-3" : "h-1.5 w-2",
      )}
    >
      <span className="flex-1 bg-[#0099b5]" />
      <span className="flex-1 bg-white" />
      <span className="flex-1 bg-[#1eb53a]" />
    </span>
  );
}
