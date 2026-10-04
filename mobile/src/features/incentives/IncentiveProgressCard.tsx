import { Check, Target, Trophy } from "lucide-react-native";
import { View } from "react-native";
import {
  compactAmount,
  incentivePeriodLabel,
  incentiveSettleDay,
  measuredOf,
  nextTierSelfAmount,
  selfStatus,
  tierLadder,
  useIncentiveProgress,
  useIncentiveT,
  type IncentiveProgress,
} from "@/modules/incentives";
import { Card, Text } from "~/components/ui";
import { useFormatDate } from "~/i18n";
import { formatNumber } from "~/lib/format";
import { useThemeColors } from "~/theme/ThemeProvider";

/**
 * Rag'bat kartasi — web `IncentiveProgressCard` ning mobil ko'zgusi, izohsiz:
 * tepada BITTA summa, o'rtada pog'ona YO'LAGI (har bosqich ostida chegara va
 * summa), pastda bitta qator. O'tgan davr natijasi kartada yo'q — u
 * bildirishnoma bilan keladi va «Hisobim» da turadi. Mantiq ulashilgan
 * (`modules/incentives/progress.ts`). Faol qoida bo'lmasa chizilmaydi.
 */
export function IncentiveProgressCard({
  metrics,
}: {
  /** Faqat shu o'lchovlar (masalan sex navbatining bo'limi). */
  metrics?: IncentiveProgress["metric"][];
} = {}) {
  const { data } = useIncentiveProgress();
  const rows = (data ?? []).filter(
    (r) => !metrics || metrics.includes(r.metric),
  );
  if (!rows.length) return null;
  return (
    <View className="gap-3">
      {rows.map((p) => (
        <ProgressRow key={p.ruleId} progress={p} />
      ))}
    </View>
  );
}

function ProgressRow({ progress: p }: { progress: IncentiveProgress }) {
  const t = useIncentiveT(p.unit);
  const colors = useThemeColors();
  const { formatDateAbsolute, formatMonth } = useFormatDate();
  const team = p.scope !== "individual";
  const reached = !!p.reached;
  const kind = p.rewardKind === "fixed" ? "fixed" : "per_unit";
  // Xodimga — o'z summasi; kuzatuvchiga — xodimlarga yoziladigan jami.
  const amount = p.eligible ? p.selfEstimate : p.pool;
  // Shaxsiy maqsadni kuzatuvchida «o'z hajmi» yo'q — yo'lak belgisiz.
  const measured = team || p.eligible ? measuredOf(p) : -1;
  const selfShort =
    team && p.eligible && p.minMeasure > 0 && !selfStatus(p).meets;
  const selfNext = nextTierSelfAmount(p);
  const Icon = reached ? Trophy : Target;

  const facts = [
    team
      ? t("incentives.progress.teamNow", { value: formatNumber(p.teamTotal) })
      : null,
    p.eligible
      ? t("incentives.progress.self", { value: formatNumber(p.self) })
      : null,
  ].filter(Boolean);
  const next = selfShort
    ? t("incentives.progress.selfNeed", { min: formatNumber(p.minMeasure) })
    : p.next && selfNext
      ? t("incentives.progress.goalNextTeamSelf", {
          value: formatNumber(p.remaining),
          amount: formatNumber(selfNext),
        })
      : p.next
        ? t(
            `incentives.progress.${team ? "goalNextTeam" : "goalNext"}.${kind}`,
            {
              value: formatNumber(p.remaining),
              reward: formatNumber(p.next.reward),
            },
          )
        : t("incentives.progress.goalTop");
  const payout =
    p.period === "day"
      ? t("incentives.progress.payoutWhen.day")
      : t("incentives.progress.payoutWhen.period", {
          date: formatDateAbsolute(incentiveSettleDay(p.periodTo)),
        });

  return (
    <Card>
      <View className="gap-4">
        <View className="flex-row items-start gap-3">
          <Icon size={20} color={reached ? colors.success : colors.primary} />
          <View className="flex-1 gap-0.5">
            {/* Sarlavha — faqat qoida nomi (web bilan bir xil). */}
            <Text variant="bodyStrong" numberOfLines={1}>
              {p.name}
            </Text>
            <Text variant="caption" tone="muted">
              {p.period === "day"
                ? t("incentives.today.titles.day")
                : incentivePeriodLabel(p.periodFrom, p.period, formatMonth)}
            </Text>
          </View>
          <View className="items-end">
            <Text variant="heading" tone={amount > 0 ? "success" : "default"}>
              {formatNumber(amount)} {t("incentives.progress.currency")}
            </Text>
            <Text variant="caption" tone="muted">
              {t(
                p.eligible
                  ? "incentives.progress.selfEstimate"
                  : "incentives.progress.toStaff",
              )}
            </Text>
          </View>
        </View>

        <MilestoneTrack progress={p} measured={measured} />

        <View className="gap-1">
          {facts.length ? (
            <Text variant="caption" tone="muted">
              {facts.join(" · ")}
            </Text>
          ) : null}
          <Text
            variant="label"
            tone={selfShort ? "warning" : p.next ? "default" : "success"}
          >
            {next}
          </Text>
          <Text variant="caption" tone="muted">
            {payout}
          </Text>
        </View>
      </View>
    </Card>
  );
}

