import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationCategory } from '../../common/enums';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { User } from '../../entities/user.entity';
import type { RoutedNotification } from '../notifications/notification.types';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import { actorLabelUz } from '../notifications/notification-actor';

type VehicleRef = { id: string; name: string; plateNumber: string | null };
type Person = { id: string; fullName: string; role?: string | null };

/**
 * Davlat raqami raqam lavhasidagidek bo'linadi (`85A141AA` → `85 A 141 AA`,
 * yuridik shaxs `01123ABC` → `01 123 ABC`) — ekrandagi `formatPlate` bilan
 * bir xil qoida; boshqa shakl o'zgarmaydi.
 */
export function plateText(raw: string): string {
  const p = raw.replace(/[\s-]+/g, '').toUpperCase();
  const priv = /^(\d{2})([A-Z])(\d{3})([A-Z]{2})$/.exec(p);
  if (priv) return `${priv[1]} ${priv[2]} ${priv[3]} ${priv[4]}`;
  const legal = /^(\d{2})(\d{3})([A-Z]{3})$/.exec(p);
  if (legal) return `${legal[1]} ${legal[2]} ${legal[3]}`;
  return p;
}

/** «Damas · 01 A 123 BC» — rahbar mashinani raqamidan ham taniydi. */
const vehicleLabel = (v: VehicleRef) => (v.plateNumber ? `${v.name} · ${plateText(v.plateNumber)}` : v.name);

