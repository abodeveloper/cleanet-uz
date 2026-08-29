import {
  SubscriptionAccessMode,
  SubscriptionSeverity,
  SubscriptionState,
  SubscriptionStatus,
} from '../enums';
import {
  SubscriptionCompanyInfo,
  SUBSCRIPTION_DEFAULTS,
  canWrite,
  resolveSubscription,
} from './subscription-access';

// Toshkent vaqti bilan 10-avgust 2026, 12:00 (UTC+5) — kun o'rtasi, chegaraga tegmaydi.
const NOW = new Date('2026-08-10T07:00:00.000Z');

const DAY_MS = 24 * 60 * 60 * 1000;

/** Toshkent vaqti bilan `days` kundan keyingi kun oxiri (23:59). */
function daysFromNow(days: number): Date {
  return new Date(NOW.getTime() + days * DAY_MS);
}

function company(
  overrides: Partial<SubscriptionCompanyInfo> = {},
): SubscriptionCompanyInfo {
  return {
    subscriptionStatus: SubscriptionStatus.ACTIVE,
    isActive: true,
    subscriptionExpiresAt: null,
    isUnlimited: false,
    suspendedAt: null,
    graceDays: null,
    ...overrides,
  };
}

function resolve(overrides: Partial<SubscriptionCompanyInfo> = {}) {
  return resolveSubscription(company(overrides), SUBSCRIPTION_DEFAULTS, NOW);
}

