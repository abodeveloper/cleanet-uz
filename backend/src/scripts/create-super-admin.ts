/**
 * Production'da BIRINCHI super admin hisobini yaratadi.
 *
 * Seed (`SEED_DATA=true`) production uchun yaramaydi — u demo korxona,
 * demo mijozlar va hammaga ma'lum `admin123` parolini qo'shadi. Shu sababli
 * jonli serverda platforma egasi faqat shu skript orqali yaratiladi.
 *
 * Ishga tushirish (server, deploy papkasida):
 *   docker compose exec \
 *     -e SUPER_ADMIN_PHONE=+998901234567 \
 *     -e SUPER_ADMIN_PASSWORD='kuchli-parol' \
 *     -e SUPER_ADMIN_NAME='Ism Familiya' \
 *     backend node dist/src/scripts/create-super-admin.js
 *
 * Xavfsiz qayta ishlatiladi: shu telefon bilan foydalanuvchi bor bo'lsa
 * hech narsa o'zgartirmaydi (parolni ham) va shunday deb aytadi.
 */
import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { AppDataSource } from '../data-source';
import { Company } from '../entities/company.entity';
import { User } from '../entities/user.entity';
import { SubscriptionStatus, UserRole } from '../common/enums';
import { isCommonPassword } from '../common/utils/common-password.util';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`✖ ${name} berilmagan.`);
    process.exit(1);
  }
  return value;
}

async function main() {
  const phone = required('SUPER_ADMIN_PHONE');
  const password = required('SUPER_ADMIN_PASSWORD');
  const fullName = process.env.SUPER_ADMIN_NAME?.trim() || 'Super Admin';
  const companyName =
    process.env.PLATFORM_COMPANY_NAME?.trim() || 'Cleanet Platform';

  if (password.length < 8) {
    console.error("✖ Parol kamida 8 belgidan iborat bo'lsin.");
    process.exit(1);
  }
  if (isCommonPassword(password, phone)) {
    console.error('✖ Bu parolni topish oson. Boshqasini tanlang.');
    process.exit(1);
  }

  await AppDataSource.initialize();
  try {
    const users = AppDataSource.getRepository(User);
    const companies = AppDataSource.getRepository(Company);

    const existing = await users.findOne({ where: { phone } });
    if (existing) {
      console.log(
        `i ${phone} allaqachon mavjud (rol: ${existing.role}). Hech narsa o'zgartirilmadi.`,
      );
      return;
    }

    // Platforma korxonasi — super admin qaysi korxonada bo'lsa, o'sha
    // platformaniki hisoblanadi (common/services/platform-tenant.service.ts).
    // Shu sababli mavjud super admin bo'lsa uning korxonasini qayta ishlatamiz.
    const anySuperAdmin = await users.findOne({
      where: { role: UserRole.SUPER_ADMIN },
    });
    const company =
      (anySuperAdmin?.companyId
        ? await companies.findOne({ where: { id: anySuperAdmin.companyId } })
        : null) ??
      (await companies.save(
        companies.create({
          name: companyName,
          phone: '+998000000000',
          subscriptionStatus: SubscriptionStatus.ACTIVE,
        }),
      ));

    await users.save(
      users.create({
        companyId: company.id,
        fullName,
        phone,
        passwordHash: await bcrypt.hash(password, 10),
        role: UserRole.SUPER_ADMIN,
      }),
    );

    console.log(`✔ Super admin yaratildi: ${fullName} (${phone})`);
    console.log(`  Platforma korxonasi: ${company.name}`);
    console.log('  Endi ilovaga shu telefon va parol bilan kiring.');
  } finally {
    await AppDataSource.destroy();
  }
}

void main().catch((error) => {
  console.error('✖ Xato:', error);
  process.exit(1);
});
