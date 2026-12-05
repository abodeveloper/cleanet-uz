import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Mijozlarga xabarlar» (2026-12-05, egasining qarori): mijoz xabarining
 * SMS'i endi BITTA jadvalda — mavzu × kanal (`company_notification_settings`).
 * Ilgari ikkinchi qatlam — SMS guruhlari (`companies.customer_sms_groups`:
 * order / schedule / money / codes) — ham bor edi va ikkalasi bir ishni qilardi.
 *
 * Korxona o'chirgan guruh shu yerda mavzu SMS'iga ko'chadi: mavzuning HAMMA
 * guruhi o'chiq bo'lsa — mavzu SMS'i o'chadi (aralash mavzu yoqiq qoladi —
 * mijozga xabar yo'qolgandan ko'ra bitta ortiqcha SMS yaxshi). Keyin guruhlarda
 * faqat «Kirish kodlari» ma'noga ega qoladi: tanlangan — `NULL` (hammasi),
 * aks holda kodlarsiz uchta guruh. `down` — guruhlarni qaytarmaydi (ma'lumot
 * yo'qolmaydi: mavzu sozlamasi o'z joyida).
 */
const TOPIC_GROUPS: Record<string, string[]> = {
  customer_pickup: ['order', 'schedule'],
  customer_onsite_visit: ['order', 'schedule'],
  customer_delivery: ['order', 'schedule'],
  customer_ready: ['order'],
  customer_debt: ['money'],
  customer_status: ['order', 'money'],
};

export class CustomerSmsGroupsToTopics1794600000000 implements MigrationInterface {
  name = 'CustomerSmsGroupsToTopics1794600000000';

  public async up(q: QueryRunner): Promise<void> {
    const rows = (await q.query(
      `SELECT id, customer_sms_groups AS groups FROM companies WHERE customer_sms_groups IS NOT NULL`,
    )) as { id: string; groups: unknown }[];
    for (const r of rows) {
      const groups = Array.isArray(r.groups) ? (r.groups as string[]) : [];
      const off = Object.entries(TOPIC_GROUPS)
        .filter(([, gs]) => gs.every((g) => !groups.includes(g)))
        .map(([topic]) => topic);
      if (off.length) {
        const patch: Record<string, { sms: boolean }> = {};
        for (const topic of off) patch[topic] = { sms: false };
        await q.query(
          `INSERT INTO company_notification_settings (company_id, preferences)
           VALUES ($1, '{}'::jsonb) ON CONFLICT (company_id) DO NOTHING`,
          [r.id],
        );
        // Mavzudagi boshqa kanallar (telegram) saqlanadi — faqat `sms` qo'shiladi.
        for (const topic of off) {
          await q.query(
            `UPDATE company_notification_settings
                SET preferences = jsonb_set(preferences, ARRAY[$2::text],
                      COALESCE(preferences->$2, '{}'::jsonb) || '{"sms": false}'::jsonb)
              WHERE company_id = $1`,
            [r.id, topic],
          );
        }
      }
      await q.query(
        `UPDATE companies SET customer_sms_groups = $2::jsonb WHERE id = $1`,
        [
          r.id,
          groups.includes('codes')
            ? null
            : JSON.stringify(['order', 'schedule', 'money']),
        ],
      );
    }
  }

  public async down(): Promise<void> {
    // Qaytarilmaydi: mavzu sozlamasi o'z joyida, guruhlar faqat kodlar uchun.
  }
}