describe('resolveSubscription', () => {
  describe('cheksiz obuna', () => {
    it('muddat yo\'q bo\'lsa hech qachon ogohlantirmaydi', () => {
      const result = resolve({ subscriptionExpiresAt: null });

      expect(result.state).toBe(SubscriptionState.ACTIVE);
      expect(result.mode).toBe(SubscriptionAccessMode.FULL);
      expect(result.severity).toBe(SubscriptionSeverity.NONE);
      expect(result.daysLeft).toBeNull();
      expect(result.message).toBeNull();
    });

    it('sinov holatida ham cheksiz bo\'lishi mumkin', () => {
      const result = resolve({
        subscriptionStatus: SubscriptionStatus.TRIAL,
        subscriptionExpiresAt: null,
      });

      expect(result.state).toBe(SubscriptionState.TRIAL);
      expect(result.mode).toBe(SubscriptionAccessMode.FULL);
    });
  });

  describe('ogohlantirish oynasi', () => {
    it('8 kun qolganda jim turadi (oyna 7 kun)', () => {
      const result = resolve({ subscriptionExpiresAt: daysFromNow(8) });

      expect(result.state).toBe(SubscriptionState.ACTIVE);
      expect(result.severity).toBe(SubscriptionSeverity.NONE);
      expect(result.daysLeft).toBe(8);
    });

    it('7 kun qolganda ko\'k ogohlantirish', () => {
      const result = resolve({ subscriptionExpiresAt: daysFromNow(7) });

      expect(result.state).toBe(SubscriptionState.EXPIRING_SOON);
      expect(result.severity).toBe(SubscriptionSeverity.INFO);
      expect(result.mode).toBe(SubscriptionAccessMode.FULL);
    });

    it('3 kun qolganda sariq ogohlantirish', () => {
      const result = resolve({ subscriptionExpiresAt: daysFromNow(3) });

      expect(result.severity).toBe(SubscriptionSeverity.WARNING);
    });

    it('1 kun qolganda qizil ogohlantirish', () => {
      const result = resolve({ subscriptionExpiresAt: daysFromNow(1) });

      expect(result.severity).toBe(SubscriptionSeverity.CRITICAL);
      expect(result.mode).toBe(SubscriptionAccessMode.FULL);
    });

    it('bugun tugaydigan obunada ish hali to\'xtamaydi', () => {
      // Bugun kechqurun tugaydi — kun davomida ishlash kerak.
      const result = resolve({
        subscriptionExpiresAt: new Date(NOW.getTime() + 6 * 60 * 60 * 1000),
      });

      expect(result.daysLeft).toBe(0);
      expect(result.severity).toBe(SubscriptionSeverity.CRITICAL);
      expect(canWrite(result)).toBe(true);
      expect(result.message).toContain('bugun tugaydi');
    });
  });

  describe('imtiyozli muhlat (grace)', () => {
    it('muddat o\'tgan, muhlat ichida — ish to\'xtamaydi', () => {
      const result = resolve({ subscriptionExpiresAt: daysFromNow(-2) });

      expect(result.state).toBe(SubscriptionState.GRACE);
      expect(result.mode).toBe(SubscriptionAccessMode.FULL);
      expect(result.severity).toBe(SubscriptionSeverity.CRITICAL);
      expect(canWrite(result)).toBe(true);
      expect(result.daysLeft).toBe(-2);
    });

    it('muhlat tugagach faqat ko\'rish rejimi', () => {
      const result = resolve({ subscriptionExpiresAt: daysFromNow(-4) });

      expect(result.state).toBe(SubscriptionState.EXPIRED);
      expect(result.mode).toBe(SubscriptionAccessMode.READ_ONLY);
      expect(canWrite(result)).toBe(false);
    });

    it('korxona darajasidagi muhlat platforma defaultidan ustun', () => {
      const result = resolve({
        subscriptionExpiresAt: daysFromNow(-4),
        graceDays: 10,
      });

      expect(result.state).toBe(SubscriptionState.GRACE);
      expect(result.mode).toBe(SubscriptionAccessMode.FULL);
    });

    it('muhlat 0 bo\'lsa muddat tugashi bilan darhol yopiladi', () => {
      const result = resolve({
        subscriptionExpiresAt: new Date(NOW.getTime() - 60 * 1000),
        graceDays: 0,
      });

      expect(result.state).toBe(SubscriptionState.EXPIRED);
      expect(result.mode).toBe(SubscriptionAccessMode.READ_ONLY);
    });
  });

  describe('ma\'muriy holatlar muddatdan ustun', () => {
    it('to\'xtatilgan — faqat ko\'rish, muddat bor bo\'lsa ham', () => {
      const result = resolve({
        subscriptionStatus: SubscriptionStatus.SUSPENDED,
        subscriptionExpiresAt: daysFromNow(100),
      });

      expect(result.state).toBe(SubscriptionState.SUSPENDED);
      expect(result.mode).toBe(SubscriptionAccessMode.READ_ONLY);
    });

    it('bekor qilingan — to\'liq yopiq', () => {
      const result = resolve({
        subscriptionStatus: SubscriptionStatus.CANCELLED,
        subscriptionExpiresAt: daysFromNow(100),
      });

      expect(result.state).toBe(SubscriptionState.CANCELLED);
      expect(result.mode).toBe(SubscriptionAccessMode.BLOCKED);
    });

    it('arxivlangan korxona hammasidan ustun', () => {
      const result = resolve({
        isActive: false,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        subscriptionExpiresAt: daysFromNow(100),
      });

      expect(result.state).toBe(SubscriptionState.ARCHIVED);
      expect(result.mode).toBe(SubscriptionAccessMode.BLOCKED);
    });
  });

  describe('sinov muddati matni', () => {
    it('sinovda «Sinov muddati» deb yoziladi', () => {
      const result = resolve({
        subscriptionStatus: SubscriptionStatus.TRIAL,
        subscriptionExpiresAt: daysFromNow(2),
      });

      expect(result.state).toBe(SubscriptionState.EXPIRING_SOON);
      expect(result.message).toContain('Sinov muddati');
    });

    it('to\'lovli obunada «Obuna muddati» deb yoziladi', () => {
      const result = resolve({ subscriptionExpiresAt: daysFromNow(2) });

      expect(result.message).toContain('Obuna muddati');
    });
  });

  it('sana matn ko\'rinishida kelsa ham ishlaydi (JSON/DB drayveri)', () => {
    const result = resolve({
      subscriptionExpiresAt: daysFromNow(5).toISOString(),
    });

    expect(result.daysLeft).toBe(5);
    expect(result.severity).toBe(SubscriptionSeverity.INFO);
  });
  describe('cheksiz rejim saqlangan sanani yo\'qotmaydi', () => {
    it('cheksiz yoqilganda muddat e\'tiborga olinmaydi', () => {
      // Muddati ancha oldin tugagan, lekin cheksiz rejim yoqilgan.
      const result = resolve({
        isUnlimited: true,
        subscriptionExpiresAt: daysFromNow(-100),
      });

      expect(result.mode).toBe(SubscriptionAccessMode.FULL);
      expect(result.severity).toBe(SubscriptionSeverity.NONE);
      expect(result.isUnlimited).toBe(true);
      // Sana snapshotda qoladi — cheksizlik bekor qilinsa shunga qaytiladi.
      expect(result.expiresAt).not.toBeNull();
    });

    it('cheksiz bekor qilinsa saqlangan sana kuchga kiradi', () => {
      const result = resolve({
        isUnlimited: false,
        subscriptionExpiresAt: daysFromNow(5),
      });

      expect(result.state).toBe(SubscriptionState.EXPIRING_SOON);
      expect(result.daysLeft).toBe(5);
      expect(result.isUnlimited).toBe(false);
    });
  });

  describe('to\'xtatilganda muddat soati muzlaydi', () => {
    it('qolgan kunlar to\'xtatilgan paytga qarab hisoblanadi', () => {
      // 10 kun oldin to'xtatilgan, o'shanda 20 kun qolgan edi.
      const result = resolve({
        subscriptionStatus: SubscriptionStatus.SUSPENDED,
        suspendedAt: daysFromNow(-10),
        subscriptionExpiresAt: daysFromNow(10),
      });

      expect(result.state).toBe(SubscriptionState.SUSPENDED);
      expect(result.mode).toBe(SubscriptionAccessMode.READ_ONLY);
      // Bugungi kun bo'yicha 10 kun ko'rinardi — muzlagani uchun 20 kun.
      expect(result.frozenDaysLeft).toBe(20);
      expect(result.message).toContain('20 kun');
    });

    it('to\'xtatilganda muddati allaqachon tugagan bo\'lsa kredit yo\'q', () => {
      const result = resolve({
        subscriptionStatus: SubscriptionStatus.SUSPENDED,
        suspendedAt: daysFromNow(-2),
        subscriptionExpiresAt: daysFromNow(-30),
      });

      expect(result.frozenDaysLeft).toBeLessThan(0);
      expect(result.message).not.toContain('saqlanib qoladi');
    });

    it('cheksiz obunani to\'xtatishda muzlatiladigan kun yo\'q', () => {
      const result = resolve({
        subscriptionStatus: SubscriptionStatus.SUSPENDED,
        suspendedAt: daysFromNow(-3),
        isUnlimited: true,
        subscriptionExpiresAt: daysFromNow(10),
      });

      expect(result.mode).toBe(SubscriptionAccessMode.READ_ONLY);
      expect(result.frozenDaysLeft).toBeNull();
    });
  });
});
