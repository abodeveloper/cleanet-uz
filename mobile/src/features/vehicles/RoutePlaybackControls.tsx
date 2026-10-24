import { View } from 'react-native';
import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react-native';
import { PLAYBACK_SPEEDS, type PlaybackFrame, type PlaybackSpeed } from '@/modules/driver-tracking';
import { Card, IconButton, ProgressBar, SegmentedControl, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';

/** Bir qadam — ~1 daqiqa (nuqtalar ~30 s oralig'ida). */
const STEP = 2;

const hms = (iso: string) => {
  const d = new Date(Date.parse(iso) + 5 * 3600_000);
  return d.toISOString().slice(11, 19);
};

/**
 * Yo'lni qayta o'ynatish — web `RoutePlaybackBar` bilan bir xil holat:
 * ▶/⏸, tezlik, joriy kadr («14:20:30 · 42 km/soat»). Surgich o'rniga
 * jarayon chizig'i va ±1 daqiqa tugmalari: slider uchun yangi native modul
 * qo'shilmagan; aniq paytga xronologiya qatorini bosib o'tiladi.
 */
export function RoutePlaybackControls({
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
  const last = Math.max(0, total - 1);
  const go = (i: number) => {
    onPlaying(false);
    onIndex(Math.max(0, Math.min(last, i)));
  };
  return (
    <Card className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text variant="bodyStrong">{hms(frame.at)}</Text>
        <Text tone="muted">{frame.speedKmh != null ? t('vehicles.playback.kmh', { speed: frame.speedKmh }) : '—'}</Text>
      </View>
      <ProgressBar value={last > 0 ? index / last : 0} />
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1">
          <IconButton icon={SkipBack} accessibilityLabel={t('vehicles.playback.back')} onPress={() => go(index - STEP)} />
          <IconButton
            icon={playing ? Pause : Play}
            variant="primary"
            accessibilityLabel={playing ? t('vehicles.playback.pause') : t('vehicles.playback.play')}
            onPress={() => {
              if (!playing && index >= last) onIndex(0);
              onPlaying(!playing);
            }}
          />
          <IconButton icon={SkipForward} accessibilityLabel={t('vehicles.playback.forward')} onPress={() => go(index + STEP)} />
        </View>
        <IconButton icon={X} accessibilityLabel={t('vehicles.playback.close')} onPress={onClose} />
      </View>
      <SegmentedControl
        value={speed}
        onChange={onSpeed}
        options={(Object.keys(PLAYBACK_SPEEDS) as PlaybackSpeed[]).map((s) => ({
          value: s,
          label: t(`vehicles.playback.speed.${s}`),
        }))}
      />
    </Card>
  );
}
