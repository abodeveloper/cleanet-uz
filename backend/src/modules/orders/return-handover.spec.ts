import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Drift-guard: QAYTARISHDA BUYUM HAYDOVCHIDAN YO'QOLMASIN.
 *
 * Sexdan CHIQISHDA ikki tomon tasdiqlaydi (`workshop_dispatch_staff_at` +
 * `workshop_dispatch_driver_at`). QAYTISHDA esa bunday juftlik yo'q edi:
 * haydovchi «qaytardim» bosishi bilan buyurtma undan uzilardi, gilam esa
 * hali mashinada bo'lishi mumkin — tizimda hech kimda bo'lmay qolardi.
 *
 * Endi haydovchi biriktirilgan qoladi, `return_handed_at` yoziladi va
 * uzilish faqat QABUL TASDIQLANGANDA bo'ladi.
 */
describe('sexga qaytarish — ikki tomonlama tasdiq', () => {
  const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');
  const delivery = read('order-delivery.service.ts');
  const intake = read('order-intake.service.ts');
  const query = read('order-query.service.ts');

  it('qaytarishda haydovchi uzilmaydi', () => {
    const fn = delivery.slice(
      delivery.indexOf('async returnToStorage'),
      delivery.indexOf('async undoReturnHandover'),
    );
    expect(fn).toContain('order.returnHandedAt = new Date();');
    // Haydovchini uzadigan qator aynan shu yerda BO'LMASLIGI kerak.
    expect(fn).not.toMatch(/order\.deliveryDriverId = null/);
  });

  it('haydovchi tasdiqlanmagan qaytarishni bekor qila oladi', () => {
    expect(delivery).toContain('async undoReturnHandover(');
    const fn = delivery.slice(delivery.indexOf('async undoReturnHandover'));
    // Sex allaqachon qabul qilgan bo'lsa bekor qilinmaydi.
    expect(fn).toMatch(/status !== OrderLifecycleStatus\.PENDING_INTAKE/);
    // Pickup undo bilan BIR XIL: bitta buyum qabul qilingan bo'lsa ham
    // order.status hali pending_intake qolishi mumkin — buyum darajasida
    // tekshirish shart.
    expect(fn).toContain('liveOrderItems(');
    expect(fn).toMatch(/itemStatus === OrderLifecycleStatus\.PENDING_INTAKE/);
  });

  it('qabul tasdiqlanganda haydovchi uziladi', () => {
    expect(intake).toContain('order.deliveryDriverId = null;');
    expect(intake).toContain('order.returnHandedAt = null;');
  });

  it('qabulda sexdan-berish bayroqlari tozalanadi', () => {
    // Aks holda keyingi yetkazish dual topshirissiz o‘tadi va ombor
    // ro‘yxati buyurtmani yashiradi (`workshopReleasedAt IS NULL`).
    expect(intake).toContain('clearedOutboundDispatchFields()');
  });

  it('haydovchi ro‘yxatida ko‘rinib turadi', () => {
    // «Yo'lda» ro'yxati faqat `out_for_delivery` bo'lsa, qaytarilgan
    // buyurtma darrov tushib ketardi.
    expect(query).toContain('order.returnHandedAt IS NOT NULL');
  });

  it('qisman qayta yuvishda split order relation ustidan yoziladi', () => {
    // TypeORM `item.order` relation saqlansa orderId qayta otaga
    // yozilib, sub-buyurtma bo‘sh qolardi.
    expect(delivery).toContain('delete (item as { order?: Order }).order');
    expect(delivery).toContain('liveOrderItems(fullOrder.items)');
    expect(delivery).toContain(
      'reworkItems.length === outForDelivery.length',
    );
  });

  it('haydovchi qayta yuvishga qaytarganda eski haq/KPI darrov bekor', () => {
    // Qabulni kutib turish yuvuvchi/qadoqlovchiga soxta kredit qoldirardi:
    // work_log COUNTED + kpi_counted=true qolar, payroll/KPI esa sanalardi.
    const fn = delivery.slice(
      delivery.indexOf('async returnItemsForRewash'),
      delivery.indexOf('async confirmStorage'),
    );
    expect(fn).toContain('item.kpiCounted = false');
    expect(fn).toContain('markWorkCompletionsReturned(');
    // Yuvuvchi yozuvlari qabulda tozalanadi (bildirishnoma uchun).
    expect(fn).not.toMatch(/manager\.delete\(OrderItemWasher/);
  });
});

/**
 * Drift-guard: BUYUM QAYERDAN CHIQQANI ESLAB QOLINADI.
 *
 * Qaytganda «qayerga qo'yamiz?» degan savolga javob kerak: ombordan
 * chiqqan bo'lsa omborga, qadoqlashdan chiqqan bo'lsa javoniga. Ombor joyi
 * sexdan berilganda tozalanadi, shuning uchun oxirgi joy alohida ustunda
 * saqlanadi va qabulda taklif qilinadi.
 */
describe('qaytgan buyum — kelib chiqish va joy', () => {
  const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');
  const intake = read('order-intake.service.ts');
  const workshop = read('order-workshop.service.ts');
  const delivery = read('order-delivery.service.ts');

  it('sexdan berishda ombor joyi eslab qolinadi', () => {
    expect(workshop).toContain('releasedStorageFields(order)');
    // Joy maydoni o'chirilgan korxonada ham omborda ekanligi `storedAt`
    // orqali bilinsin — aks holda «ombordan olindi» yozilmasdi.
    expect(workshop).toContain('order.storedAt');
  });

  it('qayta yetkazishda javon QAYTA yoziladi', () => {
    // Buyum mashinaga chiqib qaytgan — eski javon endi to'g'ri emas.
    const fn = intake.slice(intake.indexOf("disposition === 'reschedule'"));
    // Javon rejimi VA to'ri buyum bo'limining hududi bo'yicha tekshiriladi
    // (`normalizeAreaPlace`, ilgari korxonaning bitta javoni).
    expect(fn).toContain("normalizeAreaPlace(");
    expect(fn).toContain("'rack'");
    expect(fn).toContain('item.rackNumber = rack.code;');
  });

  it('«Sexdagi joy» faqat buyum sexda qolganda talab qilinadi', () => {
    /*
     * Frontend «omborga qo'yish» da bu maydonni ko'rsatmaydi (u yerda
     * OMBOR joyi so'raladi). Backend esa uni har doim majburiy qilib
     * turgan edi va tugma bosilganda «Buyum sexning qaysi joyiga
     * qo'yilganini kiriting» degan xato chiqardi — ekranda bunday maydon
     * yo'q, ya'ni davom etib bo'lmasdi.
     */
    expect(intake).toContain('const needsIntakeLocation =');
    expect(intake).toMatch(
      /finalDisposition === null \|\| finalDisposition === 'rewash'/,
    );
    expect(intake).toContain('if (needsIntakeLocation) {');
  });

  it('yakuniy taqdir BIR MARTA hisoblanadi', () => {
    // Uch joyda takrorlanganda ular ajralib ketishi mumkin edi.
    const hits = [
      ...intake.matchAll(
        /dto\.disposition \?\? order\.intakeDisposition \?\? 'storage'/g,
      ),
    ];
    expect(hits).toHaveLength(1);
  });

  it('rejalashtirish buyumni ombordan OLIB QO‘YMAYDI', () => {
    /*
     * Yetkazish rejalashtirilganda gilam hali JAVONDA: uni sexdan
     * beruvchi keyinroq olib chiqadi. Ilgari «ombordan olindi» hodisasi
     * shu yerda yozilar va buyurtma ombor ro'yxatidan darrov yo'qolardi —
     * ombor xodimi javonda nima turganini ko'rmasdi.
     */
    const assign = delivery.slice(
      delivery.indexOf('async assignDeliveryDriver'),
      delivery.indexOf('async undoReturnHandover'),
    );
    expect(assign).not.toContain('RETRIEVED_FROM_STORAGE');

    const workshop = read('order-workshop.service.ts');
    expect(workshop).toContain('const retrievedFromStorage =');
    expect(workshop).toContain('RETRIEVED_FROM_STORAGE');
  });

  it('javonda turgan buyurtma ombor ro‘yxatida qoladi', () => {
    const query = read('order-query.service.ts');
    /*
     * Belgi `warehouse_location` EMAS, `stored_at`: joy maydoni korxona
     * sozlamasida o'chirilgan bo'lishi mumkin va o'shanda joy bo'sh
     * bo'ladi-yu, buyum baribir javonda turadi. Aynan shu sababdan
     * buyurtma «Omborda» bo'limidan yo'qolib qolgan edi.
     */
    const scope = query.slice(
      query.indexOf('applyWarehouseScope('),
      query.indexOf('async getWarehouseCounts'),
    );
    expect(scope).toContain('order.storedAt IS NOT NULL');
    expect(scope).toContain('order.workshopReleasedAt IS NULL');
    expect(scope).not.toContain('warehouseLocation IS NOT NULL');
  });

  it('ro‘yxat va SONLAR bir xil doiradan', () => {
    /*
     * Ular ajralib qolsa ekranda «0» turadi-yu ro'yxatda yozuv chiqadi
     * (yoki teskarisi) — aynan shunday bo'lgan edi: ro'yxat tuzatildi,
     * sonlar esa eski so'rovda qoldi.
     */
    const query = read('order-query.service.ts');
    const hits = [...query.matchAll(/this\.applyWarehouseScope\(/g)];
    // Ro'yxat + bo'lim sonlari + muddat sonlari.
    expect(hits.length).toBeGreaterThanOrEqual(3);
  });

  it('ombor holatida xotira joy yozilgunicha saqlanadi', () => {
    // Joyni KEYINROQ ombor xodimi kiritadi — qabulda tozalab bo'lmaydi.
    expect(intake).toMatch(/finalDisposition !== 'storage'/);
    expect(delivery).toContain('order.previousWarehouseLocation = null;');
  });
});