/** Toshkent vaqti «HH:MM» (Telegram/push va ilova matni uchun bir xil). */
function clockUz(at: Date): string {
  const d = new Date(at.getTime() + 5 * 3600_000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

const employeeData = (p: Person) => ({
  employee: p.fullName,
  ...(p.role ? { employeeRole: p.role } : {}),
});

/**
 * Mashina bildirishnomalari (mavzu `vehicles`). Auditoriya — «Mashinalarni
 * boshqarish» huquqi borlar (`VEHICLE_MANAGE`), operator emas: u mashina
 * haqida qaror qilmaydi (huquq berilgan bo'lsa keladi). Uch xil:
 * - QAROR / shubha — darajasiz, doim keladi: tracker quvvatdan uzildi
 *   (kimdir o'chirgan bo'lishi mumkin), ish vaqtidan tashqari yurish;
 * - KUZATUV — «muammo» darajasi (`watch`): tracker jim, tezlik oshdi,
 *   yo'ldagi haydovchi mashinasiz qoldi;
 * - haydovchining O'ZIGA: tezlik oshdi (bajaruvchi nusxasi), mashinasini
 *   boshqa odam oldi.
 * Xabar yuborilmasa amal yiqilmaydi — nuqta/navbat allaqachon yozilgan.
 * Takrorlanmaslik — `notification_reminders` kaliti.
 */
@Injectable()
export class VehicleNotifier {
  private readonly logger = new Logger(VehicleNotifier.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  /** Bir marta yuborish belgisi; allaqachon bor bo'lsa `false`. */
  async claim(companyId: string, reminderKey: string): Promise<boolean> {
    try {
      await this.reminderRepo.insert({ companyId, reminderKey });
      return true;
    } catch {
      return false;
    }
  }

  private async person(companyId: string, id: string | null | undefined): Promise<Person | null> {
    if (!id) return null;
    const u = await this.userRepo.findOne({
      where: { id, companyId },
      select: ['id', 'fullName', 'role'],
    });
    return u ? { id: u.id, fullName: u.fullName, role: u.role } : null;
  }

  private async send(
    companyId: string,
    recipients: string[],
    base: Omit<RoutedNotification, 'recipientId' | 'category'>,
    actorId?: string | null,
  ): Promise<void> {
    const ids = [...new Set(recipients)];
    if (ids.length === 0) return;
    try {
      await this.notifications.deliver(
        companyId,
        ids.map((recipientId) => ({ recipientId, category: NotificationCategory.SYSTEM, ...base })),
        [],
        actorId,
      );
    } catch (err) {
      this.logger.error(`Mashina xabari yuborilmadi (${base.type})`, err as Error);
    }
  }

  private managers(companyId: string, except?: string | null) {
    return this.recipients
      .vehicleManagers(companyId)
      .then((ids) => ids.filter((id) => id !== except));
  }

  /** Tracker quvvatdan uzildi — o'g'irlik yoki ataylab o'chirish belgisi. */
  async powerCut(companyId: string, vehicle: VehicleRef, at: Date) {
    if (!(await this.claim(companyId, `vehiclePowerCut:${vehicle.id}:${at.toISOString()}`))) return;
    const label = vehicleLabel(vehicle);
    const time = clockUz(at);
    await this.send(companyId, await this.managers(companyId), {
      type: 'vehicle_power_cut',
      title: `${label}: tracker quvvatdan uzildi`,
      body: `Vaqt: ${time} · Kimdir trackerni o'chirgan bo'lishi mumkin`,
      data: { msg: 'vehicle_power_cut', url: `/vehicles/${vehicle.id}`, vehicle: label, time },
    });
  }

  /** Tracker uzoq jim — bitta jimlikka bitta xabar. */
  async offline(companyId: string, vehicle: VehicleRef, trackerRowId: string, since: Date, minutes: number) {
    if (!(await this.claim(companyId, `vehicleOffline:${trackerRowId}:${since.toISOString()}`))) return;
    const label = vehicleLabel(vehicle);
    const time = clockUz(since);
    await this.send(companyId, await this.managers(companyId), {
      type: 'vehicle_offline',
      watch: true,
      title: `${label}: trackerdan signal yo'q`,
      body: `Oxirgi signal: ${time}`,
      data: { msg: 'vehicle_offline', url: `/vehicles/${vehicle.id}`, vehicle: label, time, minutes },
    });
  }

  /**
   * Tezlik chegarasidan oshdi. Rahbarlarga — kuzatuv nusxasi, haydovchining
   * O'ZIGA — bajaruvchi nusxasi (u o'zini o'chira olmaydi).
   */
  async overspeed(
    companyId: string,
    vehicle: VehicleRef,
    driverId: string | null,
    speed: number,
    limit: number,
    at: Date,
  ) {
    const label = vehicleLabel(vehicle);
    const time = clockUz(at);
    const driver = await this.person(companyId, driverId);
    const who = driver ? actorLabelUz(driver.role, driver.fullName) : null;
    const data = {
      msg: 'vehicle_overspeed',
      url: `/vehicles/${vehicle.id}`,
      vehicle: label,
      speed,
      limit,
      time,
      ...(driver ? employeeData(driver) : {}),
    };
    const title = `${label}: ${speed} km/soat (chegara ${limit})`;
    const body = [`Vaqt: ${time}`, who && `Haydovchi: ${who}`].filter(Boolean).join(' · ');
    await this.send(companyId, await this.managers(companyId, driverId), {
      type: 'vehicle_overspeed',
      watch: true,
      title,
      body,
      data,
    });
    if (driver) {
      await this.send(companyId, [driver.id], { type: 'vehicle_overspeed', title, body, data });
    }
  }

  /** Mashina ish vaqtidan tashqari yurdi — kuniga bir marta (claim chaqiruvchida). */
  async afterHours(
    companyId: string,
    vehicle: VehicleRef,
    driverId: string | null,
    at: Date,
    hours: { from: string; to: string },
  ) {
    const label = vehicleLabel(vehicle);
    const time = clockUz(at);
    const driver = await this.person(companyId, driverId);
    const who = driver ? actorLabelUz(driver.role, driver.fullName) : null;
    await this.send(companyId, await this.managers(companyId, driverId), {
      type: 'vehicle_after_hours',
      title: `${label} ish vaqtidan tashqari yuryapti`,
      body: [
        `Vaqt: ${time}`,
        `Ish vaqti: ${hours.from}–${hours.to}`,
        who ? `Haydovchi: ${who}` : 'Haydovchi belgilanmagan',
      ].join(' · '),
      data: {
        msg: driver ? 'vehicle_after_hours' : 'vehicle_after_hours_nodriver',
        url: `/vehicles/${vehicle.id}`,
        vehicle: label,
        time,
        start: hours.from,
        end: hours.to,
        ...(driver ? employeeData(driver) : {}),
      },
    });
  }

  /**
   * Kechqurun bazaga qaytmagan mashinalar — korxonaga BITTA ro'yxat
   * (darajasiz: o'g'irlik yoki shaxsiy ishga olib ketish belgisi). Har
   * mashina o'z qatorida, bazadan qancha uzoqda va oxirgi signal vaqti —
   * eskirgan signal (tracker jim) «joyi noma'lum» deb o'qilsin.
   */
  async notReturned(
    companyId: string,
    away: { vehicle: VehicleRef; awayM: number; lastFixAt: Date }[],
    time: string,
    now: Date,
  ) {
    const km = (m: number) =>
      m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
    const line = (a: (typeof away)[number]) => {
      const stale = now.getTime() - a.lastFixAt.getTime() > 30 * 60_000;
      return `${vehicleLabel(a.vehicle)} — ${km(a.awayM)}${stale ? ` · signal ${clockUz(a.lastFixAt)}` : ''}`;
    };
    await this.send(companyId, await this.managers(companyId), {
      type: 'vehicle_not_returned',
      title: `${away.length} ta mashina bazaga qaytmagan`,
      body: away.map((a) => `• ${line(a)}`).join('\n'),
      data: {
        msg: 'vehicle_not_returned',
        url: away.length === 1 ? `/vehicles/${away[0].vehicle.id}` : '/vehicles?view=map',
        count: away.length,
        time,
        // Ro'yxat — `people` shaklida (har qator alohida, ilovada ham).
        people: away.map((a) => ({ name: line(a) })),
      },
    });
  }

  /**
   * Dvigatel bloklash / yoqish buyrug'i yuborildi. Darajasiz — doim keladi:
   * mashinani to'xtatish butun huquqli jamoaga ko'rinsin (amal qilgan
   * odamning o'ziga emas). Haydovchiga ham — mashinasi nega o't olmayotganini
   * bilsin. Sarlavha «yuborildi» deydi: tracker tasdig'i hali kelmagan.
   */
  async engineCommand(
    companyId: string,
    vehicle: VehicleRef,
    action: 'stop' | 'resume',
    channel: 'gprs' | 'sms',
    actorId: string,
    reason: string | null,
    driverId: string | null,
  ) {
    const actor = await this.person(companyId, actorId);
    if (!actor) return;
    const label = vehicleLabel(vehicle);
    const who = actorLabelUz(actor.role, actor.fullName);
    const stop = action === 'stop';
    const recipients = [
      ...(await this.recipients.vehicleEngineControllers(companyId)),
      ...(driverId ? [driverId] : []),
    ].filter((id) => id !== actorId);
    await this.send(
      companyId,
      recipients,
      {
        type: stop ? 'vehicle_engine_stopped' : 'vehicle_engine_resumed',
        title: stop
          ? `${label}: dvigatelni bloklash buyrug'i yuborildi`
          : `${label}: dvigatelni yoqish buyrug'i yuborildi`,
        body: [
          `Kim: ${who}`,
          channel === 'sms' && 'SMS orqali',
          reason && `Sabab: ${reason}`,
        ]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: `${stop ? 'vehicle_engine_stopped' : 'vehicle_engine_resumed'}${channel === 'sms' ? '_sms' : ''}`,
          url: `/vehicles/${vehicle.id}`,
          vehicle: label,
          ...employeeData(actor),
          ...(reason ? { reason } : {}),
        },
      },
      actorId,
    );
  }

  /**
   * Haydovchi mashinani so'rayapti. Hozirgi / doimiy haydovchiga —
   * bajaruvchi nusxasi («Berdim» shu odamdan kutiladi, ilovada tugma);
   * rahbarlarga — QAROR, darajasiz (ular ham tasdiqlay oladi). Xabar
   * so'rov sababini aytadi: band, begona, uzoqda yoki joyi aniqlanmagan.
   */
  async handoverRequested(
    companyId: string,
    vehicle: VehicleRef,
    req: { id: string; requesterId: string; block: string; distanceM: number | null; note: string | null },
    approvers: { doers: string[]; managers: string[] },
  ) {
    const requester = await this.person(companyId, req.requesterId);
    if (!requester) return;
    const label = vehicleLabel(vehicle);
    const who = actorLabelUz(requester.role, requester.fullName);
    const distance =
      req.distanceM == null
        ? null
        : req.distanceM < 1000
          ? `${Math.round(req.distanceM / 10) * 10} m`
          : `${(req.distanceM / 1000).toFixed(1).replace('.', ',')} km`;
    const msg =
      req.block === 'far'
        ? 'vehicle_handover_request_far'
        : req.block === 'noLocation'
          ? 'vehicle_handover_request_noloc'
          : req.block === 'trackerStale'
            ? 'vehicle_handover_request_stale'
            : 'vehicle_handover_request';
    const reasonUz =
      req.block === 'far'
        ? `Mashinadan ${distance} uzoqda`
        : req.block === 'noLocation'
          ? 'Joyi aniqlanmadi'
          : req.block === 'trackerStale'
            ? 'Mashina trackeri jim — joyni tekshirib bo‘lmadi'
            : null;
    const base = {
      type: 'vehicle_handover_request',
      title: `${who} mashina so‘rayapti`,
      body: [`Mashina: ${label}`, reasonUz, req.note && `Izoh: ${req.note}`]
        .filter(Boolean)
        .join(' · '),
      data: {
        msg,
        vehicle: label,
        requestId: req.id,
        ...employeeData(requester),
        ...(distance ? { distance } : {}),
        ...(req.note ? { note: req.note } : {}),
      },
    };
    await this.send(companyId, approvers.doers, { ...base, data: { ...base.data, url: '/tasks' } }, req.requesterId);
    await this.send(
      companyId,
      approvers.managers,
      { ...base, data: { ...base.data, url: `/vehicles/${vehicle.id}` } },
      req.requesterId,
    );
  }

  /** So'rov hal bo'ldi — so'ragan haydovchiga (berildi / rad etildi / javobsiz qoldi). */
  async handoverDecided(
    companyId: string,
    vehicle: VehicleRef,
    requesterId: string,
    status: 'approved' | 'rejected' | 'expired',
    deciderId: string | null,
    note: string | null,
  ) {
    const decider = await this.person(companyId, deciderId);
    const label = vehicleLabel(vehicle);
    const who = decider ? actorLabelUz(decider.role, decider.fullName) : null;
    const title =
      status === 'approved'
        ? `${label} endi sizda`
        : status === 'rejected'
          ? `${label} so‘rovingiz rad etildi`
          : `${label} so‘rovingizga javob bo‘lmadi`;
    await this.send(
      companyId,
      [requesterId],
      {
        type: 'vehicle_handover_decided',
        title,
        body: [who && `Kim: ${who}`, note && `Izoh: ${note}`].filter(Boolean).join(' · '),
        data: {
          msg: `vehicle_handover_${status}`,
          url: '/tasks',
          vehicle: label,
          ...(decider ? employeeData(decider) : {}),
          ...(note ? { note } : {}),
        },
      },
      deciderId,
    );
  }

  /** Rahbar haydovchiga mashina biriktirdi — o'ziga, sababi bilan. */
  async assignedByManager(companyId: string, vehicle: VehicleRef, driverId: string, actorId: string, reason: string) {
    const actor = await this.person(companyId, actorId);
    const label = vehicleLabel(vehicle);
    await this.send(
      companyId,
      [driverId],
      {
        type: 'vehicle_assigned',
        title: `Sizga ${label} biriktirildi`,
        body: [actor && `Kim: ${actorLabelUz(actor.role, actor.fullName)}`, reason && `Sabab: ${reason}`]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: 'vehicle_assigned',
          url: '/tasks',
          vehicle: label,
          ...(actor ? employeeData(actor) : {}),
          ...(reason ? { reason } : {}),
        },
      },
      actorId,
    );
  }

  /**
   * Haydovchi mashinani bazadan TASHQARIDA topshirdi. Mashina endi «bo'sh»
   * ko'rinadi va uni keyingi odam so'ramasdan oladi — qayerda qolgani
   * rahbarga ma'lum bo'lsin. «Muammo» darajasi (kuzatuvchi): odatda bu
   * hamkasbga yo'lda berish, lekin shaxsiy ishga olib ketish ham bo'lishi mumkin.
   */
  async releasedAway(companyId: string, vehicle: VehicleRef, driverId: string, awayM: number) {
    const driver = await this.person(companyId, driverId);
    const label = vehicleLabel(vehicle);
    const distance =
      awayM < 1000 ? `${Math.round(awayM / 10) * 10} m` : `${(awayM / 1000).toFixed(1).replace('.', ',')} km`;
    const who = driver ? actorLabelUz(driver.role, driver.fullName) : 'Haydovchi';
    await this.send(
      companyId,
      await this.managers(companyId, driverId),
      {
        type: 'vehicle_released_away',
        watch: true,
        title: `${who} mashinani bazadan tashqarida topshirdi`,
        body: [`Mashina: ${label}`, `Bazadan ${distance} uzoqda`].join(' · '),
        data: {
          msg: 'vehicle_released_away',
          url: `/vehicles/${vehicle.id}`,
          vehicle: label,
          distance,
          ...(driver ? employeeData(driver) : {}),
        },
      },
      driverId,
    );
  }

  /**
   * Mashinani boshqa haydovchi oldi (yoki unga biriktirildi). Ajratilgan
   * haydovchiga — har doim; rahbarlarga — faqat u YO'LDA bo'lsa
   * (`roadOrders > 0`): yuklangan gilam mashinasiz qolgan bo'lishi mumkin.
   * Oddiy almashinuv rahbarga shovqin bo'lardi.
   */
  async taken(
    companyId: string,
    vehicle: VehicleRef,
    previousDriverId: string,
    newDriverId: string | null,
    actorId: string,
    roadOrders: number,
    reason: string | null = null,
  ) {
    const [prev, next] = await Promise.all([
      this.person(companyId, previousDriverId),
      this.person(companyId, newDriverId),
    ]);
    if (!prev) return;
    const label = vehicleLabel(vehicle);
    const nextWho = next ? actorLabelUz(next.role, next.fullName) : null;
    if (previousDriverId !== actorId) {
      await this.send(
        companyId,
        [prev.id],
        {
          type: 'vehicle_taken',
          title: `${label} endi sizda emas`,
          body: [nextWho ? `Oldi: ${nextWho}` : 'Mashina bo‘shatildi', reason && `Sabab: ${reason}`]
            .filter(Boolean)
            .join(' · '),
          data: {
            msg: next ? 'vehicle_taken' : 'vehicle_taken_released',
            url: '/tasks',
            vehicle: label,
            ...(next ? employeeData(next) : {}),
            ...(reason ? { reason } : {}),
          },
        },
        actorId,
      );
    }
    if (roadOrders <= 0) return;
    const prevWho = actorLabelUz(prev.role, prev.fullName);
    await this.send(
      companyId,
      await this.managers(companyId, actorId),
      {
        type: 'vehicle_driver_conflict',
        watch: true,
        title: `${prevWho} mashinasiz qoldi`,
        body: [
          `Mashina: ${label}`,
          nextWho && `Oldi: ${nextWho}`,
          `Yo'ldagi buyurtmalar: ${roadOrders} ta`,
        ]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: 'vehicle_driver_conflict',
          url: `/vehicles/${vehicle.id}`,
          vehicle: label,
          count: roadOrders,
          ...employeeData(prev),
          ...(next ? { holderName: next.fullName, holderRole: next.role ?? undefined } : {}),
        },
      },
      actorId,
    );
  }
}
