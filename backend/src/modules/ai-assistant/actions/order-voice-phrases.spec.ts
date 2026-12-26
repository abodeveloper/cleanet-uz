import type { GeminiTurn } from '../gemini.client';
import type { AssistantActionProposal } from './assistant-actions';
import { AssistantOrderActionsService } from './assistant-order-actions.service';
import {
  isOrderTalk,
  looksLikeNewOrder,
  nameBesidePhone,
} from './order-action-rules';
import {
  asksForOrder,
  deniesNewOrder,
  withoutFalseDenial,
} from './order-offer';
import { NEW_ORDER_LEAD } from '../talk/talk-rules';
import { askIdOf, askText, directCommandOf } from './direct-command';

/**
 * Egasining ovozli suhbati (2026-12-27): ikkala gap ham buyruq deb tanilmadi,
 * model esa «buyurtma ocholmayman» dedi. Tekshiruv KARTA bo'yicha: tanilgani
 * yetmaydi, ism, manzil va vaqt ham to'g'ri tushishi kerak. Modelsiz.
 */
const FIRST =
  "Mijoz Jasur 90 123 45 67 telefon raqami bilan ertaga soat ikkiga haydovchi borishi kerak bo'lgan buyurtmani bazaga yozing.";
const SECOND =
  'Jasur ismli mijozning 90 123 45 67 telefon raqami va Olmazor tumani, Gulzor MFY, 12-uy manzili bilan kartasini ochib, ertaga soat ikkiga olib ketish buyurtmasini rasmiylashtiring.';
const CANONICAL = `${NEW_ORDER_LEAD.uz} Jasur, 90 123 45 67, Olmazor tumani, Gulzor MFY, 12-uy, ertaga soat 14 da olib ketish.`;

