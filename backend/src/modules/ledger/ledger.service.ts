import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Not, Repository, In } from 'typeorm';
import { randomUUID } from 'crypto';
import {
  ExpenseCategory,
  ExpensePaidBy,
  CashShiftStatus,
  ExpenseStatus,
  LedgerAccount,
  LedgerEntryType,
  LedgerNormalSide,
  LedgerRefType,
  LEDGER_ACCOUNT_NORMAL_SIDE,
  MoneyPlaceKind,
  MoneyTransferStatus,
  OwnerMovementKind,
  PaymentMethod,
  PaymentStatus,
  PAYMENT_METHOD_LEDGER_ACCOUNT,
} from '../../common/enums';
import { TenantService } from '../../common/services/tenant.service';
import {
  businessDayEndUtc,
  businessDayKeyOf,
  businessTime,
} from '../../common/utils/business-time.util';
import { CashCloseRecord } from '../../entities/cash-close-record.entity';
import { CashShiftCount } from '../../entities/cash-shift-count.entity';
import { formatSom } from '../../common/utils/money.util';
import { MoneyPlace } from '../../entities/money-place.entity';
import { OwnerMovement } from '../../entities/owner-movement.entity';
import { MoneyPlaceResolver } from './money-place-resolver.service';
import { canManagePlace, isMerchantPlace, MERCHANT_PLACE_NAME } from './money-place-rules';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { Payment } from '../../entities/payment.entity';
import { Expense } from '../../entities/expense.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';

/** Bitta defter qatori (post qilishdan oldin). */
export interface LedgerLineInput {
  account: LedgerAccount;
  debit?: number;
  credit?: number;
  /**
   * Faqat NAQD qatorda: qaysi kassa. Berilmasa (`undefined`) `post()` o'zi
   * aniqlaydi — avval shu manbaning oldingi naqd qatoridan (tahrir/qaytarish
   * pulni o'sha kassaga qaytarsin), bo'lmasa aktyorning kassasidan.
   * `null` — ataylab joysiz (eski yozuvni teskari qilish).
   */
  placeId?: string | null;
}

/** Bitta moliyaviy hodisa = balansli qatorlar to'plami. */
export interface LedgerPosting {
  entryType: LedgerEntryType;
  refType: LedgerRefType;
  refId: string | null;
  occurredAt: Date;
  note: string | null;
  lines: LedgerLineInput[];
}

const CENT = 0.005;

/** Bitta manbaning defterdagi hozirgi holati (qayta qurishda solishtirish uchun). */
interface PostedSource {
  /** `hisob|joy` → debit − credit. */
  nets: Map<string, number>;
  transactions: number;
  occurredAt: Date;
  /** Naqdi birinchi tushgan kassa. */
  cashPlaceId: string | null;
}

/**
 * Kassa farqi yozuvining vaqti — o'sha biznes kunining OXIRI (Toshkent
 * 23:59:59.999). Kun boshidagi qoldiq `occurred_at < kun boshi` bilan
 * olinadi, shuning uchun yozuv yopilgan kunning o'z hisobiga tushmaydi,
 * ertangi kunning boshlang'ich qoldig'iga esa kiradi. Yopish keyinroq
 * (masalan ertasi kuni) bosilsa ham farq o'sha kunga tegishli.
 */
export function cashCloseOccurredAt(businessDate: string): Date {
  return businessDayEndUtc(new Date(`${businessDate}T12:00:00+05:00`));
}

/**
 * Buxgalteriya defteri (general ledger) xizmati.
 *
 * Yagona manba: har pul harakati shu yerga ikki tomonlama yoziladi. Jonli
 * ulash (payment tasdiqlanganda va h.k.) va `rebuild` (mavjud jadvallardan
 * qayta qurish) AYNAN bir xil `deriveFrom*` funksiyalaridan foydalanadi —
 * shuning uchun jonli defter va qayta qurilgan defter hech qachon ajralmaydi.
 */
