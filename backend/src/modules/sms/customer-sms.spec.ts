import { readFileSync } from 'fs';
import { join } from 'path';
import {
  customerSmsTemplateSamples,
  isCustomerSmsKind,
  smsAmount,
  smsCompanyName,
  smsDebt,
  smsOnWay,
  smsSegments,
  smsLoginCode,
  smsFamilyCode,
  tashkentMonthStart,
} from './customer-sms';
import { passwordResetSmsText } from './eskiz-sms.util';

describe('customer-sms', () => {
  it('Eskiz shartnomasi: faqat xizmat SMS — reklama so‘zlari yo‘q (4.1.5, 4.1.9)', () => {
    const AD = /chegirma|aksiya|bonus|sovg|skidka|akciya|%|yangilik|taklif/i;
    for (const { text } of customerSmsTemplateSamples()) {
      expect(text).not.toMatch(AD);
    }
    expect(passwordResetSmsText('1234')).not.toMatch(AD);
  });

  it('shartnoma qoidalari hujjati bor va SMS kodi unga ishora qiladi', () => {
    const doc = readFileSync(
      join(__dirname, '../../../../docs/agents/eskiz-sms-rules.md'),
      'utf8',
    );
    expect(doc).toContain('3096-2026');
    expect(doc).toContain('sms_opt_out');
  });

  it('SMS matnida NBSP yo‘q (Eskiz shablon bilan mos kelsin)', () => {
    for (const { text } of customerSmsTemplateSamples()) {
      expect(text.includes('\u00a0')).toBe(false);
    }
  });

  it('shablonlar lotin, kirillsiz, tipografik tutuqsiz (Eskiz moderatsiyasi)', () => {
    for (const { text } of customerSmsTemplateSamples()) {
      expect(/[а-яА-ЯёЁўқғҳ]/u.test(text)).toBe(false);
      expect(/[‘’ʻʼ—]/u.test(text)).toBe(false);
      // Kod SMS'lari — platforma nomi bilan (`SMS_PLATFORM_NAME`), qolgani — korxona nomi bilan.
      expect(text).toMatch(/^(EcoWash Navoiy|Cleanet)[: ]/);
      // «#12434» va GSM: hamma shablon oddiy 160 belgilik SMS'ga sig'masa
      // ham, ko'pi bilan 2 qism (UCS-2 ga o'tmaydi).
      expect([...text].every((ch) => ch.charCodeAt(0) < 128)).toBe(true);
      expect(smsSegments(text)).toBe(1);
    }
  });

  it('Kabinet kodi — bitta GSM qism, reklamasiz', () => {
    const login = smsLoginCode({ code: '4812' });
    // Eskiz yo'riqnomasi 2-band: resurs nomi + kod NIMA uchun. Nomi — platformaniki.
    expect(login).toBe('Cleanet ilovasiga kirish uchun tasdiqlash kodi 4812. Kodni hech kimga bermang.');
    expect(smsSegments(login)).toBe(1);
    const fam = smsFamilyCode({ requesterPhone: '+998901234567', code: '2059' });
    expect(fam).toContain('2059');
    expect(fam).toContain('**-45-67 raqamli mijoz');
    expect(fam).not.toContain('90123');
    expect(smsSegments(fam)).toBe(1);
  });

  it('buyurtma raqami SMS\'da «#12434» — gap boshida, «№» emas (UCS-2 narxi)', () => {
    const text = smsOnWay({ company: 'A', orderNumber: 12434, leg: 'pickup' });
    expect(text.startsWith('A: #12434 ')).toBe(true);
    expect(text).not.toContain('№');
    for (const { text: t } of customerSmsTemplateSamples()) {
      expect(t).not.toContain('№');
    }
  });

  it('xodim ismi yo‘q, «usta» emas «yuvuvchi»; telefon faqat yo‘lga chiqqanda', () => {
    for (const { kind, text } of customerSmsTemplateSamples()) {
      expect(text).not.toMatch(/\busta\b/);
      if (kind !== 'on_way') expect(text).not.toContain('+998');
    }
    expect(smsOnWay({ company: 'A', orderNumber: 1, leg: 'on_site', phone: '+998901234567' })).toContain('yuvuvchimiz');
  });

  it('tasdiqlash kodlari: resurs nomi va maqsad (Eskiz 2-band)', () => {
    expect(passwordResetSmsText('1234')).toMatch(/^Cleanet platformasidagi .+ parolini tiklash uchun kod: 1234/);
    expect(smsFamilyCode({ requesterPhone: null, code: '1' })).toMatch(/^Cleanet: \*\*-?.* raqamli mijoz .+ tasdiqlash kodini/);
  });

  it('qiymatlar GSM ga keltiriladi (tutuq, uzun chiziq)', () => {
    expect(smsCompanyName('O‘zbek — gilam')).toBe("O'zbek - gilam");
    expect(smsCompanyName('«Toza» № 1…')).toBe('"Toza" No 1...');
  });

  it('korxona nomi qisqartiriladi va tutuq ASCII ga keltiriladi', () => {
    expect(smsCompanyName('O‘zbek gilam yuvish markazi va boshqalar')).toBe(
      "O'zbek gilam yuvish mark",
    );
    expect(smsCompanyName(null)).toBe('Cleanet');
  });

  it('summa — oddiy bo‘shliq bilan, tiyinsiz', () => {
    expect(smsAmount('150000.00')).toBe('150 000');
    expect(
      smsDebt({ company: 'A', amount: smsAmount(1234567), stage: 'today' }),
    ).toBe("A: eslatma - qarzingiz 1 234 567 so'm, to'lash muddati bugun.");
  });

  it('segmentlar: GSM 160, Unicode 70', () => {
    expect(smsSegments('a'.repeat(160))).toBe(1);
    expect(smsSegments('a'.repeat(161))).toBe(2);
    expect(smsSegments('№'.repeat(70))).toBe(1);
    expect(smsSegments('№'.repeat(71))).toBe(2);
    // Eskiz jadvali: 2 qism — lotin 306, kirill 134.
    expect(smsSegments('a'.repeat(306))).toBe(2);
    expect(smsSegments('a'.repeat(307))).toBe(3);
    expect(smsSegments('я'.repeat(134))).toBe(2);
    // Eskiz misollari: «Promokod: {BAHOR25}» — 21 joy, lotin; emoji — ikki joy.
    expect(smsSegments('a'.repeat(158) + '{')).toBe(1);
    expect(smsSegments('a'.repeat(159) + '{')).toBe(2);
    expect(smsSegments('Zakaz №482 qabul qilindi' + ' x'.repeat(30))).toBe(2);
    expect(smsSegments('a'.repeat(68) + '🎉')).toBe(1);
    expect(smsSegments('a'.repeat(69) + '🎉')).toBe(2);
    // GSM'da bor, lekin Eskiz ro'yxatida yo'q belgilar — Unicode tarifi.
    expect(smsSegments('a'.repeat(100) + '~')).toBe(2);
    expect(smsSegments('a'.repeat(100) + 'é')).toBe(2);
  });

  it('Toshkent oyi boshi', () => {
    // 2026-11-30 21:00 UTC = 2026-12-01 02:00 Toshkent → dekabr boshi.
    expect(
      tashkentMonthStart(new Date('2026-11-30T21:00:00Z')).toISOString(),
    ).toBe('2026-11-30T19:00:00.000Z');
  });

  it('noma’lum tur SMS emas', () => {
    expect(isCustomerSmsKind('ready')).toBe(true);
    expect(isCustomerSmsKind('done')).toBe(true);
    expect(isCustomerSmsKind('arrived')).toBe(false);
    expect(isCustomerSmsKind(undefined)).toBe(false);
  });

  it('router va scheduler SMS ni faqat shablon va smsKind bilan yuboradi', () => {
    const dir = join(__dirname, '../notifications');
    for (const file of [
      'notification-router.service.ts',
      'notification-scheduler.service.ts',
    ]) {
      const src = readFileSync(join(dir, file), 'utf8');
      const blocks = src.split('channel: NotificationChannel.SMS').slice(1);
      expect(blocks.length).toBeGreaterThan(0);
      for (const b of blocks) {
        expect(b.slice(0, 600)).toMatch(/smsKind/);
      }
    }
  });
});

