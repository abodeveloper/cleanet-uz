import { UserRole } from '../../common/enums';
import {
  COPY,
  formatNotifyBody,
  brandHeader,
  esc,
  emojiForFact,
} from './telegram-copy';

describe('telegram-copy premium', () => {
  it('formatNotifyBody uses icon lines without ·', () => {
    const out = formatNotifyBody(
      "Mijoz: Ali · Yaratgan: Haydovchi Bekzod · O'zingizga oling.",
    );
    expect(out).toContain('👤 Mijoz: Ali');
    expect(out).toContain('✍️ Yaratgan: Haydovchi Bekzod');
    expect(out).toContain('➡️ O‘zingizga oling.'); // tutuq belgisi bitta (`typeset`)
    expect(out).not.toContain(' · ');
    expect(out).not.toContain('┄');
  });

  it('formatNotifyBody keeps single fact with icon', () => {
    expect(formatNotifyBody('Oddiy gap.')).toBe('🔹 Oddiy gap.');
    expect(emojiForFact('Mijoz: Ali')).toBe('👤');
  });

  it('formatNotifyBody escapes HTML', () => {
    expect(formatNotifyBody('A <b>x</b>')).toBe(
      '🔹 A &lt;b&gt;x&lt;/b&gt;',
    );
  });

  it('COPY.notify builds icon card without dashed separator', () => {
    const text = COPY.notify(
      'Abbos',
      'Yangi buyurtma — #12',
      'Mijoz: Ali · Summa: 100 000',
      '📦',
    );
    expect(text).toContain('🧺 <b>Abbos</b>');
    expect(text).not.toContain('┄');
    expect(text).toContain('📦 <b>Yangi buyurtma — #12</b>');
    expect(text).toContain('👤 Mijoz: Ali');
    expect(text).toContain('💰 Summa: 100 000');
  });

  it('staffWelcome shows identity with icons and company', () => {
    const text = COPY.staffWelcome(
      'Bekzod Ergashev',
      UserRole.DRIVER,
      'Abbos korxonasi',
    );
    expect(text).toContain('🧺 <b>Cleanet</b>');
    expect(text).toContain('🧑 <b>Ism:</b> Bekzod Ergashev');
    expect(text).toContain('💼 <b>Lavozim:</b> Haydovchi');
    expect(text).toContain('🏢 <b>Korxona:</b> Abbos korxonasi');
    expect(text).not.toContain('ERP');
    expect(text).not.toContain('┄');
  });

  it('staffLinked greets and lists caps', () => {
    const text = COPY.staffLinked('Ali', UserRole.OPERATOR, 'Test');
    expect(text).toContain('Akkaunt bog‘landi');
    expect(text).toContain('Salom, <b>Ali</b>');
    expect(text).toContain('🏢 <b>Korxona:</b> Test');
    expect(text).toContain('🔔');
  });

  it('otpPasswordReset shows code and brand', () => {
    const text = COPY.otpPasswordReset('1234', 5, 'Nodira');
    expect(text).toContain('🧺 <b>Cleanet</b>');
    expect(text).toContain('<code>1234</code>');
    expect(text).toContain('Nodira');
    expect(text).toContain('5 daqiqa');
    expect(text).toContain('🔑');
    expect(text).not.toContain('┄');
  });

  it('brandHeader has no dashed line', () => {
    const header = brandHeader('test').join('\n');
    expect(header).toContain('Cleanet');
    expect(header).not.toContain('┄');
    expect(esc('<x>')).toBe('&lt;x&gt;');
  });
});
