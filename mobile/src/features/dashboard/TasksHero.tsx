import { useRouter } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { ClipboardList } from 'lucide-react-native';
import { Button } from '~/components/ui';
import { HeroActionCard } from '~/features/dashboard/HeroActionCard';
import { useTranslation } from '~/i18n';

/**
 * Maydon xodimining birlamchi amali — vazifalar ro'yxati.
 * Web'dagi `DashboardHero` ning CTA'si bilan bir xil: rolga qarab
 * «Vazifalarim» yoki «Ish navbati», ikkalasi ham `/tasks` ga olib boradi.
 */
export function TasksHero({
  subtitle,
  icon,
  actionKey,
}: {
  subtitle: string;
  icon: LucideIcon;
  /** `dashboard.action.myTasks` yoki `dashboard.action.workQueue`. */
  actionKey: 'dashboard.action.myTasks' | 'dashboard.action.workQueue';
}) {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <HeroActionCard title={t(actionKey)} subtitle={subtitle} icon={icon}>
      {/* Tugma matni sarlavhani takrorlamaydi — bittasi «nima», ikkinchisi «amal». */}
      <Button
        label={t('dashboard.fieldTasks.viewTasks')}
        icon={ClipboardList}
        size="lg"
        fullWidth
        haptic="medium"
        onPress={() => router.push('/tasks')}
      />
    </HeroActionCard>
  );
}
