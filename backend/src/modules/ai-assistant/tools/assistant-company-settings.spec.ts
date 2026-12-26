import { UserRole } from '../../../common/enums';
import {
  COMPANY_ACTIONS,
  type CompanyActionCode,
} from '../../../common/permissions/action-permissions';
import {
  ACTION_LABELS_UZ,
  formatCompanySettings,
} from './assistant-company-settings';

const allActions = Object.fromEntries(
  Object.values(COMPANY_ACTIONS).map((a) => [a, [UserRole.COMPANY_ADMIN]]),
) as Record<CompanyActionCode, UserRole[]>;

describe('company_settings matni', () => {
  const base = {
    actions: {
      ...allActions,
      [COMPANY_ACTIONS.INTAKE_CONFIRM]: [
        UserRole.COMPANY_ADMIN,
        UserRole.PACKAGER,
      ],
    },
    timings: {
      standard_lead_days: 3,
      express_lead_days: 1,
      promise_hour: 18,
      drying_hours: 0,
    },
    fields: { intake_location: 'required', packaging_rack: 'off' } as const,
    workDays: [1, 2, 3, 4, 5, 6],
    holidays: ['2026-12-31'],
    dispatch: { mode: 'suggest', from: '09:00', to: '19:00' },
    leads: { autoAssign: false, declineReasons: ['Narx qimmat', 'Boshqa'] },
    flags: {
      autoPromise: true,
      attendance: false,
      itemLabels: true,
      pickupContract: false,
      internalRules: true,
      qualityCall: true,
    },
  };

  it('har amal uchun nom bor', () => {
    for (const code of Object.values(COMPANY_ACTIONS)) {
      expect(ACTION_LABELS_UZ[code]).toBeTruthy();
    }
  });

  it('rahbar alohida, qolgan rollar nomi bilan', () => {
    const text = formatCompanySettings(base);
    expect(text).toContain('- Tsexga qabul qilish: rahbar + Qadoqlovchi');
    expect(text).toContain('- Chiqimni tasdiqlash: faqat rahbar');
  });

  it('muddat, joy, ish kunlari va modullar', () => {
    const text = formatCompanySettings(base);
    expect(text).toContain(
      'Standart buyurtma tayyor bo‘lish muddati: 3 ish kuni',
    );
    expect(text).toContain('Qadoqlash javoni: so‘ralmaydi');
    expect(text).toContain('Du, Se, Chor, Pay, Ju, Sha; bayramlar: 2026-12-31');
    expect(text).toContain('tavsiya');
    expect(text).toContain('Davomat (yuz bilan keldim/ketdim): o‘chiq');
  });

  it('ish kunlari kiritilmagan bo‘lsa — buni aytadi', () => {
    expect(formatCompanySettings({ ...base, workDays: null })).toContain(
      'kiritilmagan (muddat har kun sanaladi)',
    );
  });
});
