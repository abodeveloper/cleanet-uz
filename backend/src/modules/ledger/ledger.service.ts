import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Not, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import {
  ExpenseCategory,
  ExpensePaidBy,
  ExpenseStatus,
  LedgerAccount,
  LedgerEntryType,
  LedgerNormalSide,
  LedgerRefType,
  LEDGER_ACCOUNT_NORMAL_SIDE,
  PaymentStatus,
  PAYMENT_METHOD_LEDGER_ACCOUNT,
} from '../../common/enums';
import { TenantService } from '../../common/services/tenant.service';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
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
  ) {}

  // ---------------------------------------------------------------------------
  // Derive: manba satr → defter yozuvi (sof funksiyalar, jonli + rebuild uchun)
  // ---------------------------------------------------------------------------

  /** COMPLETED to'lov: pul hisobiga debit, daromadga credit. Aks holda null. */
  static deriveFromPayment(p: Payment): LedgerPosting | null {
    if (p.status !== PaymentStatus.COMPLETED) return null;
    const amount = Number(p.amount);
    if (!(amount > 0)) return null;
    const moneyAccount = PAYMENT_METHOD_LEDGER_ACCOUNT[p.paymentMethod];
    if (!moneyAccount) return null;
    return {
      entryType: LedgerEntryType.PAYMENT,
      refType: LedgerRefType.PAYMENT,
      refId: p.id,
      occurredAt: p.confirmedAt ?? p.createdAt,
      note: null,
      lines: [
        { account: moneyAccount, debit: amount },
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
  static deriveFromExpense(e: Expense): LedgerPosting | null {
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
        {
          account: paidByEmployee
            ? LedgerAccount.EMPLOYEE_PAYABLE
            : LedgerAccount.CASH,
          credit: amount,
        },
      ],
    };
  }

  /** Xodimga pul berildi: majburiyatni kamaytiradi, kassadan chiqadi. */
  static deriveFromEmployeePayment(ep: EmployeePayment): LedgerPosting | null {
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
        { account: LedgerAccount.CASH, credit: amount },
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
    opts?: { companyId?: string; createdById?: string | null },
  ): Promise<void> {
    const companyId = opts?.companyId ?? this.tenantService.requireCompanyId();
    this.assertBalanced(posting);

    const transactionId = randomUUID();
    const rows = posting.lines.map((l) =>
      manager.create(LedgerEntry, {
        companyId,
        transactionId,
        account: l.account,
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
    opts?: { companyId?: string; createdById?: string | null },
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

    const byAccount = new Map<LedgerAccount, number>();
    for (const e of existing) {
      // Teskarisi: debit → credit, credit → debit
      const delta = Number(e.credit) - Number(e.debit);
      byAccount.set(e.account, (byAccount.get(e.account) ?? 0) + delta);
    }
    const lines: LedgerLineInput[] = [];
    for (const [account, net] of byAccount) {
      if (Math.abs(net) < CENT) continue;
      if (net > 0) lines.push({ account, debit: net });
      else lines.push({ account, credit: -net });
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
      { companyId, createdById: opts.createdById ?? null },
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
      // Kassadagi mavjud naqddan ko'p pul chiqarib bo'lmaydi (naqd manfiyga
      // tushmasin). Poygani oldini olish uchun tranzaksiya ichida tekshiramiz.
      const row = await manager
        .createQueryBuilder(LedgerEntry, 'l')
        .select(
          'COALESCE(SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL)), 0)',
          'bal',
        )
        .where('l.company_id = :companyId', { companyId })
        .andWhere('l.account = :cash', { cash: LedgerAccount.CASH })
        .getRawOne<{ bal: string }>();
      const cash = Number(row?.bal ?? 0);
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
            { account: LedgerAccount.CASH, credit: amount },
          ],
        },
        { companyId, createdById: input.createdById ?? null },
      );
    });
  }

  /** Kunlik inkassatsiya summasi (kassa chiqimi sifatida). */
  async encashmentTotalBetween(from: Date, to: Date): Promise<number> {
    const companyId = this.tenantService.requireCompanyId();
    const row = await this.ledgerRepo
      .createQueryBuilder('l')
      .select('COALESCE(SUM(CAST(l.credit AS DECIMAL)), 0)', 'total')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account = :cash', { cash: LedgerAccount.CASH })
      .andWhere('l.entry_type = :enc', { enc: LedgerEntryType.ENCASHMENT })
      .andWhere('l.occurred_at BETWEEN :from AND :to', { from, to })
      .getRawOne<{ total: string }>();
    return Number(row?.total ?? 0);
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
      LedgerAccount.BANK,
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

    // Davr ichidagi kirim (debit) va chiqim (credit).
    const flowRows = await this.ledgerRepo
      .createQueryBuilder('l')
      .select('l.account', 'account')
      .addSelect('COALESCE(SUM(CAST(l.debit AS DECIMAL)), 0)', 'inflow')
      .addSelect('COALESCE(SUM(CAST(l.credit AS DECIMAL)), 0)', 'outflow')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account IN (:...accounts)', { accounts: moneyAccounts })
      .andWhere('l.occurred_at BETWEEN :from AND :to', { from, to })
      .groupBy('l.account')
      .getRawMany<{ account: LedgerAccount; inflow: string; outflow: string }>();

    const openingBy = new Map(
      openingRows.map((r) => [r.account, Number(r.opening)]),
    );
    const flowBy = new Map(
      flowRows.map((r) => [
        r.account,
        { inflow: Number(r.inflow), outflow: Number(r.outflow) },
      ]),
    );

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
      .getRawOne<{ total: string }>();
    const empPaidRow = await this.employeePaymentRepo
      .createQueryBuilder('ep')
      .select('COALESCE(SUM(CAST(ep.amount AS DECIMAL)), 0)', 'total')
      .where('ep.company_id = :companyId', { companyId })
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
    ];
    const ok = checks.every((c) => Math.abs(Number(c.diff)) < 0.01);
    return { ok, checks };
  }

  // ---------------------------------------------------------------------------
  // Rebuild: mavjud jadvallardan defterni to'liq qayta qurish
  // ---------------------------------------------------------------------------

  /**
   * Joriy kompaniya defterini o'chirib, mavjud jadvallardan qayta quradi.
   * Idempotent — istalgancha qayta ishlatish mumkin. Faqat backfill/tuzatish
   * uchun (admin). Jonli yozuvlar ham xuddi shu derive'dan kelgani uchun natija
   * bir xil bo'ladi.
   */
  async rebuild(): Promise<{ inserted: number; reconcile: Awaited<ReturnType<LedgerService['reconcile']>> }> {
    const companyId = this.tenantService.requireCompanyId();

    const inserted = await this.dataSource.transaction(async (manager) => {
      // Manba jadvallardan kelgan (va ularning teskari) yozuvlarni o'chiramiz,
      // lekin INKASSATSIYA — manbasiz, defter-ichi harakat — saqlanadi.
      await manager.delete(LedgerEntry, {
        companyId,
        entryType: Not(LedgerEntryType.ENCASHMENT),
      });

      let count = 0;
      const postAll = async (postings: (LedgerPosting | null)[]) => {
        for (const p of postings) {
          if (!p) continue;
          await this.post(manager, p, { companyId });
          count += p.lines.length;
        }
      };

      const payments = await manager.find(Payment, { where: { companyId } });
      await postAll(payments.map((p) => LedgerService.deriveFromPayment(p)));

      const expenses = await manager.find(Expense, { where: { companyId } });
      await postAll(expenses.map((e) => LedgerService.deriveFromExpense(e)));

      const empPayments = await manager.find(EmployeePayment, {
        where: { companyId },
      });
      await postAll(
        empPayments.map((ep) => LedgerService.deriveFromEmployeePayment(ep)),
      );

      const adjustments = await manager.find(PayrollAdjustment, {
        where: { companyId },
      });
      await postAll(
        adjustments.map((a) => LedgerService.deriveFromAdjustment(a)),
      );

      return count;
    });

    const reconcile = await this.reconcile();
    return { inserted, reconcile };
  }
}
