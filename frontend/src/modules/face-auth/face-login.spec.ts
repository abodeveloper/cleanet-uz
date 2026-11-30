import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/locales/en';
import { ru } from '@/i18n/locales/ru';
import { uzCyrl } from '@/i18n/locales/uz-cyrl';
import { uzLatn } from '@/i18n/locales/uz-latn';
import {
  FACE_ACTION_KEY,
  FACE_CHALLENGE_MAX_ATTEMPTS,
  faceAttemptsLeft,
  isChallengeUsable,
  isFaceRequired,
  type FaceChallenge,
} from './face-login';

const root = join(__dirname, '..', '..', '..', '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const challenge = (msFromNow: number): FaceChallenge => ({
  id: 'c1',
  action: 'turn_left',
  expiresAt: new Date(Date.now() + msFromNow).toISOString(),
});

describe('yuz orqali kirish — sinov holati', () => {
  it('javob token yoki sinov ekanini ajratadi', () => {
    expect(isFaceRequired({ faceRequired: true, challenge: challenge(1000) })).toBe(true);
    expect(isFaceRequired({ accessToken: 't', user: {} as never })).toBe(false);
  });

  it('urinishlar tugasa yoki muddat o‘tsa sinov ishlatilmaydi', () => {
    expect(isChallengeUsable(challenge(60_000), 0)).toBe(true);
    expect(isChallengeUsable(challenge(60_000), FACE_CHALLENGE_MAX_ATTEMPTS)).toBe(false);
    expect(isChallengeUsable(challenge(-1), 0)).toBe(false);
    expect(faceAttemptsLeft(1)).toBe(FACE_CHALLENGE_MAX_ATTEMPTS - 1);
    expect(faceAttemptsLeft(99)).toBe(0);
  });

  it('urinishlar soni backend bilan bir xil', () => {
    const rules = read('backend/src/modules/face-auth/face-rules.ts');
    expect(rules).toContain(
      `FACE_CHALLENGE_MAX_ATTEMPTS = ${FACE_CHALLENGE_MAX_ATTEMPTS};`,
    );
  });
});

