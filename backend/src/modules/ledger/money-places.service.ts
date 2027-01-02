import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, Not, Repository } from 'typeorm';
import {
  ExpenseCategory,
  ExpensePaidBy,
  ExpenseStatus,
  LedgerAccount,
  LedgerEntryType,
  LedgerRefType,
  MoneyPlaceKind,
  MoneyTransferStatus,
  NotificationCategory,
  UserRole,
} from '../../common/enums';
import { Expense } from '../../entities/expense.entity';
import { formatSom } from '../../common/utils/money.util';
import { actorLabelUz } from '../notifications/notification-actor';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { RoutedNotification } from '../notifications/notification.types';
import {
  MONEY_TRANSFER_MESSAGE_KEYS,
  MONEY_TRANSFER_NOTIFICATION_TYPES,
  moneyTransferRecipients,
  placeLabelUz,
  type MoneyTransferNotifyKind,
} from './money-transfer-notification';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { PeriodLockService } from '../../common/services/period-lock.service';
import { TenantService } from '../../common/services/tenant.service';
import { LedgerEntry } from '../../entities/ledger-entry.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { User } from '../../entities/user.entity';
import { LedgerService } from './ledger.service';
import { MoneyPlaceResolver } from './money-place-resolver.service';
import {
  CASHIER_HELD_MESSAGE,
  canManagePlace,
  canSeePlaceBalance,
  DRAWER_HOLDER_ROLES,
  isCashierHeld,
  isOwnerlessCash,
  MONEY_PLACE_HOLDER_ROLES,
  placeUserName,
  visibleMoneyPlaces,
  type PlaceRef,
  isMerchantPlace,
  MERCHANT_PLACE_NAME,
  type MerchantPlaceKind,
} from './money-place-rules';

const CENT = 0.005;

export interface CreateMoneyTransferInput {
  fromPlaceId: string;
  toPlaceId: string;
  amount: number;
  note?: string | null;
  requestId?: string | null;
}

/**
 * Kassalar (pul joylari) va ular orasidagi IKKI TOMONLAMA o'tkazma.
 *
 * Balans saqlanmaydi — daftardan (`LedgerService.cashBalancesByPlace`).
 * O'tkazma tasdiqlanmaguncha daftarga tushmaydi: pul beruvchida turadi
 * (haydovchi topshirishi bilan bir xil). Shu sababli kutilayotgan chiqim
 * beruvchining «bo'sh» puli hisobidan ayiriladi — bitta pulni ikki marta
 * topshirib bo'lmasin.
 */
@Injectable()
export class MoneyPlacesService {
  private readonly logger = new Logger(MoneyPlacesService.name);

