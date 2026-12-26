import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { isKabinetChat } from '../customer-bot-ai/customer-bot-ai-rules';

/** Birlashtirish izohida kanal nomi (ichki izoh — o'zbekcha). */
const SOURCE_LABEL: Record<string, string> = {
  telegram: 'Telegram',
  bot_chat: 'Telegram',
  instagram: 'Instagram',
  missed_call: 'javobsiz qo‘ng‘iroq',
  call: 'qo‘ng‘iroq',
  outreach: 'rejalashtirilgan qo‘ng‘iroq',
};

/** Haqiqiy Telegram chati (Kabinet kaliti emas). */
const realChat = (chatId: string | null) =>
  chatId && !isKabinetChat(chatId) ? chatId : null;

/**
 * Operator javob yozadigan chat: murojaatniki, bo'lmasa (yoki u brauzerdagi
 * Kabinet bo'lsa) mijoz ulangan Telegram. Yopilgan murojaatda — faqat o'ziniki.
 */
export function replyChatId(
  r: Pick<CustomerOrderRequest, 'chatId' | 'status'> & {
    customer?: { telegramChatId?: string | null } | null;
  },
): string | null {
  if (r.status !== 'pending') return r.chatId;
  return realChat(r.chatId) ?? r.customer?.telegramChatId ?? r.chatId;
}

/**
 * Nega birlashtirib bo'lmaydi (`null` — mumkin). Ikkalasida ikki xil Telegram
 * yoki Instagram akkaunt bo'lsa bittasi yozishmasiz qolib, keyingi xabari yangi
 * murojaat ochardi. Brauzerdagi Kabinet suhbati to'siq emas: odam bitta.
 */
export function mergeRefusal(
  a: Pick<CustomerOrderRequest, 'customerId' | 'chatId' | 'instagramSenderId'>,
  b: Pick<CustomerOrderRequest, 'customerId' | 'chatId' | 'instagramSenderId'>,
): string | null {
  if (!a.customerId || a.customerId !== b.customerId)
    return 'Faqat bitta odamning murojaatlari birlashtiriladi';
  const [ca, cb] = [realChat(a.chatId), realChat(b.chatId)];
  if (ca && cb && ca !== cb)
    return 'Ikkalasi ikki xil Telegram akkauntdan — birlashtirib bo‘lmaydi';
  if (
    a.instagramSenderId &&
    b.instagramSenderId &&
    a.instagramSenderId !== b.instagramSenderId
  )
    return 'Ikkalasi ikki xil Instagram akkauntdan — birlashtirib bo‘lmaydi';
  return null;
}

/** Mijoz o'zi yuborgan so'rov (`o`) suhbatdan ochilgan murojaatga (`t`) qo'shilyapti. */
const SUBMITTED = `(o.source = 'telegram' AND t.source <> 'telegram')`;
/** Bo'sh maydon to'ladi; mijoz formada yozgani AI taxminidan ustun. */
const pick = (col: string) =>
  `CASE WHEN ${SUBMITTED} THEN COALESCE(o.${col}, t.${col}) ELSE COALESCE(t.${col}, o.${col}) END`;
const has = (r: string) =>
  `(NULLIF(btrim(COALESCE(${r}.address_text, '')), '') IS NOT NULL OR ${r}.location_lat IS NOT NULL)`;
/** Joy butunicha bittasidan: matn birinikidan, nuqta boshqasinikidan bo'lmaydi. */
const PLACE = `(${has('o')} AND (${SUBMITTED} OR NOT ${has('t')}))`;
const place = (col: string) =>
  `CASE WHEN ${PLACE} THEN o.${col} ELSE t.${col} END`;
const FILLED = (r: string) =>
  `jsonb_array_length(COALESCE(${r}.services, '[]'::jsonb)) > 0`;

/**
 * `otherId` ni `id` ga qo'shadi: yozishmalar, izohlar, eslatmalar va
 * qo'ng'iroqlar ko'chadi, ikkinchisi `merged` bo'lib yopiladi. Tranzaksiya
 * chaqiruvchidan. `userId = null` — tizim o'zi birlashtirdi.
 */