describe('kirish kodi — Eskiz bilan kelishilgan matn', () => {
  it('«Cleanet ilovasiga kirish uchun tasdiqlash kodi …» — korxona nomi yo‘q, 1 SMS', () => {
    const { smsLoginCode: login } = jest.requireActual('./customer-sms');
    const text = login({ code: '4812' });
    expect(text).toBe(
      'Cleanet ilovasiga kirish uchun tasdiqlash kodi 4812. Kodni hech kimga bermang.',
    );
    expect(smsSegments(text)).toBe(1);
  });
});

describe('namunalarda o‘zgaruvchan qismlar', () => {
  it('har namunada korxona nomi belgilangan, izoh tayyor, matn maskasiz', () => {
    // Kod SMS'lari — platforma nomi bilan, korxona nomi yo'q (`SMS_PLATFORM_NAME`).
    const codeKinds = ['login_code', 'family_code', 'phone_changed'];
    for (const sample of customerSmsTemplateSamples().filter((x) => !codeKinds.includes(x.kind))) {
      expect(sample.vars[0]).toEqual({ kind: 'company', value: 'EcoWash Navoiy' });
      expect(sample.note).toContain("O'zgaruvchan qismlar: korxona nomi (EcoWash Navoiy)");
      expect(sample.text).not.toMatch(/\{|\[|#[A-Z]/);
      for (const v of sample.vars) expect(sample.text).toContain(v.value);
    }
    const onWay = customerSmsTemplateSamples()[0];
    expect(onWay.vars.map((v) => v.kind)).toEqual(['company', 'order', 'phone']);
    const paid = customerSmsTemplateSamples().find((x) => x.text.includes("150 000 so'm to'lov"))!;
    expect(paid.vars.filter((v) => v.kind === 'amount')).toEqual([{ kind: 'amount', value: "150 000 so'm" }]);
    const debt = customerSmsTemplateSamples().find((x) => x.variant === 'done.debt')!;
    expect(debt.vars.filter((v) => v.value === "280 000 so'm")).toHaveLength(2);
    expect(debt.note.match(/280 000/g)).toHaveLength(1);
  });
});

describe('Eskiz API izohni olmaydi — korxona nomili matn faqat kabinetdan', () => {
  it('korxona nomi yoki raqam oxiri bor namuna `manual`; faqat raqamlisi — API orqali', () => {
    const samples = customerSmsTemplateSamples();
    const login = samples.find((s) => s.text.includes('ilovasiga kirish uchun tasdiqlash kodi'));
    const family = samples.find((s) => s.text.includes('raqamli mijoz buyurtmalaringizni kuzatmoqchi'));
    // Kirish kodi — o'zgaruvchan nom yo'q, API orqali; oila kodida raqam oxiri bor — kabinetdan.
    expect(login?.manual).toBe(false);
    expect(family?.manual).toBe(true);
    // Har bir `manual` namunada moderatorga izoh bor — kabinetda shuni yozadi.
    for (const s of samples.filter((x) => x.manual)) expect(s.note).toMatch(/O'zgaruvchan qismlar/);
    for (const s of samples.filter((x) => !x.manual)) {
      expect(s.vars.every((v) => !['company', 'phone_tail', 'domain'].includes(v.kind))).toBe(true);
    }
  });
});