describe('yuz orqali kirish — mijozlar', () => {
  it('ikkala mijoz ham `faceCapable` yuboradi va sinovni hal qiladi', () => {
    // Bittasi unutilsa yuz majburiy korxonada kirish jim qotib qoladi:
    // javobda `accessToken` yo'q, mijoz esa uni «kirdim» deb saqlaydi.
    expect(read('frontend/src/modules/auth/api/auth.api.ts')).toContain(
      'faceCapable: true',
    );
    for (const f of [
      'frontend/src/modules/auth/hooks/useAuthMutations.ts',
      'frontend/src/pages/LoginPage.tsx',
      'mobile/app/login.tsx',
    ]) {
      expect(read(f), f).toContain('isFaceRequired(');
    }
  });

  it('web kadri KO‘ZGULANMAYDI — faqat ko‘rinish ko‘zgulangan', () => {
    // Server burilish yo'nalishini ko'zgulanmagan kadrdan o'qiydi.
    const hook = read('frontend/src/components/face-auth/useFaceCamera.ts');
    const capture = hook.slice(hook.indexOf('const capture ='));
    expect(capture).toContain('drawImage(video, 0, 0)');
    expect(capture).not.toMatch(/scale\(\s*-1|translate\(/);
    expect(read('frontend/src/components/face-auth/FaceCameraView.tsx')).toContain(
      '-scale-x-100',
    );
  });

  it('rozilik belgilanmaguncha yuz kiritilmaydi', () => {
    const dialog = read('frontend/src/components/face-auth/FaceEnrollDialog.tsx');
    expect(dialog).toContain('const blocked = !consent || isPending;');
    expect(dialog.match(/disabled=\{blocked/g)).toHaveLength(2);
  });

  it('rozilik va kirish izohi saqlanadigan narsani AYTADI', () => {
    // Rad etilgan urinish kadrlari 90 kun saqlanadi — izoh buni yashirsa,
    // yolg'on bo'lib qoladi (docs/agents/auth.md: saqlanadigan narsa o'zgarsa matn ham
    // o'zgaradi). «Saqlanmaydi» deb qayta yozilsa bu test qizil.
    // Rozilik matni ATAYLAB qisqa (foydalanuvchi: «muddat kerak emas») —
    // muddatni aytmaydi, lekin rasm SAQLANISHI va suratga olinishini aytadi.
    const CONSENT_STORES: Record<string, RegExp> = {
      'uz-latn': /saqlanishiga.*suratga olinib/,
      'uz-cyrl': /сақланишига.*суратга олиниб/,
      ru: /хранение.*фотопроверку/,
      en: /stored.*photographed/,
    };
    for (const loc of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const text = read(`frontend/src/i18n/locales/${loc}.ts`);
      const block = text.slice(text.indexOf('\n  faceLogin: {'));
      const consent = block.match(/\n      consent: ([^\n]+)/)?.[1] ?? '';
      expect({ loc, stores: CONSENT_STORES[loc].test(consent) }).toEqual({ loc, stores: true });
      for (const key of ['secureNote', 'privacy']) {
        const line = block.match(new RegExp(`\\n      ${key}: ([^\\n]+)`))?.[1] ?? '';
        expect({ loc, key, has90: line.includes('90') }).toEqual({
          loc,
          key,
          has90: true,
        });
      }
    }
  });

  it('mobil — faqat kirish; yoqish va yuz kiritish web’da', () => {
    const step = read('mobile/src/features/auth/FaceChallengeStep.tsx');
    expect(step).toContain('FACE_LOGIN_PATH');
    expect(step).not.toContain('/face-auth/users');
  });
});

describe('yuz — yagona joyda kiritiladi', () => {
  it('yuz amallari bitta joyda; davomat jadvalida o‘sha yerning o‘zida ochiladi', () => {
    // Yuzni yuz orqali kirish ham, davomat ham ishlatadi — ro'yxat biriga
    // tegishli bo'lsa, ikkinchisini yoqqan korxona adashib qoladi.
    const login = read('frontend/src/components/face-auth/FaceLoginSettingsTab.tsx');
    expect(login).not.toContain('FaceEnrollDialog');
    expect(login).toContain('FACES_TAB_HREF');
    // Amallar BITTA hookda — ro'yxat ham, davomat jadvali ham shuni ishlatadi.
    expect(read('frontend/src/components/face-auth/useStaffFace.tsx')).toContain(
      '<FaceEnrollDialog',
    );
    expect(read('frontend/src/components/face-auth/StaffFacesCard.tsx')).toContain(
      'useStaffFace()',
    );
    // Davomat jadvalida yuz o'sha joyning O'ZIDA ochiladi (havola emas).
    const att = read('frontend/src/components/attendance/AttendanceSettingsTab.tsx');
    expect(att).toContain('useStaffFace()');
    for (const call of ['face.openView(', 'face.openEnroll(', 'face.openRemove(']) {
      expect(att).toContain(call);
    }
    for (const f of ['AttendanceSettingsTab.tsx', 'AttendanceTodayBoard.tsx']) {
      expect(read(`frontend/src/components/attendance/${f}`)).not.toContain(
        'tab=face-login',
      );
    }
    expect(read('frontend/src/pages/SettingsPage.tsx')).toContain('<StaffFacesCard />');
  });
});

describe('yuz orqali kirish — platforma qutqaradi', () => {
  it('super admin korxona sahifasida sozlamani O‘CHIRA oladi', () => {
    // Yuzi kiritilmagan rahbar qulflansa ichkaridan tuzatib bo'lmaydi.
    const page = read('frontend/src/pages/CompanyDetailPage.tsx');
    expect(page).toContain('overview?.profile.faceLoginRequired');
    expect(page).toContain('useDisableCompanyFaceLogin(id)');
    const api = read('frontend/src/modules/companies/api/companies.api.ts');
    expect(api).toContain('{ faceLoginRequired: false }');
    expect(api).not.toContain('faceLoginRequired: true');
  });
});

describe('yuz orqali kirish — matnlar', () => {
  const locales = { uzLatn, uzCyrl, ru, en } as unknown as Record<
    string,
    { faceLogin: { challenge: Record<string, string> } }
  >;

  it('buyruq matni to‘rtala tilda bor', () => {
    for (const [name, loc] of Object.entries(locales)) {
      for (const key of Object.values(FACE_ACTION_KEY)) {
        const leaf = key.split('.').pop() as string;
        expect(loc.faceLogin.challenge[leaf], `${name}.${key}`).toBeTruthy();
      }
    }
  });
});
