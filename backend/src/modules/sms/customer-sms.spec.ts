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
  smsContactPhone,
  smsPhoneChanged,
  tashkentMonthStart,
  codeSmsSamples,
  fillSmsSample,
  isCompanyFixedSmsKind,
  smsSamplePattern,
} from './customer-sms';
import { matchEskizTemplateBy, passwordResetSmsText } from './eskiz-sms.util';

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
      expect(text).toMatch(/^(EcoWash Navoiy|Cleanet)[: ]/);
      // «#12434» va GSM: hamma shablon oddiy 160 belgilik SMS'ga sig'masa
      // ham, ko'pi bilan 2 qism (UCS-2 ga o'tmaydi).
      expect([...text].every((ch) => ch.charCodeAt(0) < 128)).toBe(true);
      expect(smsSegments(text)).toBe(1);
    }
  });

  it('Kabinet kodi — bitta GSM qism, reklamasiz', () => {
    const login = smsLoginCode({ company: 'Navoiy Gilam', code: '4812' });
    // Eskiz yo'riqnomasi 2-band: resurs nomi + kod NIMA uchun.
    expect(login).toBe('Navoiy Gilam ilovasiga kirish uchun tasdiqlash kodi 4812. Kodni hech kimga bermang.');
    expect(smsSegments(login)).toBe(1);
  });

  it('raqam almashdi — korxona aloqa raqami bilan, yangi raqam faqat oxiri', () => {
    const text = smsPhoneChanged({ company: 'Navoiy Gilam', newPhone: '+998901234567', contactPhone: '+998 71 200-50-60' });
    expect(text).toBe(
      "Navoiy Gilam ilovasidagi hisobingiz raqami **-45-67 ga almashtirildi. Bu siz bo'lmasangiz, +998 71 200-50-60 raqamiga qo'ng'iroq qiling.",
    );
    expect(text).not.toContain('90123');
    expect(smsSegments(text)).toBe(1);
  });

  it('aloqa raqami: bot «Aloqa» raqami, bo‘lmasa asosiy', () => {
    expect(smsContactPhone({ phone: '+998711111111', customerPhone: '+998722222222' })).toBe('+998722222222');
    expect(smsContactPhone({ phone: '+998711111111', customerPhone: ' ' })).toBe('+998711111111');
    expect(smsContactPhone({ phone: null, customerPhone: null })).toBeNull();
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
      // Korxona raqami — «raqam almashdi» ogohlantirishida ham (qayerga qo'ng'iroq qilish).
      if (kind !== 'on_way' && kind !== 'phone_changed') expect(text).not.toContain('+998');
    }
    expect(smsOnWay({ company: 'A', orderNumber: 1, leg: 'on_site', phone: '+998901234567' })).toContain('yuvuvchimiz');
  });

  it('tasdiqlash kodlari: resurs nomi va maqsad (Eskiz 2-band)', () => {
    expect(passwordResetSmsText('1234')).toMatch(/^Cleanet platformasidagi .+ parolini tiklash uchun kod: 1234/);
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
  it('«<korxona> ilovasiga kirish uchun tasdiqlash kodi …», 1 SMS', () => {
    const { smsLoginCode: login } = jest.requireActual('./customer-sms');
    const text = login({ company: 'EcoWash Navoiy', code: '4812' });
    expect(text).toBe(
      'EcoWash Navoiy ilovasiga kirish uchun tasdiqlash kodi 4812. Kodni hech kimga bermang.',
    );
    expect(smsSegments(text)).toBe(1);
  });
});

describe('namunalarda o‘zgaruvchan qismlar', () => {
  it('har namunada korxona nomi belgilangan, izoh tayyor, matn maskasiz', () => {
    for (const sample of customerSmsTemplateSamples()) {
      if (isCompanyFixedSmsKind(sample.kind)) continue;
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

describe('Eskiz API izohni olmaydi — shablon faqat kabinetdan, izoh bilan', () => {
  it('o‘zgaruvchan qismi bor har namunada moderatorga izoh tayyor', () => {
    const missing = customerSmsTemplateSamples().filter(
      (s) => s.vars.length && !/O'zgaruvchan qismlar/.test(s.note),
    );
    expect(missing.map((s) => s.text)).toEqual([]);
  });
});

describe('kod SMS — korxona nomi o‘zgarmas (Eskiz, 2026-12-03)', () => {
  it('umumiy namunalarda kod SMS «Cleanet» nomi bilan, korxona nomi o‘zgaruvchan emas', () => {
    const codes = customerSmsTemplateSamples().filter((s) => isCompanyFixedSmsKind(s.kind));
    expect(codes.map((s) => s.kind)).toEqual(['login_code', 'phone_changed']);
    for (const s of codes) {
      expect(s.text).toMatch(/^Cleanet/);
      expect(s.vars.some((v) => v.kind === 'company')).toBe(false);
      expect(s.note).not.toContain('korxona nomi');
    }
  });

  it('korxona matni: nom o‘zgarmas, izohda faqat kod/raqam oxiri', () => {
    const [login, changed] = codeSmsSamples('Navoiy Gilam', '+998712223344');
    expect(login.text).toBe(
      'Navoiy Gilam ilovasiga kirish uchun tasdiqlash kodi 4812. Kodni hech kimga bermang.',
    );
    expect(login.note).toBe("O'zgaruvchan qismlar: kod (4812). Qolgan matn o'zgarmaydi.");
    expect(changed.vars.map((v) => v.kind)).toEqual(['phone_tail', 'phone']);
    expect(changed.text).toContain('+998712223344 raqamiga');
  });

  it('andoza: boshqa kod bilan yozilgan shablon mos, boshqa korxona nomi — yo‘q', () => {
    const [login] = codeSmsSamples('Navoiy Gilam');
    const re = smsSamplePattern(login);
    expect(re.test('Navoiy Gilam ilovasiga kirish uchun tasdiqlash kodi 0000. Kodni hech kimga bermang.')).toBe(true);
    expect(re.test('EcoWash Navoiy ilovasiga kirish uchun tasdiqlash kodi 4812. Kodni hech kimga bermang.')).toBe(false);
    const list = [
      { id: 1, template: '', originalText: 'Navoiy  Gilam ilovasiga kirish uchun tasdiqlash kodi 1234. Kodni hech kimga bermang.', status: 'service' },
    ];
    expect(matchEskizTemplateBy((t) => re.test(t), list)?.id).toBe(1);
  });

  it('sinov: faqat o‘zgaruvchan joylar almashadi', () => {
    const [, changed] = codeSmsSamples(null);
    expect(fillSmsSample(changed, ['**-11-22', '+998719998877'])).toBe(
      "Cleanet ilovasidagi hisobingiz raqami **-11-22 ga almashtirildi. Bu siz bo'lmasangiz, +998719998877 raqamiga qo'ng'iroq qiling.",
    );
    // Qiymat berilmagan joy — asl holida.
    expect(fillSmsSample(changed, ['**-11-22'])).toContain('+998712005060 raqamiga');
  });
});
