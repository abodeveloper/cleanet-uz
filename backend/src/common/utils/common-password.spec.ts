import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { isCommonPassword } from './common-password.util';
import { COMMON_PASSWORD_MESSAGE } from '../decorators/is-not-common-password.decorator';
import { ResetPasswordDto } from '../../modules/auth/dto/password-reset.dto';
import { LoginDto } from '../../modules/auth/dto/login.dto';

describe('oson topiladigan parol', () => {
  it.each([
    'admin123',
    'ADMIN123',
    '123456',
    '12345678',
    '987654',
    '111111',
    '121212',
    '123123',
    'qwerty',
  ])('%s rad etiladi', (p) => {
    expect(isCommonPassword(p)).toBe(true);
  });

  it.each(['yangiParol123', 'gilam47osh', '482913', 'a1b2c3d4'])(
    '%s o‘tadi',
    (p) => {
      expect(isCommonPassword(p)).toBe(false);
    },
  );

  it('o‘z telefon raqami rad etiladi, begona raqam emas', () => {
    expect(isCommonPassword('901234589', '+998901234589')).toBe(true);
    expect(isCommonPassword('+998901234589', '+998901234589')).toBe(true);
    expect(isCommonPassword('901234589', '+998935550011')).toBe(false);
  });

  it('parol tiklashda tushunarli xabar chiqadi', () => {
    const dto = plainToInstance(ResetPasswordDto, {
      phone: '+998901234589',
      code: '4821',
      newPassword: '123456',
    });
    expect(validateSync(dto)[0].constraints).toEqual({
      isNotCommonPassword: COMMON_PASSWORD_MESSAGE,
    });
  });

  it('kirishda tekshirilmaydi — eski parolli xodim chetda qolmaydi', () => {
    const dto = plainToInstance(LoginDto, {
      phone: '+998901234589',
      password: '123456',
    });
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('parol o‘rnatadigan har bir DTO maydonida tekshiruv bor', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.dto.ts')) files.push(path);
      }
    };
    walk(join(__dirname, '../../modules'));
    const missing: string[] = [];
    let found = 0;
    for (const file of files) {
      if (file.endsWith('login.dto.ts')) continue;
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (!/^ {2}(password|newPassword|adminPassword)\??: string;/.test(line))
          return;
        found += 1;
        if (!lines[i - 1].includes('@IsNotCommonPassword()'))
          missing.push(`${file}:${i + 1}`);
      });
    }
    expect(found).toBeGreaterThanOrEqual(7);
    expect(missing).toEqual([]);
  });
});
