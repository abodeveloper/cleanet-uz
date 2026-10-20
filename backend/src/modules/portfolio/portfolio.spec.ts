import { randomUUID } from 'crypto';
import { readFileSync, rmSync } from 'fs';
import { join } from 'path';
import sharp from 'sharp';
import { customerKeyboard, prospectKeyboard } from '../telegram-bot/telegram-customer-copy';
import { portfolioDir, savePortfolioPhoto } from './portfolio-images';

const read = (file: string) => readFileSync(join(__dirname, file), 'utf8');

/**
 * Portfolio guardlari. Rasmlar `/uploads` dan OCHIQ xizmat qilinadi va
 * telefon suratida GPS bo'ladi — metadata saqlansa mijoz uyining manzili
 * internetga chiqardi. Yozish faqat rahbarga; boshqa yo'ldagi faylni
 * (buyurtma, xodim rasmi) portfolio qilib bo'lmaydi.
 */
describe('portfolio', () => {
  it('saqlangan rasmda EXIF/GPS yo‘q va o‘lchami cheklangan', async () => {
    const companyId = `test-${randomUUID()}`;
    try {
      const input = await sharp({
        create: { width: 2400, height: 1800, channels: 3, background: '#c08040' },
      })
        .jpeg()
        .withMetadata({ exif: { IFD0: { Make: 'Phone', Model: 'GPS-test' } } })
        .toBuffer();
      expect((await sharp(input).metadata()).exif).toBeDefined();

      const url = await savePortfolioPhoto(companyId, input);
      expect(url.startsWith(`/uploads/portfolio/${companyId}/`)).toBe(true);
      const saved = readFileSync(join(portfolioDir(companyId), url.split('/').pop()!));
      const meta = await sharp(saved).metadata();
      expect(meta.exif).toBeUndefined();
      expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(1600);
    } finally {
      rmSync(portfolioDir(companyId), { recursive: true, force: true });
    }
  });

  it('rasm metadata bilan saqlanmaydi (withMetadata yo‘q)', () => {
    expect(read('portfolio-images.ts')).not.toMatch(/\.withMetadata\(/);
  });

  it('yozish faqat rahbarga, rasm faqat o‘z korxonasi papkasidan', () => {
    const controller = read('portfolio.controller.ts');
    expect(controller).toMatch(/@Roles\(UserRole\.COMPANY_ADMIN\)/);
    expect(controller).not.toMatch(/@Public\(/);
    const service = read('portfolio.service.ts');
    expect(service).toMatch(/startsWith\(portfolioUrlPrefix\(companyId\)\)/);
    expect(service).toMatch(/includes\('\.\.'\)/);
  });

  it('mijozga faqat e’lon qilingan ishlar ketadi', () => {
    expect(read('portfolio.service.ts')).toMatch(/published: true/);
  });

  it('«Ishlarimiz» tugmasi qo‘shilganda ham qatorda ko‘pi bilan 2 tugma', () => {
    for (const kb of [
      customerKeyboard({ ordering: true, works: true }),
      customerKeyboard({ ordering: false, works: true }),
      prospectKeyboard({ ordering: true, works: true }),
      prospectKeyboard({ ordering: false, works: true }),
    ]) {
      const rows = (kb as { keyboard: unknown[][] }).keyboard;
      expect(rows.flat().length).toBeGreaterThan(0);
      for (const row of rows) expect(row.length).toBeLessThanOrEqual(2);
    }
  });
});
