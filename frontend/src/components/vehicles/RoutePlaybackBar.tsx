import { Pause, Play, X } from "lucide-react";
import {
  PLAYBACK_SPEEDS,
  type PlaybackFrame,
  type PlaybackSpeed,
} from "@/modules/driver-tracking";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";

const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const SPEEDS = Object.keys(PLAYBACK_SPEEDS) as PlaybackSpeed[];

/**
 * Yo'lni qayta o'ynatish paneli (xarita ichida, pastda — to'liq ekranda
 * ham): ▶/⏸, vaqt surgichi, tezlik va joriy kadr («14:20:30 · 42 km/soat»).
 * Holat sahifada (`VehicleDetailPage`) — xronologiya qatori bosilganda ham
 * shu kadrga o'tadi.
 */
export function RoutePlaybackBar({
  frame,
  index,
  total,
  playing,
  speed,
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
  onIndex: (i: number) => void;
  onPlaying: (v: boolean) => void;
  onSpeed: (s: PlaybackSpeed) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const atEnd = index >= total - 1;
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-card/95 p-2 shadow-lg backdrop-blur">
      <Button
        type="button"
        size="icon"
        className="size-9 shrink-0"
        onClick={() => {
          // Oxirida turib «▶» — boshidan.
          if (!playing && atEnd) onIndex(0);
          onPlaying(!playing);
        }}
        aria-label={
          playing ? t("vehicles.playback.pause") : t("vehicles.playback.play")
        }
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </Button>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="font-semibold tabular-nums">
            {timeFmt.format(new Date(frame.at))}
          </span>
          <span className="tabular-nums text-muted-foreground">
            {frame.speedKmh != null
              ? t("vehicles.playback.kmh", { speed: frame.speedKmh })
              : "—"}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(0, total - 1)}
          value={index}
          onChange={(e) => {
            onPlaying(false);
            onIndex(Number(e.target.value));
          }}
          aria-label={t("vehicles.playback.position")}
          className="block h-1.5 w-full cursor-pointer accent-primary"
        />
      </div>
      <div className="flex shrink-0 rounded-lg border border-border/60 p-0.5">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onSpeed(s)}
            aria-pressed={speed === s}
            className={cn(
              "rounded-md px-1.5 py-1 text-[11px] font-medium",
              speed === s
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            {t(`vehicles.playback.speed.${s}`)}
          </button>
        ))}
      </div>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-8 shrink-0"
        onClick={onClose}
        aria-label={t("vehicles.playback.close")}
      >
        <X className="size-4" />
      </Button>
    </div>
  );
}
