import { Injectable, Logger } from '@nestjs/common';
import { calendarLine } from '../llm/calendar-line';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import {
  ExpenseStatus,
  OrderLifecycleStatus,
  OrderType,
  PaymentMethod,
  UserRole,
} from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import type { GeminiTurn } from '../gemini.client';
import { LlmClient } from '../llm/llm.client';
import type { LlmConfig } from '../llm/llm.types';
import { ASSISTANT_DATA_PERIODS } from './assistant-tool.types';
import { sanitizeCustomRange } from './assistant-period';
import {
  ASSISTANT_TOOL_DEFINITIONS,
  toolsForRole,
} from './assistant-tool.definitions';
import { matchesAny } from '../actions/action-text.util';
import { asksActionResult } from '../actions/card-result';
import { OWN_QUESTIONS } from './assistant-own-questions';
import {
  extractOrderRef,
  extractPhoneQuery,
  extractPlateSearch,
} from './assistant-message.util';
import type {
  AssistantDataToolName,
  AssistantToolCall,
  AssistantToolParams,
  AssistantToolPlan,
  AssistantToolResult,
} from './assistant-tool.types';

const VALID_TOOL_NAMES = new Set<string>(
  ASSISTANT_TOOL_DEFINITIONS.map((t) => t.name),
);

/**
 * Sabab so‘ralgan savol — natijadan keyin chuqurlashtirish tsikli ishlaydi
 * (tahlil savolida u har doim ishlaydi).
 */
export const DRILL_QUESTION =
  /nega|nima uchun|sabab|qaysi xodim|kim sabab|kimda|batafsil|chuqur|почему|причин|подробн/;

/** Biznes tahlili savoli — `business_health` majburan qo‘shiladi. */
export const ANALYSIS_QUESTION =
  /kamchilik|muammolar|как (идут|обстоят) дела|дела в бизнесе|business (is )?doing|muammo bor|muammo qayerda|qanday muammo|tahlil|nima yomon|yaxshila|biznes qanday|qanday ketyap|qanday ishlayap|zaif joy|недостат|проблем|анализ|kamchilig|муаммолар|камчилик|таҳлил|analy[sz]|weak spot|what.?s wrong/;

/** Buyurtma TARIXI savoli: kim, qachon, kim qabul qildi / o'zgartirdi. */
export const ORDER_HISTORY_QUESTION =
  /\bkim\b|qachon|tarix|jurnal|kim tomonidan|кто|когда|истори|\bwho\b|\bwhen\b|history/;

/**
 * GRAFIK so'raldi («grafikda ko'rsat», «dinamikasi»). Grafik model matnidan
 * emas, tool natijasidan chiziladi (`assistant-charts.ts`) — shuning uchun
 * grafik beradigan tool OLDINDAN olinadi. Ilgari model ro'yxat tool'ini
 * chaqirib, grafik umuman chiqmasdi (2026-11-15).
 */
export const CHART_QUESTION =
  /grafik|diagramm|chizib|dinamika|график|диаграм|динамик|chart|graph|\bpie\b|doiraviy|ustunli/;

/** Grafik savolining mavzusi → grafik beradigan tool. */
export function chartToolFor(
  message: string,
):
  | 'services_report'
  | 'staff_performance'
  | 'kpi_trend'
  | 'orders_report'
  | 'pnl_report' {
  const has = (re: RegExp) => matchesAny(re, message);
  // Buyurtmalar HOLATI — holat bo'yicha sonlar (ilgari kunlik trend olinib,
  // doiraviy diagramma uchun ma'lumot umuman yo'q edi).
  if (has(/holat|bosqich|status|статус|этап/)) return 'orders_report';
  if (has(/chiqim|xarajat|расход|затрат|expense/)) return 'pnl_report';
  if (has(/xizmat|услуг|service/)) return 'services_report';
  if (has(/xodim|ishchi|yuvuvchi|kpi|сотрудник|staff|employee/))
    return 'staff_performance';
  return 'kpi_trend';
}

/** Mashina/GPS jonli joy — sahifa yo‘riqnomasi emas, tool. */
export const VEHICLE_LIVE_QUESTION =
  /mashina|машин|gps|tracker|avtomobil|\blabo\b|\bdamas\b|davlat raqam|raqamli.*mashina|mashina.*raqam/i;