export async function mergeLeads(
  m: EntityManager,
  input: {
    companyId: string;
    id: string;
    otherId: string;
    userId: string | null;
  },
): Promise<void> {
  const { companyId, id, otherId, userId } = input;
  if (id === otherId) throw new BadRequestException('Bir xil murojaat');
  const rows: CustomerOrderRequest[] = await m
    .getRepository(CustomerOrderRequest)
    .createQueryBuilder('r')
    .setLock('pessimistic_write')
    .where('r.company_id = :companyId AND r.id IN (:...ids)', {
      companyId,
      ids: [id, otherId],
    })
    .orderBy('r.id')
    .getMany();
  const target = rows.find((r) => r.id === id);
  const other = rows.find((r) => r.id === otherId);
  if (!target || !other) throw new NotFoundException("So'rov topilmadi");
  if (target.status !== 'pending' || other.status !== 'pending') {
    throw new BadRequestException("So'rov allaqachon ko'rib chiqilgan");
  }
  const refusal = mergeRefusal(target, other);
  if (refusal) throw new BadRequestException(refusal);
  const chatId =
    realChat(target.chatId) ??
    realChat(other.chatId) ??
    target.chatId ??
    other.chatId;

  await m.query(
    `UPDATE customer_order_requests t SET
        source = CASE WHEN ${SUBMITTED} THEN o.source ELSE t.source END,
        chat_id = $3,
        instagram_account_id = CASE WHEN t.instagram_sender_id IS NULL
          THEN o.instagram_account_id ELSE t.instagram_account_id END,
        instagram_sender_id = COALESCE(t.instagram_sender_id, o.instagram_sender_id),
        instagram_username = COALESCE(t.instagram_username, o.instagram_username),
        instagram_profile_pic = COALESCE(t.instagram_profile_pic, o.instagram_profile_pic),
        instagram_profile_at = COALESCE(t.instagram_profile_at, o.instagram_profile_at),
        owner_at = CASE WHEN t.owner_id IS NULL THEN o.owner_at ELSE t.owner_at END,
        owner_id = COALESCE(t.owner_id, o.owner_id),
        services = CASE WHEN ${FILLED('o')} AND (${SUBMITTED} OR NOT ${FILLED('t')})
          THEN o.services ELSE t.services END,
        fulfillment_mode = ${pick('fulfillment_mode')},
        order_type = CASE WHEN (${pick('fulfillment_mode')}) = 'workshop'
          THEN ${pick('order_type')} END,
        via = ${pick('via')},
        submitted_at = ${pick('submitted_at')},
        promo_code = ${pick('promo_code')},
        announcement_title = CASE WHEN (${pick('announcement_id')}) = o.announcement_id
          THEN o.announcement_title ELSE t.announcement_title END,
        announcement_id = ${pick('announcement_id')},
        article_title = CASE WHEN (${pick('article_id')}) = o.article_id
          THEN o.article_title ELSE t.article_title END,
        article_id = ${pick('article_id')},
        ad_id = COALESCE(t.ad_id, o.ad_id),
        new_customer = t.new_customer OR o.new_customer,
        address_text = ${place('address_text')},
        location_lat = ${place('location_lat')},
        location_lng = ${place('location_lng')},
        comment = CASE
          WHEN t.comment IS NULL OR o.comment IS NULL OR t.comment = o.comment
            THEN COALESCE(t.comment, o.comment)
          ELSE t.comment || E'\\n' || o.comment END,
        preferred_when = CASE
          WHEN ${SUBMITTED} AND o.preferred_when <> 'agree' THEN o.preferred_when
          WHEN t.preferred_when = 'agree' THEN o.preferred_when
          ELSE t.preferred_when END,
        preferred_on = COALESCE(t.preferred_on, o.preferred_on),
        preferred_time = CASE WHEN t.preferred_on IS NULL
          THEN o.preferred_time ELSE t.preferred_time END,
        -- Qo'shilgan yozishma o'qilmagan: AI keyingi ochilishda boshidan o'qiydi.
        ai_brief = CASE WHEN t.ai_brief IS NULL THEN NULL
          ELSE jsonb_set(t.ai_brief, '{covers}', '"1970-01-01T00:00:00.000Z"') END,
        callback_at = COALESCE(t.callback_at, o.callback_at),
        defer_reason = COALESCE(t.defer_reason, o.defer_reason),
        campaign_id = COALESCE(t.campaign_id, o.campaign_id),
        missed_calls = t.missed_calls + o.missed_calls,
        last_missed_call_at = GREATEST(t.last_missed_call_at, o.last_missed_call_at),
        attempts = t.attempts + o.attempts,
        attempt_log = COALESCE(t.attempt_log, '[]'::jsonb) || COALESCE(o.attempt_log, '[]'::jsonb),
        first_contact_by_id = CASE
          WHEN t.first_contact_at IS NULL THEN o.first_contact_by_id
          WHEN o.first_contact_at IS NOT NULL AND o.first_contact_at < t.first_contact_at
            THEN o.first_contact_by_id
          ELSE t.first_contact_by_id END,
        first_contact_at = LEAST(t.first_contact_at, o.first_contact_at),
        ai_handoff_reason = COALESCE(t.ai_handoff_reason, o.ai_handoff_reason),
        ai_handoff_at = COALESCE(t.ai_handoff_at, o.ai_handoff_at),
        ai_paused_at = COALESCE(t.ai_paused_at, o.ai_paused_at),
        customer_match_check = t.customer_match_check OR o.customer_match_check,
        created_at = LEAST(t.created_at, o.created_at),
        updated_at = now()
      FROM customer_order_requests o
     WHERE t.id = $1 AND o.id = $2`,
    [id, otherId, chatId],
  );
  for (const [table, column] of [
    ['instagram_messages', 'request_id'],
    ['telegram_chat_messages', 'request_id'],
    ['order_request_notes', 'request_id'],
    ['assistant_reminders', 'request_id'],
    ['telephony_calls', 'order_request_id'],
  ] as const) {
    await m.query(`UPDATE ${table} SET ${column} = $1 WHERE ${column} = $2`, [
      id,
      otherId,
    ]);
  }
  await m.query(
    `UPDATE customer_order_requests
        SET status = 'merged', merged_into_id = $1, handled_by_id = $3,
            handled_at = now(), calling_by_id = NULL, calling_at = NULL,
            updated_at = now()
      WHERE id = $2`,
    [id, otherId, userId],
  );
  // Ichki izoh — qaysi kanal qo'shilgani tarixda ko'rinsin.
  await m.query(
    `INSERT INTO order_request_notes (company_id, request_id, author_id, text)
     VALUES ($1, $2, $3, $4)`,
    [
      companyId,
      id,
      userId,
      `Shu odamning ${SOURCE_LABEL[other.source] ?? 'boshqa'} murojaati shu yerga qo‘shildi`,
    ],
  );
}

