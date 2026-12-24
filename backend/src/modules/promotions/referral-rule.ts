import { randomInt } from 'crypto';
import type { EntityManager } from 'typeorm';
import {
  OrderPromotion,
  type OrderPromotionSource,
} from '../../entities/order-promotion.entity';
import { Promotion } from '../../entities/promotion.entity';
import { Referral } from '../../entities/referral.entity';

/**
 * «Do'st tavsiyasi» (aksiyalar 2-bosqichi, rahbar qarorlari 2026-12-02).
 * DI'siz (faqat `EntityManager`) — bot, Kabinet va buyurtma bog'lash o'z
 * tranzaksiyasida chaqiradi. Qoida: `docs/agents/orders/promotions.md`
 * («Referral»).
 *
 * Faqat HAVOLA orqali (qaror 4): do'st botni `/start r_<kod>` bilan
 * ochadi. Operator «kim tavsiya qildi» deb belgilamaydi — rad etilgan
 * variant: operator tanishiga bonus yozib berishi mumkin edi; shikoyat
 * ko'paysa keyin qo'shiladi.
 */
export const REFERRAL_START_PREFIX = 'r_';

/** Havola kodi: 6 belgi, adashtiradigan harflarsiz (O/0, I/1). */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newReferralCode(): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

/** `/start r_A7K3QX` → `A7K3QX` (aks holda `null`). */
export function referralCodeFromStart(text: string): string | null {
  const payload = text.trim().split(/\s+/)[1] ?? '';
  if (!payload.startsWith(REFERRAL_START_PREFIX)) return null;
  const code = payload.slice(REFERRAL_START_PREFIX.length).toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(code) ? code : null;
}