  constructor(
    @InjectRepository(MoneyTransfer)
    private readonly transferRepo: Repository<MoneyTransfer>,
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly ledger: LedgerService,
    private readonly resolver: MoneyPlaceResolver,
    private readonly periodLock: PeriodLockService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  /** Sahifa uchun: barcha kassalar, ko'rish huquqi bo'lsa — balansi bilan. */
  async list(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    return this.dataSource.transaction(async (manager) => {
      await this.ensurePlaces(manager, companyId, user);
      const shared = await this.resolver.sharedOwnerCash(manager, companyId);
      const places = await manager.find(MoneyPlace, {
        where: { companyId },
        relations: ['user'],
        order: { createdAt: 'ASC' },
      });
      const balances = await this.ledger.cashBalancesByPlace(manager, companyId);
      const bank = await this.accountBalance(manager, companyId, 'bank');
      const merchant = {
        [MoneyPlaceKind.CLICK]: await this.accountBalance(manager, companyId, 'click'),
        [MoneyPlaceKind.RAHMAT]: await this.accountBalance(manager, companyId, 'rahmat'),
      };
      const cards = await this.cardBalances(manager, companyId);
      const pending = await manager.find(MoneyTransfer, {
        where: { companyId, status: MoneyTransferStatus.PENDING },
        select: { id: true, fromPlaceId: true, toPlaceId: true, amount: true },
      });
      const sum = (pick: (t: MoneyTransfer) => boolean) =>
        pending.filter(pick).reduce((s, t) => s + Number(t.amount), 0);

      const visible = visibleMoneyPlaces(places, balances);

      // Kassa birinchi marta qachon sanalgan — boshlang'ich pul oynasi uchun.
      const firstCounts = new Map<string, string>();
      if (user.role === UserRole.COMPANY_ADMIN) {
        for (const p of visible) {
          if (p.kind !== MoneyPlaceKind.CASH_DRAWER) continue;
          const closes = await this.ledger.closeSpan(manager, companyId, p.id);
          if (closes) firstCounts.set(p.id, String(closes.first.businessDate).slice(0, 10));
        }
      }

      // Bir martalik savol — faqat so'rovchi rahbarning O'Z kassasi uchun.
      const moveHints = new Map<string, { amount: string }>();
      for (const p of visible) {
        const amount = await this.ownerMoveHint(
          manager,
          companyId,
          p,
          user,
          (balances.get(p.id) ?? 0) - sum((t) => t.fromPlaceId === p.id),
        );
        if (amount > 0) moveHints.set(p.id, { amount: amount.toFixed(2) });
      }

      return {
        places: visible.map((p) => {
          const ref = toRef(p);
          const seeBalance = canSeePlaceBalance(ref, user);
          const balance =
            p.kind === MoneyPlaceKind.BANK
              ? bank
              : isMerchantPlace(p.kind)
                ? merchant[p.kind]
                : p.kind === MoneyPlaceKind.CARD
                ? (cards.get(p.id) ?? 0)
                : (balances.get(p.id) ?? 0);
          const pendingOut = sum((t) => t.fromPlaceId === p.id);
          return {
            id: p.id,
            kind: p.kind,
            name: p.name,
            userId: p.userId,
            // Boshlang'ich pul kiritilganmi (0 so'm ham) — oyna 0 ni birinchi
            // marta saqlashga ruxsat berishi uchun.
            openingConfirmed: !!p.openingConfirmedAt,
            userName: placeUserName(p, shared),
            // O'zimniki: mas'ul bo'lgan qo'shimcha kassa yoki rahbarning o'z kassasi.
            mine:
              p.userId === user.userId &&
              (p.kind === MoneyPlaceKind.CASH_DRAWER || p.kind === MoneyPlaceKind.OWNER_CASH),
            balance: seeBalance ? balance.toFixed(2) : null,
            pendingIn: seeBalance ? sum((t) => t.toPlaceId === p.id).toFixed(2) : null,
            pendingOut: seeBalance ? pendingOut.toFixed(2) : null,
            available: seeBalance
              ? Math.max(0, balance - pendingOut).toFixed(2)
              : null,
            canSend: canManagePlace(ref, user),
            // O'tkazma va oylik uchun: sexdagi umumiy kassadan rahbar pul
            // OLMAYDI, unga qo'ygan puli kassir tasdig'ini kutadi
            // (`isCashierHeld`, 0-qoida). Chiqim manbasi `canSend` da qoladi
            // (rahbar yozgan chiqimni kassir «Pul berildi» bilan hal qiladi).
            canTransferFrom: canManagePlace(ref, user) && !isCashierHeld(ref, user),
            instantIn: canManagePlace(ref, user) && !isCashierHeld(ref, user),
            // Boshlang'ich qoldiq — faqat rahbarga (Click'da yo'q: u yerga
            // pul faqat onlayn to'lovdan tushadi).
            openingBalance:
              user.role === UserRole.COMPANY_ADMIN && !isMerchantPlace(p.kind)
                ? Number(p.openingBalance).toFixed(2)
                : null,
            // Sanalgan kassada boshlang'ich pul qoldiqni o'zgartirmaydi, shu
            // kunning farqini izohlaydi — oyna buni oldindan aytadi.
            openingCountedOn: firstCounts.get(p.id) ?? null,
            moveHint: moveHints.get(p.id) ?? null,
          };
        }),
      };
    });
  }

  /**
   * Boshlang'ich puli kiritilmagan NAQD kassalar — «Ishga tayyorlik» uchun.
   * Faqat ro'yxatda ko'rinadiganlari: ko'rinmaydigan kassaga summa kiritib
   * bo'lmaydi. 0 so'm ham kiritilgan hisoblanadi (`opening_confirmed_at`).
   */
  async cashPlacesWithoutOpening(companyId: string): Promise<{
    places: MoneyPlace[];
    sharedOwnerCash: boolean;
  }> {
    // Tranzaksiya ichida: daftar yig'indisi «Asosiy kassa» ni qulf bilan qidiradi.
    return this.dataSource.transaction(async (manager) => {
      const all = await manager.find(MoneyPlace, {
        where: {
          companyId,
          kind: In([MoneyPlaceKind.CASH_DRAWER, MoneyPlaceKind.OWNER_CASH]),
          archivedAt: IsNull(),
        },
        relations: { user: true },
        order: { createdAt: 'ASC' },
      });
      const sharedOwnerCash = all.filter((p) => p.kind === MoneyPlaceKind.OWNER_CASH).length > 1;
      // Balans javobni faqat egasiz rahbar kassasida o'zgartiradi. Menyu bu
      // so'rovni tez-tez yuboradi — butun daftar bekorga yig'ilmasin.
      const balances = all.some((p) => !p.openingConfirmedAt && isOwnerlessCash(p))
        ? await this.ledger.cashBalancesByPlace(manager, companyId)
        : new Map<string, number>();
      const places = visibleMoneyPlaces(all, balances).filter((p) => !p.openingConfirmedAt);
      return { places, sharedOwnerCash };
    });
  }

  /** O'tkazmalar: kutilayotganlar va tarix (o'zi boshqaradigan kassalar bo'yicha). */
  async listTransfers(user: AuthUser, scope: 'pending' | 'history') {
    const companyId = this.tenantService.requireCompanyId();
    const isAdmin = user.role === UserRole.COMPANY_ADMIN;
    const status =
      scope === 'pending'
        ? MoneyTransferStatus.PENDING
        : In([
            MoneyTransferStatus.CONFIRMED,
            MoneyTransferStatus.REJECTED,
            MoneyTransferStatus.CANCELLED,
          ]);
    // Kassir uchun filtr SQL'da: ilgari korxonaning oxirgi 100 ta o'tkazmasi
    // olinib, keyin xotirada saralanardi — rahbar ko'p o'tkazma qilsa
    // kassirning tarixi bo'sh chiqardi.
    let where: object | object[] = { companyId, status };
    if (!isAdmin) {
      const places = await this.dataSource.getRepository(MoneyPlace).find({
        where: { companyId },
        select: { id: true, kind: true, userId: true },
      });
      const mine = places.filter((p) => canManagePlace(toRef(p), user)).map((p) => p.id);
      if (!mine.length) return [];
      where = [
        { companyId, status, fromPlaceId: In(mine) },
        { companyId, status, toPlaceId: In(mine) },
        { companyId, status, createdById: user.userId },
      ];
    }
    const rows = await this.transferRepo.find({
      where,
      relations: ['fromPlace', 'toPlace', 'fromPlace.user', 'toPlace.user', 'createdBy', 'resolvedBy'],
      // Tarix — yakunlangan vaqti bo'yicha (kecha topshirilib bugun qabul
      // qilingan pul bugungi harakat sifatida tepada turadi).
      order: scope === 'pending' ? { createdAt: 'DESC' } : { resolvedAt: 'DESC' },
      take: scope === 'pending' ? 200 : 100,
    });
    const shared = await this.resolver.sharedOwnerCash(this.dataSource.manager, companyId);
    return rows
      .map((t) => ({
        id: t.id,
        amount: Number(t.amount).toFixed(2),
        status: t.status,
        note: t.note,
        from: placeLabelData(t.fromPlace, shared),
        to: placeLabelData(t.toPlace, shared),
        createdAt: t.createdAt,
        createdByName: t.createdBy?.fullName ?? null,
        resolvedAt: t.resolvedAt,
        resolvedByName: t.resolvedBy?.fullName ?? null,
        resolveNote: t.resolveNote,
        canConfirm:
          t.status === MoneyTransferStatus.PENDING &&
          canManagePlace(toRef(t.toPlace), user),
        canCancel:
          t.status === MoneyTransferStatus.PENDING &&
          (t.createdById === user.userId ||
            canManagePlace(toRef(t.fromPlace), user)),
      }));
  }

  /**
   * O'tkazma yaratish. Beruvchi kassani boshqaradigan odam yaratadi; oluvchi
   * kassani ham o'zi boshqarsa (rahbar o'z kassasidan bankka, kassir umumiy
   * kassadan o'z kassasiga) — darhol tasdiqlanadi: ikkinchi tomon yo'q.
   */
  async create(input: CreateMoneyTransferInput, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const amount = Math.round(Number(input.amount) * 100) / 100;
    if (!(amount > 0)) {
      throw new BadRequestException("Summa musbat bo'lishi kerak");
    }
    if (input.fromPlaceId === input.toPlaceId) {
      throw new BadRequestException('Kassa o‘ziga o‘tkazma qila olmaydi');
    }
    // Shu kalit bilan allaqachon yozilgan — o'shani qaytaramiz (qayta bosish,
    // tarmoq uzilishi): pul ikki marta topshirilmasin.
    const requestId = input.requestId ?? null;
    const existing = requestId ? await this.findByRequest(companyId, requestId) : null;
    if (existing) return existing;

    let result: { id: string; confirmed: boolean };
    try {
      result = await this.createInTransaction(companyId, input, amount, requestId, user);
    } catch (err) {
      // Ikki so'rov bir vaqtda kelsa — ikkinchisi unikal indeksga uriladi.
      const again =
        requestId && (err as { code?: string })?.code === '23505'
          ? await this.findByRequest(companyId, requestId)
          : null;
      if (again) return again;
      throw err;
    }
    // Darhol o'tgan pulda ikkinchi tomon yo'q — xabar ham yo'q.
    if (!result.confirmed) await this.notifySafely('pending', result.id, user);
    return this.findOne(result.id);
  }

  private findByRequest(companyId: string, requestId: string) {
    return this.transferRepo.findOne({ where: { companyId, clientRequestId: requestId } });
  }

  private createInTransaction(
    companyId: string,
    input: CreateMoneyTransferInput,
    amount: number,
    requestId: string | null,
    user: AuthUser,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const [from, to] = await Promise.all([
        this.loadPlace(manager, companyId, input.fromPlaceId),
        this.loadPlace(manager, companyId, input.toPlaceId),
      ]);
      if (!canManagePlace(toRef(from), user)) {
        throw new ForbiddenException(
          'Bu kassadan pul topshirish huquqingiz yo‘q — faqat o‘z kassangizdan',
        );
      }
      if (isCashierHeld(toRef(from), user)) {
        throw new ForbiddenException(CASHIER_HELD_MESSAGE);
      }
      // Click merchant hisobiga pul faqat onlayn to'lovdan tushadi.
      if (isMerchantPlace(to.kind)) {
        throw new BadRequestException(
          `${MERCHANT_PLACE_NAME[to.kind]} hisobiga pul topshirib bo‘lmaydi`,
        );
      }
      await this.lockPlace(manager, from.id);
      await this.assertAvailable(manager, companyId, from, amount, null);

      const saved = await manager.save(
        manager.create(MoneyTransfer, {
          companyId,
          fromPlaceId: from.id,
          toPlaceId: to.id,
          amount: amount.toFixed(2),
          status: MoneyTransferStatus.PENDING,
          note: input.note?.trim() || null,
          createdById: user.userId,
          clientRequestId: requestId,
        }),
      );
      const instant =
        canManagePlace(toRef(to), user) && !isCashierHeld(toRef(to), user);
      if (instant) {
        await this.applyConfirm(manager, saved, from, to, user);
      }
      return { id: saved.id, confirmed: instant };
    });
  }

  async confirm(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.dataSource.transaction(async (manager) => {
      const t = await this.lockPending(manager, companyId, id);
      const [from, to] = await Promise.all([
        this.loadPlace(manager, companyId, t.fromPlaceId),
        this.loadPlace(manager, companyId, t.toPlaceId),
      ]);
      if (!canManagePlace(toRef(to), user)) {
        throw new ForbiddenException('Bu pulni faqat oluvchi kassa tasdiqlaydi');
      }
      // O'zi topshirgan pulni o'zi qabul qilsa ikki tomonlama tasdiqning
      // ma'nosi qolmaydi (ikkala kassani boshqaradigan odam darhol o'tkazadi).
      if (t.createdById === user.userId) {
        throw new ForbiddenException(
          'O‘zingiz topshirgan pulni o‘zingiz qabul qila olmaysiz — oluvchi tasdiqlaydi',
        );
      }
      await this.lockPlace(manager, from.id);
      // Topshirilgandan beri beruvchi kassadan pul chiqqan bo'lishi mumkin.
      await this.assertAvailable(manager, companyId, from, Number(t.amount), t.id);
      await this.applyConfirm(manager, t, from, to, user);
    });
    await this.notifySafely('confirmed', id, user);
    return this.findOne(id);
  }

  async reject(id: string, user: AuthUser, note?: string | null) {
    const companyId = this.tenantService.requireCompanyId();
    await this.dataSource.transaction(async (manager) => {
      const t = await this.lockPending(manager, companyId, id);
      // Arxivdagi joy ham: osilib qolgan eski o'tkazmani yopish yo'li qolsin.
      const to = await this.loadPlace(manager, companyId, t.toPlaceId, true);
      if (!canManagePlace(toRef(to), user)) {
        throw new ForbiddenException('Bu pulni faqat oluvchi kassa rad eta oladi');
      }
      t.status = MoneyTransferStatus.REJECTED;
      t.resolvedById = user.userId;
      t.resolvedAt = new Date();
      t.resolveNote = note?.trim() || null;
      await manager.save(t);
    });
    await this.notifySafely('rejected', id, user);
    return this.findOne(id);
  }

  async cancel(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.dataSource.transaction(async (manager) => {
      const t = await this.lockPending(manager, companyId, id);
      const from = await this.loadPlace(manager, companyId, t.fromPlaceId, true);
      if (t.createdById !== user.userId && !canManagePlace(toRef(from), user)) {
        throw new ForbiddenException('Faqat topshirgan odam bekor qila oladi');
      }
      t.status = MoneyTransferStatus.CANCELLED;
      t.resolvedById = user.userId;
      t.resolvedAt = new Date();
      await manager.save(t);
    });
    await this.notifySafely('cancelled', id, user);
    return this.findOne(id);
  }

  // ---------------------------------------------------------------------------

  /**
   * Pul allaqachon o'tdi — xabar yetmasa ham amal MUVAFFAQIYATLI. Ilgari
   * Telegram yiqilsa mijoz 500 olardi, odam qayta bosar va ikkinchi
   * o'tkazma yaratilardi.
   */
  private async notifySafely(kind: MoneyTransferNotifyKind, id: string, actor: AuthUser) {
    try {
      await this.notify(kind, id, actor);
    } catch (err) {
      this.logger.error(`O'tkazma xabari yuborilmadi (${kind}, ${id}): ${String(err)}`);
    }
  }

  /**
   * Xabar — tranzaksiya YAKUNLANGANDAN keyin (chiqimdagi kabi): o'tkazma
   * buyurtma hodisasi emas, shuning uchun navbat (outbox) orqali emas.
   * Xom qiymatlar yuboriladi — kassa nomi va summa mijoz tilida chiziladi.
   */
  private async notify(kind: MoneyTransferNotifyKind, id: string, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const t = await this.transferRepo.findOne({
      where: { id, companyId },
      relations: ['fromPlace', 'toPlace', 'fromPlace.user', 'toPlace.user'],
    });
    if (!t) return;
    const staff = await this.dataSource.getRepository(User).find({
      where: { companyId, isActive: true, role: In([UserRole.COMPANY_ADMIN, UserRole.CASHIER]) },
      select: { id: true, role: true },
    });
    const ids = moneyTransferRecipients(kind, {
      toKind: t.toPlace.kind,
      toUserId: t.toPlace.userId,
      staff,
      createdById: t.createdById,
      actorId: actor.userId,
    });
    if (!ids.length) return;

    const { name: actorName, role: actorRole } = await this.recipients.actorById(
      companyId,
      actor.userId,
    );
    const actorLabel = actorLabelUz(actorRole, actorName);
    // Kartada «ism» — karta nomi, kassada — egasining ismi.
    const shared = await this.resolver.sharedOwnerCash(this.dataSource.manager, companyId);
    const nameOf = (p: MoneyPlace) =>
      p.kind === MoneyPlaceKind.CARD ? p.name : placeUserName(p, shared);
    const fromLabel = placeLabelUz(t.fromPlace.kind, nameOf(t.fromPlace));
    const toLabel = placeLabelUz(t.toPlace.kind, nameOf(t.toPlace));
    // Bu matn ilovada ko'rinmaydi (mijoz `data.msg` bo'yicha chizadi), lekin
    // Telegram/push AYNAN shuni yuboradi.
    const title =
      kind === 'pending'
        ? 'Sizga pul topshirildi — qabul qiling'
        : kind === 'confirmed'
          ? `${actorLabel} pulni qabul qildi`
          : kind === 'cancelled'
            ? `${actorLabel} pul topshirishni bekor qildi`
            : `${actorLabel} pulni rad etdi`;
    const fromSide = kind === 'pending' || kind === 'cancelled';
    const body = [
      kind === 'pending' ? `Topshirdi: ${actorLabel}` : null,
      `Summa: ${formatSom(t.amount)}`,
      fromSide ? `Qayerdan: ${fromLabel}` : `Qayerga: ${toLabel}`,
      kind === 'cancelled' ? 'Pul topshiruvchida qoldi — qabul qilish kerak emas' : null,
      kind === 'pending' && t.note ? `Izoh: ${t.note}` : null,
      kind === 'rejected' && t.resolveNote ? `Sabab: ${t.resolveNote}` : null,
      kind === 'rejected' ? 'Pul kassangizda qoldi' : null,
    ]
      .filter(Boolean)
      .join(' · ');

    const inApp: RoutedNotification[] = ids.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.SYSTEM,
      type: MONEY_TRANSFER_NOTIFICATION_TYPES[kind],
      title,
      body,
      data: {
        msg: MONEY_TRANSFER_MESSAGE_KEYS[kind],
        transferId: t.id,
        url: '/finance/cashboxes',
        amount: t.amount,
        actorRole,
        actorName,
        fromKind: t.fromPlace.kind,
        fromName: nameOf(t.fromPlace),
        toKind: t.toPlace.kind,
        toName: nameOf(t.toPlace),
        ...(t.note ? { note: t.note } : {}),
        ...(kind === 'rejected' && t.resolveNote ? { reason: t.resolveNote } : {}),
      },
    }));
    await this.notifications.deliver(companyId, inApp, [], actor.userId);
  }

  /**
   * Kun FARQ bilan yopildi — rahbarlarga. Ilgari kamomadni rahbar faqat
   * o'zi kirib qarasa bilardi. Yopgan odamning o'ziga yuborilmaydi.
   * Tranzaksiya yakunlangandan keyin chaqiriladi (o'tkazma xabari kabi).
   */
  async notifyCashCloseDifference(
    input: { placeId: string; date: string; difference: number; note: string | null },
    actor: AuthUser,
  ) {
    if (Math.abs(input.difference) < CENT) return;
    const companyId = this.tenantService.requireCompanyId();
    const manager = this.dataSource.manager;
    const place = await manager.findOne(MoneyPlace, {
      where: { id: input.placeId, companyId },
      relations: ['user'],
    });
    if (!place) return;
    const admins = await manager.find(User, {
      where: { companyId, isActive: true, role: UserRole.COMPANY_ADMIN },
      select: { id: true },
    });
    const ids = admins.map((u) => u.id).filter((id) => id !== actor.userId);
    if (!ids.length) return;

    const shortage = input.difference < 0;
    const type = shortage ? 'cash_close_shortage' : 'cash_close_surplus';
    const amount = Math.abs(input.difference).toFixed(2);
    const shared = await this.resolver.sharedOwnerCash(manager, companyId);
    const placeName = place.kind === MoneyPlaceKind.CARD ? place.name : placeUserName(place, shared);
    const { name: actorName, role: actorRole } = await this.recipients.actorById(
      companyId,
      actor.userId,
    );
    // Bu matn ilovada ko'rinmaydi (mijoz `data.msg` bo'yicha chizadi) —
    // Telegram/push aynan shuni yuboradi.
    const title = `${actorLabelUz(actorRole, actorName)} kunni ${shortage ? 'kamomad' : 'ortiqcha pul'} bilan yopdi`;
    const body = [
      `${shortage ? 'Kamomad' : 'Ortiqcha'}: ${formatSom(amount)}`,
      `Kassa: ${placeLabelUz(place.kind, placeName)}`,
      input.note ? `Sabab: ${input.note}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const inApp: RoutedNotification[] = ids.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.SYSTEM,
      type,
      title,
      body,
      data: {
        msg: type,
        url: `/finance/cash-close?placeId=${place.id}&date=${input.date}`,
        amount,
        actorRole,
        actorName,
        fromKind: place.kind,
        fromName: placeName,
        ...(input.note ? { reason: input.note } : {}),
      },
    }));
    await this.notifications.deliver(companyId, inApp, [], actor.userId);
  }

  private async applyConfirm(
    manager: EntityManager,
    t: MoneyTransfer,
    from: MoneyPlace,
    to: MoneyPlace,
    user: AuthUser,
  ) {
    const now = new Date();
    // Yopilgan kassa kuniga orqadan yozuv tushmasin (kun hisobi buziladi).
    await this.periodLock.assertOpen(now, "o'tkazma");
    t.status = MoneyTransferStatus.CONFIRMED;
    t.resolvedById = user.userId;
    t.resolvedAt = now;
    await manager.save(t);
    const kinds = new Map([
      [from.id, from.kind],
      [to.id, to.kind],
    ]);
    await this.ledger.postSource(manager, LedgerService.deriveFromTransfer(t, kinds), {
      companyId: t.companyId,
      createdById: user.userId,
    });
  }

  /**
   * Beruvchi kassada bo'sh pul: balans − boshqa kutilayotgan chiqimlar.
   * Bank tekshirilmaydi — Click tushumi va bank ko'chirmasi hali tizimda
   * to'liq yo'q, ya'ni daftardagi bank qoldig'i haqiqatdan kam bo'lishi
   * mumkin va to'siq yolg'on bo'lardi.
   */
  /** Naqd kassada shuncha BO'SH pul borligini tekshiradi (bank/karta — yo'q). */
  async assertAvailable(
    manager: EntityManager,
    companyId: string,
    from: MoneyPlace,
    amount: number,
    excludeTransferId: string | null,
  ) {
    // Bank va karta tekshirilmaydi: Click tushumi va kartaga o'tkazmalar
    // hali tizimda to'liq yozilmaydi — daftardagi qoldiq kam bo'lishi
    // mumkin va to'siq yolg'on bo'lardi.
    if (
      from.kind === MoneyPlaceKind.BANK ||
      from.kind === MoneyPlaceKind.CARD ||
      isMerchantPlace(from.kind)
    ) {
      return;
    }
    const balance = await this.ledger.cashBalanceOfPlace(manager, companyId, from.id);
    const qb = manager
      .createQueryBuilder(MoneyTransfer, 't')
      .select('COALESCE(SUM(CAST(t.amount AS DECIMAL)), 0)', 'total')
      .where('t.company_id = :companyId', { companyId })
      .andWhere('t.from_place_id = :placeId', { placeId: from.id })
      .andWhere('t.status = :st', { st: MoneyTransferStatus.PENDING });
    if (excludeTransferId) {
      qb.andWhere('t.id != :id', { id: excludeTransferId });
    }
    const pendingOut = Number((await qb.getRawOne<{ total: string }>())?.total ?? 0);
    const available = balance - pendingOut;
    if (amount > available + 0.01) {
      throw new BadRequestException(
        `Kassada bunchalik bo'sh naqd yo'q. Mavjud: ${Math.max(0, available).toFixed(2)} so'm`,
      );
    }
  }

  /**
   * Korxonada DOIM bo'ladigan joylar: «Asosiy kassa» va «Rahbar kassasi».
   * Kassirga alohida kassa ATAYLAB ochilmaydi — kassa joy, odam emas.
   *
   * Bank va Click — KERAK BO'LGANDA: hamma korxonaning hisob raqami yoki
   * onlayn Click'i yo'q, bo'sh «Bank — 0 so'm» kartasi esa «buni nima
   * qilaman?» degan savol tug'dirardi. Click hisobiga birinchi onlayn
   * to'lov tushishi bilan Click ham, Bank ham o'zi paydo bo'ladi (Click
   * pulni bankka o'tkazadi). Rahbar Bankni qo'lda ham qo'sha oladi.
   */
  private async ensurePlaces(manager: EntityManager, companyId: string, user?: AuthUser) {
    await this.resolver.singleton(manager, companyId, MoneyPlaceKind.CASH_DRAWER);
    await this.resolver.releaseOrphanedDrawers(manager, companyId);
    // Rahbar kassasi ODAM bo'yicha: sahifani ochgan rahbarniki ochiladi;
    // boshqa rolda — kamida bitta rahbar kassasi bo'lsin (topshirish nishoni).
    // Rahbar bo'lmay qolgan (ishdan ketgan, roli o'zgargan) odamning kassasi
    // EGASIZ qilinadi: aks holda undagi pulni hech kim boshqara olmasdi.
    // Egasiz rahbar kassasini har qanday rahbar boshqaradi (`canManagePlace`).
    await manager.query(
      `UPDATE money_places p
          SET user_id = NULL
        WHERE p.company_id = $1
          AND p.kind = 'owner_cash'
          AND p.user_id IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM users u
             WHERE u.id = p.user_id AND u.role = 'company_admin' AND u.is_active
          )`,
      [companyId],
    );
    if (user?.role === UserRole.COMPANY_ADMIN) {
      await this.resolver.ownerCashFor(manager, companyId, user.userId);
    } else {
      await this.resolver.defaultOwnerCash(manager, companyId);
    }
    for (const [account, kind] of [
      [LedgerAccount.CLICK, MoneyPlaceKind.CLICK],
      [LedgerAccount.RAHMAT, MoneyPlaceKind.RAHMAT],
    ] as const) {
      const used = await manager
        .createQueryBuilder(LedgerEntry, 'l')
        .where('l.company_id = :companyId', { companyId })
        .andWhere('l.account = :account', { account })
        .getExists();
      if (!used) continue;
      await this.activatePlace(manager, companyId, kind);
      await this.activatePlace(manager, companyId, MoneyPlaceKind.BANK);
    }
  }

  /** Bank yoki Click joyini ochadi (yo'q bo'lsa yaratadi, yopiq bo'lsa ochadi). */
  private async activatePlace(
    manager: EntityManager,
    companyId: string,
    kind: MoneyPlaceKind.BANK | MerchantPlaceKind,
  ): Promise<string> {
    const id = await this.resolver.singleton(manager, companyId, kind);
    await manager.update(MoneyPlace, { id, archivedAt: Not(IsNull()) }, { archivedAt: null });
    return id;
  }

  /**
   * «Rahbar kassasidagi pul sexdagi qutidami?» — qancha pul haqida so'raladi.
   *
   * 0-qoidagacha rahbar mijozdan o'zi naqd qabul qilardi va u «Rahbar
   * kassasi»ga yozilardi — holbuki peshtaxtadagi rahbar pulni QUTIGA
   * qo'yadi. Bunday korxonada daftar «rahbarda N so'm» deydi, quti esa
   * to'la: kassir birinchi kunni yopganda o'sha pul «ortiqcha» bo'lib
   * chiqadi. Taxmin qilinmaydi — rahbarning o'zidan BIR MARTA so'raladi.
   *
   * Summa — rahbar kassasiga to'g'ridan-to'g'ri TO'LOVDAN tushgan naqdning
   * sofi (kassir topshirgan pul bunga kirmaydi: u haqiqatan rahbarda),
   * hozirgi bo'sh puldan oshmaydi. 0 — so'raladigan narsa yo'q.
   */
  private async ownerMoveHint(
    manager: EntityManager,
    companyId: string,
    place: MoneyPlace,
    user: AuthUser,
    available: number,
  ): Promise<number> {
    if (
      place.kind !== MoneyPlaceKind.OWNER_CASH ||
      place.userId !== user.userId ||
      user.role !== UserRole.COMPANY_ADMIN ||
      place.moveHintResolvedAt ||
      available < 0.01
    ) {
      return 0;
    }
    const row = await manager
      .createQueryBuilder(LedgerEntry, 'l')
      .select('COALESCE(SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL)), 0)', 'net')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account = :cash', { cash: LedgerAccount.CASH })
      .andWhere('l.place_id = :placeId', { placeId: place.id })
      .andWhere('l.ref_type = :payment', { payment: LedgerRefType.PAYMENT })
      .getRawOne<{ net: string }>();
    const received = Number(row?.net ?? 0);
    return Math.max(0, Math.round(Math.min(received, available) * 100) / 100);
  }

  /**
   * Savolga javob. «Ha, qutida» — pul «Asosiy kassa»ga TOPSHIRILADI va
   * oddiy o'tkazma kabi kassir «Qabul qildim» deguncha kutadi (0-qoida:
   * qutini kassir sanaydi — rahbarning so'zi bilan o'zi o'tib ketmaydi).
   * «Yo'q, pul menda» — hech narsa ko'chmaydi. Ikkala holda savol yopiladi.
   */
  async answerOwnerMoveHint(placeId: string, inDrawer: boolean, user: AuthUser) {
    if (user.role !== UserRole.COMPANY_ADMIN) {
      throw new ForbiddenException('Buni faqat rahbar qila oladi');
    }
    const companyId = this.tenantService.requireCompanyId();
    const { amount, mainId } = await this.dataSource.transaction(async (manager) => {
      const place = await this.loadPlace(manager, companyId, placeId);
      if (place.kind !== MoneyPlaceKind.OWNER_CASH || place.userId !== user.userId) {
        throw new ForbiddenException('Bu savol faqat o‘z kassangiz uchun');
      }
      await this.lockPlace(manager, place.id);
      const balance = await this.ledger.cashBalanceOfPlace(manager, companyId, place.id);
      const pendingOut = await manager
        .createQueryBuilder(MoneyTransfer, 't')
        .select('COALESCE(SUM(CAST(t.amount AS DECIMAL)), 0)', 'total')
        .where('t.company_id = :companyId', { companyId })
        .andWhere('t.from_place_id = :placeId', { placeId: place.id })
        .andWhere('t.status = :st', { st: MoneyTransferStatus.PENDING })
        .getRawOne<{ total: string }>();
      const hint = await this.ownerMoveHint(
        manager,
        companyId,
        place,
        user,
        balance - Number(pendingOut?.total ?? 0),
      );
      return {
        amount: hint,
        mainId: await this.resolver.singleton(manager, companyId, MoneyPlaceKind.CASH_DRAWER),
      };
    });
    if (inDrawer && amount > 0) {
      await this.create(
        {
          fromPlaceId: placeId,
          toPlaceId: mainId,
          amount,
          note: 'Rahbar ilgari qabul qilgan pul — tsexdagi qutida turibdi',
        },
        user,
      );
    }
    // O'tkazma yaratilgandan KEYIN: u yiqilsa savol ochiq qoladi.
    await this.dataSource
      .getRepository(MoneyPlace)
      .update({ id: placeId, companyId }, { moveHintResolvedAt: new Date() });
    return this.list(user);
  }

  /** «Bank qo'shish» (rahbar) — korxonaning hisob raqami bor. */
  async addBank(user: AuthUser) {
    if (user.role !== UserRole.COMPANY_ADMIN) {
      throw new ForbiddenException('Bankni faqat rahbar qo‘sha oladi');
    }
    const companyId = this.tenantService.requireCompanyId();
    await this.dataSource.transaction((manager) =>
      this.activatePlace(manager, companyId, MoneyPlaceKind.BANK),
    );
    return this.list(user);
  }

  /**
   * Click → bank tushumi. Click yig'ilgan pulni komissiyani ushlab bankka
   * o'tkazadi: bankka TUSHGAN summa o'tkazma bo'lib, ushlangan komissiya
   * esa chiqim (`bank_fee`) bo'lib yoziladi — ikkalasi BITTA tranzaksiyada,
   * aks holda «pul o'tdi, komissiya yozilmadi» yarim holati chiqardi.
   * Ilgari Click qoldig'i cheksiz o'sib borar, komissiya esa hech qayerda
   * ko'rinmasdi.
   */
  async settleClick(
    input: {
      received: number;
      fee?: number;
      note?: string | null;
      /** Qaysi onlayn hisob; eski mijoz yubormaydi — Click. */
      kind?: MerchantPlaceKind;
    },
    user: AuthUser,
  ) {
    const kind = input.kind ?? MoneyPlaceKind.CLICK;
    if (user.role !== UserRole.COMPANY_ADMIN) {
      throw new ForbiddenException(`${MERCHANT_PLACE_NAME[kind]} tushumini faqat rahbar yozadi`);
    }
    const companyId = this.tenantService.requireCompanyId();
    const received = Math.round(Number(input.received) * 100) / 100;
    const fee = Math.round(Number(input.fee ?? 0) * 100) / 100;
    if (!(received >= 0) || !(fee >= 0) || received + fee <= 0) {
      throw new BadRequestException('Bankka tushgan summa yoki komissiyani kiriting');
    }
    const note = input.note?.trim() || null;

    await this.dataSource.transaction(async (manager) => {
      const clickId = await this.activatePlace(manager, companyId, kind);
      const bankId = await this.activatePlace(manager, companyId, MoneyPlaceKind.BANK);
      const [from, to] = await Promise.all([
        this.loadPlace(manager, companyId, clickId),
        this.loadPlace(manager, companyId, bankId),
      ]);
      if (received > 0) {
        const transfer = await manager.save(
          manager.create(MoneyTransfer, {
            companyId,
            fromPlaceId: from.id,
            toPlaceId: to.id,
            amount: received.toFixed(2),
            status: MoneyTransferStatus.PENDING,
            note,
            createdById: user.userId,
          }),
        );
        await this.applyConfirm(manager, transfer, from, to, user);
      }
      if (fee > 0) {
        const now = new Date();
        await this.periodLock.assertOpen(now, 'chiqim');
        const expense = await manager.save(
          manager.create(Expense, {
            companyId,
            amount: fee.toFixed(2),
            category: ExpenseCategory.BANK_FEE,
            note: note ?? `${MERCHANT_PLACE_NAME[kind]} komissiyasi`,
            spentAt: now,
            status: ExpenseStatus.APPROVED,
            paidBy: ExpensePaidBy.COMPANY_CASH,
            payerId: null,
            sourcePlaceId: from.id,
            reimbursedAt: null,
            reimbursedAmount: '0.00',
            reimbursementPaymentId: null,
            createdById: user.userId,
            createdByRole: user.role,
            reviewedById: user.userId,
            reviewedAt: now,
          }),
        );
        await this.ledger.postSource(
          manager,
          LedgerService.deriveFromExpense(expense, kind),
          { companyId, createdById: user.userId },
        );
      }
    });
    return this.list(user);
  }

  /**
   * Boshlang'ich qoldiqni kiritish yoki tuzatish (rahbar). Korxona tizimni
   * ishlata boshlaganda joyda allaqachon bo'lgan pul. Tuzatishda eski yozuv
   * teskari qilinadi (daftar o'chirilmaydi) va yangisi O'SHA sana bilan
   * yoziladi — aks holda qoldiq tuzatilgan kunga «ko'chib», kunlik yopishda
   * kirim bo'lib ko'rinardi.
   */
  async setOpening(placeId: string, amountInput: number, user: AuthUser) {
    if (user.role !== UserRole.COMPANY_ADMIN) {
      throw new ForbiddenException('Boshlang‘ich qoldiqni faqat rahbar kiritadi');
    }
    const companyId = this.tenantService.requireCompanyId();
    const amount = Math.round(Number(amountInput) * 100) / 100;
    if (!(amount >= 0)) {
      throw new BadRequestException("Summa manfiy bo'lmasligi kerak");
    }
    await this.dataSource.transaction(async (manager) => {
      const place = await this.loadPlace(manager, companyId, placeId);
      if (isMerchantPlace(place.kind)) {
        throw new BadRequestException(
          `${MERCHANT_PLACE_NAME[place.kind]} hisobiga boshlang‘ich qoldiq kiritilmaydi`,
        );
      }
      // Kun yopish bilan navbat: sanoq va boshlang'ich pul bir-birini ko'rsin.
      await this.lockClose(manager, companyId, place.id);
      await this.lockPlace(manager, place.id);
      // Kassa allaqachon SANALGAN bo'lsa bu pul sanoqda bor («ortiqcha» bo'lib
      // chiqqan). Naqdga yana qo'shilsa ikki marta hisoblanardi (34-holat):
      // sanoqqa kirgan qismi joyida qoladi, qolgani o'sha kun farqini izohlaydi.
      const closes =
        place.kind === MoneyPlaceKind.CASH_DRAWER
          ? await this.ledger.closeSpan(manager, companyId, place.id)
          : null;
      let inCash = amount;
      if (closes) {
        const posted = Number(place.openingBalance) - Number(place.openingCloseAmount);
        // Kiritilgandan keyin kassa sanalganmi: sanalmagan bo'lsa naqddagi
        // qism hech qaysi sanoqqa kirmagan — ikki marta yozilgani shu yerda ketadi.
        const counted =
          !!place.openingConfirmedAt && closes.lastClosedAt > place.openingConfirmedAt;
        inCash = place.openingCloseId || counted ? posted : 0;
      }
      const explained = Math.round((amount - inCash) * 100) / 100;
      // Boshlang'ich qoldiq — tizimgacha bo'lgan pul, ya'ni joyning BIRINCHI
      // harakatidan OLDIN turadi. Kiritilgan kun bilan yozilsa, undan oldingi
      // harakatlar tarixda manfiy qoldiq bo'lib ko'rinardi («−360 000» —
      // aslida pul bor edi, faqat hali yozilmagan edi). Naqdga tegmaydigan
      // yozuv esa ortiqcha chiqqan kunga tushadi — foyda o'sha oyda tuzaladi.
      const at =
        closes && !inCash
          ? LedgerService.closeExplainedAt(closes.first)
          : (place.openingAt ?? (await this.firstMovementBefore(manager, companyId, place)));
      place.openingBalance = amount.toFixed(2);
      place.openingCloseAmount = explained.toFixed(2);
      place.openingCloseId = explained ? closes!.first.id : null;
      place.openingById = amount > 0 ? user.userId : null;
      // 0 so'm ham javob: «kassa bo'sh edi». Birinchi kiritilgan payt qoladi.
      place.openingConfirmedAt ??= new Date();
      await this.repostOpening(
        manager,
        place,
        amount > 0 || explained ? at : null,
        user.userId,
        'Boshlang‘ich qoldiq tuzatildi',
      );
    });
    return this.list(user);
  }

  /**
   * Kun qayta ochildi: sanoq bekor, demak boshlang'ich pul yana ODDIY yozuv —
   * to'liq naqdda, birinchi harakatdan oldin (`CashCloseService.reopen`).
   */
  async openingBackToCash(manager: EntityManager, closeId: string, userId: string) {
    for (const place of await manager.find(MoneyPlace, { where: { openingCloseId: closeId } })) {
      place.openingCloseAmount = '0.00';
      place.openingCloseId = null;
      const at =
        Number(place.openingBalance) > 0
          ? await this.firstMovementBefore(manager, place.companyId, place)
          : null;
      await this.repostOpening(
        manager,
        place,
        at,
        userId,
        'Kun qayta ochildi — boshlang‘ich pul oddiy yozuvga qaytdi',
      );
    }
  }

  /** Eski yozuvni o'z sanasida teskari qilib, joyning hozirgi holatini yozadi. */
  private async repostOpening(
    manager: EntityManager,
    place: MoneyPlace,
    at: Date | null,
    userId: string,
    note: string,
  ) {
    const opts = { companyId: place.companyId, createdById: userId };
    await this.ledger.reverseByRef(manager, LedgerRefType.MONEY_PLACE, place.id, {
      ...opts,
      occurredAt: place.openingAt ?? at ?? new Date(),
      entryType: LedgerEntryType.OPENING,
      note,
    });
    place.openingAt = at;
    const saved = await manager.save(MoneyPlace, place);
    await this.ledger.postSource(manager, LedgerService.deriveFromOpening(saved), opts);
  }

  /** Joyning birinchi daftar harakatidan 1 soniya oldin; harakat yo'q — hozir. */
  private async firstMovementBefore(
    manager: EntityManager,
    companyId: string,
    place: MoneyPlace,
  ): Promise<Date> {
    const { account, placeId } = LedgerService.sourceLine(place.id, place.kind);
    const main =
      place.kind === MoneyPlaceKind.CASH_DRAWER &&
      !place.userId &&
      place.id === (await this.resolver.singleton(manager, companyId, MoneyPlaceKind.CASH_DRAWER));
    const qb = manager
      .createQueryBuilder(LedgerEntry, 'l')
      .select('MIN(l.occurred_at)', 'first')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account = :account', { account })
      .andWhere('l.ref_type != :self', { self: LedgerRefType.MONEY_PLACE });
    if (placeId) {
      qb.andWhere(main ? '(l.place_id = :placeId OR l.place_id IS NULL)' : 'l.place_id = :placeId', {
        placeId,
      });
    }
    const first = (await qb.getRawOne<{ first: Date | null }>())?.first;
    return first ? new Date(new Date(first).getTime() - 1000) : new Date();
  }

  private async accountBalance(
    manager: EntityManager,
    companyId: string,
    account: 'bank' | 'click' | 'rahmat',
  ) {
    const row = await manager
      .createQueryBuilder()
      .select(
        'COALESCE(SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL)), 0)',
        'bal',
      )
      .from('ledger_entries', 'l')
      .where('l.company_id = :companyId', { companyId })
      .andWhere('l.account = :account', { account })
      .getRawOne<{ bal: string }>();
    return Number(row?.bal ?? 0);
  }

  /**
   * Faol kartalar ro'yxati — kartaga o'tkazmani kiritadigan HAR KIM uchun
   * (haydovchi, kassir, operator): mijoz qaysi kartaga o'tkazganini tanlaydi.
   * Balans ATAYLAB qaytmaydi — u faqat «Kassalar» sahifasida, huquq bilan.
   */
  async activeCards() {
    const companyId = this.tenantService.requireCompanyId();
    const rows = await this.dataSource.getRepository(MoneyPlace).find({
      where: { companyId, kind: MoneyPlaceKind.CARD, archivedAt: IsNull() },
      relations: ['user'],
      order: { createdAt: 'ASC' },
    });
    return rows.map((c) => ({ id: c.id, name: c.name, userName: c.user?.fullName ?? null }));
  }

  private async cardBalances(manager: EntityManager, companyId: string) {
    const rows = await manager
      .createQueryBuilder()
      .select('l.place_id', 'placeId')
      .addSelect('COALESCE(SUM(CAST(l.debit AS DECIMAL) - CAST(l.credit AS DECIMAL)), 0)', 'bal')
      .from('ledger_entries', 'l')
      .where('l.company_id = :companyId', { companyId })
      .andWhere("l.account = 'card'")
      .groupBy('l.place_id')
      .getRawMany<{ placeId: string | null; bal: string }>();
    return new Map(rows.filter((r) => r.placeId).map((r) => [r.placeId!, Number(r.bal)]));
  }

  /**
   * Karta qo'shish/tahrirlash — faqat rahbar. Karta qo'lda ochiladi
   * (kassalardan farqli): qaysi kartalar ishlatilishini korxona o'zi biladi.
   * O'chirilmaydi — arxivlanadi: daftarda uning tarixi turibdi.
   */
  /**
   * Qo'lda ochiladigan pul joyi — karta yoki QO'SHIMCHA naqd kassa
   * (ikkinchi kassir stoli, filial). Asosiy kassa, rahbar kassasi va bank
   * o'zi ochiladi va bu yerdan yaratilmaydi.
   */
  async saveCard(
    input: { id?: string; name: string; userId?: string | null; archived?: boolean },
    user: AuthUser,
    kind: MoneyPlaceKind.CARD | MoneyPlaceKind.CASH_DRAWER = MoneyPlaceKind.CARD,
  ) {
    if (user.role !== UserRole.COMPANY_ADMIN) {
      throw new ForbiddenException('Buni faqat rahbar qila oladi');
    }
    const companyId = this.tenantService.requireCompanyId();
    const name = input.name?.trim();
    if (!name) throw new BadRequestException('Karta nomini kiriting');
    return this.dataSource.transaction(async (manager) => {
      if (input.userId) {
        const owner = await manager.findOne(User, {
          where: { id: input.userId, companyId },
          select: { id: true, role: true },
        });
        if (!owner) throw new BadRequestException('Xodim topilmadi');
        // Naqd kassaga — faqat kassir (pulni u qabul qiladi, kunni u yopadi);
        // kartani rahbar ham ushlab tura oladi.
        const allowed = kind === MoneyPlaceKind.CASH_DRAWER ? DRAWER_HOLDER_ROLES : MONEY_PLACE_HOLDER_ROLES;
        if (!allowed.includes(owner.role)) {
          throw new BadRequestException(
            kind === MoneyPlaceKind.CASH_DRAWER
              ? 'Naqd kassaga faqat kassir mas’ul bo‘la oladi'
              : 'Kartaga faqat rahbar yoki kassir mas’ul bo‘la oladi',
          );
        }
      }
      let card: MoneyPlace;
      if (input.id) {
        const found = await manager.findOne(MoneyPlace, {
          where: { id: input.id, companyId, kind },
        });
        // Asosiy kassa (nomsiz, egasiz) qo'lda tahrirlanmaydi.
        if (!found || (kind === MoneyPlaceKind.CASH_DRAWER && !found.name)) {
          throw new NotFoundException('Topilmadi');
        }
        card = found;
      } else {
        card = manager.create(MoneyPlace, { companyId, kind, archivedAt: null });
      }
      // Pulli joy arxivlanmaydi: pul «yo'qolib» qolardi (ro'yxatdan ham,
      // «Korxonadagi jami pul»dan ham). Avval topshiriladi. Ilgari faqat
      // kassa tekshirilardi — karta puli bilan arxivlanib ketardi.
      if (input.archived && card.id && !card.archivedAt) {
        const bal =
          kind === MoneyPlaceKind.CASH_DRAWER
            ? await this.ledger.cashBalanceOfPlace(manager, companyId, card.id)
            : ((await this.cardBalances(manager, companyId)).get(card.id) ?? 0);
        if (Math.abs(bal) >= CENT) {
          throw new BadRequestException(
            kind === MoneyPlaceKind.CASH_DRAWER
              ? 'Kassada pul bor — avval uni boshqa kassaga topshiring, keyin yoping'
              : 'Kartada pul bor — avval uni boshqa joyga o‘tkazing, keyin arxivlang',
          );
        }
        // Kutilayotgan o'tkazma arxivdagi joyga osilib qolmasin: uni na
        // qabul qilib, na bekor qilib bo'lardi, beruvchining puli esa
        // «yo'lda» bo'lib abadiy band turardi.
        const pending = await manager.count(MoneyTransfer, {
          where: [
            { companyId, status: MoneyTransferStatus.PENDING, fromPlaceId: card.id },
            { companyId, status: MoneyTransferStatus.PENDING, toPlaceId: card.id },
          ],
        });
        if (pending) {
          throw new BadRequestException(
            'Bu joyda qabul kutayotgan o‘tkazma bor — avval uni yakunlang',
          );
        }
      }
      if (kind === MoneyPlaceKind.CASH_DRAWER && input.userId && !input.archived) {
        const taken = await manager.findOne(MoneyPlace, {
          where: { companyId, kind, userId: input.userId, archivedAt: IsNull() },
          select: { id: true },
        });
        if (taken && taken.id !== card.id) {
          throw new BadRequestException('Bu xodim allaqachon boshqa kassaga mas’ul');
        }
      }
      card.name = name.slice(0, 80);
      card.userId = input.userId ?? null;
      if (input.archived !== undefined) {
        card.archivedAt = input.archived ? new Date() : null;
      }
      const saved = await manager.save(MoneyPlace, card);
      return { id: saved.id, kind: saved.kind, name: saved.name, userId: saved.userId };
    });
  }

  async loadPlace(manager: EntityManager, companyId: string, id: string, allowArchived = false) {
    const place = await manager.findOne(MoneyPlace, { where: { id, companyId } });
    if (!place || (place.archivedAt && !allowArchived)) {
      throw new NotFoundException('Kassa topilmadi');
    }
    return place;
  }

  /** Bir kassadan bir vaqtda ikki o'tkazma bo'sh puldan oshib ketmasin. */
  async lockPlace(manager: EntityManager, placeId: string) {
    await this.ledger.lockCashPlace(manager, placeId);
  }

  /** `CashCloseService` ham shu qulfni oladi: kunlar zanjiri bitta kassa bo'yicha navbatda. */
  async lockClose(manager: EntityManager, companyId: string, placeId: string) {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `cash_close:${companyId}:${placeId}`,
    ]);
  }

  private async lockPending(manager: EntityManager, companyId: string, id: string) {
    const t = await manager.findOne(MoneyTransfer, {
      where: { id, companyId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!t) throw new NotFoundException('O‘tkazma topilmadi');
    if (t.status !== MoneyTransferStatus.PENDING) {
      throw new BadRequestException('Bu o‘tkazma allaqachon yakunlangan');
    }
    return t;
  }

  private async findOne(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    return this.transferRepo.findOne({ where: { id, companyId } });
  }
}

function toRef(p: MoneyPlace): PlaceRef {
  return { kind: p.kind, userId: p.userId };
}

function placeLabelData(p: MoneyPlace, sharedOwnerCash: boolean) {
  return { id: p.id, kind: p.kind, name: p.name, userName: placeUserName(p, sharedOwnerCash) };
}
