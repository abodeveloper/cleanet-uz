import {
  CODE_COOLDOWN_MS,
  CODE_PHONE_DAILY_MAX,
  codeRequestBlock,
  deviceNameFromUa,
  generateCode,
  hashCode,
  isCodeShape,
  maskPhone,
} from './web-login-rules';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('Kabinetga brauzerdan kirish — qoidalar', () => {
  it('kod — 4 raqam, kriptografik tasodif', () => {
    for (let i = 0; i < 200; i++)
      expect(generateCode()).toMatch(/^[1-9]\d{3}$/);
    const src = readFileSync(join(__dirname, 'web-login-rules.ts'), 'utf8');
    expect(src).toContain('randomInt');
    expect(src).not.toContain('Math.random');
  });

  it('xesh qatorga bog‘langan — bir xil kod ikki qatorda ikki xil', () => {
    expect(hashCode('a', '1234')).not.toBe(hashCode('b', '1234'));
    expect(hashCode('a', ' 1234 ')).toBe(hashCode('a', '1234'));
  });

  it('kod shakli', () => {
    expect(isCodeShape('0123')).toBe(true);
    expect(isCodeShape('123')).toBe(false);
    expect(isCodeShape('12a4')).toBe(false);
    expect(isCodeShape(null)).toBe(false);
  });

  it('raqam ekranda yashirin', () => {
    expect(maskPhone('+998901234567')).toBe('+998 90 *** ** 67');
  });

  it('60 soniya kutish va kunlik chegara', () => {
    const now = new Date('2026-11-24T10:00:00Z');
    expect(codeRequestBlock([], now)).toBeNull();
    const justNow = new Date(now.getTime() - 20_000);
    expect(codeRequestBlock([justNow], now)).toEqual({
      reason: 'cooldown',
      waitSeconds: 40,
    });
    const old = new Date(now.getTime() - CODE_COOLDOWN_MS - 1);
    expect(codeRequestBlock([old], now)).toBeNull();
    const day = Array.from(
      { length: CODE_PHONE_DAILY_MAX },
      (_, i) => new Date(now.getTime() - (i + 2) * 3_600_000),
    );
    // Eng eskisi 6 soat oldin — 18 soatdan keyin ochiladi (kalendar kuni emas).
    expect(codeRequestBlock(day, now)).toEqual({
      reason: 'phone_daily',
      waitSeconds: 18 * 3600,
    });
    const yesterday = day.map((d) => new Date(d.getTime() - 86_400_000));
    expect(codeRequestBlock(yesterday, now)).toBeNull();
  });

  it('qurilma nomi', () => {
    expect(
      deviceNameFromUa(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Safari/604.1',
      ),
    ).toBe('Safari · iPhone');
    expect(
      deviceNameFromUa(
        'Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile Safari/537.36',
      ),
    ).toBe('Chrome · Android');
    expect(deviceNameFromUa('')).toBeNull();
  });
});

describe('Brauzer sessiyasi — chatsiz mijoz', () => {
  const svc = readFileSync(join(__dirname, 'customer-app.service.ts'), 'utf8');
  const req = readFileSync(
    join(__dirname, '../telegram-bot/customer-bot-request.service.ts'),
    'utf8',
  );
  const login = readFileSync(
    join(__dirname, 'customer-app-login.service.ts'),
    'utf8',
  );

  it('sessiya tokeni serverda tekshiriladi (yopilgan / raqam o‘zgargan — o‘ladi)', () => {
    expect(svc).toContain(
      'await this.webSessions.assertOpen(p.cid, p.sid, selfId)',
    );
  });

  it('chat bo‘yicha qidiruvlar chat bo‘lmasa o‘tkazib yuboriladi (boshqa odamning murojaati topilmasin)', () => {
    const submit = req.slice(
      req.indexOf('async submit('),
      req.indexOf('private async notifyStaff('),
    );
    // Brauzerda faqat mijozning O'Z Kabinet AI suhbati kaliti (`aiChatId` =
    // `kabinet:<o'zi>`), umumiy chat emas (2026-12-07).
    expect(submit).toMatch(
      /const requestChatId = input\.chatId \?\? input\.aiChatId \?\? null;\s*const chatRequest = requestChatId\s*\?/,
    );
    expect(submit).toMatch(/const campaign = input\.chatId\s*\?/);
    expect(submit).toMatch(/const chatTaken = chatId\s*\?/);
    expect(submit).toContain('isCustomerBlocked(');
  });

  it('kod faqat SMS qoidasi ruxsat berganda; yangi raqam — ro‘yxatdan o‘tish', () => {
    // Platforma o'chirgichi, super admin ruxsati, korxona o'chirgichi va
    // «Kirish kodlari» guruhi — bitta funksiyada (`webLoginAvailable`).
    expect(login).toContain('this.smsGate.webLoginAvailable(companyId)');
    // 2026-11-26: notanish raqamga ham kod — kod to'g'ri bo'lsa karta ochiladi.
    expect(login).toContain('this.registerWebCustomer(companyId, phone)');
    // SMS faqat `claim` orqali — voz kechish, oylik chegara, iz.
    expect(login).toContain('this.smsGate.claim(');
    expect(login).not.toContain('this.eskiz.send(');
    expect(login.indexOf('this.smsGate.claim(')).toBeLessThan(
      login.indexOf('this.eskiz.deliver('),
    );
  });

  it('kod javobda HECH QACHON qaytmaydi', () => {
    const view = login.slice(login.indexOf('private sentView('));
    expect(view).not.toMatch(/code/);
  });
});
