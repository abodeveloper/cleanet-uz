import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  dictionaryItemName,
  guessItemName,
  sanitizeServiceTranslations,
} from '../common/settings/service-catalog';

/**
 * Mavjud xizmatlarga buyum nomining ruscha va inglizchasi — lug'atdan
 * (Gilam → Ковёр/Carpet). Faqat bo'sh joyga; rahbar formada ko'radi va
 * tuzatadi. Lug'atda yo'q nom tegilmaydi (o'zbekcha qoladi).
 */
export class ServiceItemTranslations1793680000000 implements MigrationInterface {
  name = 'ServiceItemTranslations1793680000000';

  public async up(q: QueryRunner): Promise<void> {
    const rows: { id: string; name: string; item_name: string | null; translations: unknown }[] =
      await q.query(`SELECT id, name, item_name, translations FROM "services"`);
    for (const r of rows) {
      const uz = r.item_name?.trim() || guessItemName(r.name) || r.name;
      const tr = sanitizeServiceTranslations(r.translations);
      let changed = false;
      for (const lang of ['ru', 'en'] as const) {
        if (tr[lang]?.itemName) continue;
        const word = dictionaryItemName(uz, lang);
        if (!word) continue;
        tr[lang] = { ...(tr[lang] ?? {}), itemName: word };
        changed = true;
      }
      if (changed) {
        await q.query(`UPDATE "services" SET translations = $2 WHERE id = $1`, [r.id, JSON.stringify(tr)]);
      }
    }
  }

  public async down(): Promise<void> {
    // Ma'lumot to'ldirish — orqaga qaytarilmaydi (rahbar tuzatgan bo'lishi mumkin).
  }
}
