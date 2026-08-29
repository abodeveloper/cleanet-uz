import { SetMetadata } from '@nestjs/common';

export const ALLOW_WHEN_LOCKED_KEY = 'allowWhenLocked';

/**
 * Obuna bloklangan bo'lsa ham ishlaydigan endpoint.
 *
 * Faqat foydalanuvchiga **holatdan chiqish yo'lini** ko'rsatadigan yo'llarga
 * qo'yiladi: profil, obuna holati/tarixi, platforma aloqalari, brend.
 * Biznes amaliga qo'yilsa blok ma'nosini yo'qotadi.
 */
export const AllowWhenLocked = () => SetMetadata(ALLOW_WHEN_LOCKED_KEY, true);
