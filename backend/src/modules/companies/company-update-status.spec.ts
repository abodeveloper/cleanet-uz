import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateCompanyDto } from './dto/company.dto';

/**
 * Obuna holati IKKINCHI eshikdan o'zgarmasin: `PATCH /companies/:id`
 * `changeStatus` ni chetlab o'tib, to'xtatishda muddatni muzlatmas va
 * tiklashda `is_active` ni qaytarmas edi. Holat faqat `/subscriptions/*`.
 * (`main.ts` dagi kabi `forbidNonWhitelisted` — maydon 400 bilan rad etiladi.)
 */
describe('UpdateCompanyDto — obuna holati', () => {
  const check = (body: Record<string, unknown>) =>
    validate(plainToInstance(UpdateCompanyDto, body), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

  it('subscriptionStatus qabul qilinmaydi', async () => {
    const errors = await check({ subscriptionStatus: 'suspended' });
    expect(errors.map((e) => e.property)).toContain('subscriptionStatus');
  });

  it('oddiy tahrir (nom, telefon) o‘tadi', async () => {
    expect(await check({ name: 'Toza gilam', phone: '+998901234567' })).toEqual(
      [],
    );
  });
});