/** Pog'ona yo'lagi — web `IncentiveMilestoneTrack` ko'zgusi (teng bo'laklar). */
function MilestoneTrack({
  progress: p,
  measured,
}: {
  progress: IncentiveProgress;
  measured: number;
}) {
  const t = useIncentiveT(p.unit);
  const rows = tierLadder(p.tiers, measured);
  const team = p.scope !== "individual";
  const unitLabel = t(`incentives.unit.${p.unit}`);
  const currency = t("incentives.progress.currency");
  const fixed = p.rewardKind === "fixed";
  const pool = team && fixed;
  // Telefonda 3+ pog'onada har bo'lakka ~60 pt qoladi — qisqa yozuv («1 mln»).
  // Jamoa puli ikki pog'onada ham: «Jamoaga 1 000 000 so'm» qo'shnisiga
  // tegib qolardi — «Jamoaga» bir marta, ostida.
  const crowded = rows.length >= 3 || pool;
  const amountText = (reward: number) => {
    if (!crowded) {
      return pool
        ? t("incentives.progress.trackPool", { amount: formatNumber(reward) })
        : `${formatNumber(reward)} ${currency}${fixed ? "" : `/${unitLabel}`}`;
    }
    const c = compactAmount(reward);
    const value = c.unit
      ? t(`incentives.progress.compact.${c.unit}`, { value: c.value })
      : c.value;
    return fixed ? value : `${value}/${unitLabel}`;
  };
  return (
    <View className="gap-1">
      <View className="flex-row gap-1.5">
        {rows.map((row) => {
          const span = row.threshold - row.from;
          const fill =
            span > 0
              ? Math.max(0, Math.min(1, (measured - row.from) / span))
              : 0;
          return (
            <View key={row.threshold} className="flex-1">
              <View className="h-5 justify-center">
                <View className="h-2 overflow-hidden rounded-full bg-muted">
                  <View
                    className={
                      row.reached
                        ? "h-full rounded-full bg-success"
                        : "h-full rounded-full bg-primary"
                    }
                    style={{ width: `${Math.round(fill * 100)}%` }}
                  />
                </View>
                <View
                  className={
                    row.reached
                      ? "absolute right-0 h-5 w-5 items-center justify-center rounded-full bg-success"
                      : "absolute right-0 h-5 w-5 items-center justify-center rounded-full bg-muted"
                  }
                >
                  {row.reached ? (
                    <Check size={12} color="#fff" strokeWidth={3} />
                  ) : null}
                </View>
              </View>
              <View className="mt-1.5 items-end">
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {team && !crowded
                    ? t("incentives.progress.trackTeam", {
                        value: formatNumber(row.threshold),
                      })
                    : `${formatNumber(row.threshold)} ${unitLabel}`}
                </Text>
                <Text
                  variant="label"
                  tone={row.reached ? "success" : "default"}
                  numberOfLines={1}
                >
                  {amountText(row.reward)}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
      {team && crowded ? (
        <Text variant="caption" tone="muted" className="text-right">
          {t(pool ? "incentives.progress.poolNote" : "incentives.progress.teamNote")}
        </Text>
      ) : null}
    </View>
  );
}