/** Ismning birinchi so'zi — do'stga familiya va raqam aytilmaydi. */
export function firstName(fullName: string | null | undefined): string {
  return (fullName ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * Limitni band qilgan do'stlar. Faqat DO'ST qatorlari: taklif qilganning
 * mukofoti — berilgan va'da, u ham sanalsa limit ikki baravar tez tugardi.
 * Shart `PromotionsService.usage` bilan bir xil.
 */
async function referralFriendsUsed(
  manager: EntityManager,
  promotionId: string,
): Promise<number> {
  const [row] = await manager.query<{ n: number }[]>(
    `SELECT COUNT(*)::int AS n
       FROM order_promotions op JOIN orders o ON o.id = op.order_id
      WHERE op.promotion_id = $1 AND op.referral_role = 'friend'
        AND op.removed_at IS NULL AND op.split_from_order_id IS NULL
        AND o.status <> 'cancelled'
        AND NOT (o.status = 'completed' AND NOT op.wins)`,
    [promotionId],
  );
  return row?.n ?? 0;
}

/**
 * Hozir ishlayotgan «Do'st tavsiyasi» (bir vaqtda bittasi —
 * `assertOneReferral`). Jami limit ham SHU YERDA (2026-12-24): bot taklifi,
 * Kabinet kartasi va buyurtma bir joydan o'qiydi. Rejected: faqat buyurtmada
 * tekshirish — bot va Kabinet berilmaydigan chegirmani va'da qilaverardi.
 */
export async function activeReferralProgram(
  manager: EntityManager,
  companyId: string,
  now = new Date(),
): Promise<Promotion | null> {
  const program = await manager
    .getRepository(Promotion)
    .createQueryBuilder('p')
    .where('p.companyId = :companyId', { companyId })
    .andWhere("p.kind = 'referral'")
    .andWhere('p.isActive = true')
    .andWhere('(p.startsAt IS NULL OR p.startsAt <= :now)', { now })
    .andWhere('(p.endsAt IS NULL OR p.endsAt > :now)', { now })
    .orderBy('p.createdAt', 'DESC')
    .getOne();
  if (program?.totalLimit == null) return program;
  const used = await referralFriendsUsed(manager, program.id);
  return used >= program.totalLimit ? null : program;
}

/** Mijozning havola kodi — birinchi so'ralganda yaratiladi. */
export async function referralCodeFor(
  manager: EntityManager,
  companyId: string,
  customerId: string,
): Promise<string> {
  const [row] = await manager.query<{ referral_code: string | null }[]>(
    `SELECT referral_code FROM customers WHERE id = $1 AND company_id = $2`,
    [customerId, companyId],
  );
  if (row?.referral_code) return row.referral_code;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newReferralCode();
    // `UPDATE … RETURNING` pg'da `[qatorlar, soni]` qaytaradi.
    const result = await manager
      .query<[{ referral_code: string }[], number]>(
        `UPDATE customers SET referral_code = COALESCE(referral_code, $3)
          WHERE id = $1 AND company_id = $2 RETURNING referral_code`,
        [customerId, companyId, code],
      )
      .catch((err: { code?: string }) => {
        // Kod band (juda kam) — boshqasi bilan qayta.
        if (err?.code === '23505') return null;
        throw err;
      });
    const saved = result?.[0]?.[0]?.referral_code;
    if (saved) return saved;
    if (result) break; // mijoz topilmadi
  }
  throw new Error('Havola kodi yaratilmadi');
}

/** Mijozning bekor qilinmagan (bo'linma bo'lmagan) boshqa buyurtmasi bormi. */
async function hasOtherOrders(
  manager: EntityManager,
  customerId: string,
  exceptOrderId: string | null,
): Promise<boolean> {
  const [row] = await manager.query<unknown[]>(
    `SELECT 1 FROM orders
      WHERE customer_id = $1 AND status <> 'cancelled' AND parent_order_id IS NULL
        AND ($2::uuid IS NULL OR id <> $2::uuid)
      LIMIT 1`,
    [customerId, exceptOrderId],
  );
  return Boolean(row);
}

/**
 * Do'st havolani bosdi. Taklif faqat YANGI odamga: o'zi (o'z havolasi) yoki
 * buyurtmasi bor mijoz — `null`, salom oddiy. Birinchi bosilgan havola
 * yutadi: chat boshqa taklif qilganga bog'langan bo'lsa ham `null`.
 */
export async function recordReferralVisit(
  manager: EntityManager,
  input: { companyId: string; code: string; chatId: string },
): Promise<{ referrerName: string; program: Promotion } | null> {
  const program = await activeReferralProgram(manager, input.companyId);
  if (!program) return null;
  const [referrer] = await manager.query<
    { id: string; full_name: string; telegram_chat_id: string | null }[]
  >(
    `SELECT id, full_name, telegram_chat_id FROM customers
      WHERE company_id = $1 AND referral_code = $2`,
    [input.companyId, input.code],
  );
  if (!referrer || referrer.telegram_chat_id === input.chatId) return null;
  const [known] = await manager.query<{ id: string }[]>(
    `SELECT id FROM customers WHERE company_id = $1 AND telegram_chat_id = $2`,
    [input.companyId, input.chatId],
  );
  if (
    known &&
    (known.id === referrer.id ||
      (await hasOtherOrders(manager, known.id, null)))
  ) {
    return null;
  }
  await manager.query(
    `INSERT INTO referrals (company_id, referrer_id, friend_chat_id, friend_customer_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (company_id, friend_chat_id) DO NOTHING`,
    [input.companyId, referrer.id, input.chatId, known?.id ?? null],
  );
  const row = await manager.getRepository(Referral).findOne({
    where: { companyId: input.companyId, friendChatId: input.chatId },
  });
  if (!row || row.referrerId !== referrer.id || row.status === 'rewarded')
    return null;
  return { referrerName: firstName(referrer.full_name), program };
}

/**
 * Bot kartasi uchun: shu chat taklif bilan kelgan va hali buyurtmasi yo'q —
 * do'st chegirmasi kutilmoqda (ko'rsatish; qo'llash bog'lashda).
 */
export async function pendingFriendProgram(
  manager: EntityManager,
  input: { companyId: string; chatId: string; customerId: string | null },
): Promise<Promotion | null> {
  const row = await manager.getRepository(Referral).findOne({
    where: {
      companyId: input.companyId,
      friendChatId: input.chatId,
      status: 'visited',
    },
  });
  if (!row || row.referrerId === input.customerId) return null;
  if (
    input.customerId &&
    (await hasOtherOrders(manager, input.customerId, null))
  ) {
    return null;
  }
  return activeReferralProgram(manager, input.companyId);
}

/**
 * Kabinet uchun: shu mijoz (yoki uning Telegram chati) taklif bilan kelgan,
 * hali buyurtmasi yo'q — kim taklif qildi va qaysi dastur. Qidiruv
 * `applyReferralToOrder` bilan bir xil (mijoz YOKI chat): ko'rsatilgan
 * chegirma buyurtmada ham qo'llanadi. Taklif xabari botda chatga ketadi,
 * o'shanda mijoz kartasi hali bo'lmasligi mumkin — Kabinet uni shu yerdan
 * biladi.
 */
export async function pendingFriendInvite(
  manager: EntityManager,
  input: { companyId: string; customerId: string; chatIds: string[] },
): Promise<{
  referralId: string;
  referrerName: string;
  program: Promotion;
} | null> {
  const row = await manager
    .getRepository(Referral)
    .createQueryBuilder('r')
    .where('r.companyId = :companyId', { companyId: input.companyId })
    .andWhere("r.status = 'visited'")
    .andWhere(
      '(r.friendCustomerId = :customerId OR r.friendChatId IN (:...chats))',
      {
        customerId: input.customerId,
        chats: input.chatIds.length ? input.chatIds : ['-'],
      },
    )
    .getOne();
  if (!row || row.referrerId === input.customerId) return null;
  if (await hasOtherOrders(manager, input.customerId, null)) return null;
  const [program, referrer] = await Promise.all([
    activeReferralProgram(manager, input.companyId),
    manager.query<{ full_name: string }[]>(
      `SELECT full_name FROM customers WHERE id = $1 AND company_id = $2`,
      [row.referrerId, input.companyId],
    ),
  ]);
  if (!program) return null;
  return {
    referralId: row.id,
    referrerName: firstName(referrer[0]?.full_name),
    program,
  };
}

/** Taklif qilganning hali ishlatilmagan, muddati o'tmagan mukofoti. */
export async function availableReferrerReward(
  manager: EntityManager,
  companyId: string,
  customerId: string,
  now = new Date(),
): Promise<Referral | null> {
  return manager
    .getRepository(Referral)
    .createQueryBuilder('r')
    .where('r.companyId = :companyId AND r.referrerId = :customerId', {
      companyId,
      customerId,
    })
    .andWhere("r.status = 'rewarded' AND r.expiresAt > :now", { now })
    .andWhere(
      // Ishlatilgan = bog'langan va (ochiq yoki yopilib qo'llangan). Bekor
      // qilingan buyurtma yoki yutqazgan nomzod mukofotni QAYTARADI —
      // `PromotionsService.usage` bilan bir qoida.
      `NOT EXISTS (
        SELECT 1 FROM order_promotions op JOIN orders o ON o.id = op.order_id
         WHERE op.referral_id = r.id AND op.referral_role = 'referrer'
           AND op.removed_at IS NULL AND o.status <> 'cancelled'
           AND NOT (o.status = 'completed' AND NOT op.wins))`,
    )
    .orderBy('r.expiresAt', 'ASC')
    .getOne();
}

/**
 * Buyurtma ochilganda (navbat, `applyRequestPromotions`): do'stning birinchi
 * buyurtmasiga do'st chegirmasi va/yoki taklif qilganning mukofoti nomzod
 * bo'lib qo'shiladi. Summani chaqiruvchi qayta hisoblaydi. IDEMPOTENT.
 * Qaytaradi: tarixga yoziladigan belgilar.
 */
export async function applyReferralToOrder(
  manager: EntityManager,
  order: { id: string; companyId: string; customerId: string | null },
  ctx: { chatIds: string[]; source: OrderPromotionSource },
): Promise<string[]> {
  if (!order.customerId) return [];
  const added: string[] = [];
  const repo = manager.getRepository(OrderPromotion);
  const attach = async (
    values: Partial<OrderPromotion> & { promotionId: string },
  ) => {
    const exists = await repo.exist({
      where: { orderId: order.id, promotionId: values.promotionId },
    });
    if (exists) return false;
    await repo.save(
      repo.create({
        companyId: order.companyId,
        orderId: order.id,
        customerId: order.customerId,
        source: ctx.source,
        codeEntered: null,
        appliedById: null,
        wins: true,
        ...values,
      }),
    );
    return true;
  };

  // ── Do'st: birinchi buyurtma ──
  const friend = await manager
    .getRepository(Referral)
    .createQueryBuilder('r')
    .where('r.companyId = :companyId', { companyId: order.companyId })
    .andWhere("r.status IN ('visited', 'ordered')")
    .andWhere(
      '(r.friendCustomerId = :customerId OR r.friendChatId IN (:...chats))',
      {
        customerId: order.customerId,
        chats: ctx.chatIds.length ? ctx.chatIds : ['-'],
      },
    )
    .getOne();
  if (friend) {
    // Oxirgi o'ringa ikki do'st bir paytda kelsa ikkinchisi kutadi va
    // birinchisini sanaydi (`attachByCode` dagi qulf bilan bir sabab).
    await manager.query(
      `SELECT 1 FROM promotions
        WHERE company_id = $1 AND kind = 'referral' AND is_active
        FOR UPDATE`,
      [order.companyId],
    );
  }
  const program = friend
    ? await activeReferralProgram(manager, order.companyId)
    : null;
  if (
    friend &&
    program &&
    friend.referrerId !== order.customerId &&
    // `ordered` bo'lsa ham: eski buyurtma bekor qilingan bo'lsa u
    // «boshqa buyurtma» sanalmaydi — bu yangisi birinchi bo'ladi.
    !(await hasOtherOrders(manager, order.customerId, order.id))
  ) {
    if (
      await attach({
        promotionId: program.id,
        referralId: friend.id,
        referralRole: 'friend',
      })
    ) {
      added.push('referral:friend');
    }
    await manager.getRepository(Referral).update(
      { id: friend.id },
      {
        status: 'ordered',
        friendOrderId: order.id,
        friendCustomerId: order.customerId,
        promotionId: program.id,
      },
    );
  }

  // ── Taklif qilgan: mukofot keyingi buyurtmaga ──
  const reward = await availableReferrerReward(
    manager,
    order.companyId,
    order.customerId,
  );
  if (reward?.promotionId && reward.rewardAmount) {
    if (
      await attach({
        promotionId: reward.promotionId,
        referralId: reward.id,
        referralRole: 'referrer',
        fixedAmount: reward.rewardAmount,
      })
    ) {
      added.push('referral:reward');
    }
  }
  return added;
}

/**
 * Kabinet kartasi: mukofot va taklif qilinganlar. Do'stlar faqat ISM bilan
 * (familiya va raqam ko'rinmaydi); hali buyurtma bermaganlar — soni bilan.
 */
export async function referrerSummary(
  manager: EntityManager,
  companyId: string,
  customerId: string,
): Promise<{
  reward: { amount: string | null; until: string } | null;
  friends: { name: string; status: 'ordered' | 'rewarded' }[];
  visited: number;
}> {
  const [reward, rows] = await Promise.all([
    availableReferrerReward(manager, companyId, customerId),
    manager.query<{ status: string; full_name: string | null }[]>(
      `SELECT r.status, c.full_name FROM referrals r
         LEFT JOIN customers c ON c.id = r.friend_customer_id
        WHERE r.company_id = $1 AND r.referrer_id = $2
        ORDER BY r.created_at DESC LIMIT 50`,
      [companyId, customerId],
    ),
  ]);
  const named = rows.filter(
    (r) => r.status !== 'visited' && firstName(r.full_name),
  );
  return {
    reward: reward?.expiresAt
      ? { amount: reward.rewardAmount, until: reward.expiresAt.toISOString() }
      : null,
    friends: named.map((r) => ({
      name: firstName(r.full_name),
      status: r.status as 'ordered' | 'rewarded',
    })),
    visited: rows.length - named.length,
  };
}
