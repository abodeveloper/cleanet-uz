import 'reflect-metadata';
import { readFileSync, readdirSync, statSync } from 'fs';
import type { ServerResponse } from 'http';
import { join, relative } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UPLOAD_PATH_PATTERN } from '../../common/decorators/is-upload-path.decorator';
import { PaymentMethod } from '../../common/enums';
import {
  buildLogoFilename,
  buildPhotoFilename,
  deleteLocalUpload,
  resolveLocalUploadPath,
} from '../../common/utils/upload-files.util';
import { setUploadHeaders } from '../../config/uploads-static.config';
import { UpdateExpenseDto } from '../expenses/dto/expense.dto';
import { TenderLineDto } from '../payments/dto/payment.dto';

/**
 * Yuklangan fayl xodim ilovasi bilan bitta domenda ochiladi. Skriptli SVG ni
 * chek deb yuklab, uni ochgan rahbarning kirish tokenini olish mumkin edi.
 */
const SRC = join(__dirname, '..', '..');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.dto\.ts$/.test(name) ? [full] : [];
  });
}

describe('yuklangan fayllar xavfsizligi', () => {
  it('xodim surati hech qachon .svg bo‘lib saqlanmaydi', () => {
    for (const name of ['chek.svg', 'chek.SVG', 'x.html', 'x.png.svg', 'x']) {
      expect(buildPhotoFilename(name)).toMatch(/\.png$/);
    }
    expect(buildPhotoFilename('a.JPG')).toMatch(/\.jpg$/);
    expect(buildLogoFilename('logo.svg')).toMatch(/\.svg$/);
  });

  it('evidence va avatar surat nomini ishlatadi, logo — yagona SVG yo‘li', () => {
    const source = readFileSync(
      join(__dirname, 'uploads.controller.ts'),
      'utf8',
    );
    const [evidence, rest] = source.split("@Post('logo')");
    const avatar = rest.split("@Post('avatar')")[1];
    expect(evidence).toContain('buildPhotoFilename(file.originalname)');
    expect(evidence).not.toContain('buildLogoFilename(file');
    expect(avatar).toContain('buildPhotoFilename(file.originalname)');
    expect(avatar).not.toContain('buildLogoFilename(file');
  });

  it('/uploads javobi skriptni to‘xtatadi', () => {
    const headers: Record<string, string> = {};
    setUploadHeaders({
      setHeader: (k: string, v: string) => (headers[k] = v),
    } as unknown as ServerResponse);
    const csp = headers['Content-Security-Policy'];
    expect(csp).toMatch(/default-src 'none'/);
    expect(csp).toMatch(/(^|; )sandbox$/);
    expect(csp).not.toMatch(/script|allow-/);
    expect(readFileSync(join(SRC, 'main.ts'), 'utf8')).toContain(
      'setHeaders: setUploadHeaders',
    );
  });

  it('rasm manzili — faqat o‘zimizning /uploads', () => {
    for (const ok of [
      '/uploads/a-1.jpg',
      '/uploads/chek.jpg',
      '/uploads/logos/x/y.webp',
    ]) {
      expect(ok).toMatch(UPLOAD_PATH_PATTERN);
    }
    for (const bad of [
      'https://evil.example/login',
      '//evil.example/a.png',
      '/uploads/../.env',
      '/uploads/..%2f.env',
      '/uploads//evil.png',
      'javascript:alert(1)//a.png',
      '/uploads/a.html',
      '/uploads/a.png\n',
    ]) {
      expect(bad).not.toMatch(UPLOAD_PATH_PATTERN);
    }
  });

  it('naqd qatoriga ham begona manzil yozib bo‘lmaydi', () => {
    const errors = (receiptUrl: unknown) =>
      validateSync(
        plainToInstance(TenderLineDto, {
          paymentMethod: PaymentMethod.CASH,
          amount: 1000,
          receiptUrl,
        }),
      ).filter((e) => e.property === 'receiptUrl').length;
    expect(errors('https://evil.example/login')).toBe(1);
    for (const empty of [undefined, null, '']) expect(errors(empty)).toBe(0);
  });

  // Bo'sh matn endi rad etiladi — chekni olib tashlash yo'li `null` (oldin 500 edi).
  it('chiqim chekini null bilan olib tashlash mumkin', () => {
    const errors = validateSync(
      plainToInstance(UpdateExpenseDto, { receiptUrl: null }),
    );
    expect(errors).toEqual([]);
    const service = readFileSync(
      join(SRC, 'modules/expenses/expenses.service.ts'),
      'utf8',
    );
    expect(service).not.toContain('dto.receiptUrl.trim()');
  });

  it('so‘rovdagi har bir rasm maydoni @IsUploadPath bilan', () => {
    const missing: string[] = [];
    let found = 0;
    for (const file of walk(SRC)) {
      const text = readFileSync(file, 'utf8');
      const field =
        /\n {2}(\w*(?:receiptUrl|evidenceUrl|[pP]hotos))\??:\s*string/g;
      for (const m of text.matchAll(field)) {
        found += 1;
        const block = text.slice(0, m.index).split(/;\n/).pop() ?? '';
        if (!block.includes('@IsUploadPath(')) {
          missing.push(`${relative(SRC, file)}: ${m[1]}`);
        }
      }
    }
    expect(found).toBeGreaterThan(8);
    expect(missing).toEqual([]);
  });

  it('`..` bilan uploads papkasidan chiqib bo‘lmaydi', () => {
    expect(resolveLocalUploadPath('/uploads/../package.json')).toBeNull();
    deleteLocalUpload('/uploads/../package.json');
    expect(statSync(join(process.cwd(), 'package.json')).isFile()).toBe(true);
  });
});