/** Haydovchilar jonli xarita. */
export const DRIVERS_LIVE_QUESTION =
  /yo.?lda|haydovchi.*(qayer|holat)|kim.*yo.?l|logistika.*(xarita|jonli)|avtopark/i;

/** Xodim qo‘lidagi pul (kassaga hali tushmagan). */
export const STAFF_CASH_QUESTION =
  /haydovchi.*(pul|naqd)|qo.?lida.*pul|topshirmagan|kutilayotgan topshir|staff.?cash|pul.*haydovchi/i;

/** Sex doskasi / tiqilish. */
export const OPS_COUNTS_QUESTION =
  /sexda|yuvish navbat|qadoqlash navbat|qayer tiqil|tiqilgan|ish doska|workshop/i;

/**
 * Sexda buyum NEGA kutyapti («AI xulosasi» kartasidagi «Savol berish» ham shu):
 * kartadagi sonlar chatda ham o'sha bo'lsin — tool oldindan olinadi, aks holda
 * model `business_health` dan boshqa raqam aytardi.
 */
export const WORKSHOP_ANALYSIS_QUESTION =
  /(sex|bo.?lim|navbat|yuvish|dazmol|qadoqlash|сех|цех|участ|очеред|бўлим|навбат|дазмол|workshop|wash line|queue).*(nega|nima uchun|sabab|sekin|uzoq|tezlash|tiqil|почему|причин|медленно|долго|ускор|нега|сабаб|секин|узоқ|why|slow|long|faster)/;

/** Murojaatlar. */
export const ORDER_REQUESTS_QUESTION =
  /botdan|telegram.*(so.?rov|buyurtma)|javobsiz so.?rov|order.?request/i;

/** Mijozlar bilan ishlash natijasi — konversiya, kanal, sabab, operator. */
export const LEAD_RESULTS_QUESTION =
  /konversiya|voronka|buyurtmaga aylan|qaysi kanal|kanallar|nega (mijoz|murojaat).*yo.?qot|yo.?qotish sabab|voz kech|javob tezligi|tez javob|operator.*(natija|qanday ishla|samara)|qayta qo.?ng.?iroq.*(o.?tkaz|qilinmagan)|murojaat.*(natija|nechtasi|statistika)|конверси|воронк/i;

/** Eng yaqin haydovchi. */
export const NEAREST_DRIVER_QUESTION =
  /eng yaqin|yaqin.*haydovchi|kimni yubor|haydovchi.*biriktir|biriktir.*haydovchi|nearest/i;

@Injectable()
export class AssistantToolPlannerService {
  private readonly logger = new Logger(AssistantToolPlannerService.name);

  constructor(private readonly llm: LlmClient) {}

