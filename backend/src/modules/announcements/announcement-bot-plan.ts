import { BadRequestException } from '@nestjs/common';
import { ANNOUNCEMENT_BOT_WEEKLY_MAX } from './announcement-rules';

type Db = { query: (sql: string, params?: unknown[]) => Promise<unknown> };

const NO_ID = '00000000-0000-0000-0000-000000000000';

/** Korxona boti ulanganmi (e'lon va maqola shu bot orqali boradi). */
export async function companyBotReady(db: Db, companyId: string): Promise<boolean> {
  const [row] = (await db.query(`SELECT telegram_bot_token AS token FROM companies WHERE id = $1`, [
    companyId,
  ])) as { token: string | null }[];
  return !!row?.token?.trim();
}

/**
 * Shu vaqtda botga yuborsa bo'ladimi: bot ulangan va haftalik chegara
 * to'lmagan. Chegara e'lon VA maqolaga UMUMIY — mijoz uchun ikkalasi ham
 * bitta «reklama» xabari (maqola ham `announcements` qatori orqali ketadi).
 */
export async function assertBotPlan(
  db: Db,
  companyId: string,
  selfId: string | null,
  at: Date,
): Promise<void> {
  if (!(await companyBotReady(db, companyId))) {
    throw new BadRequestException('Korxona boti ulanmagan — «Mijoz boti» sozlamasida ulang');
  }
  const [row] = (await db.query(
    `SELECT COUNT(*) AS n FROM announcements
      WHERE company_id = $1 AND id <> $2
        AND bot_status IN ('scheduled', 'sending', 'sent')
        AND COALESCE(bot_started_at, bot_send_at) > $3::timestamptz - interval '7 days'
        AND COALESCE(bot_started_at, bot_send_at) < $3::timestamptz + interval '7 days'`,
    [companyId, selfId ?? NO_ID, at.toISOString()],
  )) as { n: string }[];
  if (Number(row?.n ?? 0) >= ANNOUNCEMENT_BOT_WEEKLY_MAX) {
    throw new BadRequestException(
      `Botga haftasiga ko‘pi bilan ${ANNOUNCEMENT_BOT_WEEKLY_MAX} ta e’lon yoki maqola yuboriladi — boshqa kunni tanlang yoki faqat Kabinetda qoldiring`,
    );
  }
}
