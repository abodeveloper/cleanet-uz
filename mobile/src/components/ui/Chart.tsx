import { useState } from 'react';
import { View } from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Path,
  Polyline,
  Rect,
} from 'react-native-svg';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';
import { chartSeries } from '~/theme/tokens';
import { Text } from './Text';

export interface ChartPoint {
  label: string;
  value: number;
}

type ChartTone = 'primary' | 'info' | 'warning' | 'destructive' | 'success';

function useToneColor(tone: ChartTone): string {
  const colors = useThemeColors();
  return {
    primary: colors.primary,
    info: colors.info,
    warning: colors.warning,
    destructive: colors.destructive,
    success: colors.success,
  }[tone];
}

/**
 * Ustunli mini-diagramma.
 *
 * Mobil ekranda har bir ustunga yorliq sig'maydi, shuning uchun ostida
 * faqat birinchi/oxirgi davr ko'rsatiladi, eng baland ustun esa ajratib
 * turadi — foydalanuvchi «qachon eng ko'p bo'ldi» degan savolga shakldan
 * javob topsin.
 */
export function MiniBarChart({
  data,
  height = 120,
  tone = 'primary',
  showAxis = true,
}: {
  data: ChartPoint[];
  height?: number;
  tone?: ChartTone;
  /** Ostidagi davr yorliqlari va gorizontal to'r chiziqlari. */
  showAxis?: boolean;
}) {
  const colors = useThemeColors();
  const color = useToneColor(tone);
  const [width, setWidth] = useState(0);

  if (data.length === 0) return null;

  const max = Math.max(...data.map((point) => point.value), 1);
  const maxIndex = data.findIndex((point) => point.value === max);
  const gap = data.length > 20 ? 2 : 4;
  const slot = width > 0 ? width / data.length : 0;
  const barWidth = Math.max(2, slot - gap);
  const radius = Math.min(4, barWidth / 2);

  return (
    <View className="gap-1.5">
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={height}>
            {showAxis
              ? [0.25, 0.5, 0.75].map((ratio) => (
                  <Line
                    key={ratio}
                    x1={0}
                    y1={height * ratio}
                    x2={width}
                    y2={height * ratio}
                    stroke={colors.divider}
                    strokeWidth={1}
                  />
                ))
              : null}
            <Line
              x1={0}
              y1={height - 0.5}
              x2={width}
              y2={height - 0.5}
              stroke={colors.border}
              strokeWidth={1}
            />
            {data.map((point, index) => {
              const barHeight = Math.max(
                point.value > 0 ? 3 : 2,
                (point.value / max) * (height - 10),
              );
              return (
                <Rect
                  key={`${point.label}-${index}`}
                  x={index * slot + gap / 2}
                  y={height - barHeight}
                  width={barWidth}
                  height={barHeight}
                  rx={radius}
                  fill={color}
                  opacity={
                    point.value === 0 ? 0.2 : index === maxIndex ? 1 : 0.55
                  }
                />
              );
            })}
          </Svg>
        ) : (
          <View style={{ height }} />
        )}
      </View>
      {showAxis && data.length > 1 ? (
        <View className="flex-row justify-between">
          <Text variant="caption" tone="muted">
            {data[0].label}
          </Text>
          <Text variant="caption" tone="muted">
            {data[data.length - 1].label}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Chiziqli trend — ko'rsatkich vaqt bo'yicha qanday o'zgarganini ko'rsatadi. */
export function Sparkline({
  data,
  height = 64,
  tone = 'primary',
  filled = true,
}: {
  data: number[];
  height?: number;
  tone?: ChartTone;
  /** Chiziq ostidagi yumshoq to'ldirish — trend ko'zga tashlanadi. */
  filled?: boolean;
}) {
  const color = useToneColor(tone);
  const [width, setWidth] = useState(0);

  if (data.length < 2) return null;

  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;

  const coords = data.map((value, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - ((value - min) / range) * (height - 8) - 4;
    return { x, y };
  });

  const points = coords.map(({ x, y }) => `${x},${y}`).join(' ');
  const area = `M0,${height} L${points.split(' ').join(' L')} L${width},${height} Z`;
  const last = coords[coords.length - 1];

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {filled ? <Path d={area} fill={color} opacity={0.12} /> : null}
          <Polyline
            points={points}
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <Circle cx={last.x} cy={last.y} r={3.5} fill={color} />
        </Svg>
      ) : (
        <View style={{ height }} />
      )}
    </View>
  );
}

/**
 * Halqa diagramma + yon tomonda izoh. Web hisobotlaridagi doiraviy
 * diagrammaning mobil ko'rinishi: ulushlar ro'yxat bo'lib ham beriladi,
 * chunki telefonda faqat sektorlar bo'yicha o'qib bo'lmaydi.
 */
