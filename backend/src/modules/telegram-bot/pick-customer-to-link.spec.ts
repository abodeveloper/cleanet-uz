import type { Customer } from '../../entities/customer.entity';
import { pickCustomerToLink } from './telegram-customer-lookup';

/**
 * Telegram tasdiqlagan raqam qaysi kartaga ulanadi. Qo'shimcha raqamni mijoz
 * o'zi yozadi — u BOSHQA odamning ulangan kartasini tortib olmasligi shart.
 */
const card = (over: Partial<Customer>) => ({ id: 'x', phoneNumber: null, phoneNumber2: null, telegramChatId: null, ...over }) as Customer;

describe('pickCustomerToLink', () => {
  const B = '+998902220000';

  it('asosiy raqam — doim o‘sha karta (qo‘shimchasi mos keladigan yangiroq karta bo‘lsa ham)', () => {
    const aNewer = card({ id: 'A', phoneNumber: '+998901110000', phoneNumber2: B, telegramChatId: 'chatA' });
    const bOwn = card({ id: 'B', phoneNumber: B });
    expect(pickCustomerToLink([aNewer, bOwn], B, 'chatB')?.id).toBe('B');
  });

  it('faqat qo‘shimcha raqam mos, karta boshqa Telegramga ulangan — ULANMAYDI (null)', () => {
    const a = card({ id: 'A', phoneNumber: '+998901110000', phoneNumber2: B, telegramChatId: 'chatA' });
    expect(pickCustomerToLink([a], B, 'chatB')).toBeNull();
  });

  it('faqat qo‘shimcha raqam mos, karta Telegramsiz — ulanadi (ona kartasi, farzand raqami)', () => {
    const mom = card({ id: 'MOM', phoneNumber: '+998901110000', phoneNumber2: B, telegramChatId: null });
    expect(pickCustomerToLink([mom], B, 'chatB')?.id).toBe('MOM');
  });

  it('shu chatning o‘zi ulangan karta — qayta ulanadi', () => {
    const a = card({ id: 'A', phoneNumber: '+998901110000', phoneNumber2: B, telegramChatId: 'chatB' });
    expect(pickCustomerToLink([a], B, 'chatB')?.id).toBe('A');
  });

  it('format farqi (90 222 00 00) — baribir asosiy raqam deb tanilaydi', () => {
    const b = card({ id: 'B', phoneNumber: '+998 90 222 00 00' });
    expect(pickCustomerToLink([b], '902220000', 'chatB')?.id).toBe('B');
  });
});