@Injectable()
export class LedgerService {
  constructor(
    @InjectRepository(LedgerEntry)
    private readonly ledgerRepo: Repository<LedgerEntry>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Expense)
    private readonly expenseRepo: Repository<Expense>,
    @InjectRepository(EmployeePayment)
    private readonly employeePaymentRepo: Repository<EmployeePayment>,
    @InjectRepository(PayrollAdjustment)
    private readonly adjustmentRepo: Repository<PayrollAdjustment>,
    private readonly tenantService: TenantService,
    private readonly dataSource: DataSource,
    // Ixtiyoriy: integratsiya testlari daftarni kassalarsiz quradi — u holda
    // naqd qatorlari joysiz (eski xatti-harakat) yoziladi.
    @Optional() private readonly places?: MoneyPlaceResolver,
  ) {}

  // ---------------------------------------------------------------------------
  // Derive: manba satr → defter yozuvi (sof funksiyalar, jonli + rebuild uchun)
  // ---------------------------------------------------------------------------

  /**
   * Pul chiqqan joy qatori: kassa → naqd (o'sha kassa), karta → karta,
   * bank → bank. Manba tanlanmagan (eski yozuv) — naqd, kassasi aktyordan.
   */
  static sourceLine(
    placeId: string | null | undefined,
    kind: MoneyPlaceKind | null | undefined,
  ): Pick<LedgerLineInput, 'account' | 'placeId'> {
    if (!placeId || !kind) return { account: LedgerAccount.CASH };
    if (kind === MoneyPlaceKind.BANK) return { account: LedgerAccount.BANK, placeId: null };
    // Click merchant hisobi korxonada bitta — joy yozilmaydi.
    if (kind === MoneyPlaceKind.CLICK) return { account: LedgerAccount.CLICK, placeId: null };
    if (kind === MoneyPlaceKind.RAHMAT) return { account: LedgerAccount.RAHMAT, placeId: null };
    if (kind === MoneyPlaceKind.CARD) return { account: LedgerAccount.CARD, placeId };
    return { account: LedgerAccount.CASH, placeId };
  }

  /**
   * Pul chiqadigan joyni tekshiradi: shu korxonaniki, arxivda emas va odam
   * uni BOSHQARADI (o'z kassasi, umumiy kassa, rahbarga — rahbar kassasi,
   * karta, bank). Aks holda kassir rahbarning kartasidan oylik «bergan»
   * bo'lib yozib qo'yardi. Turini qaytaradi (manba qatori uchun).
   */
  async assertUsableSource(
    manager: EntityManager,
    companyId: string,
    placeId: string,
    user: { userId: string; role: string },
  ): Promise<MoneyPlaceKind> {
    const place = await manager.findOne(MoneyPlace, { where: { id: placeId, companyId } });
    if (!place || place.archivedAt) {
      throw new BadRequestException('Pul joyi topilmadi');
    }
    if (!canManagePlace(place, user)) {
      throw new BadRequestException(
        'Bu kassa yoki kartadan pul bera olmaysiz — faqat o‘zingiz boshqaradiganidan',
      );
    }
    // Click merchant hisobidan oylik/chiqim berilmaydi — pul avval bankka tushadi.
    if (isMerchantPlace(place.kind)) {
      throw new BadRequestException(
        `${MERCHANT_PLACE_NAME[place.kind]} hisobidan to‘g‘ridan-to‘g‘ri pul berib bo‘lmaydi`,
      );
    }
    return place.kind;
  }

  /**
   * Kartaga o'tkazma — mijoz o'tkazgan karta shu korxonaniki, KARTA turida
   * va arxivda emas. Egasini boshqarish shart emas: haydovchi ham mijoz
   * qaysi kartaga o'tkazganini yozadi, u kartani boshqarmaydi.
   */
  async assertCardTarget(
    manager: EntityManager,
    companyId: string,
    placeId: string,
  ): Promise<void> {
    const card = await manager.findOne(MoneyPlace, { where: { id: placeId, companyId } });
    if (!card || card.kind !== MoneyPlaceKind.CARD || card.archivedAt) {
      throw new BadRequestException('Karta topilmadi');
    }
  }

  /** Pul joyining turi (manba qatorini tanlash uchun). */
  async placeKind(
    manager: EntityManager,
    placeId: string | null | undefined,
  ): Promise<MoneyPlaceKind | null> {
    if (!placeId) return null;
    const p = await manager.findOne(MoneyPlace, { where: { id: placeId }, select: { id: true, kind: true } });
    return p?.kind ?? null;
  }

  /** COMPLETED to'lov: pul hisobiga debit, daromadga credit. Aks holda null. */
  static deriveFromPayment(p: Payment): LedgerPosting | null {
    if (p.status !== PaymentStatus.COMPLETED) return null;
    const amount = Number(p.amount);
    if (!(amount > 0)) return null;
    const moneyAccount = PAYMENT_METHOD_LEDGER_ACCOUNT[p.paymentMethod];
    if (!moneyAccount) return null;
    // Qo'lda kiritilgan Click — mijoz KARTAGA o'tkazgan: pul o'sha kartaga.
    // Onlayn Click (`external_provider`) merchant hisobida qoladi.
    const toCard =
      p.paymentMethod === PaymentMethod.CLICK && !p.externalProvider && !!p.placeId;
    return {
      entryType: LedgerEntryType.PAYMENT,
      refType: LedgerRefType.PAYMENT,
      refId: p.id,
      occurredAt: p.confirmedAt ?? p.createdAt,
      note: null,
      lines: [
        toCard
          ? { account: LedgerAccount.CARD, placeId: p.placeId, debit: amount }
          : moneyAccount === LedgerAccount.CASH && p.cashPlaceId
            ? // Kassa to'lovning O'ZIDA saqlangan — rolga qaramaydi.
              { account: moneyAccount, placeId: p.cashPlaceId, debit: amount }
            : { account: moneyAccount, debit: amount },
        { account: LedgerAccount.REVENUE, credit: amount },
      ],
    };
  }

  /**
   * APPROVED chiqim:
   * - SALARY → ish haqi accrual (Dr SALARY_EXPENSE, Cr EMPLOYEE_PAYABLE).
   * - operatsion, xodim cho'ntagi → Dr OPERATING_EXPENSE, Cr EMPLOYEE_PAYABLE.
   * - operatsion, kassa → Dr OPERATING_EXPENSE, Cr CASH.
   * Aks holda (pending/rejected) null.
   */
  static deriveFromExpense(
    e: Expense,
    sourceKind?: MoneyPlaceKind | null,
  ): LedgerPosting | null {
    // Yopilgan kundagi chiqim keyin «Xato yozuv» deb bekor qilindi: pul
    // kassadan CHIQQAN edi (sanoq shuni ko'rgan), faqat xarajat emas ekan —
    // naqd qatori qoladi, xarajat o'rniga kassa farqi (ortiqchani izohlaydi).
    if (e.status === ExpenseStatus.REJECTED && e.voidedCloseId) {
      const amount = Number(e.amount);
      if (!(amount > 0)) return null;
      return {
        entryType: LedgerEntryType.EXPENSE,
        refType: LedgerRefType.EXPENSE,
        refId: e.id,
        occurredAt: e.spentAt,
        note: e.rejectReason ?? e.note ?? null,
        lines: [
          { account: LedgerAccount.CASH_OVER_SHORT, debit: amount },
          { ...LedgerService.sourceLine(e.sourcePlaceId, sourceKind), credit: amount },
        ],
      };
    }
    if (e.status !== ExpenseStatus.APPROVED) return null;
    const amount = Number(e.amount);
    if (!(amount > 0)) return null;

    if (e.category === ExpenseCategory.SALARY) {
      return {
        entryType: LedgerEntryType.SALARY_ACCRUAL,
        refType: LedgerRefType.EXPENSE,
        refId: e.id,
        occurredAt: e.spentAt,
        note: e.note ?? null,
        lines: [
          { account: LedgerAccount.SALARY_EXPENSE, debit: amount },
          { account: LedgerAccount.EMPLOYEE_PAYABLE, credit: amount },
        ],
      };
    }

    const paidByEmployee = e.paidBy === ExpensePaidBy.EMPLOYEE;
    return {
      entryType: LedgerEntryType.EXPENSE,
      refType: LedgerRefType.EXPENSE,
      refId: e.id,
      occurredAt: e.spentAt,
      note: e.note ?? null,
      lines: [
        { account: LedgerAccount.OPERATING_EXPENSE, debit: amount },
        paidByEmployee
          ? { account: LedgerAccount.EMPLOYEE_PAYABLE, credit: amount }
          : e.cashCloseId
            ? // Yopilgan kunni tuzatish: kamomadni izohlaydi, naqdga tegmaydi.
              { account: LedgerAccount.CASH_OVER_SHORT, credit: amount }
            : { ...LedgerService.sourceLine(e.sourcePlaceId, sourceKind), credit: amount },
      ],
    };
  }

  /**
   * Xodimga pul berildi: majburiyatni kamaytiradi, TANLANGAN joydan chiqadi
   * (kassa, karta yoki bank). Ilgari har doim naqd edi — kartaga
   * o'tkazilgan oylik kassada yolg'on kamomad chiqarardi.
   */
  static deriveFromEmployeePayment(
    ep: EmployeePayment,
    sourceKind?: MoneyPlaceKind | null,
  ): LedgerPosting | null {
    const amount = Number(ep.amount);
    if (!(amount > 0)) return null;
    return {
      entryType: LedgerEntryType.EMPLOYEE_PAYMENT,
      refType: LedgerRefType.EMPLOYEE_PAYMENT,
      refId: ep.id,
      occurredAt: ep.paidAt,
      note: ep.note ?? null,
      lines: [
        { account: LedgerAccount.EMPLOYEE_PAYABLE, debit: amount },
        // Yopilgan kunni tuzatish: pul sanoqda allaqachon yo'q edi (kamomad
        // yozilgan) — naqdga emas, kassa FARQIGA: kamomadni izohlaydi.
        ep.cashCloseId
          ? { account: LedgerAccount.CASH_OVER_SHORT, credit: amount }
          : { ...LedgerService.sourceLine(ep.sourcePlaceId, sourceKind), credit: amount },
      ],
    };
  }

  /**
   * Faqat JARIMA (penalty) tuzatishi: majburiyatni va ish haqi xarajatini
   * kamaytiradi. BONUS o'zining SALARY chiqimi (accrual) va — naqd berilsa —
   * EmployeePayment orqali allaqachon aks etadi, shuning uchun bu yerda null.
   */
  static deriveFromAdjustment(a: PayrollAdjustment): LedgerPosting | null {
    if (a.type !== PayrollAdjustmentType.PENALTY) return null;
    // Bekor qilingan jarima daftarda yo'q (bekor qilishda teskari yozildi).
    if (a.cancelledAt) return null;
    const amount = Number(a.amount);
    if (!(amount > 0)) return null;
    return {
      entryType: LedgerEntryType.ADJUSTMENT,
      refType: LedgerRefType.PAYROLL_ADJUSTMENT,
      refId: a.id,
      occurredAt: a.recordedAt,
      note: a.note ?? null,
      lines: [
        { account: LedgerAccount.EMPLOYEE_PAYABLE, debit: amount },
        { account: LedgerAccount.SALARY_EXPENSE, credit: amount },
      ],
    };
  }

  /**
   * Yopilgan kun farqi: sanalgan naqd ≠ tizim hisobi.
   * - kamomad (farq < 0) → Dr CASH_OVER_SHORT, Cr CASH;
   * - ortiqcha (farq > 0) → Dr CASH, Cr CASH_OVER_SHORT.
   * Shundan keyin daftardagi naqd sanalgan pulga teng bo'ladi va ertangi
   * kun boshidagi qoldiq haqiqatdan boshlanadi. Ilgari farq faqat yozuvda
   * qolar edi va o'sha kamomad har kuni qaytadan chiqaverardi.
   * Ochiq (yopilmagan) yoki farqsiz kun — null.
   */
  static deriveFromCashClose(r: CashCloseRecord): LedgerPosting | null {
    if (!r.closedAt || r.difference == null) return null;
    const diff = Number(r.difference);
    if (!(Math.abs(diff) >= 0.01)) return null;
    const amount = Math.abs(diff);
    const shortage = diff < 0;
    return {
      entryType: LedgerEntryType.CASH_DIFFERENCE,
      refType: LedgerRefType.CASH_CLOSE,
      refId: r.id,
      occurredAt: cashCloseOccurredAt(r.businessDate),
      note: r.note ?? null,
      // Farq AYNAN yopilgan kassaga. Eski (korxona bo'yicha) yozuvda kassa
      // yo'q — u holda yopgan odamning kassasi (`post()` aktyordan oladi).
      lines: shortage
        ? [
            { account: LedgerAccount.CASH_OVER_SHORT, debit: amount },
            { account: LedgerAccount.CASH, credit: amount, placeId: r.placeId ?? undefined },
          ]
        : [
            { account: LedgerAccount.CASH, debit: amount, placeId: r.placeId ?? undefined },
            { account: LedgerAccount.CASH_OVER_SHORT, credit: amount },
          ],
    };
  }

  /**
   * Smena topshirishdagi sanoq farqi (kassa-model.md, 6-qoida) — kassa farqi
   * bilan AYNAN bir xil yozuv, faqat kun o'rtasida va QABUL QILINGAN payt
   * bilan: shundan keyin daftardagi naqd sanalgan pulga teng. Qabul
   * qilinmagan yoki farqsiz sanoq — null.
   */
  static deriveFromCashShift(r: CashShiftCount): LedgerPosting | null {
    if (r.status !== CashShiftStatus.ACCEPTED || !r.resolvedAt) return null;
    const diff = Number(r.difference);
    if (!(Math.abs(diff) >= 0.01)) return null;
    const amount = Math.abs(diff);
    return {
      entryType: LedgerEntryType.CASH_DIFFERENCE,
      refType: LedgerRefType.CASH_SHIFT,
      refId: r.id,
      occurredAt: r.resolvedAt,
      note: r.note ?? null,
      lines:
        diff < 0
          ? [
              { account: LedgerAccount.CASH_OVER_SHORT, debit: amount },
              { account: LedgerAccount.CASH, credit: amount, placeId: r.placeId },
            ]
          : [
              { account: LedgerAccount.CASH, debit: amount, placeId: r.placeId },
              { account: LedgerAccount.CASH_OVER_SHORT, credit: amount },
            ],
    };
  }

  // ---------------------------------------------------------------------------
  // Post: yozuvni saqlash (chaqiruvchining tranzaksiya manageri ichida)
  // ---------------------------------------------------------------------------

  /**
   * Balansli yozuvni saqlaydi. `manager` — chaqiruvchining tranzaksiyasi
   * (pul o'zgarishi bilan atomar). `companyId` berilmasa tenant kontekstidan.
   */
  async post(
    manager: EntityManager,
    posting: LedgerPosting,
    opts?: {
      companyId?: string;
      createdById?: string | null;
      /** Qayta qurishda: shu manbaning OLDINGI kassasi (rolga qaramasin). */
      cashPlaceHint?: string | null;
      /**
       * Yopilgan kassa kuniga sanoqdan OLDINGI vaqt bilan yozishga ruxsat.
       * Faqat ikki tomonni ham buzmaydigan yozuvlar uchun: qayta qurish,
       * yopishda allaqachon ayirilgan tasdiqlanmagan chiqimni tasdiqlash,
       * to'lovni qaytarish (teskari yozuv bugunga tushadi).
       */
      allowClosedDay?: boolean;
    },
  ): Promise<void> {
    const companyId = opts?.companyId ?? this.tenantService.requireCompanyId();
    this.assertBalanced(posting);

    const placeFor = await this.placeResolverFor(manager, companyId, posting, opts);
    if (
      !opts?.allowClosedDay &&
      posting.refType !== LedgerRefType.CASH_CLOSE &&
      posting.refType !== LedgerRefType.MONEY_PLACE &&
      // Jonli yozuv (hozirgi vaqt) hech qachon sanoqdan oldin emas.
      posting.occurredAt.getTime() < Date.now() - 60_000
    ) {
      const placeIds = new Set(
        posting.lines
          .filter((l) => l.account === LedgerAccount.CASH)
          .map((l) => placeFor(l))
          .filter((x): x is string => !!x),
      );
      for (const placeId of placeIds) {
        await this.assertCashDayOpen(manager, companyId, placeId, posting.occurredAt);
      }
    }
    // Naqd to'lovning kassasi birinchi yozuvda to'lovning O'ZIGA muhrlanadi:
    // daftar qayta qurilganda ham pul shu kassada qoladi. Xom so'rov —
    // ustun `update: false` (yuqoridagi izoh `payment.entity.ts` da).
    if (posting.refType === LedgerRefType.PAYMENT && posting.refId) {
      const open = posting.lines.find(
        (l) => l.account === LedgerAccount.CASH && l.placeId === undefined,
      );
      const place = open ? placeFor(open) : null;
      if (place) {
        await manager.query(
          `UPDATE payments SET cash_place_id = $1
            WHERE id = $2 AND company_id = $3 AND cash_place_id IS NULL`,
          [place, posting.refId, companyId],
        );
      }
    }
    const transactionId = randomUUID();
    const rows = posting.lines.map((l) =>
      manager.create(LedgerEntry, {
        companyId,
        transactionId,
        account: l.account,
        // Naqd — kassa (aniqlanadi); karta — qaysi karta (har doim aniq beriladi).
        placeId:
          l.account === LedgerAccount.CASH
            ? placeFor(l)
            : l.account === LedgerAccount.CARD
              ? (l.placeId ?? null)
              : null,
        debit: (l.debit ?? 0).toFixed(2),
        credit: (l.credit ?? 0).toFixed(2),
        entryType: posting.entryType,
        refType: posting.refType,
        refId: posting.refId,
        occurredAt: posting.occurredAt,
        note: posting.note,
        createdById: opts?.createdById ?? null,
      }),
    );
    await manager.save(rows);
  }

  /**
   * Kassa kuni yopilgan bo'lsa, SANOQDAN OLDINGI vaqtga naqd yozuv tushmasin.
   *
   * Sanoq jismoniy pulni o'lchaydi: undan oldin bo'lgan harakat sanalgan
   * pulda allaqachon aks etgan va farq (kamomad/ortiqcha) yozilgan. Shu
   * harakat keyin orqa sana bilan kiritilsa u IKKI MARTA hisoblanadi —
   * yopilgan kunda kamomad, ertasi kuni esa yolg'on «ortiqcha» chiqardi.
   * Ilgari davr qulfi faqat eski, korxona bo'yicha yopishga qarar edi
   * (`PeriodLockService`), kassa bo'yicha yopish esa hech narsani to'smasdi.
   *
   * Sanoqdan KEYINGI harakat (o'sha kun kechqurun ham) to'silmaydi — u
   * sanoqda yo'q va ertangi kun boshidagi qoldiqqa to'g'ri tushadi.
   */
  async assertCashDayOpen(
    manager: EntityManager,
    companyId: string,
    placeId: string,
    at: Date,
  ): Promise<void> {
    const record = await this.closedRecordAt(manager, companyId, placeId, at);
    if (record?.closedAt) {
      const day = String(record.businessDate).slice(0, 10).split('-').reverse().join('.');
      throw new BadRequestException(
        `${day} kuni bu kassa yopilgan (pul ${businessTime(record.closedAt)} da sanalgan) — ` +
          'unga oddiy tahrir bilan tegib bo‘lmaydi. «Kunlik yopish» sahifasida shu kunni ' +
          'oching va «Yopilgan kunni tuzatish» dan foydalaning.',
      );
    }
  }

  /**
   * `at` vaqtidagi pulni O'Z ICHIGA OLGAN birinchi sanoq (yopilgan kun).
   *
   * Faqat `at` kunining o'zi emas: 21-kun sanoqdan keyin yoki umuman
   * yopilmagan kunga yozilgan chiqim 22-kun yopilgan bo'lsa ham o'tib ketar va
   * 22-kunda SANALGAN pulni jimgina kamaytirardi (2026-12-23: kassir 654 000
   * sanab yopgan, ertasi kun 646 000 dan boshlandi).
   */
  async closedRecordAt(
    manager: EntityManager,
    companyId: string,
    placeId: string,
    at: Date,
  ): Promise<CashCloseRecord | null> {
    const main = this.places
      ? await this.places.singleton(manager, companyId, MoneyPlaceKind.CASH_DRAWER)
      : null;
    return manager
      .createQueryBuilder(CashCloseRecord, 'r')
      .select(['r.id', 'r.closedAt', 'r.businessDate', 'r.placeId'])
      .where('r.company_id = :companyId', { companyId })
      .andWhere('r.business_date >= :day', { day: businessDayKeyOf(at) })
      .andWhere('r.closed_at IS NOT NULL')
      .andWhere('r.closed_at >= :at', { at })
      .andWhere(
        placeId === main
          ? '(r.place_id = :placeId OR r.place_id IS NULL)'
          : 'r.place_id = :placeId',
        { placeId },
      )
      .orderBy('r.businessDate', 'ASC')
      .getOne();
  }

  /**
   * Kassaning BIRINCHI sanog'i va eng oxirgi yopilgan payt. Boshlang'ich pul
   * hamma harakatdan oldin bo'lgan, demak uni birinchi sanoq ko'rgan — kun
   * harakatsiz yopilgan bo'lsa ham (`closedRecordAt` vaqtga qarab o'tkazardi).
   */
  async closeSpan(
    manager: EntityManager,
    companyId: string,
    placeId: string,
  ): Promise<{ first: CashCloseRecord; lastClosedAt: Date } | null> {
    const first = await this.closedRecordAt(manager, companyId, placeId, new Date(0));
    if (!first) return null;
    const main = this.places
      ? await this.places.singleton(manager, companyId, MoneyPlaceKind.CASH_DRAWER)
      : null;
    const last = await manager.findOne(CashCloseRecord, {
      where: [
        { companyId, closedAt: Not(IsNull()), placeId },
        ...(placeId === main ? [{ companyId, closedAt: Not(IsNull()), placeId: IsNull() }] : []),
      ],
      select: { id: true, closedAt: true },
      order: { closedAt: 'DESC' },
    });
    return { first, lastClosedAt: last!.closedAt! };
  }

  /**
   * Yopilgan kunni izohlaydigan yozuvning vaqti: sanoqdan OLDIN, o'sha biznes
   * kun ichida (kun ertasi yopilgan bo'lsa ham).
   */
  static closeExplainedAt(record: Pick<CashCloseRecord, 'businessDate' | 'closedAt'>): Date {
    const day =
      typeof record.businessDate === 'string'
        ? record.businessDate
        : new Date(record.businessDate).toISOString().slice(0, 10);
    const dayEnd = cashCloseOccurredAt(day).getTime() - 1000;
    return new Date(Math.min(new Date(record.closedAt!).getTime() - 1000, dayEnd));
  }

  /**
   * «Yopilgan kunni tuzatish» yozuvi qayerga va qachon tushadi (4-qoida).
   * Yopish yopilgan bo'lsin va odam o'sha kassani boshqarsin. Vaqt — sanoqdan
   * OLDIN, o'sha biznes kun ichida: yozuv shu kunning farqini izohlaydi.
   */
  async closeCorrectionTarget(
    manager: EntityManager,
    companyId: string,
    closeId: string,
    user: { userId: string; role: string },
  ): Promise<{ placeId: string; at: Date }> {
    const record = await manager.findOne(CashCloseRecord, { where: { id: closeId, companyId } });
    if (!record?.closedAt) {
      throw new BadRequestException('Bu kun yopilmagan — oddiy yozuv bilan kiriting');
    }
    const placeId =
      record.placeId ??
      (this.places ? await this.places.singleton(manager, companyId, MoneyPlaceKind.CASH_DRAWER) : null);
    const place = placeId
      ? await manager.findOne(MoneyPlace, { where: { id: placeId, companyId } })
      : null;
    if (!place || !canManagePlace(place, user)) {
      throw new BadRequestException('Bu kassaning kunini tuzatish huquqingiz yo‘q');
    }
    return { placeId: place.id, at: LedgerService.closeExplainedAt(record) };
  }

  /**
   * Manba yozuvini daftarda QAYTA quradi (teskari + derive) — tuzatish
   * bog'lanishi o'zgarganda (kun qayta ochildi). Kun ochiq bo'lgani uchun
   * naqd qatorlari o'z kuniga tushadi.
   */
  async resyncExpense(manager: EntityManager, e: Expense, createdById: string | null) {
    await this.reverseByRef(manager, LedgerRefType.EXPENSE, e.id, {
      companyId: e.companyId,
      createdById,
      occurredAt: e.spentAt,
      note: 'Yopilgan kun qayta ochildi — tuzatish oddiy yozuvga qaytdi',
    });
    await this.postSource(
      manager,
      LedgerService.deriveFromExpense(e, await this.placeKind(manager, e.sourcePlaceId)),
      { companyId: e.companyId, createdById },
    );
  }

  async resyncEmployeePayment(manager: EntityManager, ep: EmployeePayment, createdById: string | null) {
    await this.reverseByRef(manager, LedgerRefType.EMPLOYEE_PAYMENT, ep.id, {
      companyId: ep.companyId,
      createdById,
      occurredAt: ep.paidAt,
      note: 'Yopilgan kun qayta ochildi — tuzatish oddiy yozuvga qaytdi',
    });
    await this.postSource(
      manager,
      LedgerService.deriveFromEmployeePayment(ep, await this.placeKind(manager, ep.sourcePlaceId)),
      { companyId: ep.companyId, createdById },
    );
  }

  /** Odam pul BERADIGAN odatiy joy (manbasi tanlanmagan chiqim uchun). */
  async actorCashPlace(
    manager: EntityManager,
    companyId: string,
    userId: string | null | undefined,
  ): Promise<string | null> {
    return this.places ? this.places.defaultSpendPlace(manager, companyId, userId) : null;
  }

  /**
   * Naqd qatorining kassasi. Tartib: qatorda aniq berilgan → shu manbaning
   * oldingi naqd qatori (summa tahrirlansa yoki qaytarilsa pul O'SHA kassaga
   * qaytadi, tahrir qilgan odamnikiga emas) → aktyorning kassasi.
   */
  private async placeResolverFor(
    manager: EntityManager,
    companyId: string,
    posting: LedgerPosting,
    opts?: { createdById?: string | null; cashPlaceHint?: string | null },
  ): Promise<(l: LedgerLineInput) => string | null> {
    const needs = posting.lines.some(
      (l) => l.account === LedgerAccount.CASH && l.placeId === undefined,
    );
    if (!needs || !this.places) return (l) => l.placeId ?? null;

    let fallback: string | null = null;
    if (posting.refId) {
      const prev = await manager.findOne(LedgerEntry, {
        where: {
          companyId,
          refType: posting.refType,
          refId: posting.refId,
          account: LedgerAccount.CASH,
          placeId: Not(IsNull()),
        },
        select: { id: true, placeId: true },
        order: { createdAt: 'ASC' },
      });
      fallback = prev?.placeId ?? null;
    }
    if (!fallback) fallback = opts?.cashPlaceHint ?? null;
    if (!fallback) {
      fallback = await this.places.placeForActor(
        manager,
        companyId,
        opts?.createdById ?? null,
      );
    }
    return (l) => (l.placeId === undefined ? fallback : l.placeId);
  }

  /** Har qatorda debit yoki credit (bittasi), va Σdebit = Σcredit bo'lsin. */
  private assertBalanced(posting: LedgerPosting): void {
    if (!posting.lines.length) {
      throw new BadRequestException('Defter yozuvida qator yo‘q');
    }
    let debit = 0;
    let credit = 0;
    for (const l of posting.lines) {
      const d = l.debit ?? 0;
      const c = l.credit ?? 0;
      if (d < 0 || c < 0) {
        throw new BadRequestException('Defter summasi manfiy bo‘lmasligi kerak');
      }
      if (d > 0 && c > 0) {
        throw new BadRequestException(
          'Bitta qatorda ham debit ham credit bo‘lmaydi',
        );
      }
      debit += d;
      credit += c;
    }
    if (Math.abs(debit - credit) > CENT) {
      throw new BadRequestException(
        `Defter balanslanmagan: debit ${debit.toFixed(2)} ≠ credit ${credit.toFixed(2)}`,
      );
    }
  }

  /**
   * Manba satrni bevosita post qiladi (jonli ulash uchun qulaylik). Derive
   * null qaytarsa — no-op (masalan PENDING to'lov yoki BONUS tuzatish).
   */
  async postSource(
    manager: EntityManager,
    posting: LedgerPosting | null,
    opts?: { companyId?: string; createdById?: string | null; allowClosedDay?: boolean },
  ): Promise<void> {
    if (!posting) return;
    await this.post(manager, posting, opts);
  }

  /**
   * Manba satrga oldin yozilgan yozuvni teskari (reversal) qiladi —
   * o'chirilmaydi, aksincha debit/credit almashtirilgan yangi yozuv qo'shiladi.
   * Bekor qilish/refund uchun.
   */
  async reverseByRef(
    manager: EntityManager,
    refType: LedgerRefType,
    refId: string,
    opts: {
      companyId?: string;
      createdById?: string | null;
      occurredAt?: Date;
      note?: string | null;
      entryType?: LedgerEntryType;
      allowClosedDay?: boolean;
    } = {},
  ): Promise<void> {
    const companyId = opts.companyId ?? this.tenantService.requireCompanyId();
    const existing = await manager.find(LedgerEntry, {
      where: { companyId, refType, refId },
    });
    // Faqat hali teskari qilinmagan (net qoldiq bor) yozuvlarni qaytaramiz.
    const netDebit = existing.reduce((s, e) => s + Number(e.debit), 0);
    const netCredit = existing.reduce((s, e) => s + Number(e.credit), 0);
    if (Math.abs(netDebit) < CENT && Math.abs(netCredit) < CENT) return;

    // Hisob + KASSA bo'yicha: teskari yozuv pulni aynan chiqqan kassaga
    // qaytarsin (kim bekor qilgani muhim emas).
    const byKey = new Map<
      string,
      { account: LedgerAccount; placeId: string | null; net: number }
    >();
    for (const e of existing) {
      // Teskarisi: debit → credit, credit → debit
      const delta = Number(e.credit) - Number(e.debit);
      const key = `${e.account}|${e.placeId ?? ''}`;
      const cur = byKey.get(key) ?? {
        account: e.account,
        placeId: e.placeId ?? null,
        net: 0,
      };
      cur.net += delta;
      byKey.set(key, cur);
    }
    const lines: LedgerLineInput[] = [];
    for (const { account, placeId, net } of byKey.values()) {
      if (Math.abs(net) < CENT) continue;
      if (net > 0) lines.push({ account, placeId, debit: net });
      else lines.push({ account, placeId, credit: -net });
    }
    if (!lines.length) return;

    await this.post(
      manager,
      {
        entryType: opts.entryType ?? LedgerEntryType.MANUAL,
        refType,
        refId,
        occurredAt: opts.occurredAt ?? new Date(),
        note: opts.note ?? 'Teskari (reversal)',
        lines,
      },
      { companyId, createdById: opts.createdById ?? null, allowClosedDay: opts.allowClosedDay },
    );
  }

  // ---------------------------------------------------------------------------
  // O'qish: balanslar va rekonsilyatsiya
  // ---------------------------------------------------------------------------

  /** Har hisob bo'yicha balans (normal tomonga qarab ishorali). */
  async getBalances(opts?: { upTo?: Date }): Promise<
    { account: LedgerAccount; debit: string; credit: string; balance: string }[]
  > {
    const companyId = this.tenantService.requireCompanyId();
    const qb = this.ledgerRepo
      .createQueryBuilder('l')
      .select('l.account', 'account')
      .addSelect('COALESCE(SUM(CAST(l.debit AS DECIMAL)), 0)', 'debit')
      .addSelect('COALESCE(SUM(CAST(l.credit AS DECIMAL)), 0)', 'credit')
      .where('l.company_id = :companyId', { companyId })
      .groupBy('l.account');
    if (opts?.upTo) {
      qb.andWhere('l.occurred_at <= :upTo', { upTo: opts.upTo });
    }
    const rows = await qb.getRawMany<{
      account: LedgerAccount;
      debit: string;
      credit: string;
    }>();

    return rows.map((r) => {
      const debit = Number(r.debit);
      const credit = Number(r.credit);
      const normalSide = LEDGER_ACCOUNT_NORMAL_SIDE[r.account];
      const balance =
        normalSide === LedgerNormalSide.DEBIT ? debit - credit : credit - debit;
      return {
        account: r.account,
        debit: debit.toFixed(2),
        credit: credit.toFixed(2),
        balance: balance.toFixed(2),
      };
    });
  }

  /**
   * Bitta hisobning ma'lum vaqtgacha balansi (normal tomonga qarab ishorali).
   * `inclusive=false` (default) — `at` dan OLDIN (occurred_at < at): kun boshidagi
   * qoldiq uchun. `inclusive=true` — `at` gacha (occurred_at <= at).
   */
  async accountBalanceAsOf(
    account: LedgerAccount,
    at: Date,
    opts?: { inclusive?: boolean; companyId?: string },
  ): Promise<number> {
    const companyId = opts?.companyId ?? this.tenantService.requireCompanyId();
    const op = opts?.inclusive ? '<=' : '<';
    const row = await this.ledgerRepo
      .createQueryBuilder('l')
      .select('COALESCE(SUM(CAST(l.debit AS DECIMAL)), 0)', 'debit')
      .addSelect('COALESCE(SUM(CAST(l.credit AS DECIMAL)), 0)', 'credit')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account = :account', { account })
      .andWhere(`l.occurred_at ${op} :at`, { at })
      .getRawOne<{ debit: string; credit: string }>();
    const debit = Number(row?.debit ?? 0);
    const credit = Number(row?.credit ?? 0);
    return LEDGER_ACCOUNT_NORMAL_SIDE[account] === LedgerNormalSide.DEBIT
      ? debit - credit
      : credit - debit;
  }

  /**
   * Kassadagi naqd hozir — butun daftar bo'yicha (vaqt chegarasisiz).
   * Bugun yopilgan kun farqi kun OXIRI vaqti bilan yozilgani uchun «hozirgacha»
   * chegarasi uni tashlab yuborardi, holbuki sanalgan pul aynan shu.
   */
  async cashOnHand(): Promise<number> {
    const row = (await this.getBalances()).find(
      (b) => b.account === LedgerAccount.CASH,
    );
    return Number(row?.balance ?? 0);
  }

  /**
   * Inkassatsiya — kassadan naqdni bank/seyfga o'tkazadi (Dr BANK, Cr CASH).
   * Kassa qoldig'ini kamaytiradi; daromad/xarajatga ta'sir qilmaydi.
   */
  async recordEncashment(input: {
    amount: number;
    occurredAt?: Date;
    note?: string | null;
    createdById?: string | null;
  }): Promise<void> {
    const amount = Number(input.amount);
    if (!(amount > 0)) {
      throw new BadRequestException(
        "Chiqariladigan summa musbat bo'lishi kerak",
      );
    }
    const companyId = this.tenantService.requireCompanyId();
    await this.dataSource.transaction(async (manager) => {
      // Pul AYNAN shu odamning kassasidan chiqadi — tekshiruv ham o'sha
      // kassa bo'yicha (butun korxona naqdi bo'yicha emas: boshqa kassirning
      // puli bu kassada yo'q). Poygaga qarshi tranzaksiya ichida.
      const placeId = this.places
        ? await this.places.placeForActor(manager, companyId, input.createdById)
        : undefined;
      const cash = placeId
        ? await this.cashBalanceOfPlace(manager, companyId, placeId)
        : await this.companyCashBalance(manager, companyId);
      if (amount > cash + 0.01) {
        throw new BadRequestException(
          `Kassada bunchalik naqd yo'q. Hozir mavjud: ${cash.toFixed(2)} so'm`,
        );
      }
      await this.post(
        manager,
        {
          entryType: LedgerEntryType.ENCASHMENT,
          refType: LedgerRefType.MANUAL,
          refId: null,
          occurredAt: input.occurredAt ?? new Date(),
          note: input.note ?? 'Kassadan pul chiqarish',
          lines: [
            { account: LedgerAccount.BANK, debit: amount },
            { account: LedgerAccount.CASH, credit: amount, placeId },
          ],
        },
        { companyId, createdById: input.createdById ?? null },
      );
    });
  }

  /**
   * Boshlang'ich qoldiq: joyga debit (kassa → naqd, karta → karta, bank →
   * bank, Click → click), kapital hisobiga credit. Daromad EMAS. Nol yoki
   * kiritilmagan bo'lsa — null.
   */
  static deriveFromOpening(p: MoneyPlace): LedgerPosting | null {
    if (!p.openingAt) return null;
    const amount = Number(p.openingBalance);
    // Sanoqdan keyin kiritilgan qism: pul sanalgan pulda ALLAQACHON bor
    // (ortiqcha deb yozilgan) — naqdga emas, o'sha ortiqchani izohlaydi.
    const counted = Number(p.openingCloseAmount ?? 0);
    const line = (
      base: Pick<LedgerLineInput, 'account' | 'placeId'>,
      net: number,
    ): LedgerLineInput =>
      net > 0 ? { ...base, debit: net } : { ...base, credit: -net };
    const lines = [
      line(LedgerService.sourceLine(p.id, p.kind), amount - counted),
      line({ account: LedgerAccount.CASH_OVER_SHORT }, counted),
      line({ account: LedgerAccount.OPENING_EQUITY }, -amount),
    ].filter((l) => (l.debit ?? 0) >= CENT || (l.credit ?? 0) >= CENT);
    if (!lines.length) return null;
    return {
      entryType: LedgerEntryType.OPENING,
      refType: LedgerRefType.MONEY_PLACE,
      refId: p.id,
      occurredAt: p.openingAt,
      note: 'Boshlang‘ich qoldiq',
      lines,
    };
  }

  /**
   * Rahbar pul oldi / kiritdi. Olish: kapitalga debit, pul joyidan credit;
   * kiritish — teskarisi. Daromad va xarajat hisoblariga TEGMAYDI.
   * Bekor qilingan yozuv — null.
   */
  static deriveFromOwnerMovement(
    m: OwnerMovement,
    placeKind: MoneyPlaceKind,
  ): LedgerPosting | null {
    if (m.cancelledAt) return null;
    const amount = Number(m.amount);
    if (!(amount > 0)) return null;
    const place = LedgerService.sourceLine(m.placeId, placeKind);
    const draw = m.kind === OwnerMovementKind.DRAW;
    return {
      entryType: draw ? LedgerEntryType.OWNER_DRAW : LedgerEntryType.OWNER_CONTRIBUTION,
      refType: LedgerRefType.OWNER_MOVEMENT,
      refId: m.id,
      occurredAt: m.occurredAt,
      note: m.note ?? null,
      lines: draw
        ? [
            { account: LedgerAccount.OWNER_EQUITY, debit: amount },
            { ...place, credit: amount },
          ]
        : [
            { ...place, debit: amount },
            { account: LedgerAccount.OWNER_EQUITY, credit: amount },
          ],
    };
  }

  /** Korxonaning butun naqdi (barcha kassalar). */
  private async companyCashBalance(
    manager: EntityManager,
    companyId: string,
  ): Promise<number> {
    const row = await manager
      .createQueryBuilder(LedgerEntry, 'l')
      .select(
        'COALESCE(SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL)), 0)',
        'bal',
      )
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account = :cash', { cash: LedgerAccount.CASH })
      .getRawOne<{ bal: string }>();
    return Number(row?.bal ?? 0);
  }

  /**
   * Bitta kassadagi naqd. Joysiz eski qatorlar «Asosiy kassa»niki
   * hisoblanadi — kassalar kiritilgunga qadar naqd bitta umumiy kassa edi.
   */
  /** Kassadan pul chiqaradigan amallar navbat bilan: ikki parallel chiqim bitta qoldiqni ko'rmasin. */
  async lockCashPlace(manager: EntityManager, placeId: string): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `money_place_out:${placeId}`,
    ]);
  }

  /**
   * Kassada YO'Q pul berilmaydi (egasi, 2027-01-02): chiqim, maosh va naqd
   * mukofot. Tekshiruv yozuvdan KEYINGI qoldiqdan — tahrirda eski summa avval
   * qaytadi, shuning uchun «summa ≤ qoldiq» noto'g'ri javob berardi. Allaqachon
   * manfiy kassani yaxshilaydigan tuzatish o'tadi. Karta va bank tekshirilmaydi
   * (ularga tushgan pul tizimda to'liq emas), «Rahbar kassasi» ham: rahbar o'z
   * cho'ntagidan bersa to'sib qo'yardi.
   */
  async withCashCover<T>(
    manager: EntityManager,
    companyId: string,
    placeIds: (string | null | undefined)[],
    write: () => Promise<T>,
  ): Promise<T> {
    const ids = [...new Set(placeIds.filter((id): id is string => !!id))];
    const places = ids.length
      ? await manager.find(MoneyPlace, {
          where: {
            companyId,
            id: In(ids),
            kind: MoneyPlaceKind.CASH_DRAWER,
          },
          select: { id: true },
          // Bir xil tartib — ikki tahrir bir-birini kutib qolmasin.
          order: { id: 'ASC' },
        })
      : [];
    for (const p of places) await this.lockCashPlace(manager, p.id);
    const free = (id: string) => this.freeCashOfPlace(manager, companyId, id);
    const before: number[] = [];
    for (const p of places) before.push(await free(p.id));
    const result = await write();
    for (const [i, p] of places.entries()) {
      const after = await free(p.id);
      if (after < -0.01 && after < before[i] - 0.01) {
        throw new BadRequestException(
          `Kassada buncha naqd yo‘q: hozir ${formatSom(Math.max(0, before[i]))} bor. ` +
            'Pul boshqa joydan berilgan bo‘lsa, o‘sha joyni tanlang. Kassada pul bor, lekin tizimda ko‘rinmasa, avval kirimni yoki boshlang‘ich pulni yozing',
        );
      }
    }
    return result;
  }

  /** Bo'sh naqd: qoldiq − topshirilgan, lekin hali qabul qilinmagan pul. */
  async freeCashOfPlace(
    manager: EntityManager,
    companyId: string,
    placeId: string,
  ): Promise<number> {
    const balance = await this.cashBalanceOfPlace(manager, companyId, placeId);
    const row = await manager
      .createQueryBuilder(MoneyTransfer, 't')
      .select('COALESCE(SUM(CAST(t.amount AS DECIMAL)), 0)', 'total')
      .where('t.company_id = :companyId', { companyId })
      .andWhere('t.from_place_id = :placeId', { placeId })
      .andWhere('t.status = :st', { st: MoneyTransferStatus.PENDING })
      .getRawOne<{ total: string }>();
    return balance - Number(row?.total ?? 0);
  }

  async cashBalanceOfPlace(
    manager: EntityManager,
    companyId: string,
    placeId: string,
  ): Promise<number> {
    const balances = await this.cashBalancesByPlace(manager, companyId);
    return balances.get(placeId) ?? 0;
  }

  /** Har kassa bo'yicha naqd (joysiz eski qatorlar → «Asosiy kassa»). */
  async cashBalancesByPlace(
    manager: EntityManager,
    companyId: string,
  ): Promise<Map<string, number>> {
    const rows = await manager
      .createQueryBuilder(LedgerEntry, 'l')
      .select('l.place_id', 'placeId')
      .addSelect(
        'COALESCE(SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL)), 0)',
        'bal',
      )
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account = :cash', { cash: LedgerAccount.CASH })
      .groupBy('l.place_id')
      .getRawMany<{ placeId: string | null; bal: string }>();
    const out = new Map<string, number>();
    let legacy = 0;
    for (const r of rows) {
      if (r.placeId) out.set(r.placeId, Number(r.bal));
      else legacy += Number(r.bal);
    }
    if (Math.abs(legacy) >= CENT && this.places) {
      const main = await this.places.singleton(
        manager,
        companyId,
        MoneyPlaceKind.CASH_DRAWER,
      );
      out.set(main, (out.get(main) ?? 0) + legacy);
    }
    return out;
  }

  /**
   * Tasdiqlangan o'tkazma: oluvchi kassaga debit, beruvchidan credit.
   * Kassa ↔ kassa naqd ichida qoladi (jami o'zgarmaydi), bank tomoni esa
   * `bank` hisobiga tushadi. Tasdiqlanmagan o'tkazma — null (pul hali
   * beruvchida).
   */
  static deriveFromTransfer(
    t: MoneyTransfer,
    kinds: Map<string, MoneyPlaceKind>,
  ): LedgerPosting | null {
    if (t.status !== MoneyTransferStatus.CONFIRMED) return null;
    const amount = Number(t.amount);
    if (!(amount > 0)) return null;
    const side = (placeId: string) => LedgerService.sourceLine(placeId, kinds.get(placeId) ?? MoneyPlaceKind.CASH_DRAWER);
    return {
      entryType: LedgerEntryType.TRANSFER,
      refType: LedgerRefType.MONEY_TRANSFER,
      refId: t.id,
      occurredAt: t.resolvedAt ?? t.createdAt,
      note: t.note ?? null,
      lines: [
        { ...side(t.toPlaceId), debit: amount },
        { ...side(t.fromPlaceId), credit: amount },
      ],
    };
  }

  /**
   * Davr bo'yicha sof naqd-oqim (cash-flow) — pul hisoblari (cash/click/
   * bank) uchun: boshlang'ich qoldiq, kirim, chiqim, yakuniy qoldiq. Bu — TOZA
   * cash-basis ko'rinish (P&L aralash bazisidan farqli): faqat haqiqiy pul
   * harakati. `closing = opening + inflow − outflow`.
   */
  async getCashFlow(
    from: Date,
    to: Date,
  ): Promise<{
    accounts: {
      account: LedgerAccount;
      opening: string;
      inflow: string;
      outflow: string;
      closing: string;
    }[];
    totals: {
      opening: string;
      inflow: string;
      outflow: string;
      closing: string;
    };
  }> {
    const companyId = this.tenantService.requireCompanyId();
    const moneyAccounts = [
      LedgerAccount.CASH,
      LedgerAccount.CLICK,
      LedgerAccount.RAHMAT,
      LedgerAccount.BANK,
      LedgerAccount.CARD,
    ];

    // Boshlang'ich qoldiq: davr boshigacha (debit − credit; pul hisoblari debit-normal).
    const openingRows = await this.ledgerRepo
      .createQueryBuilder('l')
      .select('l.account', 'account')
      .addSelect(
        'COALESCE(SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL)), 0)',
        'opening',
      )
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account IN (:...accounts)', { accounts: moneyAccounts })
      .andWhere('l.occurred_at < :from', { from })
      .groupBy('l.account')
      .getRawMany<{ account: LedgerAccount; opening: string }>();

    // Davr ichidagi harakat — MANBA bo'yicha sof. Yalpi debit/credit
    // yig'indisi yolg'on gapirardi: tuzatish (teskari yozuv + yangisi) ham
    // kirim, ham chiqim bo'lib sanalar, kassadan kassaga o'tkazma esa naqdni
    // ikki tomonga shishirardi. Sof musbat — kirim, sof manfiy — chiqim.
    const flowRows = await this.ledgerRepo
      .createQueryBuilder('l')
      .select('l.account', 'account')
      .addSelect('l.ref_type', 'refType')
      .addSelect(
        'COALESCE(SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL)), 0)',
        'net',
      )
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account IN (:...accounts)', { accounts: moneyAccounts })
      .andWhere('l.occurred_at BETWEEN :from AND :to', { from, to })
      .groupBy('l.account')
      .addGroupBy('l.ref_type')
      .addGroupBy('COALESCE(l.ref_id, l.transaction_id)')
      .getRawMany<{ account: LedgerAccount; refType: LedgerRefType | null; net: string }>();

    const openingBy = new Map(
      openingRows.map((r) => [r.account, Number(r.opening)]),
    );
    const flowBy = new Map<LedgerAccount, { inflow: number; outflow: number }>();
    for (const r of flowRows) {
      const net = Number(r.net);
      // Boshlang'ich qoldiq — davr ichida kiritilgan bo'lsa ham KIRIM emas:
      // u «boshidagi qoldiq»ga qo'shiladi (kunlik yopish bilan bir xil qoida).
      if (r.refType === LedgerRefType.MONEY_PLACE) {
        openingBy.set(r.account, (openingBy.get(r.account) ?? 0) + net);
        continue;
      }
      const f = flowBy.get(r.account) ?? { inflow: 0, outflow: 0 };
      if (net > 0) f.inflow += net;
      else f.outflow -= net;
      flowBy.set(r.account, f);
    }

    let tOpening = 0;
    let tInflow = 0;
    let tOutflow = 0;
    const accounts = moneyAccounts.map((account) => {
      const opening = openingBy.get(account) ?? 0;
      const flow = flowBy.get(account) ?? { inflow: 0, outflow: 0 };
      const closing = opening + flow.inflow - flow.outflow;
      tOpening += opening;
      tInflow += flow.inflow;
      tOutflow += flow.outflow;
      return {
        account,
        opening: opening.toFixed(2),
        inflow: flow.inflow.toFixed(2),
        outflow: flow.outflow.toFixed(2),
        closing: closing.toFixed(2),
      };
    });

    return {
      accounts,
      totals: {
        opening: tOpening.toFixed(2),
        inflow: tInflow.toFixed(2),
        outflow: tOutflow.toFixed(2),
        closing: (tOpening + tInflow - tOutflow).toFixed(2),
      },
    };
  }

  /**
   * Defterni mavjud jadvallar bilan solishtiradi (drift borligini tekshirish).
   * Har juftlik uchun ledger va legacy summasi, farqi qaytadi.
   */
  async reconcile(): Promise<{
    ok: boolean;
    checks: {
      label: string;
      ledger: string;
      legacy: string;
      diff: string;
    }[];
  }> {
    const companyId = this.tenantService.requireCompanyId();
    const balances = await this.getBalances();
    const balByAccount = new Map(balances.map((b) => [b.account, b]));
    const ledgerVal = (a: LedgerAccount) =>
      Number(balByAccount.get(a)?.balance ?? 0);

    // Legacy: daromad = Σ COMPLETED to'lovlar.
    const revenueRow = await this.paymentRepo
      .createQueryBuilder('p')
      .select('COALESCE(SUM(CAST(p.amount AS DECIMAL)), 0)', 'total')
      .where('p.company_id = :companyId', { companyId })
      .andWhere('p.status = :st', { st: PaymentStatus.COMPLETED })
      .getRawOne<{ total: string }>();

    // Legacy: xodim majburiyati = Σ(SALARY approved) + Σ(employee approved xarajat)
    //   − Σ employee_payments.
    const salaryAccrualRow = await this.expenseRepo
      .createQueryBuilder('e')
      .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
      .where('e.company_id = :companyId', { companyId })
      .andWhere('e.status = :st', { st: ExpenseStatus.APPROVED })
      .andWhere('e.category = :salary', { salary: ExpenseCategory.SALARY })
      .getRawOne<{ total: string }>();
    const employeeExpenseRow = await this.expenseRepo
      .createQueryBuilder('e')
      .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
      .where('e.company_id = :companyId', { companyId })
      .andWhere('e.status = :st', { st: ExpenseStatus.APPROVED })
      .andWhere('e.category != :salary', { salary: ExpenseCategory.SALARY })
      .andWhere('e.paid_by = :emp', { emp: ExpensePaidBy.EMPLOYEE })
      .getRawOne<{ total: string }>();
    const penaltyRow = await this.adjustmentRepo
      .createQueryBuilder('a')
      .select('COALESCE(SUM(CAST(a.amount AS DECIMAL)), 0)', 'total')
      .where('a.company_id = :companyId', { companyId })
      .andWhere('a.type = :penalty', { penalty: PayrollAdjustmentType.PENALTY })
      // Bekor qilingan jarima daftarda yo'q (teskari yozilgan) — bu yerda
      // ham sanalmasin, aks holda solishtirish yolg'on «farq» ko'rsatardi.
      .andWhere('a.cancelled_at IS NULL')
      .getRawOne<{ total: string }>();
    const empPaidRow = await this.employeePaymentRepo
      .createQueryBuilder('ep')
      .select('COALESCE(SUM(CAST(ep.amount AS DECIMAL)), 0)', 'total')
      .where('ep.company_id = :companyId', { companyId })
      .getRawOne<{ total: string }>();

    // Kassa farqi = −Σ yopilgan kunlar farqi (kamomad manfiy, hisob esa
    // debit-normal — kamomad musbat).
    const diffRow = await this.dataSource
      .getRepository(CashCloseRecord)
      .createQueryBuilder('c')
      .select('COALESCE(SUM(CAST(c.difference AS DECIMAL)), 0)', 'total')
      .where('c.company_id = :companyId', { companyId })
      .andWhere('c.closed_at IS NOT NULL')
      .getRawOne<{ total: string }>();
    // «Yopilgan kunni tuzatish» ham kassa farqiga yoziladi: kechroq yozilgan
    // chiqim/oylik farqni KAMAYTIRADI (credit), bekor qilingan xato chiqim
    // OSHIRADI (debit). Ular hisobga olinmasa tekshiruv yolg'on farq ko'rsatardi.
    const corrRow = await this.dataSource.query(
      `SELECT
         COALESCE((SELECT SUM(CAST(amount AS DECIMAL)) FROM expenses
                    WHERE company_id = $1 AND cash_close_id IS NOT NULL AND status = 'approved'), 0)
       + COALESCE((SELECT SUM(CAST(amount AS DECIMAL)) FROM employee_payments
                    WHERE company_id = $1 AND cash_close_id IS NOT NULL), 0) AS "out",
         COALESCE((SELECT SUM(CAST(amount AS DECIMAL)) FROM expenses
                    WHERE company_id = $1 AND voided_close_id IS NOT NULL), 0)
       + COALESCE((SELECT SUM(opening_close_amount) FROM money_places
                    WHERE company_id = $1 AND opening_at IS NOT NULL), 0) AS "in"`,
      [companyId],
    );
    // Smena topshirishdagi farqlar ham shu hisobda.
    const shiftRow = await this.dataSource
      .getRepository(CashShiftCount)
      .createQueryBuilder('s')
      .select('COALESCE(SUM(CAST(s.difference AS DECIMAL)), 0)', 'total')
      .where('s.company_id = :companyId', { companyId })
      .andWhere('s.status = :st', { st: CashShiftStatus.ACCEPTED })
      .getRawOne<{ total: string }>();
    const corrOut = Number(corrRow?.[0]?.out ?? 0);
    const corrIn = Number(corrRow?.[0]?.in ?? 0);

    const openingRow = await this.dataSource
      .getRepository(MoneyPlace)
      .createQueryBuilder('p')
      .select('COALESCE(SUM(CAST(p.opening_balance AS DECIMAL)), 0)', 'total')
      .where('p.company_id = :companyId', { companyId })
      .andWhere('p.opening_at IS NOT NULL')
      .getRawOne<{ total: string }>();

    // Rahbar bilan hisob: kiritgan − olgan (bekor qilinmaganlari).
    const ownerRow = await this.dataSource
      .getRepository(OwnerMovement)
      .createQueryBuilder('m')
      .select(
        `COALESCE(SUM(CASE WHEN m.kind = :contribution THEN CAST(m.amount AS DECIMAL)
                           ELSE -CAST(m.amount AS DECIMAL) END), 0)`,
        'total',
      )
      .where('m.company_id = :companyId', { companyId })
      .andWhere('m.cancelled_at IS NULL')
      .setParameter('contribution', OwnerMovementKind.CONTRIBUTION)
      .getRawOne<{ total: string }>();

    const legacyRevenue = Number(revenueRow?.total ?? 0);
    const legacyPayable =
      Number(salaryAccrualRow?.total ?? 0) +
      Number(employeeExpenseRow?.total ?? 0) -
      Number(penaltyRow?.total ?? 0) -
      Number(empPaidRow?.total ?? 0);

    const mk = (label: string, ledger: number, legacy: number) => ({
      label,
      ledger: ledger.toFixed(2),
      legacy: legacy.toFixed(2),
      diff: (ledger - legacy).toFixed(2),
    });

    const checks = [
      mk('Daromad (REVENUE)', ledgerVal(LedgerAccount.REVENUE), legacyRevenue),
      mk(
        'Xodim majburiyati (EMPLOYEE_PAYABLE)',
        ledgerVal(LedgerAccount.EMPLOYEE_PAYABLE),
        legacyPayable,
      ),
      mk(
        'Boshlang‘ich qoldiq (OPENING_EQUITY)',
        ledgerVal(LedgerAccount.OPENING_EQUITY),
        Number(openingRow?.total ?? 0),
      ),
      mk(
        'Rahbar bilan hisob (OWNER_EQUITY)',
        ledgerVal(LedgerAccount.OWNER_EQUITY),
        Number(ownerRow?.total ?? 0),
      ),
      mk(
        'Kassa farqi (CASH_OVER_SHORT)',
        ledgerVal(LedgerAccount.CASH_OVER_SHORT),
        -Number(diffRow?.total ?? 0) - Number(shiftRow?.total ?? 0) - corrOut + corrIn,
      ),
    ];
    const ok = checks.every((c) => Math.abs(Number(c.diff)) < 0.01);
    return { ok, checks };
  }

  // ---------------------------------------------------------------------------
  // Rebuild: mavjud jadvallardan defterni to'liq qayta qurish
  // ---------------------------------------------------------------------------

  /**
   * Joriy kompaniya defterini manba jadvallar bilan TENGLASHTIRADI: manbasiga
   * mos kelmagan (buzilgan, yo'qolgan, egasiz) yozuvlargina qayta yoziladi.
   *
   * Ilgari butun defter o'chirilib noldan qurilardi. Manbada faqat HOZIRGI
   * holat bor: 1-kun olinib, 4-kun qaytarilgan to'lov ikkala kundan ham
   * yo'qolar, yopilgan 2-kunning boshidagi pul orqadan o'zgarar edi —
   * tekshiruv esa jami bo'yicha «mos» derdi (2027-01-02).
   *
   * Idempotent: hammasi mos bo'lsa hech narsa yozilmaydi (`inserted: 0`).
   */
  async rebuild(): Promise<{ inserted: number; reconcile: Awaited<ReturnType<LedgerService['reconcile']>> }> {
    const companyId = this.tenantService.requireCompanyId();

    const inserted = await this.dataSource.transaction(async (manager) => {
      // Ikki marta bosilsa ikkinchisi kutadi — yo'qolgan yozuv ikkilanmasin.
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `ledger_rebuild:${companyId}`,
      ]);
      // Manbasi ko'rsatilmagan yozuv tiklanmaydi. INKASSATSIYA bundan mustasno:
      // u defter-ichi harakat, manba jadvali yo'q.
      await manager.delete(LedgerEntry, {
        companyId,
        refId: IsNull(),
        entryType: Not(LedgerEntryType.ENCASHMENT),
      });
      // Defter manbalardan OLDIN o'qiladi: shu orada yozilgan yangi to'lov
      // «egasiz» bo'lib ko'rinmaydi.
      const posted = await this.postedSources(manager, companyId);

      let count = 0;
      // Har yozuv AKTYORI bilan: naqd qatori o'sha odamning kassasiga
      // tushadi (eski joysiz qatorlar ham shu yerda taqsimlanadi).
      const postAll = async (
        refType: LedgerRefType,
        rows: { refId: string; posting: LedgerPosting | null; actor?: string | null }[],
      ) => {
        for (const { refId, posting, actor } of rows) {
          const key = `${refType}|${refId}`;
          const now = posted.get(key);
          posted.delete(key);
          if (this.sameAsPosted(posting, now)) continue;
          if (now) await manager.delete(LedgerEntry, { companyId, refType, refId });
          if (!posting) continue;
          await this.post(manager, posting, {
            companyId,
            createdById: actor ?? null,
            // Kassa manbada saqlanmagan eski yozuv xodimning HOZIRGI roliga
            // qarab boshqa kassaga ko'chib ketmasin — o'z joyida qoladi.
            cashPlaceHint: now?.cashPlaceId ?? null,
            // Qayta qurish mavjud tarixni tiklaydi — yangi yozuv emas.
            allowClosedDay: true,
          });
          count += posting.lines.length;
        }
      };

      const payments = await manager.find(Payment, { where: { companyId } });
      await postAll(
        LedgerRefType.PAYMENT,
        payments.map((p) => ({
          refId: p.id,
          posting: LedgerService.deriveFromPayment(p),
          actor: p.confirmedById ?? p.recordedById ?? p.collectedById,
        })),
      );

      // Pul joylari turlari — manba qatori (kassa/karta/bank) shundan.
      const placeRows = await manager.find(MoneyPlace, { where: { companyId } });
      // Boshlang'ich qoldiqlar — joyning o'zidan.
      await postAll(
        LedgerRefType.MONEY_PLACE,
        placeRows.map((pl) => ({
          refId: pl.id,
          posting: LedgerService.deriveFromOpening(pl),
          actor: pl.openingById,
        })),
      );
      const kinds = new Map(placeRows.map((pl) => [pl.id, pl.kind]));
      const kindOf = (id: string | null) => (id ? kinds.get(id) ?? null : null);

      const expenses = await manager.find(Expense, { where: { companyId } });
      await postAll(
        LedgerRefType.EXPENSE,
        expenses.map((e) => ({
          refId: e.id,
          posting: LedgerService.deriveFromExpense(e, kindOf(e.sourcePlaceId)),
          // Naqdni YOZGAN odam bergan — tasdiqlagan rahbar emas (aks holda
          // manbasiz eski chiqim rahbar kassasidan ayirilardi).
          actor: e.createdById ?? e.reviewedById,
        })),
      );

      const empPayments = await manager.find(EmployeePayment, {
        where: { companyId },
      });
      await postAll(
        LedgerRefType.EMPLOYEE_PAYMENT,
        empPayments.map((ep) => ({
          refId: ep.id,
          posting: LedgerService.deriveFromEmployeePayment(ep, kindOf(ep.sourcePlaceId)),
          actor: ep.recordedById,
        })),
      );

      const adjustments = await manager.find(PayrollAdjustment, {
        where: { companyId },
      });
      await postAll(
        LedgerRefType.PAYROLL_ADJUSTMENT,
        adjustments.map((a) => ({
          refId: a.id,
          posting: LedgerService.deriveFromAdjustment(a),
          actor: a.recordedById,
        })),
      );

      const closes = await manager.find(CashCloseRecord, {
        where: { companyId },
      });
      await postAll(
        LedgerRefType.CASH_CLOSE,
        closes.map((c) => ({
          refId: c.id,
          posting: LedgerService.deriveFromCashClose(c),
          actor: c.closedById,
        })),
      );

      // Smena topshirishdagi sanoq farqlari (qabul qilinganlari).
      const shifts = await manager.find(CashShiftCount, {
        where: { companyId, status: CashShiftStatus.ACCEPTED },
      });
      await postAll(
        LedgerRefType.CASH_SHIFT,
        shifts.map((s) => ({
          refId: s.id,
          posting: LedgerService.deriveFromCashShift(s),
          actor: s.resolvedById,
        })),
      );

      // Rahbar olgan / kiritgan pul — joyi aniq yozilgan.
      const ownerMoves = await manager.find(OwnerMovement, {
        where: { companyId, cancelledAt: IsNull() },
      });
      await postAll(
        LedgerRefType.OWNER_MOVEMENT,
        ownerMoves.map((m) => ({
          refId: m.id,
          posting: LedgerService.deriveFromOwnerMovement(
            m,
            kinds.get(m.placeId) ?? MoneyPlaceKind.OWNER_CASH,
          ),
          actor: m.createdById,
        })),
      );

      // O'tkazmalar — kassalari aniq yozilgan, aktyor kerak emas.
      const transfers = await manager.find(MoneyTransfer, {
        where: { companyId, status: MoneyTransferStatus.CONFIRMED },
      });
      await postAll(
        LedgerRefType.MONEY_TRANSFER,
        transfers.map((t) => ({ refId: t.id, posting: LedgerService.deriveFromTransfer(t, kinds) })),
      );

      // Manbasi yo'q, lekin hisobda pul bo'lib turgan yozuv. Sof nol bo'lsa
      // qoladi: o'chirilgan chiqimning «yozildi» va «bekor qilindi» izi.
      for (const [key, now] of posted) {
        if (this.sameAsPosted(null, now)) continue;
        const [refType, refId] = key.split('|') as [LedgerRefType, string];
        await manager.delete(LedgerEntry, { companyId, refType, refId });
      }

      return count;
    });

    const reconcile = await this.reconcile();
    return { inserted, reconcile };
  }

  /** Defterdagi holat manba bo'yicha: har hisob va joyda sof summa. */
  private async postedSources(
    manager: EntityManager,
    companyId: string,
  ): Promise<Map<string, PostedSource>> {
    const rows: {
      key: string;
      nets: Record<string, string>;
      transactions: number;
      occurredAt: Date;
      cashPlaceId: string | null;
    }[] = await manager.query(
      `WITH own AS (
         SELECT ref_type || '|' || ref_id AS key, account, place_id, debit - credit AS net,
                transaction_id, occurred_at, created_at
           FROM ledger_entries
          WHERE company_id = $1 AND ref_id IS NOT NULL
       ), nets AS (
         SELECT key, jsonb_object_agg(line, net) AS nets
           FROM (SELECT key, account || '|' || COALESCE(place_id::text, '') AS line, SUM(net)::text AS net
                   FROM own GROUP BY 1, 2) x
          GROUP BY key
       )
       SELECT o.key, n.nets,
              COUNT(DISTINCT o.transaction_id)::int AS transactions,
              MIN(o.occurred_at) AS "occurredAt",
              (ARRAY_AGG(o.place_id ORDER BY o.created_at)
                FILTER (WHERE o.account = 'cash' AND o.place_id IS NOT NULL))[1] AS "cashPlaceId"
         FROM own o JOIN nets n ON n.key = o.key
        GROUP BY o.key, n.nets`,
      [companyId],
    );
    return new Map(
      rows.map(({ key, nets, ...rest }) => [
        key,
        { ...rest, nets: new Map(Object.entries(nets).map(([line, net]) => [line, Number(net)])) },
      ]),
    );
  }

  /**
   * Defterdagi yozuv manbadagi holatga mosmi. Tuzatilgan yozuvda (bir necha
   * tranzaksiya) faqat sof summa solishtiriladi — uning sanalari tarix; bitta
   * yozuvda sana ham manbaniki bo'lishi shart.
   */
  private sameAsPosted(posting: LedgerPosting | null, now: PostedSource | undefined): boolean {
    if (!now) return !posting;
    const left = new Map(now.nets);
    for (const l of posting?.lines ?? []) {
      let placeId: string | null = null;
      if (l.account === LedgerAccount.CASH) {
        placeId = l.placeId === undefined ? now.cashPlaceId : l.placeId;
        // Joysiz eski qator — kassasiga taqsimlansin.
        if (!placeId && this.places) return false;
      } else if (l.account === LedgerAccount.CARD) {
        placeId = l.placeId ?? null;
      }
      const line = `${l.account}|${placeId ?? ''}`;
      left.set(line, (left.get(line) ?? 0) - (l.debit ?? 0) + (l.credit ?? 0));
    }
    if ([...left.values()].some((net) => Math.abs(net) >= CENT)) return false;
    return (
      !posting ||
      now.transactions > 1 ||
      now.occurredAt.getTime() === posting.occurredAt.getTime()
    );
  }
}
