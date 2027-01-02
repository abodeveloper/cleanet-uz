import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Expense } from '../../entities/expense.entity';
import {
  ExpensePaidBy,
  ExpenseStatus,
  LedgerAccount,
  LedgerEntryType,
  LedgerRefType,
  MoneyPlaceKind,
  OwnerMovementKind,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { MoneyPlace } from '../../entities/money-place.entity';
import { OwnerMovement } from '../../entities/owner-movement.entity';
import { LedgerService } from './ledger.service';
import {
  CASHIER_HELD_MESSAGE,
  isCashierHeld,
  isMerchantPlace,
  placeUserName,
} from './money-place-rules';
import { MoneyPlacesService } from './money-places.service';

/**
 * Rahbar korxonadan pul oladi yoki korxonaga pul kiritadi.
 *
 * Bu — XARAJAT EMAS va DAROMAD EMAS: foyda-zarar hisobotiga tegmaydi,
 * faqat pul joyidagi qoldiq o'zgaradi. Ilgari bunday amal yo'q edi va
 * rahbar pulni «Chiqim» deb yozishga majbur bo'lardi — u esa foydani
 * noto'g'ri kamaytirardi.
 *
 * Faqat rahbar. Naqd kassadan bor puldan ko'p olib bo'lmaydi (pul
 * JISMONAN olinadi — o'tkazma bilan bir xil qoida); bank va kartada
 * tekshirilmaydi, chunki u yerdagi tushum tizimga to'liq yozilmaydi.
 * «Foydadan ko'p oldingiz» degan TO'SIQ YO'Q va bu ataylab: pulini qachon
 * olishni rahbarning o'zi hal qiladi, tizim faqat ko'rsatadi.
 */
@Injectable()
export class OwnerMoneyService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly ledger: LedgerService,
    private readonly places: MoneyPlacesService,
  ) {}

  private assertOwner(user: AuthUser) {
    if (user.role !== UserRole.COMPANY_ADMIN) {
      throw new ForbiddenException('Bu amal faqat korxona rahbari uchun');
    }
  }

  /**
   * «Olish mumkin» — FOYDADAN emas, BO'SH PULDAN (kichik biznesdagi
   * amaliyot: qo'ldagi pul − va'da qilingan to'lovlar − zaxira).
   *
   * Ilgari bu raqam «shu oy foydasi − olingan» edi. U ikki sababdan
   * yolg'on gapirardi: ish haqi xarajati davr YOPILGANDA yoziladi (haftalik
   * yoki oylik ritmi kalendar oyga to'g'ri kelmaydi), daromad esa pul
   * kelganda — ya'ni bitta oyning foydasi tasodifiy sakrardi. Va foyda pul
   * emas: foyda bo'lsa ham pul xodimlarga to'lanishi kerak bo'lishi mumkin.
   *
   * Hammasi HOZIRGI holat, davr yo'q. Click hisobi «qo'ldagi pul»ga
   * kirmaydi: undan to'g'ridan-to'g'ri pul olib bo'lmaydi (avval bankka
   * tushadi) — alohida ma'lumot bo'lib ko'rsatiladi. Mijozlar qarzi ham
   * kirmaydi: u hali qo'lda emas.
   */
  async summary(user: AuthUser) {
    this.assertOwner(user);
    const companyId = this.tenantService.requireCompanyId();
    const { places } = await this.places.list(user);
    const money = places
      .filter((p) => !isMerchantPlace(p.kind))
      .reduce((s, p) => s + Number(p.balance ?? 0), 0);
    const click = places
      .filter((p) => isMerchantPlace(p.kind))
      .reduce((s, p) => s + Number(p.balance ?? 0), 0);
    const payable = Number(
      (await this.ledger.getBalances()).find((b) => b.account === LedgerAccount.EMPLOYEE_PAYABLE)
        ?.balance ?? 0,
    );
    const pendingRow = await this.dataSource
      .getRepository(Expense)
      .createQueryBuilder('e')
      .select('COALESCE(SUM(CAST(e.amount AS DECIMAL)), 0)', 'total')
      .where('e.company_id = :companyId', { companyId })
      .andWhere('e.status = :st', { st: ExpenseStatus.PENDING })
      .andWhere('e.paid_by = :by', { by: ExpensePaidBy.COMPANY_CASH })
      .getRawOne<{ total: string }>();
    const pendingExpenses = Number(pendingRow?.total ?? 0);
    const company = await this.dataSource
      .getRepository(Company)
      .findOne({ where: { id: companyId }, select: { id: true, ownerReserve: true } });
    const reserve = Number(company?.ownerReserve ?? 0);
    // Xodimlar ortiqcha olgan bo'lsa (manfiy) — bu korxonaga qarz, lekin
    // hali qo'lda yo'q pul: «olish mumkin»ni OSHIRMAYDI.
    const owedToStaff = Math.max(0, payable);
    const available = money - owedToStaff - pendingExpenses - reserve;
    return {
      money: money.toFixed(2),
      owedToStaff: owedToStaff.toFixed(2),
      pendingExpenses: pendingExpenses.toFixed(2),
      reserve: reserve.toFixed(2),
      available: Math.max(0, available).toFixed(2),
      /** Majburiyat va zaxira qo'ldagi puldan ko'p — kamomad (0 — yo'q). */
      shortfall: Math.max(0, -available).toFixed(2),
      click: click.toFixed(2),
    };
  }

  /** Zaxirani o'zgartirish (rahbar). */
  async setReserve(amountInput: number, user: AuthUser) {
    this.assertOwner(user);
    const companyId = this.tenantService.requireCompanyId();
    const amount = Math.round(Number(amountInput) * 100) / 100;
    if (!(amount >= 0)) throw new BadRequestException("Summa manfiy bo'lmasligi kerak");
    await this.dataSource
      .getRepository(Company)
      .update({ id: companyId }, { ownerReserve: amount.toFixed(2) });
    return this.summary(user);
  }

  async list(user: AuthUser) {
    this.assertOwner(user);
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.dataSource.getRepository(OwnerMovement).find({
      where: { companyId },
      relations: ['place', 'place.user', 'createdBy', 'cancelledBy'],
      order: { occurredAt: 'DESC' },
      take: 200,
    });
    const shared =
      (await this.dataSource.getRepository(MoneyPlace).count({
        where: { companyId, kind: MoneyPlaceKind.OWNER_CASH, archivedAt: IsNull() },
      })) > 1;
    return rows.map((m) => ({
      id: m.id,
      kind: m.kind,
      amount: Number(m.amount).toFixed(2),
      note: m.note,
      occurredAt: m.occurredAt,
      place: {
        id: m.placeId,
        kind: m.place.kind,
        name: m.place.name,
        userName: placeUserName(m.place, shared),
      },
      createdByName: m.createdBy?.fullName ?? null,
      cancelledAt: m.cancelledAt,
      cancelledByName: m.cancelledBy?.fullName ?? null,
      cancelReason: m.cancelReason,
    }));
  }

  async create(
    input: { kind: OwnerMovementKind; placeId: string; amount: number; note?: string },
    user: AuthUser,
  ) {
    this.assertOwner(user);
    const companyId = this.tenantService.requireCompanyId();
    const amount = Math.round(Number(input.amount) * 100) / 100;
    if (!(amount > 0)) throw new BadRequestException("Summa 0 dan katta bo'lishi kerak");

    await this.dataSource.transaction(async (manager) => {
      // Faqat rahbar boshqaradigan joy: kassirning kassasidan to'g'ridan-
      // to'g'ri olinmaydi (avval kassir topshiradi), Click'dan ham yo'q.
      const kind = await this.ledger.assertUsableSource(manager, companyId, input.placeId, user);
      const place = await this.places.loadPlace(manager, companyId, input.placeId);
      // Sexdagi umumiy kassaga rahbar o'zicha tegmaydi (0-qoida): kassir
      // kunni yopganda kamomad/ortiqcha bo'lib unga yozilardi.
      if (isCashierHeld({ kind: place.kind, userId: place.userId }, user)) {
        throw new ForbiddenException(CASHIER_HELD_MESSAGE);
      }
      if (input.kind === OwnerMovementKind.DRAW) {
        await this.places.lockPlace(manager, place.id);
        await this.places.assertAvailable(manager, companyId, place, amount, null);
      }
      const saved = await manager.save(
        manager.create(OwnerMovement, {
          companyId,
          kind: input.kind,
          placeId: place.id,
          amount: amount.toFixed(2),
          note: input.note?.trim() || null,
          occurredAt: new Date(),
          createdById: user.userId,
          cancelledAt: null,
          cancelledById: null,
          cancelReason: null,
        }),
      );
      await this.ledger.postSource(
        manager,
        LedgerService.deriveFromOwnerMovement(saved, kind ?? MoneyPlaceKind.OWNER_CASH),
        { companyId, createdById: user.userId },
      );
    });
    return this.list(user);
  }

  /**
   * Xato yozuvni bekor qilish. O'chirilmaydi: daftarga teskari yozuv
   * tushadi, ro'yxatda esa chizilgan holda, sababi bilan qoladi.
   */
  async cancel(id: string, reason: string, user: AuthUser) {
    this.assertOwner(user);
    const companyId = this.tenantService.requireCompanyId();
    await this.dataSource.transaction(async (manager) => {
      // Qulf: ikki marta tez bosilsa teskari yozuv ikki marta tushmasin.
      const m = await manager.findOne(OwnerMovement, {
        where: { id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!m) throw new NotFoundException('Yozuv topilmadi');
      if (m.cancelledAt) throw new BadRequestException('Bu yozuv allaqachon bekor qilingan');
      // Kiritilgan pulni bekor qilish — kassadan pul chiqishi: bor bo'lsa.
      if (m.kind === OwnerMovementKind.CONTRIBUTION) {
        const place = await this.places.loadPlace(manager, companyId, m.placeId);
        await this.places.lockPlace(manager, place.id);
        await this.places.assertAvailable(manager, companyId, place, Number(m.amount), null);
      }
      m.cancelledAt = new Date();
      m.cancelledById = user.userId;
      m.cancelReason = reason.trim();
      await manager.save(m);
      await this.ledger.reverseByRef(manager, LedgerRefType.OWNER_MOVEMENT, m.id, {
        companyId,
        createdById: user.userId,
        entryType:
          m.kind === OwnerMovementKind.DRAW
            ? LedgerEntryType.OWNER_DRAW
            : LedgerEntryType.OWNER_CONTRIBUTION,
        note: `Bekor qilindi: ${reason.trim()}`,
      });
    });
    return this.list(user);
  }
}
