import { STAFF_GUIDES } from '@/modules/guide';
import { useAuthStore } from '@/stores/auth-store';
import { GuideButton } from './GuideButton';

const DRIVER = STAFF_GUIDES.driver;
/** Joyida yuvuvchi va puli bor boshqa xodimda o'z yo'riqnomasi yo'q — faqat pul topshirish holati. */
const CASH_ONLY = DRIVER.scenarios.filter((s) => s.id === 'cash');

/** «Kassaga topshirish» sahifasi: pulni kassirga berish qadamlari. */
export function MyCashGuideButton({ compact }: { compact?: boolean }) {
  const driver = useAuthStore((s) => s.user?.role) === 'driver';
  return <GuideButton {...DRIVER} scenarios={driver ? DRIVER.scenarios : CASH_ONLY} now="cash" compact={compact} />;
}