const service = () =>
  new AssistantOrderActionsService(
    { findOne: () => Promise.resolve(null) } as never,
    {
      byPhone: () => Promise.resolve([]),
      byName: () => Promise.resolve([]),
      byTail: () => Promise.resolve([]),
    } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

async function talk(turns: string[], history: GeminiTurn[] = []) {
  const out: string[] = [];
  let card: AssistantActionProposal | null = null;
  for (const text of turns) {
    const cmd = directCommandOf(text, history);
    if (cmd?.kind !== 'create_order') return { out: [...out, 'boshqa'], card };
    const r = await service().proposeCreate(
      cmd,
      { userId: 'u', companyId: 'c', role: 'operator' } as never,
      ((type: string, params: unknown) =>
        Promise.resolve({ type, params, token: 't' })) as never,
      null,
    );
    card = r.proposals[0] ?? null;
    out.push(card ? 'karta' : (r.ask?.id ?? r.rejected.join()));
    history = [
      ...history,
      { role: 'user', text },
      {
        role: 'assistant',
        text: askText(r.ask ?? { id: 'create_ready' }, 'uz-latn'),
      } as unknown as GeminiTurn,
    ];
  }
  return { out, card };
}

/** Ertaga Toshkent vaqti bilan 14:00. */
const tomorrowTwo = () => {
  const day = new Date(Date.now() + 5 * 3_600_000 + 86_400_000)
    .toISOString()
    .slice(0, 10);
  return `${day}T09:00:00.000Z`;
};

function expectJasur(card: AssistantActionProposal | null) {
  expect(card?.type).toBe('create_order_draft');
  const p = card!.params as unknown as Record<string, unknown>;
  expect(p).toMatchObject({
    customerName: 'Jasur',
    phone: '+998901234567',
    newCustomer: true,
    mode: 'workshop',
    pickup: 'driver',
    window: { kind: 'exact', at: tomorrowTwo() },
  });
  expect(p.unknown).toBeUndefined();
  for (const part of ['Olmazor', 'Gulzor', '12']) {
    expect(p.address).toContain(part);
  }
  expect(p.address).not.toMatch(/telefon|manzili|kartasi|Jasur/i);
  expect(p.note).toBe('');
}

describe('ovozli suhbatdagi buyurtma gaplari — karta to‘g‘ri chiqadi', () => {
  it.each([
    ['ikkinchi gap', [SECOND]],
    ['ovozli suhbatning aniq shakli', [CANONICAL]],
    ['ikkala gap ketma-ket', [FIRST, SECOND]],
  ])('%s', async (_n, turns) => {
    const { out, card } = await talk(turns);
    expect(out[out.length - 1]).toBe('karta');
    expectJasur(card);
  });

  it('manzilsiz birinchi gap — ism va vaqt so‘ralmaydi, faqat yetishmagani', async () => {
    const { out, card } = await talk([
      FIRST,
      'Olmazor tumani, Gulzor MFY, 12-uy',
    ]);
    expect(out).toEqual(['create_details', 'karta']);
    expectJasur(card);
  });
});

describe('buyurtma ochish iboralari', () => {
  it.each([
    'Jasur uchun buyurtmani tizimga kiriting, 90 123 45 67',
    'Bazaga Jasur nomiga buyurtma yozing',
    'Kamola uchun buyurtmani ro‘yxatga oling',
    '90 123 45 67 raqamli mijozga buyurtmani qayd eting',
    'Nodira opaning kartasini ochib, buyurtma qiling: ertaga olib ketish, buyurtma yarating',
    'Yangi mijoz kartasini och va unga buyurtma yarat',
    'Жасурга буюртмани базага ёзинг',
    'Жасур исмли мижознинг картасини очиб, буюртмасини расмийлаштиринг',
  ])('«%s»', (text) =>
    expect(directCommandOf(text)?.kind).toBe('create_order'),
  );

  it.each([
    'Buyurtma kartasini och',
    'Kamola kartasini ochib ber, buyurtmalari bilan',
    'Kamolaning kartasini och',
    'Buyurtma izohiga yoz: it bor',
    'Buyurtma haqida xabar yoz',
    '№ 12 buyurtmani bazaga yoz',
    'Buyurtmani bazaga kim yozdi?',
    'Buyurtmalar ro‘yxatini ko‘rsat',
    'Buyurtmaga 2 ta gilam qo‘sh',
    'Bazaga yangi buyurtma qanday kiritiladi?',
  ])('«%s» — yangi buyurtma emas', (text) =>
    expect(directCommandOf(text)?.kind).not.toBe('create_order'),
  );
});

describe('ism raqam yonida, joy nomi ism emas', () => {
  it.each([
    ['Jasur, 90 123 45 67, Olmazor tumani', 'Jasur'],
    ['90 123 45 67 Davron. 6 ta gilam', 'Davron'],
    ['90 123 45 67, Nodira opa, Chilonzor 5', 'Nodira opa'],
    ['Akrom Komilov ismli mijoz, 90 123 45 67', 'Akrom Komilov'],
    ['90 123 45 67, Olmazor tumani', null],
  ])('«%s»', (text, name) => expect(nameBesidePhone(text)).toBe(name));
});

describe('ovozli suhbat shakli har tilda taniladi', () => {
  it.each(Object.values(NEW_ORDER_LEAD))('«%s»', (lead) =>
    expect(directCommandOf(`${lead} Jasur, 90 123 45 67`)?.kind).toBe(
      'create_order',
    ),
  );
});

/** Hech qaysi qoida tanimagan gap: javobi «Yangi buyurtma ochaymi?». */
const VAGUE =
  'Jasur, 90 123 45 67, buyurtma qilib joylashtirib qo‘ysangiz, Olmazor tumani, Gulzor MFY, 12-uy, ertaga soat ikkiga';
const confirm = (
  question: string,
  answer = askText({ id: 'create_confirm' }, 'uz-latn'),
) =>
  [
    { role: 'user', text: question },
    { role: 'assistant', text: answer },
  ] as unknown as GeminiTurn[];

describe('«Yangi buyurtma ochaymi?»', () => {
  it.each([
    VAGUE,
    '90 123 45 67 raqamiga buyurtma qabul qiling',
    'Buyurtma tuzing, 90 123 45 67, Jasur',
    'Запишите заказ, 90 123 45 67, Жасур',
  ])('«%s» — so‘raladi', (text) => {
    expect(
      looksLikeNewOrder(text) || directCommandOf(text)?.kind === 'create_order',
    ).toBe(true);
  });

  it.each([
    '90 123 45 67 buyurtmasi tayyormi?',
    '90 123 45 67 raqamli mijozning buyurtmasi qayerda',
    '90 123 45 67 ga buyurtmasi tayyorligini aytib qo‘ying',
    '90 123 45 67 mijoz buyurtmasini bekor qiling',
    '90 123 45 67 buyurtmasi haqida shikoyat yozing',
    '90 123 45 67 buyurtmasiga haydovchi biriktiring',
    '90 123 45 67 buyurtma qarzidan 200 ming berdi',
    'Buyurtma qabul qilish qanday ishlaydi',
    // Xabar va inkor: javob o'rniga keraksiz savol chiqmasin.
    '90 123 45 67 buyurtma bermadi, qimmat dedi',
    '90 123 45 67 buyurtmasini olib ketdi',
    '90 123 45 67 kecha buyurtma bergan edi',
    '90 123 45 67 buyurtma ochmang',
    '90 123 45 67 buyurtmasini yozib oldim',
    '90 123 45 67 buyurtma berishdan voz kechdi',
    '90 123 45 67 buyurtmasini bugun olib bering',
    '90 123 45 67 buyurtma ochib berdim',
    '90 123 45 67 buyurtma bersa menga ayting',
    '90 123 45 67 eng ko‘p buyurtma qilgan mijoz',
    'Bugun buyurtma ko‘p bo‘ldi',
  ])('«%s» — so‘ralmaydi', (text) =>
    expect(looksLikeNewOrder(text)).toBe(false),
  );

  it.each(['ha', 'Ha, och', 'ha, yangi buyurtma och', VAGUE])(
    '«%s» — aytilganlar bilan karta chiqadi',
    async (reply) => {
      const { out, card } = await talk([reply], confirm(VAGUE));
      expect(out).toEqual(['karta']);
      expect(card?.params).toMatchObject({
        customerName: 'Jasur',
        phone: '+998901234567',
        address: expect.stringContaining('Gulzor'),
        window: { kind: 'exact', at: tomorrowTwo() },
      });
    },
  );

  it('ovozli model butun so‘rovni aniq shaklda qaytarsa ham karta', async () => {
    const { card } = await talk([CANONICAL], confirm(VAGUE));
    expectJasur(card);
  });

  it('savolni model o‘z javobida bergan bo‘lsa ham «ha» taniladi', () => {
    const own = 'Bazada Jasur ismli mijoz yo‘q. **Yangi buyurtma ochaymi?**';
    expect(askIdOf(own)).toBe('create_confirm');
    expect(directCommandOf('ha', confirm(VAGUE, own))).toMatchObject({
      kind: 'create_order',
      command: VAGUE,
    });
  });

  it('«yo‘q» — to‘xtaydi; boshqa savol — buyurtmaga aylanmaydi', () => {
    expect(directCommandOf('yo‘q', confirm(VAGUE))?.stopped).toBe(true);
    expect(
      directCommandOf('Bugungi tushum qancha?', confirm(VAGUE)),
    ).toBeNull();
    expect(directCommandOf('keyinroq, ertaga', confirm(VAGUE))).toBeNull();
    expect(
      directCommandOf('90 123 45 67 buyurtma qilmoqchi emas')?.kind,
    ).not.toBe('create_order');
  });
});

describe('yolg‘on «buyurtma ocholmayman»', () => {
  // Jurnaldagi haqiqiy javoblar, 2026-12-27.
  const REAL_1 =
    'Buni **Buyurtmalar** sahifasidagi «Yangi buyurtma» formasida qilasiz; men o‘zim buyurtma ocholmayman.';
  const REAL_2 =
    'Bazada bunday mijoz yo‘q — kartani ham, buyurtmani ham o‘zim ocholmayman (menda bunday amal yo‘q).';

  it.each([
    REAL_1,
    REAL_2,
    'Men buyurtma yarata olmayman.',
    'Menda buyurtma ochish imkoniyati yo‘q.',
    'Мен буюртма оча олмайман.',
    'Я не могу создать заказ.',
    'I can’t create an order for you.',
  ])('«%s»', (text) => expect(deniesNewOrder(text)).toBe(true));

  it.each([
    'Yopilgan buyurtmani qayta ocholmayman.',
    '№ 12 buyurtmaga to‘lov yozolmayman.',
    'Yangi buyurtma ochaymi?',
    'Bu mijozning buyurtmasi yo‘q.',
    'Haydovchi buyurtmani yetkaza olmadi.',
  ])('«%s» — yolg‘on emas', (text) => expect(deniesNewOrder(text)).toBe(false));

  it('savolga javobda faqat yolg‘on gap almashadi', () => {
    const t = withoutFalseDenial(
      'Men hisobot va eslatmalarda yordam beraman. Men buyurtma ocholmayman.\n- Tushumni aytaman.',
      'uz-latn',
    );
    expect(t).toMatch(/^Yangi buyurtmani shu yerda ocha olamiz/);
    expect(t).toContain('Tushumni aytaman');
    expect(t).not.toMatch(/ocholmayman/);
  });

  it('ikkala haqiqiy gap — so‘rov, «nimalar qila olasan?» — savol', () => {
    expect(asksForOrder(FIRST)).toBe(true);
    expect(asksForOrder(SECOND)).toBe(true);
    expect(asksForOrder('Buyurtma ochishda qanday yordam berasan?')).toBe(
      false,
    );
  });
});

it('buyruq gapi izohga tushmaydi, foydali izoh esa yo‘qolmaydi', () => {
  expect(isOrderTalk('buyurtma qilib joylashtirib qo‘ysangiz')).toBe(true);
  expect(isOrderTalk('buyurtmani alohida qadoqlab bering')).toBe(false);
  expect(isOrderTalk('buyurtmani olishdan oldin qo‘ng‘iroq qiling')).toBe(
    false,
  );
});
