import { useRouter } from 'expo-router';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { Pressable, View } from 'react-native';
import { guideFor, MONEY_GUIDE_FLOW, MONEY_GUIDE_SCENARIO_ICON } from '@/modules/money';
import { Sheet, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useCurrentRole } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';

/** Mobil ilovada mavjud yo'llar — qolganiga havola berilmaydi (bo'sh ekran ochilmasin). */
const MOBILE_ROUTES = new Set([
  '/my-cash',
  '/cash-handover',
  '/finance/cashboxes',
  '/finance/cash-close',
  '/finance/expenses',
  '/finance/owner',
]);

/**
 * «Qanday ishlaydi?» — web `MoneyGuideButton` ning mobil aksi, o'sha
 * `guideFor` ma'lumoti va ikonkalari ustida: tepada pul yo'li sxemasi,
 * ostida holatlar (ikonkali kartalar) va raqamli qadamlar. Joriy ekran
 * holati birinchi va ochiq.
 */
export function MoneyGuideSheet({
  visible,
  onClose,
  pathname,
}: {
  visible: boolean;
  onClose: () => void;
  pathname: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const colors = useThemeColors();
  const scenarios = guideFor(role, pathname);
  const [expanded, setExpanded] = useState<string | null>(null);
  const active = expanded ?? scenarios[0]?.id;

  return (
    <Sheet visible={visible} onClose={onClose} title={t('moneyGuide.title')} subtitle={t('moneyGuide.intro')} scrollable>
      <Text variant="label" tone="muted" className="mb-2 uppercase">
        {t('moneyGuide.flowTitle')}
      </Text>
      <View className="mb-4 flex-row items-center">
        {MONEY_GUIDE_FLOW.map((f, i) => (
          <Fragment key={f.key}>
            {i > 0 ? <ChevronRight size={14} color={colors.mutedForeground} /> : null}
            <View className="flex-1 items-center gap-1.5 rounded-xl border border-border bg-card px-1 py-2.5">
              <View className="size-8 items-center justify-center rounded-lg bg-primary/10">
                <f.icon size={16} color={colors.primary} />
              </View>
              <Text variant="caption" className="text-center" numberOfLines={2}>
                {t(`moneyGuide.flow.${f.key}`)}
              </Text>
            </View>
          </Fragment>
        ))}
      </View>

      <Text variant="label" tone="muted" className="mb-2 uppercase">
        {t('moneyGuide.situations')}
      </Text>
      <View className="gap-2">
        {scenarios.map((s) => {
          const open = s.id === active;
          const Icon = MONEY_GUIDE_SCENARIO_ICON[s.id];
          return (
            <View key={s.id} className={`rounded-2xl border bg-card ${open ? 'border-primary/40' : 'border-border'}`}>
              <Pressable
                onPress={() => setExpanded(open ? '' : s.id)}
                className="min-h-[44px] flex-row items-center gap-3 p-3"
              >
                {Icon ? (
                  <View className={`size-9 items-center justify-center rounded-lg ${open ? 'bg-primary' : 'bg-muted'}`}>
                    <Icon size={18} color={open ? colors.primaryForeground : colors.mutedForeground} />
                  </View>
                ) : null}
                <View className="flex-1">
                  <Text variant="bodyStrong">{t(`moneyGuide.scenarios.${s.id}.title`)}</Text>
                  <Text variant="caption" tone="muted">
                    {t('moneyGuide.steps', { count: s.steps.length })}
                  </Text>
                </View>
                <ChevronDown
                  size={18}
                  color={colors.mutedForeground}
                  style={open ? { transform: [{ rotate: '180deg' }] } : undefined}
                />
              </Pressable>
              {open ? (
                <View className="gap-3 px-3 pb-4">
                  {s.steps.map((step, i) => (
                    <View key={step.key} className="flex-row gap-3">
                      <View className="size-6 items-center justify-center rounded-full border border-primary/40 bg-primary/10">
                        <Text variant="caption" tone="primary">{String(i + 1)}</Text>
                      </View>
                      <View className="flex-1 gap-1.5">
                        <Text variant="body">{t(`moneyGuide.scenarios.${s.id}.${step.key}`)}</Text>
                        {step.href && MOBILE_ROUTES.has(step.href) && step.href !== pathname ? (
                          <Pressable
                            onPress={() => {
                              onClose();
                              router.push(step.href as never);
                            }}
                            hitSlop={8}
                          >
                            <Text variant="label" tone="primary">{`${t('moneyGuide.goTo')} ›`}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}
