/**
 * Development: demo korxona xodimlariga chizilgan avatar qo'yadi.
 *
 * Ishlatish: npm run db:seed-avatars
 *
 * Faqat profil rasmi YO'Q xodimlarga tegadi — qo'lda yuklangan rasm
 * almashtirilmaydi; rahbarga tegilmaydi. Rasm `/uploads/demo-avatars` ga
 * yoziladi. Bu YUZ IZI emas: yuz orqali kirish va davomat uchun haqiqiy
 * yuz alohida kiritiladi.
 */
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { UserRole } from '../src/common/enums';
import { User } from '../src/entities/user.entity';
import { SeedService } from '../src/modules/seed/seed.service';

/** Seed'dagi demo rahbar — demo korxona shu hisob bo'yicha topiladi. */
const DEMO_ADMIN_PHONE = '+998901234567';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const admin = await app.get(DataSource).getRepository(User).findOne({
      where: { phone: DEMO_ADMIN_PHONE, role: UserRole.COMPANY_ADMIN },
    });
    if (!admin?.companyId) {
      throw new Error('Demo korxona topilmadi — avval seed ishga tushiring.');
    }
    const updated = await app.get(SeedService).seedDemoAvatars(admin.companyId);
    console.log(`✅ Demo avatarlar: ${updated} ta xodimga qo'yildi`);
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