/**
 * Odamning qolgan ochiq murojaatlarini `keepId` ga qo'shadi — odam KIM ekani
 * aniq bo'lgan paytda (operator «Ha, shu odam» dedi yoki raqamini yozdi).
 * Birlashtirib bo'lmaydigani (ikki xil akkaunt) joyida qoladi, ekranda
 * eslatmasi bor.
 */
export async function joinPersonLeads(
  m: EntityManager,
  input: { companyId: string; keepId: string; userId: string | null },
): Promise<number> {
  const repo = m.getRepository(CustomerOrderRequest);
  const keep = await repo.findOne({
    where: { id: input.keepId, companyId: input.companyId, status: 'pending' },
    select: ['id', 'customerId', 'chatId', 'instagramSenderId'],
  });
  if (!keep?.customerId) return 0;
  const others = await repo.find({
    where: {
      companyId: input.companyId,
      customerId: keep.customerId,
      status: 'pending',
      customerMatchCheck: false,
    },
    order: { createdAt: 'ASC' },
  });
  let joined = 0;
  for (const other of others) {
    if (other.id === keep.id || mergeRefusal(keep, other)) continue;
    await mergeLeads(m, { ...input, id: keep.id, otherId: other.id });
    keep.chatId = realChat(keep.chatId) ?? realChat(other.chatId);
    keep.instagramSenderId ??= other.instagramSenderId;
    joined += 1;
  }
  return joined;
}

/**
 * Har daqiqa: tasdiqlangan odamning bir nechta ochiq murojaati bittaga keladi.
 *  1. Botda raqamini ulashgan odam o'zining raqamsiz suhbatiga bog'lanadi.
 *  2. Bir odamning ochiq murojaatlari birlashadi: mas'ullisi, bo'lmasa oxirgi
 *     harakat bo'lgani qoladi.
 * TEGILMAYDI: «Shu odammi?» tasdiqlanmagan (raqam yozib yuborilgan, birovniki
 * bo'lishi mumkin) va ikki xil operator olgan murojaatlar — ularni odam hal
 * qiladi.
 */
export async function joinKnownPeople(m: EntityManager): Promise<number> {
  await m.query(
    `UPDATE customer_order_requests r
        SET customer_id = c.id,
            customer_name = COALESCE(r.customer_name, c.full_name),
            customer_phone = COALESCE(r.customer_phone, c.phone_number),
            updated_at = now()
       FROM customers c
      WHERE r.status = 'pending' AND r.customer_id IS NULL
        AND r.source IN ('bot_chat', 'telegram') AND r.chat_id IS NOT NULL
        AND c.company_id = r.company_id AND c.telegram_chat_id = r.chat_id`,
  );
  const people: { company_id: string; keep_id: string }[] = await m.query(
    `SELECT r.company_id,
            (ARRAY_AGG(r.id ORDER BY (r.owner_id IS NULL), r.updated_at DESC))[1] AS keep_id
       FROM customer_order_requests r
      WHERE r.status = 'pending' AND r.customer_id IS NOT NULL
      GROUP BY r.company_id, r.customer_id
     HAVING COUNT(*) > 1 AND NOT bool_or(r.customer_match_check)
        AND COUNT(DISTINCT r.owner_id) <= 1
      LIMIT 100`,
  );
  let joined = 0;
  for (const p of people) {
    joined += await m.transaction((tx) =>
      joinPersonLeads(tx, {
        companyId: p.company_id,
        keepId: p.keep_id,
        userId: null,
      }),
    );
  }
  return joined;
}