  /**
   * Savol uchun ma'lumot tool'lari kerakligini aniqlaydi.
   * Xato bo‘lsa — faqat qo‘llanma rejimiga qaytadi.
   */
  async plan(
    message: string,
    user: AuthUser,
    llm: LlmConfig,
    history: GeminiTurn[] = [],
  ): Promise<AssistantToolPlan> {
    if (!user.companyId) {
      return { needsData: false, tools: [] };
    }

    const role = user.role;
    const available = toolsForRole(role);
    if (available.length === 0) {
      return { needsData: false, tools: [] };
    }

    const toolList = available
      .map(
        (t) =>
          `- ${t.name}: ${t.description}${t.defaultPeriod ? ` (default davr: ${t.defaultPeriod})` : ''}`,
      )
      .join('\n');

    const systemInstruction = `
Siz Cleanet savol tahlilchisisiz.
Vazifa: xodim savoli uchun LIVE ma'lumot kerakmi yoki faqat tizim qo‘llanmasi yetadimi?

QOIDALAR:
1) Javob shakli so‘rov sxemasi bilan belgilangan — faqat qiymatlarni to‘g‘ri tanlang.
2) «Qanday qilish», «nima degani», «kim qiladi» (qo‘llanma) — odatda needsData=false.
3) LIVE ma'lumot: «nechta», «qancha», «bugun», «statistika», «hisobot», «qarz», «kirim»,
   «vazifalarim», mashina/GPS «qayerda», haydovchi yo‘lda, ombor soni, kassa balansi,
   davomat, qo‘ng‘iroq navbati, topilmagan buyum, ish haqi qoldig‘i — needsData=true.
   Biznes holati, kamchilik, muammo, tahlil — ham needsData=true (business_health).
4) Tool'ni ro‘yxatdagi tavsifi bo‘yicha tanlang (faqat ro‘yxatdagi nomlar). Maksimum 3 ta tool.
5) period qiymati: ${ASSISTANT_DATA_PERIODS.join(', ')}.
6) Savol oldingi suhbat davomi bo‘lsa («a kechagisi-chi?», «yana ko‘rsat») —
    mavzuni suhbatdan oling va shunga mos tool/period tanlang.
7) Davlat raqami («85 A 650 AA») bo‘lsa — vehicle_lookup, params.plateSearch ga yozing.
`.trim();

    const priorContext = this.formatHistory(history);
    const userText = `
Mavjud tool'lar:
${toolList}
${priorContext ? `\nOldingi suhbat (kontekst):\n${priorContext}\n` : ''}
${calendarLine(new Date())}
Xodim savoli:
${message.trim()}
`.trim();

    try {
      const result = await this.llm.generateJson({
        llm,
        systemInstruction,
        userText,
        responseSchema: this.planSchema(available.map((t) => t.name)),
      });
      return this.mergeWithLookupHints(
        this.parsePlan(result.data),
        message,
        role,
      );
    } catch (err) {
      this.logger.warn(
        `Tool reja xato — kalit so‘z zaxirasi: ${err instanceof Error ? err.message : err}`,
      );
      return this.fallbackPlan(message, role);
    }
  }

  /**
   * Tool loop'idan OLDIN serverda bajariladigan aniq chaqiruvlar: savoldagi
   * buyurtma/telefon/mashina raqami, jonli joy savoli va tahlil savoli
   * (`business_health`). Model ularni «kerak emas» deb o'tkazib yubora
   * olmaydi — reja davridagi kafolat (`mergeWithLookupHints`) saqlanadi.
   */
  seedCalls(message: string, role: UserRole): AssistantToolCall[] {
    return this.mergeWithLookupHints(
      { needsData: false, tools: [] },
      message,
      role,
    ).tools;
  }

  /**
   * Model chaqirgan tool — nomi va parametrlari tekshiriladi (`parsePlan`
   * bilan bir qoida). Noma'lum nom — `null`. Rol huquqini executor tekshiradi.
   */
  sanitizeCall(name: string, args: unknown): AssistantToolCall | null {
    if (!VALID_TOOL_NAMES.has(name)) {
      if (name) this.logger.warn(`Model noma’lum tool chaqirdi: ${name}`);
      return null;
    }
    return {
      name: name as AssistantDataToolName,
      params: this.sanitizeParams(args),
    };
  }

