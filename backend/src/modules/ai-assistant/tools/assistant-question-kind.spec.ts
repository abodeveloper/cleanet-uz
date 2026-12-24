import { UserRole } from '../../../common/enums';
import * as evalFile from '../../../../scripts/ai-eval-questions.json';
import { isActionRequest } from '../actions/assistant-actions';
import { isGuideOnlyQuestion, needsLiveData } from './assistant-guide-question';
import { extractOrderRef } from './assistant-message.util';
import { AssistantToolPlannerService } from './assistant-tool-planner.service';

/**
 * Savol TURI uch xil yozuvda ham bir xil topilsin. Ilgari kirillcha savol
 * na ma'lumot, na qo'llanma savoli deb tanilardi (2026-12-22).
 */
describe('savol turi: qo‘llanma, jonli ma’lumot, amal', () => {
  const planner = new AssistantToolPlannerService({} as never);
  const seeds = (q: string) =>
    planner.seedCalls(q, UserRole.COMPANY_ADMIN).map((c) => c.name);

  it.each([
    'Kassani qanday yopaman?',
    'Кассани қандай ёпаман?',
    'Kechish nima degani?',
    'Qarzni qanday undiraman?',
    'Tezkor buyurtma qanday ochiladi?',
    'как закрыть кассу',
    'Qarzdorlarni qayerda ko‘raman?',
  ])('qo‘llanma: %s', (q) => {
    expect(isGuideOnlyQuestion(q)).toBe(true);
    expect(needsLiveData(q)).toBe(false);
  });

  it.each([
    'Бугун нечта буюртма кечиккан?',
    'Энг катта қарздор ким?',
    'qarzdorlar',
    'kechagi buyurtmalar',
    'ertaga nima ish bor',
    'кто больше всех должен',
    'какая выручка за месяц',
    'покажи должников',
    'top customers this month',
  ])('jonli ma’lumot: %s', (q) => {
    expect(needsLiveData(q)).toBe(true);
    expect(isActionRequest(q)).toBe(false);
  });

  it('kirillcha savolda ham kerakli tool oldindan bajariladi', () => {
    expect(seeds('Бизнесимда қаерда камчилик бор?')).toContain(
      'business_health',
    );
    expect(seeds('Тушумни графикда кўрсат')).toContain('kpi_trend');
    expect(seeds('9-буюртма қаерда?')).toContain('order_lookup');
  });

  it('eval to‘plami bilan ziddiyat yo‘q', () => {
    const wrong = (
      evalFile as unknown as { cases: { q: string; noTools?: boolean }[] }
    ).cases.filter((c) =>
      c.noTools ? needsLiveData(c.q) : isGuideOnlyQuestion(c.q),
    );
    expect(wrong.map((c) => c.q)).toEqual([]);
  });

  it.each([
    ['9-buyurtma qayerda', '9'],
    ['№ 9 ni shoshilinch qil', '9'],
    ['сделай заказ 9 срочным', '9'],
    ['9-буюртмани шошилинч қил', '9'],
    ['5 buyurtma bor', null],
    ['buyurtma 85000 so‘m', null],
  ])('buyurtma raqami: %s → %s', (q, ref) => {
    expect(extractOrderRef(q)).toBe(ref);
  });

  it.each([
    ['№ 9 ni shoshilinch qil', true],
    ['№ 9 ни шошилинч қил', true],
    ['Umidga ayt: ertaga erta kelsin', true],
    ['qarzdorlarni menga ayt', false],
    ['kechikkan buyurtmalarni menga ayt', false],
    ['сколько срочных заказов', false],
    ['№ 9 ni kim shoshilinch qilgan?', false],
    ['shoshilinch buyurtmalar ro‘yxati', false],
    ['xodimlarga xabar yuborilganmi', false],
    // Raqam bor, lekin buyurtma raqami emas — hisobot savoli.
    ['скажи, сколько заказов готово за 7 дней', false],
    ['oxirgi 7 kunda nechta buyurtma tayyor bo‘lganini ayt', false],
    ['№ 12 tayyor bo‘lganda ayt', true],
    ['сообщи, когда заказ 12 будет готов', true],
  ])('amal so‘rovi: %s → %s', (q, yes) => {
    expect(isActionRequest(q)).toBe(yes);
  });
});
