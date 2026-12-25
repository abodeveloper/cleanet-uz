import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { COMPANY_ASSIGNABLE_ROLES, UserRole } from '../../common/enums';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';

/**
 * Huquqni oshirishdan himoya.
 *
 * Korxona rahbari xodim qo'shish orqali o'ziga `super_admin` ocha olsa,
 * boshqa korxonalarning ma'lumotiga va platforma sozlamalariga kirib olardi.
 * Shu sababli rol ro'yxati DTO darajasida qulflangan.
 */
describe('korxona rollari', () => {
  it("ro'yxatda super_admin yo'q, qolgan barcha rollar bor", () => {
    expect(COMPANY_ASSIGNABLE_ROLES).not.toContain(UserRole.SUPER_ADMIN);
    expect([...COMPANY_ASSIGNABLE_ROLES].sort()).toEqual(
      Object.values(UserRole)
        .filter((r) => r !== UserRole.SUPER_ADMIN)
        .sort(),
    );
  });

  const base = {
    fullName: 'Test Xodim',
    phone: '+998901234500',
    password: 'gilam47osh',
  };

  it('xodim yaratishda super_admin rad etiladi', () => {
    const errors = validateSync(
      plainToInstance(CreateUserDto, { ...base, role: UserRole.SUPER_ADMIN }),
    );
    expect(errors.map((e) => e.property)).toContain('role');
  });

  it('korxona roli bilan yaratish o‘tadi', () => {
    const errors = validateSync(
      plainToInstance(CreateUserDto, { ...base, role: UserRole.WASHER }),
    );
    expect(errors).toEqual([]);
  });

  it('rolni super_admin ga o‘zgartirish rad etiladi', () => {
    const errors = validateSync(
      plainToInstance(UpdateUserDto, { role: UserRole.SUPER_ADMIN }),
    );
    expect(errors.map((e) => e.property)).toContain('role');
  });
});
