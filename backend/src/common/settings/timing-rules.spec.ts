import {
  COMPANY_TIMINGS,
  COMPANY_TIMING_DEFAULTS,
  resolveAllTimings,
  resolveTiming,
  sanitizeTimingRules,
} from './timing-rules';

/**
 * Vaqt sozlamalari — mavjud korxonalarda xatti-harakat o'zgarmasligi kerak,
 * shuning uchun defaultlar aynan bugungi qiymatlar. `drying_hours` = 0
 * bo'lgani muhim: aks holda hamma korxonada qadoqlash to'satdan kechikardi.
 */
describe('korxona vaqt sozlamalari', () => {
  it('sozlanmagan korxonada bugungi xatti-harakat saqlanadi', () => {
    const resolved = resolveAllTimings(null);
    expect(resolved).toEqual({
      drying_hours: 0,
      reminder_first_minutes: 60,
      reminder_last_minutes: 15,
      express_wait_minutes: 20,
      express_stage_minutes: 45,
      // Shoshilinch — tezkordan qat'iyroq.
      urgent_wait_minutes: 10,
      urgent_stage_minutes: 25,
      storage_notice_days: 1,
      debt_notice_days: 1,
      promise_notice_days: 1,
      day_reminder_hour: 9,
      quality_call_hour: 10,
      quality_call_delay_hours: 18,
      // Va'da muddati — yangi imkoniyat, ataylab «bugungi xatti-harakat»
      // istisnosi. Butunlay o'chirish `companies.auto_promise_enabled` bilan.
      standard_lead_days: 3,
      express_lead_days: 1,
      promise_hour: 18,
      // Yo'qotish tergovi muddati — `*_lead_days` bilan bir xil sabab:
      // yangi imkoniyat, butunlay o'chirish 0 orqali.
      loss_investigation_days: 3,
      // Logistika taxtasining «Diqqat talab qiladi» chegaralari — faqat
      // ko'rinish (oqim to'silmaydi, xabar ketmaydi).
      logistics_in_van_minutes: 120,
      logistics_en_route_minutes: 120,
      logistics_handover_minutes: 30,
      logistics_signal_minutes: 15,
      // Mijozga javob muddati — standart YOQIQ (egasi, 2026-12-26).
      lead_response_minutes: 15,
      // Murojaat qachon yopiladi — ilgari kodda qotgan sonlar.
      lead_call_attempts: 3,
      lead_silent_days: 3,
    });
    expect(resolved).toEqual(COMPANY_TIMING_DEFAULTS);
  });

  it('sozlangan qiymat ustun turadi', () => {
    expect(
      resolveTiming(COMPANY_TIMINGS.DRYING_HOURS, { drying_hours: 4 }),
    ).toBe(4);
  });

  it('chegaradan chiqqan qiymat qisiladi (bema’ni sozlama saqlanmaydi)', () => {
    expect(
      resolveTiming(COMPANY_TIMINGS.DRYING_HOURS, { drying_hours: 500 }),
    ).toBe(72);
    expect(
      resolveTiming(COMPANY_TIMINGS.EXPRESS_WAIT_MINUTES, {
        express_wait_minutes: 1,
      }),
    ).toBe(5);
  });

  it('shoshilinch chegarasi tezkornikidan qat’iyroq', () => {
    const d = resolveAllTimings(null);
    expect(d.urgent_wait_minutes).toBeLessThan(d.express_wait_minutes);
    expect(d.urgent_stage_minutes).toBeLessThan(d.express_stage_minutes);
  });

  it('tezkor muddati standartdan uzoq bo‘lolmaydi', () => {
    // Aks holda «tezkor» so'zining ma'nosi qolmaydi.
    const resolved = resolveAllTimings({
      standard_lead_days: 2,
      express_lead_days: 5,
    });
    expect(resolved.express_lead_days).toBe(2);
    expect(
      sanitizeTimingRules({ standard_lead_days: 2, express_lead_days: 5 }),
    ).toEqual({ standard_lead_days: 2, express_lead_days: 2 });
  });

  it('noma’lum kalit va son bo‘lmagan qiymat tashlanadi', () => {
    expect(
      sanitizeTimingRules({
        drying_hours: '6',
        reminder_first_minutes: 'yarim soat',
        allaqachon_yoq: 10,
      }),
    ).toEqual({ drying_hours: 6 });
  });
});