export function DonutChart({
  data,
  size = 140,
  thickness = 16,
  centerLabel,
  centerValue,
  formatValue,
}: {
  data: ChartPoint[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: string;
  formatValue?: (value: number) => string;
}) {
  const colors = useThemeColors();
  const total = data.reduce((sum, point) => sum + point.value, 0);

  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <View className="flex-row items-center gap-4">
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={colors.muted}
              strokeWidth={thickness}
              fill="none"
            />
            {total > 0
              ? data.map((point, index) => {
                  const share = point.value / total;
                  const dash = share * circumference;
                  const element = (
                    <Circle
                      key={`${point.label}-${index}`}
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      stroke={chartSeries[index % chartSeries.length]}
                      strokeWidth={thickness}
                      strokeLinecap="butt"
                      fill="none"
                      strokeDasharray={`${dash} ${circumference - dash}`}
                      strokeDashoffset={-offset}
                    />
                  );
                  offset += dash;
                  return element;
                })
              : null}
          </G>
        </Svg>
        {/* Markazdagi matn halqaning ICHIGA sig'sin — kengligi teshik
            diametri bilan cheklanadi, aks holda «420 000 so'm» sektorlar
            ustiga chiqib ketadi. */}
        <View
          className="absolute inset-0 items-center justify-center"
          pointerEvents="none"
        >
          <View
            style={{ width: size - thickness * 2 - 10 }}
            className="items-center"
          >
            {centerValue ? (
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className="font-bold text-foreground"
                style={{ fontSize: 14, lineHeight: 18 }}
              >
                {centerValue}
              </Text>
            ) : null}
            {/* Halqa ichidagi yorliq tor: uzun nom («Ochiq buyurtmalar
                (sex)») bir qatorga sig'maydi. Ikki qator + markazlash
                — qirqilgan yarim so'zdan ko'ra o'qiladigan bo'ladi. */}
            {centerLabel ? (
              <Text
                variant="caption"
                tone="muted"
                numberOfLines={2}
                className="text-center"
                style={{ fontSize: 10, lineHeight: 12 }}
              >
                {centerLabel}
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      {/* Legenda: yorliq va summa bitta qatorga sig'maganda yorliq
          qirqilardi («Ixtiyoriy kechish» → «Ixtiyoriy kech…»).
          Endi yorliq ikki qatorgacha o'raladi, summa esa doim to'liq. */}
      <View className="flex-1 gap-2">
        {data.map((point, index) => (
          <View
            key={`${point.label}-${index}`}
            className="flex-row items-start gap-2"
          >
            <View
              className="mt-1.5 h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: chartSeries[index % chartSeries.length],
              }}
            />
            <Text
              variant="caption"
              tone="muted"
              numberOfLines={2}
              className="flex-1 leading-4"
            >
              {point.label}
            </Text>
            <Text variant="caption" className="font-semibold">
              {formatValue ? formatValue(point.value) : String(point.value)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Gorizontal reyting — «eng ko'p sotilgan xizmat», «eng faol xodim».
 * Telefonda vertikal ustunlar nomga joy qoldirmaydi, gorizontal esa
 * nomni to'liq ko'rsatadi.
 */
export function RankBars({
  data,
  formatValue,
  tone = 'primary',
}: {
  data: ChartPoint[];
  formatValue?: (value: number) => string;
  tone?: ChartTone;
}) {
  const color = useToneColor(tone);
  const max = Math.max(...data.map((point) => point.value), 1);

  if (data.length === 0) return null;

  return (
    <View className="gap-2.5">
      {data.map((point, index) => (
        <View key={`${point.label}-${index}`} className="gap-1">
          <View className="flex-row items-center gap-2">
            <Text variant="caption" numberOfLines={1} className="flex-1">
              {point.label}
            </Text>
            <Text variant="caption" className="font-semibold">
              {formatValue ? formatValue(point.value) : String(point.value)}
            </Text>
          </View>
          <View className="h-1.5 overflow-hidden rounded-full bg-muted">
            <View
              className="h-full rounded-full"
              style={{
                width: `${Math.max(2, (point.value / max) * 100)}%`,
                backgroundColor: color,
                opacity: index === 0 ? 1 : 0.6,
              }}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Diagramma sarlavhasi — nom, izoh va o'ng tarafdagi jami. */
export function ChartFrame({
  title,
  subtitle,
  value,
  right,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <View
      className={cn(
        'gap-3 rounded-xl border border-border bg-card p-4',
        className,
      )}
    >
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1">
          <Text variant="subheading" numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" tone="muted" numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {value ? (
          <Text variant="subheading" numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        {right}
      </View>
      {children}
    </View>
  );
}