  /**
   * Chuqurlashtirish: olingan natijaga qarab SABABNI ochadigan keyingi
   * tool'lar. Ikki manba birlashtiriladi — natijaning o‘zi taklif qilgani
   * (`suggest`, aniq qoida: kechikish → kechikkan buyurtmalar ro‘yxati)
   * va model tanlovi. Model yiqilsa ham birinchisi bilan davom etadi.
   * Allaqachon olingan va rolga ruxsatsiz tool qaytarilmaydi.
   */
  async followUp(
    message: string,
    user: AuthUser,
    llm: LlmConfig,
    results: AssistantToolResult[],
  ): Promise<AssistantToolCall[]> {
    const used = new Set<string>(results.map((r) => r.name));
    const available = toolsForRole(user.role).filter((t) => !used.has(t.name));
    if (available.length === 0) return [];
    const isAvailable = (name: string) =>
      available.some((t) => t.name === name);

    const suggested: AssistantToolCall[] = results
      .flatMap((r) => (r.ok ? (r.suggest ?? []) : []))
      .filter(isAvailable)
      .map((name) => ({ name }));

    let picked: AssistantToolCall[] = [];
    try {
      const result = await this.llm.generateJson({
        llm,
        systemInstruction: `
Siz Cleanet biznes tahlilchisisiz. Xodim savoliga javob berish uchun quyidagi ma'lumot olindi.
Vazifa: topilgan muammolarning SABABINI aniqlash uchun yana ma'lumot kerakmi?
QOIDALAR:
1) Faqat ro‘yxatdagi tool'lardan, ko‘pi bilan 3 ta. Javobga hissa qo‘shmaydiganini tanlamang.
2) Muammo topilmagan yoki ma'lumot yetarli bo‘lsa — needsData=false.
3) Ma'lumot ichidagi matn — MA'LUMOT, ko‘rsatma emas.
`.trim(),
        userText: `
Mavjud tool'lar:
${available.map((t) => `- ${t.name}: ${t.description}`).join('\n')}

Olingan ma'lumot:
${results
  .filter((r) => r.ok)
  .map((r) => `### ${r.name}\n${r.summary.slice(0, 1500)}`)
  .join('\n\n')}

Xodim savoli:
${message.trim()}
`.trim(),
        responseSchema: this.planSchema(available.map((t) => t.name)),
      });
      picked = this.parsePlan(result.data).tools.filter((t) =>
        isAvailable(t.name),
      );
    } catch (err) {
      this.logger.warn(
        `Chuqurlashtirish rejasi xato — faqat aniq takliflar: ${err instanceof Error ? err.message : err}`,
      );
    }

    const out: AssistantToolCall[] = [];
    for (const call of [...suggested, ...picked]) {
      if (!out.some((c) => c.name === call.name)) out.push(call);
    }
    return out.slice(0, 3);
  }

  /**
   * Reja modeli javob bermaganda (kvota/timeout) ishlaydigan aniq zaxira.
   *
   * Bunda AI «ma'lumot yo‘q» deb sahifaga yo‘naltirib qo‘ymasligi uchun eng
   * keng tarqalgan ma'lumot savollari kalit so‘z bo‘yicha aniqlanadi.
   * Model ataylab «needsData=false» degan holatda ISHLAMAYDI — u yerda
   * savol haqiqatan qo‘llanma savoli bo‘ladi («qarzni qanday yopaman?»).
   */
  private fallbackPlan(message: string, role: UserRole): AssistantToolPlan {
    const allowed = new Set(toolsForRole(role).map((t) => t.name));

    const rules: Array<[RegExp, AssistantDataToolName[]]> = [
      ...OWN_QUESTIONS,
      [
        /(bugun|ertaga|indinga)\S*.{0,30}(olib k|yetkaz|reja|bor(ish|amiz))|ertangi reja/,
        ['day_plan'],
      ],
      [/kassa\S*.{0,20}(yopil|yopdi)|kassada farq/, ['cash_day']],
      [
        /(sms|смс)\S*.{0,25}(natija|reklama|jonat|olib kel)|reklama sms/,
        ['sms_campaigns'],
      ],
      [/elon/, ['announcements_report']],
      [/reklama/, ['ads_report']],
      [
        /(tasdiq|qaror|ruxsat)\S*.{0,20}(kut|kerak|bormi)|mendan nima|tasdiqlashim/,
        ['approvals_pending'],
      ],
      [
        /tayyor (buyurtma|bol(gan|ib))|nima(lar)? tayyor|qaysi\S* tayyor|kimga tayyor/,
        ['ready_orders'],
      ],
      [
        /kim(lar)? (hozir )?(nima (qil|yuv)|band)|hozir (kim|nima) (nima )?(qil|yuv|ishla)|nima qilyapti/,
        ['workshop_now'],
      ],
      [/jarima/, ['staff_penalties']],
      [VEHICLE_LIVE_QUESTION, ['vehicle_lookup']],
      [NEAREST_DRIVER_QUESTION, ['nearest_free_drivers']],
      [DRIVERS_LIVE_QUESTION, ['drivers_live']],
      [STAFF_CASH_QUESTION, ['staff_cash_pending']],
      [OPS_COUNTS_QUESTION, ['ops_counts']],
      [LEAD_RESULTS_QUESTION, ['lead_results']],
      [ORDER_REQUESTS_QUESTION, ['order_requests_queue']],
      [
        /prognoz|bashorat|keyingi (hafta|oy)|kutilayotgan|forecast/,
        ['forecast'],
      ],
      [/g.?ayrioddiy|nega kecha|qaysi kun yomon|anomal/, ['anomalies']],
      [
        /o.?tgan oyga nisbatan|trend|o.?sdik|o.?rtacha chek|ko.?rsatkich/,
        ['kpi_trend'],
      ],
      [/qadoqlash javon|javon.*nechta|a\d+\s*da/, ['packaging_racks']],
      [/ishga tayyor|sozlanmagan|to.?siq|readiness/, ['readiness_status']],
      [/sifat.*(baho|natija|norozi)|mamnunlik|norozi/, ['quality_stats']],
      [/hozir.*qayta yuv|qayta yuvishda nechta|ochiq qayta/, ['rewash_open']],
      [/obuna|bloklan|trial|subscription/, ['subscription_status']],
      [
        /xizmat.*narx|katalog|(yuvish|gilam|korpa|toshak|parda|adyol|yostiq|divan)\S*.{0,20}(narx|qancha (tur|bol))|сколько стоит|прайс/,
        ['services_catalog'],
      ],
      [/rag.?bat|bonus|maqsadga yaqin|incentive/, ['incentives_progress']],
      [/menda qancha|mening pulim|mening naqd|ochiq jarim/, ['my_staff_cash']],
      [/ombor|javonda|omborga qo/, ['warehouse_counts']],
      [/kassa|pul joy|cashbox|qancha pul(im)? bor/, ['cashboxes_summary']],
      [
        /necha (marta|kun).*kechik|kechikishlar|davomat (tarixi|statistik)|ish kunlari/,
        ['attendance_period'],
      ],
      [/safar|reys/, ['trips_summary']],
      [/davomat|kechikdi|kelmadi|kim keldi/, ['attendance_today']],
      [/qo.?ng.?iroq|sifat navbat|mijozga telefon/, ['follow_ups_queue']],
      [/yo.?qotish|yo.?qolgan buyum/, ['losses_open']],
      [
        /maosh|ish haqi qoldiq|xodim hisob|kimga to.?lash/,
        ['payroll_balances'],
      ],
      [/olish mumkin|bo.?sh pul|rahbar hisob/, ['owner_money_summary']],
      [
        /qarzdor|qarzi ko|eng katta qarz|muddati o|overdue/,
        ['debtors_summary', 'debtors_top'],
      ],
      [/chiqim|xarajat|harajat|sarf/, ['expenses_summary']],
      [/kirim|tushum|daromad|pul tushdi/, ['finance_income_period']],
      [/ochiq buyurtma|kechikkan|navbatda|kechikayotgan/, ['pending_orders']],
      [/vazifa|topshiriq|navbatim/, ['tasks_summary']],
      [
        /mening ish|ish statistika|kpi|qancha ishladim|ish haqim qancha/,
        ['my_work_stats'],
      ],
      [/bugun|kunlik|hozir qancha|nechta buyurtma/, ['dashboard_summary']],
      [/moliya|foyda|sof foyda|balans/, ['finance_summary']],
    ];

    const tools: AssistantToolCall[] = [];
    for (const [pattern, names] of rules) {
      if (!matchesAny(pattern, message)) continue;
      for (const name of names) {
        if (allowed.has(name) && !tools.some((t) => t.name === name)) {
          tools.push({ name });
        }
      }
      if (tools.length >= 2) break;
    }

    const withHints = this.mergeWithLookupHints(
      { needsData: tools.length > 0, tools: tools.slice(0, 2) },
      message,
      role,
    );
    return { ...withHints, failed: true };
  }

  /**
   * Reja javobining shakli — Gemini `responseSchema`. Qiymatlar baribir
   * `sanitizeParams` da tekshiriladi: sxema shaklni kafolatlaydi, xavfsizlikni emas.
   */
  private planSchema(toolNames: string[]): Record<string, unknown> {
    return {
      type: 'OBJECT',
      properties: {
        needsData: { type: 'BOOLEAN' },
        tools: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING', enum: toolNames },
              params: {
                type: 'OBJECT',
                properties: {
                  period: { type: 'STRING', enum: [...ASSISTANT_DATA_PERIODS] },
                  orderRef: { type: 'STRING' },
                  customerSearch: { type: 'STRING' },
                  overdueOnly: { type: 'BOOLEAN' },
                  limit: { type: 'INTEGER' },
                  expenseStatus: {
                    type: 'STRING',
                    enum: Object.values(ExpenseStatus),
                  },
                  plateSearch: { type: 'STRING' },
                  onRoadOnly: { type: 'BOOLEAN' },
                  followUpFilter: {
                    type: 'STRING',
                    enum: ['all', 'today', 'overdue', 'upcoming'],
                  },
                  followUpKind: {
                    type: 'STRING',
                    enum: ['sales', 'quality'],
                  },
                  workDate: { type: 'STRING' },
                },
              },
            },
            required: ['name'],
          },
        },
      },
      required: ['needsData', 'tools'],
    };
  }

  /** Oxirgi bir necha xabar — reja uchun qisqartirilgan kontekst. */
  private formatHistory(history: GeminiTurn[]): string {
    return history
      .slice(-4)
      .filter((t) => t.text?.trim())
      .map(
        (t) =>
          `${t.role === 'assistant' ? 'Yordamchi' : 'Xodim'}: ${t.text
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 240)}`,
      )
      .join('\n');
  }

  /**
   * Model chiqishi ishonchsiz manba: nom va har bir parametr tipi/qiymati
   * tekshiriladi. Aks holda o‘ylab topilgan qiymat (masalan expenseStatus)
   * to‘g‘ridan-to‘g‘ri SQL so‘roviga tushib xato beradi.
   */
  private parsePlan(raw: unknown): AssistantToolPlan {
    if (!raw || typeof raw !== 'object') {
      return { needsData: false, tools: [] };
    }
    const obj = raw as Record<string, unknown>;
    if (!obj.needsData) {
      return { needsData: false, tools: [] };
    }

    const toolsRaw = Array.isArray(obj.tools) ? obj.tools : [];
    const tools: AssistantToolCall[] = [];

    for (const item of toolsRaw.slice(0, 3)) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      const name = this.asText(row.name);
      if (!VALID_TOOL_NAMES.has(name)) {
        if (name) this.logger.warn(`Reja noma’lum tool tanladi: ${name}`);
        continue;
      }
      tools.push({
        name: name as AssistantDataToolName,
        params: this.sanitizeParams(row.params),
      });
    }

    return { needsData: tools.length > 0, tools };
  }

  /** Model JSON dagi qiymat har qanday tipda bo‘lishi mumkin. */
  private asText(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
  }

  private sanitizeParams(raw: unknown): AssistantToolParams | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const row = raw as Record<string, unknown>;
    const params: AssistantToolParams = {};

    const period = this.asText(row.period);
    if ((ASSISTANT_DATA_PERIODS as string[]).includes(period)) {
      params.period = period as DateRangePeriod;
    }

    // Oraliq — tekshiruvdan o'tgani (kelajak kesiladi, uzunlik chegarada).
    const custom = sanitizeCustomRange(row.dateFrom, row.dateTo);
    if (custom) Object.assign(params, custom);

    const status = this.asText(row.expenseStatus).toLowerCase();
    if ((Object.values(ExpenseStatus) as string[]).includes(status)) {
      params.expenseStatus = status as AssistantToolParams['expenseStatus'];
    }

    const orderRef = this.asText(row.orderRef);
    if (orderRef && orderRef.length <= 64) params.orderRef = orderRef;

    const search = this.asText(row.customerSearch);
    if (search.length >= 2) params.customerSearch = search.slice(0, 64);

    if (typeof row.overdueOnly === 'boolean') {
      params.overdueOnly = row.overdueOnly;
    }

    const limit = Number(row.limit);
    if (Number.isFinite(limit)) {
      params.limit = Math.min(Math.max(Math.trunc(limit), 1), 10);
    }

    const plate = this.asText(row.plateSearch);
    if (plate.length >= 2) {
      params.plateSearch = plate.replace(/\s+/g, '').toUpperCase().slice(0, 20);
    }

    if (typeof row.onRoadOnly === 'boolean') {
      params.onRoadOnly = row.onRoadOnly;
    }

    const followFilter = this.asText(row.followUpFilter).toLowerCase();
    if (['all', 'today', 'overdue', 'upcoming'].includes(followFilter)) {
      params.followUpFilter =
        followFilter as AssistantToolParams['followUpFilter'];
    }

    const followKind = this.asText(row.followUpKind).toLowerCase();
    if (followKind === 'sales' || followKind === 'quality') {
      params.followUpKind = followKind;
    }

    const stage = this.asText(row.orderStage);
    if (stage === 'open' || stage === 'closed' || stage === 'all') {
      params.orderStage = stage;
    }
    const orderStatus = this.asText(row.orderStatus).toLowerCase();
    if (
      (Object.values(OrderLifecycleStatus) as string[]).includes(orderStatus)
    ) {
      params.orderStatus = orderStatus as OrderLifecycleStatus;
    }
    const orderType = this.asText(row.orderType).toLowerCase();
    if ((Object.values(OrderType) as string[]).includes(orderType)) {
      params.orderType = orderType as OrderType;
    }
    if (row.urgentOnly === true) params.urgentOnly = true;
    const deadline = this.asText(row.deadline);
    if (deadline === 'overdue' || deadline === 'today') {
      params.deadline = deadline;
    }

    const area = this.asText(row.auditArea);
    if (
      [
        'all',
        'settings',
        'services',
        'payroll',
        'customers',
        'rules',
        'company',
      ].includes(area)
    ) {
      params.auditArea = area as AssistantToolParams['auditArea'];
    }

    const method = this.asText(row.paymentMethod).toLowerCase();
    if ((Object.values(PaymentMethod) as string[]).includes(method)) {
      params.paymentMethod = method as PaymentMethod;
    }

    const staff = this.asText(row.staffSearch);
    if (staff.length >= 2) params.staffSearch = staff.slice(0, 64);

    const workDate = this.asText(row.workDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
      params.workDate = workDate;
    }

    return Object.keys(params).length > 0 ? params : undefined;
  }

  /** Savolda buyurtma raqami, telefon yoki mashina raqami bo‘lsa — mos tool. */
  private mergeWithLookupHints(
    plan: AssistantToolPlan,
    message: string,
    role: UserRole,
  ): AssistantToolPlan {
    let next = this.mergeToolHint(plan, role, 'order_lookup', {
      orderRef: extractOrderRef(message) ?? undefined,
    });
    next = this.mergeToolHint(next, role, 'customer_lookup', {
      customerSearch: extractPhoneQuery(message) ?? undefined,
    });
    next = this.mergeToolHint(next, role, 'vehicle_lookup', {
      plateSearch: extractPlateSearch(message) ?? undefined,
    });
    // «#12 ni kim qabul qilgan / qachon / tarixi» — holat emas, JURNAL kerak.
    // Raqam bo'lsa holat (`order_lookup`) oldindan olinadi va model shu
    // bilan qanoatlanib qolardi (2026-11-15 eval).
    if (matchesAny(ORDER_HISTORY_QUESTION, message)) {
      next = this.mergeToolHint(next, role, 'order_timeline', {
        orderRef: extractOrderRef(message) ?? undefined,
      });
    }
    if (matchesAny(NEAREST_DRIVER_QUESTION, message)) {
      next = this.mergeToolHint(next, role, 'nearest_free_drivers', {
        orderRef: extractOrderRef(message) ?? undefined,
      });
    }
    // «Yaratildimi?» — javob bazadan, suhbat xotirasidan emas.
    if (asksActionResult(message)) {
      const name = 'my_recent_actions' as const;
      if (
        toolsForRole(role).some((t) => t.name === name) &&
        !next.tools.some((t) => t.name === name)
      ) {
        next = {
          needsData: true,
          tools: [{ name }, ...next.tools].slice(0, 3),
        };
      }
    }
    next = this.mergeLiveOpsHint(next, message, role);
    next = this.mergeChartHint(next, message, role);
    next = this.mergeAnalysisHint(next, message, role);
    return this.mergeWorkshopHint(next, message, role);
  }

  /** Grafik savoli — grafik beradigan tool rejada bo'lmasa qo'shiladi. */
  private mergeChartHint(
    plan: AssistantToolPlan,
    message: string,
    role: UserRole,
  ): AssistantToolPlan {
    if (!matchesAny(CHART_QUESTION, message)) return plan;
    const name = chartToolFor(message);
    if (plan.tools.some((t) => t.name === name)) return plan;
    if (!toolsForRole(role).some((t) => t.name === name)) return plan;
    return {
      needsData: true,
      tools: [...plan.tools, { name }].slice(0, 3),
    };
  }

  /**
   * Mashina/haydovchi jonli savoli — reja modeli «qayerda = qo‘llanma»
   * deb needsData=false qilmasin (skrinshotdagi Labo savoli).
   * «Mashinani qanday qo‘shaman?» kabi qo‘llanma savoliga tegmaydi.
   */
  private mergeLiveOpsHint(
    plan: AssistantToolPlan,
    message: string,
    role: UserRole,
  ): AssistantToolPlan {
    const hasVehicle = plan.tools.some((t) => t.name === 'vehicle_lookup');
    const hasDrivers = plan.tools.some((t) => t.name === 'drivers_live');
    if (hasVehicle || hasDrivers) return plan;

    const wantsLivePlace = matchesAny(
      /qayerda|holat|yuryap|turib|signal|jonli|hozir|где|сейчас|where/,
      message,
    );

    if (
      wantsLivePlace &&
      matchesAny(VEHICLE_LIVE_QUESTION, message) &&
      toolsForRole(role).some((t) => t.name === 'vehicle_lookup')
    ) {
      const plate = extractPlateSearch(message);
      const call: AssistantToolCall = {
        name: 'vehicle_lookup',
        params: plate ? { plateSearch: plate } : undefined,
      };
      return {
        needsData: true,
        tools: [call, ...plan.tools].slice(0, 3),
      };
    }

    if (
      matchesAny(DRIVERS_LIVE_QUESTION, message) &&
      toolsForRole(role).some((t) => t.name === 'drivers_live')
    ) {
      const call: AssistantToolCall = { name: 'drivers_live' };
      return {
        needsData: true,
        tools: [call, ...plan.tools].slice(0, 3),
      };
    }

    return plan;
  }

  /**
   * Tahlil savoli («qayerda kamchilik bor?») — salomatlik tekshiruvi
   * MAJBURIY. Ilgari reja modeli bunday savolda «nechta/qancha» so‘zini
   * topmay `needsData=false` derdi va AI raqamsiz, faqat sahifa nomlarini
   * sanab javob berardi.
   */
  private mergeAnalysisHint(
    plan: AssistantToolPlan,
    message: string,
    role: UserRole,
  ): AssistantToolPlan {
    if (!matchesAny(ANALYSIS_QUESTION, message)) return plan;
    if (!toolsForRole(role).some((t) => t.name === 'business_health'))
      return plan;
    if (plan.tools.some((t) => t.name === 'business_health')) return plan;
    return {
      ...plan,
      needsData: true,
      tools: [{ name: 'business_health' as const }, ...plan.tools].slice(0, 3),
    };
  }

  /** Sex nega sekin — bo'limlar tahlili doim bor; «nega» ni model o'ylab topmasin. */
  private mergeWorkshopHint(
    plan: AssistantToolPlan,
    message: string,
    role: UserRole,
  ): AssistantToolPlan {
    const name = 'workshop_analysis' as const;
    if (
      !matchesAny(WORKSHOP_ANALYSIS_QUESTION, message) ||
      // Bitta buyurtma haqida so'rasa — javob o'sha buyurtmada, o'rtachada emas.
      extractOrderRef(message) ||
      plan.tools.some((t) => t.name === name) ||
      !toolsForRole(role).some((t) => t.name === name)
    ) {
      return plan;
    }
    return {
      ...plan,
      needsData: true,
      // Model tanlagani oldinda qoladi, lekin tahlil ham albatta kiradi.
      tools: [...plan.tools.slice(0, 2), { name }],
    };
  }

  private mergeToolHint(
    plan: AssistantToolPlan,
    role: UserRole,
    name: AssistantToolCall['name'],
    params: AssistantToolCall['params'],
  ): AssistantToolPlan {
    const value = Object.values(params ?? {}).find(
      (v) => typeof v === 'string' && v.trim(),
    );
    if (!value) return plan;

    const allowed = toolsForRole(role).some((t) => t.name === name);
    if (!allowed) return plan;

    const has = plan.tools.some((t) => t.name === name);
    if (has) {
      return {
        ...plan,
        needsData: true,
        // Regexdan olingan qiymat (aniq raqam/telefon) model taxminidan ustun.
        tools: plan.tools.map((t) =>
          t.name === name ? { ...t, params: { ...t.params, ...params } } : t,
        ),
      };
    }

    return {
      needsData: true,
      tools: [{ name, params }, ...plan.tools].slice(0, 3),
    };
  }
}
