import { Pause, Play, X } from "lucide-react";
import {
  PLAYBACK_SPEEDS,
  ROUTE_BAND_COLOR,
  speedBand,
  type PlaybackFrame,
  type PlaybackSpeed,
} from "@/modules/driver-tracking";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";

const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const hmFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});

const SPEEDS = Object.keys(PLAYBACK_SPEEDS) as PlaybackSpeed[];

/**
 * Yo'lni qayta o'ynatish paneli (xarita ichida, pastda — to'liq ekranda
 * ham), video pleyer naqshida: dumaloq ▶/⏸, joriy vaqt va TEZLIK (yo'l
 * chizig'i rangida — sekin/oddiy/tez), surgich ostida kun boshi va oxiri,
 * ko'rish tezligi — BITTA tugma «1× → 4× → 12×». Avval «Sekin / O'rta /
 * Tez» uch tugmasi edi: xaritadagi «Sekin (tirbandlik)» bilan to'qnashib,
 * mashina tezligimi yoki ko'rish tezligimi — bilinmasdi.
 */
export function RoutePlaybackBar({
  frame,
  index,
  total,
  playing,
  speed,
  startAt,
  endAt,
  speedLimitKmh = null,
  onIndex,
  onPlaying,
  onSpeed,
  onClose,
}: {
  frame: PlaybackFrame;
  index: number;
  total: number;
  playing: boolean;
  speed: PlaybackSpeed;
  /** Kun yo'lining boshi va oxiri — surgich ostida. */
  startAt?: string | null;
  endAt?: string | null;
  speedLimitKmh?: number | null;
  onIndex: (i: number) => void;
  onPlaying: (v: boolean) => void;
  onSpeed: (s: PlaybackSpeed) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const last = Math.max(0, total - 1);
  const atEnd = index >= last;
  const pct = last > 0 ? (index / last) * 100 : 0;
  const bandColor =
    frame.speedKmh != null
      ? ROUTE_BAND_COLOR[speedBand(frame.speedKmh, speedLimitKmh)]
      : null;
  const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card/95 py-2.5 pl-2.5 pr-2 shadow-xl backdrop-blur">
      <Button
        type="button"
        size="icon"
        className="size-10 shrink-0 rounded-full shadow-md"
        onClick={() => {
          // Oxirida turib «▶» — boshidan.
          if (!playing && atEnd) onIndex(0);
          onPlaying(!playing);
        }}
        aria-label={
          playing ? t("vehicles.playback.pause") : t("vehicles.playback.play")
        }
      >
        {playing ? (
          <Pause className="size-4 fill-current" />
        ) : (
          <Play className="ml-0.5 size-4 fill-current" />
        )}
      </Button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold tabular-nums">
            {timeFmt.format(new Date(frame.at))}
          </span>
          {frame.speedKmh != null && bandColor ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{ backgroundColor: `${bandColor}1f`, color: bandColor }}
            >
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: bandColor }}
              />
              {t("vehicles.playback.kmh", { speed: frame.speedKmh })}
            </span>
          ) : null}
        </div>
        <div className="relative mt-1.5 h-4">
          <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-muted" />
          <div
            className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-primary"
            style={{ width: `${pct}%` }}
          />
          <input
            type="range"
            min={0}
            max={last}
            value={index}
            onChange={(e) => {
              onPlaying(false);
              onIndex(Number(e.target.value));
            }}
            aria-label={t("vehicles.playback.position")}
            className="playback-range absolute inset-0 h-4 w-full cursor-pointer"
          />
        </div>
        {startAt && endAt ? (
          <div className="mt-0.5 flex justify-between text-[10px] tabular-nums text-muted-foreground">
            <span>{hmFmt.format(new Date(startAt))}</span>
            <span>{hmFmt.format(new Date(endAt))}</span>
          </div>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => onSpeed(nextSpeed)}
        title={t("vehicles.playback.speedLabel")}
        aria-label={`${t("vehicles.playback.speedLabel")}: ${t(`vehicles.playback.speed.${speed}`)}`}
        className="h-8 min-w-11 shrink-0 rounded-full border border-border/70 px-2.5 text-xs font-bold tabular-nums transition-colors hover:bg-muted"
      >
        {t(`vehicles.playback.speed.${speed}`)}
      </button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-8 shrink-0 rounded-full"
        onClick={onClose}
        aria-label={t("vehicles.playback.close")}
      >
        <X className="size-4" />
      </Button>
    </div>
  );
}
