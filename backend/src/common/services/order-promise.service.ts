import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { COMPANY_TIMINGS, resolveAllTimings } from '../settings/timing-rules';
import { workCalendarOf, type WorkCalendar } from '../settings/work-calendar';
import {
  computePromisedAt,
  isOnSiteOrder,
  onSiteVisitPromise,
  type PromiseOrderInput,
} from '../utils/promise-deadline.util';

/**
 * Va'da muddatini korxona sozlamasi bo'yicha hisoblaydi.
 *
 * Sozlama ikki qismdan iborat: `companies.auto_promise_enabled` (umuman
 * hisoblansinmi) va `timing_rules` dagi kun/soat qiymatlari. Ikkalasi bitta
 * so'rovda o'qiladi — hisoblash buyurtma yaratish/qabul qilish oqimida turadi,
 * u yerda ortiqcha so'rovga joy yo'q.
 */
@Injectable()
export class OrderPromiseService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  /**
   * Va'da qoidasi mijozga ko'rsatish uchun: necha kun va qaysi soat.
   * Qabul formasi shu bilan «qachonga va'da qilinadi» ni YOZMASDAN ko'rsatadi
   * — sanani operator qo'lda kiritmaydi, u turdan kelib chiqadi.
   *
   * Faqat SEX oqimiga tegishli: joyida yuvishda qoida ham, tur ham yo'q.
   */
  async rules(companyId: string): Promise<{
    autoPromiseEnabled: boolean;
    standardLeadDays: number;
    expressLeadDays: number;
    promiseHour: number;
    /**
     * Sexning ish kalendari — `null`: kiritilmagan, har kun sanaladi.
     * Forma «3 ish kuni» deb yozadi va qo'lda tanlangan sana dam olish
     * kuniga tushsa ogohlantiradi (taqiq emas).
     */
    workCalendar: WorkCalendar | null;
  }> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'timingRules', 'autoPromiseEnabled', 'attendanceRules'],
    });
    const timings = resolveAllTimings(company?.timingRules ?? null);
    return {
      workCalendar: workCalendarOf(company?.attendanceRules ?? null),
      autoPromiseEnabled: company?.autoPromiseEnabled ?? true,
      standardLeadDays: timings[COMPANY_TIMINGS.STANDARD_LEAD_DAYS],
      expressLeadDays: timings[COMPANY_TIMINGS.EXPRESS_LEAD_DAYS],
      promiseHour: timings[COMPANY_TIMINGS.PROMISE_HOUR],
    };
  }

  /**
   * Hisoblangan va'da. `null` — korxonada avtomatik va'da o'chirilgan yoki
   * hisoblab bo'lmadi (joyida yuvish tashrifi rejalashtirilmagan).
   *
   * Joyida yuvish sozlamaga ham, so'rovga ham muhtoj emas: u yerda va'da
   * TASHRIF VAQTI, ya'ni hisoblanadigan narsa yo'q. `auto_promise_enabled`
   * o'chirilgan bo'lsa ham tashrif vaqti mijozga aytilgan vaqt bo'lib
   * qolaveradi.
   */
  async compute(
    companyId: string,
    order: PromiseOrderInput,
  ): Promise<Date | null> {
    if (isOnSiteOrder(order)) return onSiteVisitPromise(order);

    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'timingRules', 'autoPromiseEnabled', 'attendanceRules'],
    });
    if (company && !company.autoPromiseEnabled) return null;
    return computePromisedAt(
      order,
      resolveAllTimings(company?.timingRules ?? null),
      workCalendarOf(company?.attendanceRules ?? null),
    );
  }

  /**
   * Buyurtma qatoriga yangi va'dani qo'yadi va o'zgargan-o'zgarmaganini
   * qaytaradi (jurnalga `changes` yozish uchun).
   *
   * Qo'lda kiritilgan va'da (`promiseManual`) HECH QACHON bosilmaydi:
   * operator mijoz bilan boshqa sanaga kelishgan bo'lishi mumkin.
   *
   * `asOf` — `picked_up_at` hali yozilmagan, lekin sanoq nuqtasi ma'lum
   * bo'lgan hollar (haydovchi mijoz uyida tur o'zgartirganda). `picked_up_at`
   * ustuniga yozilmaydi — faqat hisob uchun.
   */
  async refresh<
    T extends PromiseOrderInput & {
      companyId: string;
      promisedAt: Date | null;
      promiseManual: boolean;
      readyAt?: Date | null;
    },
  >(
    order: T,
    opts?: { asOf?: Date },
  ): Promise<{ from: Date | null; to: Date | null } | null> {
    // Joyida yuvishda «qo'lda kiritilgan va'da» degan holat YO'Q: muddat
    // tashrif vaqtining o'zi, uni siljitish tashrifni siljitish demakdir.
    // Eski yozuvda bayroq qolib ketgan bo'lsa ham u yerda hisobga olinmaydi,
    // aks holda tashrif ko'chirilganda muddat eski sanada qotib qolardi.
    if (order.promiseManual && !isOnSiteOrder(order)) return null;
    // Tayyor buyurtmada muddat BAJARILGAN: tur o'zgarsa ham qayta
    // hisoblanmaydi, aks holda gilam tayyor turganda «Yangi muddat» xabari
    // ketar va muddat tayyor bo'lgan paytdan oldinga surilib, «vaqtida
    // tayyorlandi» hisobini buzardi.
    if (order.readyAt && !isOnSiteOrder(order)) return null;

    const next = await this.compute(order.companyId, {
      orderType: order.orderType,
      fulfillmentMode: order.fulfillmentMode,
      pickedUpAt: order.pickedUpAt ?? opts?.asOf ?? null,
      onSiteScheduledAt: order.onSiteScheduledAt,
    });

    const from = order.promisedAt ?? null;
    if (!next) {
      // Hisoblab bo'lmasa — eski avtomatik muddatni qoldirmaymiz.
      if (!from) return null;
      order.promisedAt = null;
      return { from, to: null };
    }
    if (from && from.getTime() === next.getTime()) return null;
    order.promisedAt = next;
    return { from, to: next };
  }
}
