import { CompanyFeaturesService } from '../../common/services/company-features.service';
import {
  attendanceOn,
  rulesOn,
  trackingFromFor,
  userScheduleOn,
  withEnabledChange,
  withHoursChange,
  withUserScheduleChange,
} from '../../common/settings/attendance-history';
import { leaveOn, returnDateOf } from '../../common/settings/attendance-leave';
import type { AttendanceBreak } from '../../common/settings/attendance-rules';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'crypto';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  Between,
  In,
  IsNull,
  LessThan,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { BUSINESS_UTC_OFFSET_MINUTES } from '../../common/utils/date-range.util';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import {
  photoRetentionDays,
  activityDayShift,
  addDays,
  arrivalWorkDate,
  isOvernight,
  NEXT_SHIFT_LEAD_MINUTES,
  scheduledEndAt,
  clockOf,
  minuteOfDayOf,
  atMinuteOf,
  isWorkedUnmarked,
  checkoutReminderDue,
  checkInGate,
  checkInGateMessage,
  CHECK_IN_REQUIRED_CODE,
  earlyLeaveMinutesFor,
  isAttendanceTracked,
  hasOwnHours,
  isLocationBound,
  isWorkDay,
  isInsideWorkshop,
  judgeLocation,
  locationRejection,
  lateMinutesFor,
  resolveAttendanceRules,
  resolveDayState,
  resolveSchedule,
  sanitizeUserSchedule,
  isOpenCheckIn,
  kioskStep,
  type KioskStep,
  trackingStartDate,
  workDateOf,
  workedMinutes,
  isCheckoutMistake,
  type AttendanceDayVerdict,
  type AttendanceDirection,
  type AttendanceRules,
  type AttendanceSource,
  type GeoFix,
  type ResolvedSchedule,
} from '../../common/settings/attendance-rules';
import { AttendanceChallenge } from '../../entities/attendance-challenge.entity';
import {
  AttendanceEvent,
  type AttendanceEventState,
} from '../../entities/attendance-event.entity';
import { AttendancePhoto } from '../../entities/attendance-photo.entity';
import {
  AttendanceRecord,
  type AttendanceMarkMeta,
} from '../../entities/attendance-record.entity';
import { Company } from '../../entities/company.entity';
import { EmploymentPeriod } from '../../entities/employment-period.entity';
import { User } from '../../entities/user.entity';
import { FaceAuthService } from '../face-auth/face-auth.service';
import {
  isEmployedOn,
  openSpan,
  type EmploymentSpan,
} from '../payroll/employment';
import { closeOpenVehicleShift } from '../driver-tracking/vehicle-shift';
import { endDriverDuty, startDriverDuty } from '../driver-tracking/driver-duty';
import { AttendanceNotifier } from './attendance-notifier.service';
import { loadLeaves, type LeaveRow } from './leave-days.query';
import { toStoredFacePhoto } from '../face-auth/face-photo';
import {
  FACE_CHALLENGE_ACTIONS,
  FACE_CHALLENGE_MAX_ATTEMPTS,
  FACE_CHALLENGE_TTL_MS,
  FACE_REJECT_MESSAGES,
  isSecurityReject,
  judgeChallenge,
  type FaceChallengeAction,
} from '../face-auth/face-rules';
import type {
  ReviewAttendanceDto,
  UpdateAttendanceSettingsDto,
  UpsertAttendanceRecordDto,
} from './dto/attendance.dto';

/**
 * Ketish shu vaqt ichidagi ochiq kelishga yoziladi. Undan eski ochiq yozuv —
 * ketishni unutgan kun: yangi kunga ulanmaydi, rahbar tuzatadi.
 */
const OPEN_RECORD_MAX_MS = 48 * 60 * 60_000;
/** Ta'tildan qaytish kunini topish uchun oldinga qaraladigan kunlar. */
const LEAVE_LOOKAHEAD_DAYS = 400;
/** Tabel bir so'rovda shuncha kundan ko'p emas. */
const TIMESHEET_MAX_DAYS = 62;

export interface AttendanceRecordView {
  id: string;
  userId: string;
  workDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  checkInSource: AttendanceSource | null;
  checkOutSource: AttendanceSource | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  workedMinutes: number | null;
  breaks: AttendanceBreak[];
  reviewStatus: string;
  reviewReasons: string[];
  /** Sex nuqtasigacha masofa (metr) — joy yozilgan va sex joyi sozlangan bo'lsa. */
  checkInDistance: number | null;
  checkOutDistance: number | null;
  /**
   * QAYERDAN belgilangani (telefon). Joyi tekshirilmaydigan lavozimda ham
   * to'ladi: «joy yoziladi» degan va'da ekranda ko'rinishi uchun — ilgari u
   * faqat bazada yotardi (foydalanuvchi topgan).
   */
  checkInPlace: AttendancePlace | null;
  checkOutPlace: AttendancePlace | null;
  absenceKind: string | null;
  /** Kelmagan kunning izohi (yoki eski yozuvlardagi umumiy izoh). */
  note: string | null;
  /** Qo'lda kiritilgan vaqtning O'Z sababi, kim va qachon. */
  checkInEdit: AttendanceEditInfo | null;
  checkOutEdit: AttendanceEditInfo | null;
  /** Belgilash surati (bor va saqlanish muddati o'tmagan bo'lsa). */
  checkInPhotoId: string | null;
  checkOutPhotoId: string | null;
  edited: boolean;
}

export interface AttendancePlace {
  lat: number;
  lng: number;
  accuracy: number | null;
  /** Sex nuqtasigacha, metr (sex joyi sozlangan bo'lsa). */
  distance: number | null;
  /** Belgilash paytidagi hukm; eski yozuvlarda yo'q. */
  zone: 'in' | 'out' | null;
}

export interface AttendanceEditInfo {
  note: string | null;
  byName: string | null;
  at: string | null;
}

export interface AttendanceDayView extends AttendanceDayVerdict {
  workDate: string;
  /** Bayram nomi — shu kun korxona bayrami bo'lsa. */
  holiday: string | null;
  /**
   * Jadval bo'yicha ish kunimi. Holatdan ALOHIDA: dam olish kuni kelib
   * ishlagan odamning holati «keldi», lekin kun baribir dam olish kuni —
   * tuzatish oynasi unda «kelmadi» tanlovini bermaydi.
   */
  workDay: boolean;
  /**
   * Belgilamasdan ishlagan: kelgani yozilmagan, lekin tizimda amali bor.
   * «Bugun» ham, oy ham SHUNDAN o'qiydi — bir kun ikki xil sanalmasin.
   */
  workedUnmarked: boolean;
  /** Tizimdagi birinchi amal — rahbar kelgan vaqtini shundan taxmin qiladi. */
  firstActivityAt: string | null;
  /** Shu kunni qoplagan ta'til (kelgan kunda ham — odam erta chiqqan). */
  leave: AttendanceDayLeave | null;
  record: AttendanceRecordView | null;
}

export interface AttendanceDayLeave {
  id: string;
  kind: string;
  from: string;
  to: string;
  paid: boolean | null;
  /** Ta'tildan keyingi birinchi ish kuni. */
  returnsOn: string | null;
}

/** Davrdagi xodim va uning ishlagan davrlari. */
interface StaffMember {
  user: User;
  spans: EmploymentSpan[];
  /**
   * Bloklangan, lekin ishdan bo'shatilmagan: qachon bloklangani yozilmaydi,
   * shuning uchun oxirgi yozuvidan keyingi kunlar sanalmaydi.
   */
  countedUntil: string | null;
  leaves: LeaveRow[];
}

interface CompanyAttendance {
  company: Company;
  rules: AttendanceRules;
  /** Sanoq shu kundan (ish boshlangach yoqilgan bo'lsa — ertasidan). */
  enabledFrom: string | null;
  /** Modul yoqilgan kun — undan oldingi kunlarda ko'rsatadigan narsa yo'q. */
  enabledDate: string | null;
}

/**
 * Davomat: belgilash, kun taxtasi, tabel va qo'lda tuzatish.
 *
 * Hukmlar bu yerda EMAS — `common/settings/attendance-rules.ts` (jadval,
 * joy, kun holati) va `face-auth/face-rules.ts` (yuz). Servis faqat o'qiydi,
 * yozadi va ikkalasini ulaydi.
 *
 * Telefon ham, korxonadagi qurilma ham yozuvni BITTA joydan yozadi
 * (`mark`) — aks holda «kech qoldi» ikki usulda ikki xil hisoblanardi.
 */
/** «18:00» — kun boshidan daqiqa. */
function clockOfMinute(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);

  constructor(
    @InjectRepository(AttendanceRecord)
    private readonly recordRepo: Repository<AttendanceRecord>,
    @InjectRepository(AttendanceChallenge)
    private readonly challengeRepo: Repository<AttendanceChallenge>,
    @InjectRepository(AttendancePhoto)
    private readonly photoRepo: Repository<AttendancePhoto>,
    @InjectRepository(AttendanceEvent)
    private readonly eventRepo: Repository<AttendanceEvent>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(EmploymentPeriod)
    private readonly periodRepo: Repository<EmploymentPeriod>,
    private readonly faceAuth: FaceAuthService,
    private readonly domainAudit: DomainAuditService,
    private readonly notifier: AttendanceNotifier,
    private readonly features: CompanyFeaturesService,
  ) {}

  // ── Umumiy ──────────────────────────────────────────────────────────────

  async loadCompany(companyId: string): Promise<CompanyAttendance> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');
    const rules = resolveAttendanceRules(company.attendanceRules);
    this.photoRetention.set(companyId, company.attendancePhotoRetentionDays);
    return {
      company,
      rules,
      enabledFrom: company.attendanceEnabledAt
        ? trackingStartDate(company.attendanceEnabledAt, rules)
        : null,
      // Qayta yoqilgan bo'lsa ham eng birinchi davrgacha varaqlansin.
      enabledDate: company.attendanceEnabledAt
        ? [
            workDateOf(company.attendanceEnabledAt),
            ...(company.attendanceHistory?.enabled ?? [])
              .map((e) => e.from)
              .filter((from) => from > '1970-01-01'),
          ].sort()[0]
        : null,
    };
  }

  private requireCompany(user: AuthUser): string {
    if (!user.companyId) throw new ForbiddenException('Korxona topilmadi');
    return user.companyId;
  }

  private assertEnabled(ctx: CompanyAttendance) {
    if (!ctx.company.attendanceEnabled) {
      throw new BadRequestException('Davomat bu korxonada yoqilmagan');
    }
  }

  /** Belgilash joyi — telefonda belgilangan va joy kelgan bo'lsa. */
  private placeOf(meta: AttendanceMarkMeta | null): AttendancePlace | null {
    if (!meta || typeof meta.lat !== 'number' || typeof meta.lng !== 'number') {
      return null;
    }
    return {
      lat: meta.lat,
      lng: meta.lng,
      accuracy: meta.accuracy ?? null,
      distance: meta.distance ?? null,
      zone: meta.zone ?? null,
    };
  }

  toView(r: AttendanceRecord): AttendanceRecordView {
    return {
      id: r.id,
      userId: r.userId,
      workDate: r.workDate,
      checkInAt: r.checkInAt?.toISOString() ?? null,
      checkOutAt: r.checkOutAt?.toISOString() ?? null,
      checkInSource: r.checkInSource,
      checkOutSource: r.checkOutSource,
      lateMinutes: r.lateMinutes,
      earlyLeaveMinutes: r.earlyLeaveMinutes,
      workedMinutes: workedMinutes(r.checkInAt, r.checkOutAt, r.breaks ?? []),
      breaks: r.breaks ?? [],
      reviewStatus: r.reviewStatus,
      reviewReasons: r.reviewReasons ?? [],
      checkInDistance: r.checkInMeta?.distance ?? null,
      checkOutDistance: r.checkOutMeta?.distance ?? null,
      checkInPlace: this.placeOf(r.checkInMeta),
      checkOutPlace: this.placeOf(r.checkOutMeta),
      absenceKind: r.absenceKind,
      note: r.note,
      checkInEdit: this.editInfo(r.checkInSource, r.checkInMeta, r.note),
      checkOutEdit: this.editInfo(r.checkOutSource, r.checkOutMeta, r.note),
      checkInPhotoId: this.livePhotoId(r.companyId, r.checkInMeta, r.checkInAt),
      checkOutPhotoId: this.livePhotoId(r.companyId, r.checkOutMeta, r.checkOutAt),
      edited: Boolean(r.editedAt),
    };
  }

  // ── Belgilash surati ────────────────────────────────────────────────────

  /**
   * Korxonaning surat saqlash muddati (kun). `toView` sinxron va korxonani
   * yuklamaydi, shuning uchun qiymat `loadCompany` da eslab qolinadi; hali
   * yuklanmagan bo'lsa — standart. Suratni O'CHIRISH esa bazadagi qiymat
   * bo'yicha (`purgeExpired`), xotiraga qaramaydi.
   */
  private readonly photoRetention = new Map<string, number>();

  private photoDays(companyId: string): number {
    return photoRetentionDays(this.photoRetention.get(companyId));
  }

  private photoCutoff(companyId: string): Date {
    return new Date(Date.now() - this.photoDays(companyId) * 24 * 60 * 60_000);
  }

  private livePhotoId(
    companyId: string,
    meta: AttendanceMarkMeta | null,
    at: Date | null,
  ): string | null {
    return meta?.photoId &&
      at &&
      at.getTime() > this.photoCutoff(companyId).getTime()
      ? meta.photoId
      : null;
  }

  /** Kichraytirilgan, EXIF'siz nusxa; xato bo'lsa `null` (belgilash yiqilmaydi). */
  async shrinkPhoto(image: Buffer | undefined | null): Promise<Buffer | null> {
    if (!image) return null;
    try {
      return await toStoredFacePhoto(image);
    } catch (err) {
      this.logger.warn(`Davomat surati tayyorlanmadi: ${String(err)}`);
      return null;
    }
  }

  /** Suratni saqlaydi; xato bo'lsa `null` — belgilash baribir yozilgan. */
  private async savePhoto(
    record: AttendanceRecord,
    side: AttendanceDirection,
    photo: Buffer,
  ): Promise<string | null> {
    try {
      const saved = await this.photoRepo.save(
        this.photoRepo.create({
          companyId: record.companyId,
          recordId: record.id,
          side,
          photo,
        }),
      );
      return saved.id;
    } catch (err) {
      // Surat — dalil, belgilashning sharti emas: xodim baribir belgilangan.
      this.logger.error(
        `Davomat surati saqlanmadi (${record.id})`,
        err as Error,
      );
      return null;
    }
  }

  /** Surat — faqat rahbar va menejerga (controller `@Roles`), o'z korxonasi. */
  async photo(companyId: string, photoId: string): Promise<Buffer | null> {
    const row = await this.photoRepo
      .createQueryBuilder('p')
      .addSelect('p.photo')
      .where('p.id = :photoId', { photoId })
      .andWhere('p.companyId = :companyId', { companyId })
      .andWhere('p.createdAt > :cutoff', {
        cutoff: this.photoCutoff(companyId),
      })
      .getOne();
    return row?.photo ?? null;
  }

  // ── Tarix ───────────────────────────────────────────────────────────────

  private stateOf(r: AttendanceRecord | null): AttendanceEventState {
    return {
      checkInAt: r?.checkInAt?.toISOString() ?? null,
      checkOutAt: r?.checkOutAt?.toISOString() ?? null,
      absenceKind: r?.absenceKind ?? null,
    };
  }

  /**
   * Tarixga yozadi — davomatni o'zgartiradigan HAR yo'l shuni chaqiradi.
   * Xato amalni yiqitmaydi (yozuv allaqachon saqlangan), lekin logga tushadi.
   */
  private async logEvent(input: {
    record: Pick<AttendanceRecord, 'companyId' | 'userId' | 'workDate'> & {
      id: string | null;
    };
    type: string;
    actor: { id: string | null; name: string | null };
    source?: AttendanceSource | null;
    before?: AttendanceEventState | null;
    after?: AttendanceEventState | null;
    note?: string | null;
    photoId?: string | null;
  }): Promise<void> {
    try {
      await this.eventRepo.save(
        this.eventRepo.create({
          companyId: input.record.companyId,
          userId: input.record.userId,
          workDate: input.record.workDate,
          recordId: input.record.id,
          type: input.type,
          actorId: input.actor.id,
          actorName: input.actor.name,
          source: input.source ?? null,
          before: input.before ?? null,
          after: input.after ?? null,
          note: input.note ?? null,
          photoId: input.photoId ?? null,
        }),
      );
    } catch (err) {
      this.logger.error(
        `Davomat tarixi yozilmadi (${input.type})`,
        err as Error,
      );
    }
  }

  /** Bir akkauntga sutkada shundan ko'p rad etilgan urinish SURATI saqlanmaydi. */
  private static readonly REJECTED_PHOTOS_PER_DAY = 5;

  /**
   * Yuz MOS KELMAGAN urinish (birovning hisobida belgilashga urinish).
   * Faqat xavfsizlik sababida chaqiriladi — sifat xatosi («yuz topilmadi»)
   * bu yerga kelmaydi. Kadr DALIL: tarixga yoziladi (kuniga cheklangan
   * sonda) va rahbar/menejerga xabar ketadi. Belgilash esa rad etilgan.
   */
  async recordRejectedAttempt(input: {
    companyId: string;
    user: User;
    source: AttendanceSource;
    reason: string;
    frame: Buffer | undefined | null;
  }): Promise<void> {
    try {
      const now = new Date();
      const workDate = workDateOf(now);
      const withPhoto = await this.eventRepo.count({
        where: {
          userId: input.user.id,
          workDate,
          type: 'face_rejected',
          photoId: Not(IsNull()),
        },
      });
      let photoId: string | null = null;
      if (withPhoto < AttendanceService.REJECTED_PHOTOS_PER_DAY) {
        const photo = await this.shrinkPhoto(input.frame);
        if (photo) {
          const saved = await this.photoRepo.save(
            this.photoRepo.create({
              companyId: input.companyId,
              recordId: null,
              side: 'in',
              photo,
            }),
          );
          photoId = saved.id;
        }
      }
      await this.logEvent({
        record: {
          id: null,
          companyId: input.companyId,
          userId: input.user.id,
          workDate,
        },
        type: 'face_rejected',
        // Kim urinib ko'rgani NOMA'LUM — aynan shuni surat ko'rsatadi.
        actor: { id: null, name: null },
        source: input.source,
        note: input.reason,
        photoId,
      });
      await this.notifier.faceRejected(
        input.companyId,
        input.user,
        workDate,
        Math.floor(minuteOfDayOf(now) / 60),
      );
    } catch (err) {
      this.logger.error('Rad etilgan davomat urinishi yozilmadi', err as Error);
    }
  }

  /** Bir xodimning bir kuni — hamma hodisa, eskisidan yangisiga. */
  async history(
    companyId: string,
    userId: string,
    workDate: string,
    options: { withPhotos: boolean } = { withPhotos: true },
  ) {
    const events = await this.eventRepo.find({
      where: { companyId, userId, workDate },
      order: { createdAt: 'ASC' },
    });
    const cutoff = this.photoCutoff(companyId).getTime();
    return events.map((e) => ({
      id: e.id,
      at: e.createdAt.toISOString(),
      type: e.type,
      actorName: e.actorName,
      self: e.actorId === e.userId,
      source: e.source,
      before: e.before,
      after: e.after,
      note: e.note,
      photoId:
        options.withPhotos && e.photoId && e.createdAt.getTime() > cutoff
          ? e.photoId
          : null,
    }));
  }

  /** Muddati o'tgan suratlar va ishlatilmagan sinovlar tozalanadi. */
  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async purgeExpired(): Promise<void> {
    // Har korxona O'Z muddati bo'yicha — bitta so'rovda.
    await this.photoRepo.query(
      `DELETE FROM attendance_photos p
        USING companies c
        WHERE c.id = p.company_id
          AND p.created_at < now() - make_interval(days => c.attendance_photo_retention_days)`,
    );
    await this.challengeRepo.delete({
      createdAt: LessThan(new Date(Date.now() - 24 * 60 * 60_000)),
    });
  }

  /**
   * Qo'lda kiritilgan vaqtning izi. Eski yozuvlarda sabab umumiy `note` da
   * turadi — o'sha zaxira bo'lib o'qiladi.
   */
  private editInfo(
    source: AttendanceSource | null,
    meta: AttendanceMarkMeta | null,
    legacyNote: string | null,
  ): AttendanceEditInfo | null {
    if (source !== 'manual') return null;
    return {
      note: meta?.note ?? legacyNote ?? null,
      byName: meta?.editedByName ?? null,
      at: meta?.editedAt ?? null,
    };
  }

  /** Hali yopilmagan kelish — «ketdim» shunga yoziladi. */
  /** Hali yopilmagan kelish — «ketdim» shunga yoziladi (`isOpenCheckIn`). */
  private async openRecord(
    userId: string,
    now: Date,
  ): Promise<AttendanceRecord | null> {
    const candidates = await this.recordRepo.find({
      where: {
        userId,
        checkInAt: MoreThan(new Date(now.getTime() - OPEN_RECORD_MAX_MS)),
        checkOutAt: IsNull(),
        reviewStatus: Not('rejected'),
      },
      order: { checkInAt: 'DESC' },
    });
    return candidates.find((r) => isOpenCheckIn(r, now)) ?? null;
  }

  /**
   * Shu kuni xodim sanaladimi: davomat yoqilgan va u tizimda bor edi. Ish
   * boshlangach qo'shilgan xodimning birinchi kuni sanalmaydi — yoqilgan
   * kundagi qoida bilan bir xil (`trackingStartDate`): ertalab u hali
   * tizimda yo'q edi, «kelmadi» deyish yolg'on.
   */
  private isCounted(ctx: CompanyAttendance, user: User, date: string): boolean {
    const hired = trackingStartDate(
      user.createdAt,
      this.scheduleOn(ctx, user, workDateOf(user.createdAt)),
    );
    return (
      date >= hired &&
      attendanceOn(ctx.company.attendanceHistory, ctx.enabledFrom, date)
    );
  }

  /** O'SHA KUNDA amal qilgan jadval (`attendance-history.ts`). */
  private scheduleOn(
    ctx: CompanyAttendance,
    user: User,
    date: string,
  ): ResolvedSchedule {
    return resolveSchedule(
      rulesOn(ctx.company.attendanceHistory, ctx.rules, date),
      userScheduleOn(
        user.attendanceScheduleHistory,
        user.attendanceSchedule,
        date,
      ),
    );
  }

  /**
   * Shu kun atrofidagi ta'tillar. Oldinga ham olinadi: «qachon chiqadi»
   * ulanib ketgan keyingi ta'tilni o'tkazib yuborishi kerak.
   */
  private leavesAround(user: User, date: string): Promise<LeaveRow[]> {
    return loadLeaves(
      this.recordRepo.manager,
      user.companyId as string,
      date,
      addDays(date, LEAVE_LOOKAHEAD_DAYS),
      [user.id],
    );
  }

  /** Kelish qaysi ish kuniga yoziladi va o'sha kunning yozuvi. */
  private async arrivalDay(
    userId: string,
    schedule: ResolvedSchedule,
    now: Date,
  ): Promise<{ workDate: string; record: AttendanceRecord | null }> {
    const today = workDateOf(now);
    const yesterday = addDays(today, -1);
    const records = await this.recordRepo.find({
      where: { userId, workDate: In([yesterday, today]) },
    });
    const of = (d: string) => records.find((r) => r.workDate === d) ?? null;
    const workDate = arrivalWorkDate({
      schedule,
      now,
      yesterday: of(yesterday),
    });
    return { workDate, record: of(workDate) };
  }

  private dayView(input: {
    ctx: CompanyAttendance;
    member: StaffMember;
    workDate: string;
    now: Date;
    record: AttendanceRecord | null;
    firstActivityAt?: Date | null;
  }): AttendanceDayView {
    const { ctx, member, workDate, now, record } = input;
    const { user } = member;
    const schedule = this.scheduleOn(ctx, user, workDate);
    const off =
      !this.isCounted(ctx, user, workDate) ||
      !isAttendanceTracked(
        user.role,
        userScheduleOn(
          user.attendanceScheduleHistory,
          user.attendanceSchedule,
          workDate,
        ),
      ) ||
      !isEmployedOn(member.spans, workDate) ||
      (member.countedUntil !== null && workDate > member.countedUntil);
    const leave = leaveOn(member.leaves, workDate);
    const verdict = resolveDayState({
      workDate,
      now,
      schedule,
      trackedFrom: null,
      off,
      onLeave: leave !== null,
      record,
    });
    const firstAt = input.firstActivityAt ?? null;
    const holiday = schedule.holidays?.includes(workDate)
      ? (schedule.holidayNames?.[workDate] ?? '')
      : null;
    return {
      workDate,
      holiday,
      workDay: isWorkDay(schedule, workDate),
      ...verdict,
      workedUnmarked: isWorkedUnmarked(verdict.state, firstAt !== null),
      firstActivityAt: firstAt?.toISOString() ?? null,
      leave: leave
        ? {
            id: leave.id,
            kind: leave.kind,
            from: leave.fromDate,
            to: leave.toDate,
            paid: leave.paid,
            returnsOn: returnDateOf(schedule, leave.toDate, member.leaves),
          }
        : null,
      record: record ? this.toView(record) : null,
    };
  }

  // ── Xodimning o'zi ──────────────────────────────────────────────────────

  /** Xodim ekrani: bugun belgilaganmi, keyingi qadam nima. */
  async me(actor: AuthUser) {
    const companyId = this.requireCompany(actor);
    const ctx = await this.loadCompany(companyId);
    const user = await this.userRepo.findOne({
      where: { id: actor.userId, companyId },
    });
    const tracked =
      ctx.company.attendanceEnabled &&
      Boolean(user) &&
      isAttendanceTracked(user!.role, user!.attendanceSchedule);
    if (!user || !tracked) {
      return {
        enabled: ctx.company.attendanceEnabled,
        tracked: false as const,
      };
    }

    const now = new Date();
    const open = await this.openRecord(user.id, now);
    const schedule = resolveSchedule(ctx.rules, user.attendanceSchedule);
    const { workDate, record } = open
      ? { workDate: open.workDate, record: open }
      : await this.arrivalDay(user.id, schedule, now);
    const leaves = await this.leavesAround(user, workDate);

    return {
      enabled: true,
      tracked: true as const,
      phoneAllowed: ctx.rules.methods.phone,
      kioskAllowed: ctx.rules.methods.kiosk,
      hasFace: await this.faceAuth.hasProfile(user.id),
      engineReady: this.faceAuth.engineReady(),
      next: (open ? 'out' : 'in') as AttendanceDirection,
      locationChecked:
        Boolean(ctx.rules.location) &&
        this.locationBound(ctx, user),
      // Sex nuqtasi — ekran «sexdan qancha uzoqdasiz» ni yuz qadamlaridan
      // OLDIN ko'rsatishi uchun (hukm baribir serverda). Joyi tekshirilmaydigan
      // xodimga berilmaydi.
      workshop:
        ctx.rules.location &&
        this.locationBound(ctx, user)
          ? ctx.rules.location
          : null,
      // Joy mos kelmasa belgilash rad etiladimi — mijoz joy aniqlanguncha
      // kutadi va ruxsat yo'q bo'lsa darrov aytadi (qaror baribir serverda).
      locationRequired:
        Boolean(ctx.rules.location) &&
        this.locationBound(ctx, user) &&
        ctx.rules.locationMode === 'strict',
      schedule: {
        workStart: schedule.workStart,
        workEnd: schedule.workEnd,
        graceMinutes: schedule.graceMinutes,
        workDays: schedule.workDays,
        // Eslatma kartasi qachondan chiqadi — korxona sozlamasi.
        reminderLeadMinutes: ctx.rules.reminderLeadMinutes,
      },
      day: this.dayView({
        ctx,
        member: {
          user,
          // O'zi kirib turgan xodim — hozir ishlayapti.
          spans: [{ startedOn: '0001-01-01', endedOn: null }],
          countedUntil: null,
          leaves,
        },
        workDate,
        now,
        record,
      }),
    };
  }

  /**
   * «Kelmasdan ish boshlab bo'lmaydi» (korxona sozlamasi,
   * `rules.requireCheckIn`). Ish BOSHLANADIGAN nuqtalardan chaqiriladi —
   * faqat ishni O'ZI boshlayotgan odam uchun (boshqani tayinlash, ishni
   * tugatish, buyurtma ochish va to'lov to'silmaydi). Hukm —
   * `checkInGate`.
   */
  async assertCanStartWork(companyId: string, userId: string): Promise<void> {
    const ctx = await this.loadCompany(companyId);
    if (!ctx.company.attendanceEnabled || !ctx.rules.requireCheckIn) return;
    const user = await this.userRepo.findOne({ where: { id: userId, companyId } });
    if (!user || !ctx.rules.checkInRoles.includes(user.role)) return;

    const now = new Date();
    const schedule = resolveSchedule(ctx.rules, user.attendanceSchedule);
    const open = await this.openRecord(user.id, now);
    const { workDate, record: todayRecord } = await this.arrivalDay(
      user.id,
      schedule,
      now,
    );
    const block = checkInGate({
      enabled: true,
      rules: ctx.rules,
      role: user.role,
      schedule: user.attendanceSchedule,
      countedWorkDay:
        isWorkDay(schedule, workDate) &&
        this.isCounted(ctx, user, workDate) &&
        // Ta'tildan erta chiqqan odam to'silmaydi — bugun u kutilmagan edi.
        !leaveOn(await this.leavesAround(user, workDate), workDate),
      canCheckIn:
        this.faceAuth.engineReady() && (await this.faceAuth.hasProfile(user.id)),
      open: Boolean(open),
      checkedOutToday: Boolean(
        todayRecord?.checkInAt &&
          todayRecord.checkOutAt &&
          todayRecord.reviewStatus !== 'rejected',
      ),
    });
    if (block) {
      // Kod bilan: web uni ushlab, xato o'rniga belgilash oynasini ochadi.
      throw new BadRequestException({
        statusCode: 400,
        message: checkInGateMessage(block),
        code: CHECK_IN_REQUIRED_CODE,
        reason: block,
      });
    }
  }

  /** Shu xodimning joyi tekshiriladimi: shaxsiy qoida > lavozim sozlamasi. */
  private locationBound(
    ctx: CompanyAttendance,
    user: Pick<User, 'role' | 'attendanceSchedule'>,
  ): boolean {
    return isLocationBound(
      user.role,
      ctx.rules.locationFreeRoles,
      user.attendanceSchedule?.location,
    );
  }

  /** Telefonda belgilash — 1-qadam: tasodifiy buyruqli sinov. */
  /**
   * Qat'iy rejimda joy mos kelmasa belgilash RAD ETILADI (`locationRejection`).
   * Ikki joyda chaqiriladi: sinov ochilishida (odam yuz qadamlarini bekorga
   * o'tmasin) va yozishdan oldin (hukm shu yerda — mijozga ishonilmaydi).
   */
  private assertLocation(ctx: CompanyAttendance, user: User, geo: GeoFix | null) {
    const verdict = judgeLocation({
      location: ctx.rules.location,
      role: user.role,
      geo,
      freeRoles: ctx.rules.locationFreeRoles,
      override: user.attendanceSchedule?.location,
    });
    const message = locationRejection({
      mode: ctx.rules.locationMode,
      reasons: verdict.reasons,
      distance: verdict.distance,
      accuracy: geo?.accuracy ?? null,
    });
    if (message) throw new BadRequestException(message);
  }

  async openChallenge(actor: AuthUser, geo?: GeoFix | null) {
    const companyId = this.requireCompany(actor);
    const ctx = await this.loadCompany(companyId);
    this.assertEnabled(ctx);
    if (!ctx.rules.methods.phone) {
      throw new BadRequestException(
        'Telefonda belgilash o‘chirilgan — korxonadagi qurilmadan belgilang.',
      );
    }
    const user = await this.trackedUser(companyId, actor.userId);
    // Joy yuborilgan bo'lsa — darrov tekshiriladi. Yuborilmagan (eski mijoz)
    // bo'lsa yakuniy tekshiruv baribir `checkByPhone` da.
    if (geo) this.assertLocation(ctx, user, geo);
    if (!this.faceAuth.engineReady()) {
      throw new ServiceUnavailableException(
        'Yuz modeli serverda o‘rnatilmagan. Administratorga murojaat qiling.',
      );
    }
    if (!(await this.faceAuth.hasProfile(user.id))) {
      throw new ForbiddenException(
        'Yuzingiz tizimga kiritilmagan. Rahbaringizga murojaat qiling.',
      );
    }
    const action =
      FACE_CHALLENGE_ACTIONS[randomInt(FACE_CHALLENGE_ACTIONS.length)];
    const saved = await this.challengeRepo.save(
      this.challengeRepo.create({
        companyId,
        userId: user.id,
        kind: 'phone',
        action,
        expiresAt: new Date(Date.now() + FACE_CHALLENGE_TTL_MS),
      }),
    );
    return { id: saved.id, action, expiresAt: saved.expiresAt.toISOString() };
  }

  /**
   * Telefonda belgilash — 2-qadam. Yuz o'tmasa yozuv YO'Q (qayta urinadi);
   * yuz o'tib joy shubhali bo'lsa yozuv bor, lekin rahbar ko'rib chiqadi.
   *
   * Xato 401 EMAS, 400: 401 ni mijoz «sessiya tugadi» deb o'qib, xodimni
   * tizimdan chiqarib yuborardi.
   */
  async checkByPhone(
    actor: AuthUser,
    input: {
      challengeId: string;
      direction: AttendanceDirection;
      front?: Buffer;
      action?: Buffer;
      geo: GeoFix | null;
    },
  ) {
    const companyId = this.requireCompany(actor);
    if (!input.front || !input.action) {
      throw new BadRequestException('Ikkala kadr ham yuborilishi kerak');
    }
    const ctx = await this.loadCompany(companyId);
    this.assertEnabled(ctx);
    const user = await this.trackedUser(companyId, actor.userId);
    // Urinish sanalishidan OLDIN: joy mos kelmasa yuz urinishi kuymasin.
    this.assertLocation(ctx, user, input.geo);

    // Atomar: urinish kadr tahlilidan OLDIN sanaladi (og'ir model chaqiruvini
    // cheksiz takrorlab bo'lmasin) — kirish sinovi bilan bir xil.
    const raw: unknown = await this.challengeRepo.query(
      `UPDATE attendance_challenges
          SET attempts = attempts + 1
        WHERE id = $1
          AND user_id = $2
          AND kind = 'phone'
          AND consumed_at IS NULL
          AND expires_at > now()
          AND attempts < $3
      RETURNING id, action, attempts`,
      [input.challengeId, user.id, FACE_CHALLENGE_MAX_ATTEMPTS],
    );
    const rows = (
      Array.isArray(raw) && Array.isArray(raw[0]) ? raw[0] : raw
    ) as Array<{ id: string; action: string; attempts: number }>;
    const row = rows[0];
    if (!row) {
      throw new BadRequestException(
        'Tasdiqlash muddati tugadi. Qaytadan boshlang.',
      );
    }

    const enrolled = await this.faceAuth.embeddingOf(user.id);
    if (!enrolled) {
      throw new ForbiddenException(
        'Yuzingiz tizimga kiritilmagan. Rahbaringizga murojaat qiling.',
      );
    }
    const [front, action] = await Promise.all([
      this.faceAuth.analyzeFrame(input.front),
      this.faceAuth.analyzeFrame(input.action),
    ]);
    const verdict = judgeChallenge({
      front,
      action,
      challenge: row.action as FaceChallengeAction,
      enrolled,
    });
    if (!verdict.ok) {
      const last = row.attempts >= FACE_CHALLENGE_MAX_ATTEMPTS;
      if (last) await this.consume(row.id);
      if (isSecurityReject(verdict.reason)) {
        await this.recordRejectedAttempt({
          companyId,
          user,
          source: 'phone',
          reason: verdict.reason,
          frame: input.front,
        });
      }
      const message = FACE_REJECT_MESSAGES[verdict.reason];
      throw new BadRequestException(
        last ? `${message} Urinishlar tugadi — qaytadan boshlang.` : message,
      );
    }
    await this.consume(row.id);

    return this.mark({
      ctx,
      user,
      direction: input.direction,
      source: 'phone',
      geo: input.geo,
      meta: { similarity: Number(verdict.similarity.toFixed(3)) },
      // To'g'ri qaragan kadr — yuz eng yaxshi ko'rinadigani.
      photo: await this.shrinkPhoto(input.front),
    });
  }

  private async consume(id: string) {
    await this.challengeRepo.update({ id }, { consumedAt: new Date() });
  }

  async trackedUser(companyId: string, userId: string): Promise<User> {
    const user = await this.userRepo.findOne({
      where: { id: userId, companyId, isActive: true },
    });
    if (!user) throw new NotFoundException('Xodim topilmadi');
    if (!isAttendanceTracked(user.role, user.attendanceSchedule)) {
      throw new BadRequestException('Bu xodimdan davomat so‘ralmaydi');
    }
    return user;
  }

  /** Xodim uchun keyingi qadam — qurilma ham shuni so'raydi. */
  async nextDirection(userId: string): Promise<AttendanceDirection> {
    return (await this.openRecord(userId, new Date())) ? 'out' : 'in';
  }

  /**
   * Qurilmadagi keyingi qadam (`kioskStep`): kelish, ketish yoki «yaqinda
   * belgilangan — hech narsa yozilmaydi».
   */
  async kioskStepFor(
    user: User,
    rules: AttendanceRules,
    now = new Date(),
  ): Promise<KioskStep> {
    const open = await this.openRecord(user.id, now);
    const day = open
      ? null
      : await this.arrivalDay(
          user.id,
          resolveSchedule(rules, user.attendanceSchedule),
          now,
        );
    return kioskStep({
      open,
      lastCheckOutAt: day?.record?.checkOutAt ?? null,
      now,
      repeatMinutes: rules.repeatMinutes,
    });
  }

  /**
   * Yozuvni yozadigan YAGONA joy (telefon va qurilma). Yuz allaqachon
   * tasdiqlangan; bu yerda vaqt, jadval va joy.
   */
  async mark(input: {
    ctx: CompanyAttendance;
    user: User;
    direction: AttendanceDirection;
    source: AttendanceSource;
    geo: GeoFix | null;
    meta?: AttendanceMarkMeta;
    /** Belgilash surati — allaqachon kichraytirilgan (`shrinkPhoto`). */
    photo?: Buffer | null;
  }) {
    const { ctx, user, direction, source, geo } = input;
    const now = new Date();
    const schedule = resolveSchedule(ctx.rules, user.attendanceSchedule);
    // Qurilma joyidan qimirlamaydi — joy faqat telefonda hukm qilinadi.
    const location =
      source === 'phone'
        ? judgeLocation({
            location: ctx.rules.location,
            role: user.role,
            geo,
            freeRoles: ctx.rules.locationFreeRoles,
            override: user.attendanceSchedule?.location,
          })
        : { reasons: [], distance: null };
    const meta: AttendanceMarkMeta = {
      ...(geo ? { lat: geo.lat, lng: geo.lng, accuracy: geo.accuracy } : {}),
      ...(location.distance !== null ? { distance: location.distance } : {}),
      // Hukm qilinmaydigan lavozimda ham yoziladi — iz ko'rinib tursin.
      ...(geo && ctx.rules.location
        ? { zone: isInsideWorkshop(ctx.rules.location, geo) ? 'in' : 'out' }
        : {}),
      ...input.meta,
    };
    const flags = location.reasons.map((r) => `${direction}:${r}`);

    let record: AttendanceRecord;
    let resumed = false;
    let returned = false;
    let before: AttendanceEventState = this.stateOf(null);
    let leave: LeaveRow | null = null;

    if (direction === 'in') {
      const { workDate, record: existing } = await this.arrivalDay(
        user.id,
        schedule,
        now,
      );
      before = this.stateOf(existing);
      if (
        existing?.checkInAt &&
        !existing.checkOutAt &&
        existing.reviewStatus !== 'rejected'
      ) {
        throw new BadRequestException(
          'Bugun ishga kelganingiz allaqachon belgilangan.',
        );
      }
      if (
        existing?.checkInAt &&
        existing.checkOutAt &&
        existing.reviewStatus !== 'rejected'
      ) {
        // Tezda qaytsa — xato bosilgan «ketdim», ketish izsiz bekor qilinadi.
        // Keyinroq qaytsa — haqiqiy qaytish: oradagi vaqt tanaffus bo'ladi va
        // ishlangan vaqtga kirmaydi. Ikkalasida ham kun kelgan vaqtidan davom
        // etadi (kechikish qayta hisoblanmaydi).
        const left = existing.checkOutAt;
        returned = !isCheckoutMistake(left, now);
        if (returned) {
          existing.breaks = [
            ...(existing.breaks ?? []),
            { from: left.toISOString(), to: now.toISOString() },
          ];
        }
        existing.checkOutAt = null;
        existing.checkOutSource = null;
        existing.checkOutMeta = null;
        existing.earlyLeaveMinutes = 0;
        // Bekor bo'lgan ketishning shubhasi ham ketadi; qaytish joyi esa
        // o'zi hukm qilinadi. Ilgari uzoqdan «qaytdim» degan odamga «rahbar
        // ko'rib chiqadi» deyilar, rahbarga esa hech narsa bormasdi.
        existing.reviewReasons = [
          ...new Set([
            ...(existing.reviewReasons ?? []).filter(
              (r) => !r.startsWith('out:'),
            ),
            ...flags,
          ]),
        ];
        if (flags.length > 0) {
          existing.reviewStatus = 'pending';
          existing.reviewedById = null;
          existing.reviewedAt = null;
        } else if (
          existing.reviewStatus === 'pending' &&
          existing.reviewReasons.length === 0
        ) {
          existing.reviewStatus = 'none';
        }
        record = existing;
        resumed = true;
      } else {
        record =
          existing ??
          this.recordRepo.create({
            companyId: ctx.company.id,
            userId: user.id,
            workDate,
          });
        record.checkInAt = now;
        record.checkInSource = source;
        record.checkInMeta = meta;
        record.checkOutAt = null;
        record.checkOutSource = null;
        record.checkOutMeta = null;
        record.breaks = [];
        record.absenceKind = null;
        record.scheduledStart = schedule.workStart;
        record.scheduledEnd = schedule.workEnd;
        record.graceMinutes = schedule.graceMinutes;
        // Sanoq boshlanmagan kunda (davomat ish boshlangach yoqilgan)
        // «kechikdi» degan hukm yo'q — belgilash imkoni endi paydo bo'ldi.
        // Ta'tildan erta chiqqan odam «kechikdi» emas — uni kutishmagan.
        leave = leaveOn(await this.leavesAround(user, workDate), workDate);
        record.lateMinutes =
          this.isCounted(ctx, user, workDate) && !leave
            ? lateMinutesFor(schedule, workDate, now)
            : 0;
        record.earlyLeaveMinutes = 0;
        record.reviewStatus = flags.length > 0 ? 'pending' : 'none';
        record.reviewReasons = flags;
        record.reviewedById = null;
        record.reviewedAt = null;
      }
    } else {
      const open = await this.openRecord(user.id, now);
      if (!open?.checkInAt) {
        throw new BadRequestException('Avval ishga kelganingizni belgilang.');
      }
      before = this.stateOf(open);
      // «Kelganidan keyin N soniya ichida ketib bo'lmaydi» cheklovi ATAYLAB
      // yo'q: telefonda ketish — alohida tugma va yuz tekshiruvi (tasodifan
      // bo'lmaydi), qurilmada qayta qarashdan `kioskStep` himoya qiladi.
      // Avval 60 soniyalik to'siq bor edi va u yuz qadamlaridan KEYIN
      // ishlab, odamni izohsiz «Qayta urinish» ga qaytarardi.
      open.checkOutAt = now;
      open.checkOutSource = source;
      open.checkOutMeta = meta;
      // Dam olish kunida ishlagan odam «erta ketdi» bo'lmaydi.
      // Sanoq boshlanmagan kunda «erta ketdi» hukmi ham yo'q.
      open.earlyLeaveMinutes =
        this.isCounted(ctx, user, open.workDate) &&
        isWorkDay(schedule, open.workDate) &&
        !leaveOn(await this.leavesAround(user, open.workDate), open.workDate)
          ? earlyLeaveMinutesFor(
              open.workDate,
              open.scheduledStart ?? schedule.workStart,
              open.scheduledEnd ?? schedule.workEnd,
              now,
              open.graceMinutes ?? schedule.graceMinutes,
            )
          : 0;
      if (flags.length > 0) {
        open.reviewReasons = [...(open.reviewReasons ?? []), ...flags];
        open.reviewStatus = 'pending';
        open.reviewedById = null;
        open.reviewedAt = null;
      }
      record = open;
    }

    try {
      record = await this.recordRepo.save(record);
    } catch (err) {
      // Bir vaqtda ikki so'rov (telefon va qurilma) — ikkinchisi kerak emas.
      if ((err as { code?: string }).code === '23505') {
        throw new BadRequestException('Davomat allaqachon belgilangan.');
      }
      throw err;
    }

    // Surat HODISAGA bog'lanadi; yozuvda faqat joriy vaqtning surati
    // ko'rsatiladi (`photoId`). Eski suratlar o'chirilmaydi — ular tarixda.
    let photoId: string | null = null;
    if (input.photo && (!resumed || returned)) {
      photoId = await this.savePhoto(record, direction, input.photo);
      // Qaytish surati faqat tarixda: yozuvdagi kelish — birinchisi.
      if (photoId && !resumed) {
        if (direction === 'in')
          record.checkInMeta = { ...record.checkInMeta, photoId };
        else record.checkOutMeta = { ...record.checkOutMeta, photoId };
        record = await this.recordRepo.save(record);
      }
    }
    if (!resumed) {
      if (direction === 'in' && record.lateMinutes > 0) {
        await this.notifier.late(
          ctx.company.id,
          user,
          record.lateMinutes,
          clockOf(now),
          record.scheduledStart,
        );
      }
      if (direction === 'out' && record.earlyLeaveMinutes > 0) {
        await this.notifier.earlyLeave(
          ctx.company.id,
          user,
          record.earlyLeaveMinutes,
          clockOf(now),
          record.scheduledEnd,
        );
      }
    }
    if (flags.length > 0)
      await this.notifier.reviewPending(ctx.company.id, user);
    // Ta'tilning oxirgi kunida chiqqan bo'lsa o'zgartiradigan narsa yo'q.
    if (leave && leave.toDate > record.workDate)
      await this.notifier.returnedFromLeave(ctx.company.id, user, leave);
    await this.logEvent({
      record,
      type: resumed && !returned
        ? 'check_out_undone'
        : direction === 'in'
          ? 'check_in'
          : 'check_out',
      actor: { id: user.id, name: user.fullName },
      source,
      before,
      after: this.stateOf(record),
      photoId,
    });
    // Ishdan ketdi — mashina navbati ham yopiladi (topshirishni unutgan
    // haydovchi kechgacha mashinada «turmasin»). Faqat o'zi belgilaganda:
    // rahbar o'tgan kunga qo'lda kiritgan vaqt bugungi navbatga tegmaydi.
    if (direction === 'out' && !resumed) {
      await closeOpenVehicleShift(this.recordRepo.manager, ctx.company.id, user.id, now, user.id, 'dayEnd').catch(
        (err) => this.logger.error(`Mashina navbati yopilmadi: ${String(err)}`),
      );
    }
    // Haydovchining ISH KUNI davomat bilan birga: «Ishga keldim» uni ochadi,
    // «Ishdan ketdim» — yopadi (ikki alohida tugma bo'lmasin). Xato ish
    // kunini yiqitmaydi — davomat allaqachon yozilgan.
    if (user.role === UserRole.DRIVER) {
      const duty =
        direction === 'in'
          ? startDriverDuty(this.recordRepo.manager, ctx.company.id, user.id, now, 'attendance')
          : resumed
            ? Promise.resolve(null)
            : endDriverDuty(this.recordRepo.manager, ctx.company.id, user.id, now, 'attendance', false);
      await duty.catch((err) => this.logger.error(`Ish kuni yozilmadi: ${String(err)}`));
    }

    return {
      direction,
      resumed,
      underReview: flags.length > 0,
      reviewReasons: location.reasons,
      record: this.toView(record),
    };
  }

  /**
   * Xodim O'Z kunining tarixini ko'radi: kim, qachon, nimani o'zgartirgan.
   * Suratlar berilmaydi — ularni ko'rish rahbar va menejer huquqi.
   */
  myDayHistory(actor: AuthUser, workDate: string) {
    return this.history(this.requireCompany(actor), actor.userId, workDate, {
      withPhotos: false,
    });
  }

  // ── Eslatma va «kelmadi» xabari (vaqt bo'yicha) ─────────────────────────

  /** Ish boshlangach shuncha vaqt ichida eslatiladi — kechasi eslatma ketmasin. */
  private static readonly REMINDER_WINDOW_MINUTES = 180;
  /** «Kelmadi» deb xabar berishdan oldin ruxsatdan keyin kutiladigan vaqt. */
  private static readonly ABSENT_NOTICE_DELAY_MINUTES = 30;

  /**
   * Har besh daqiqada: belgilamagan xodimning O'ZIGA eslatma (ish
   * boshlanganda), keyin rahbar va menejerga kelmaganlar ro'yxati. Hodisadan
   * emas, VAQTDAN kelib chiqadi — shuning uchun scheduler, navbat emas.
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async scanAbsences(): Promise<void> {
    const companies = await this.companyRepo.find({
      where: { attendanceEnabled: true, isActive: true },
      select: { id: true },
    });
    for (const { id } of companies) {
      try {
        await this.scanCompany(id);
      } catch (err) {
        this.logger.error(`Davomat tekshiruvi yiqildi (${id})`, err as Error);
      }
    }
  }

  private async scanCompany(companyId: string): Promise<void> {
    const board = await this.today(companyId);
    await this.scanBoard(companyId, board, board.rows);
    // Tungi smena yarim tundan keyin ham davom etadi va u KECHAGI kunniki.
    const now = minuteOfDayOf(new Date());
    const nightOn = (r: (typeof board.rows)[number]) =>
      isOvernight(r.schedule) && now < r.schedule.workEnd;
    if (!board.rows.some(nightOn)) return;
    const night = await this.today(companyId, addDays(board.workDate, -1));
    await this.scanBoard(companyId, night, night.rows.filter(nightOn));
  }

  private async scanBoard(
    companyId: string,
    board: Awaited<ReturnType<AttendanceService['today']>>,
    rows: Awaited<ReturnType<AttendanceService['today']>>['rows'],
  ): Promise<void> {
    const nowMs = Date.now();
    const now = minuteOfDayOf(new Date(nowMs));
    const absent: { id: string; fullName: string; role: string }[] = [];
    for (const row of rows) {
      if (!row.active) continue;
      // Kelgan, lekin ish tugaganiga yarim soat bo'lsa ham ketishini
      // belgilamagan — o'ziga BIR marta eslatma.
      const rec = row.record;
      if (
        board.isToday &&
        rec?.checkInAt &&
        checkoutReminderDue({
          nowMinute: now,
          workStart: row.schedule.workStart,
          workEnd: row.schedule.workEnd,
          checkedIn: rec.reviewStatus !== 'rejected',
          checkedOut: Boolean(rec.checkOutAt),
        })
      ) {
        await this.notifier.checkoutReminder(
          companyId,
          row.userId,
          board.workDate,
          clockOfMinute(row.schedule.workEnd),
        );
      }
      // Sanalmaydigan, dam olish va allaqachon belgilagan qatorlar kerak emas.
      if (row.record?.checkInAt || row.record?.absenceKind) continue;
      if (row.state !== 'not_yet' && row.state !== 'absent') continue;
      const start = row.schedule.workStart;
      const sinceStart =
        (nowMs - atMinuteOf(board.workDate, start).getTime()) / 60_000;
      if (
        sinceStart >= 0 &&
        sinceStart < AttendanceService.REMINDER_WINDOW_MINUTES
      ) {
        await this.notifier.reminder(
          companyId,
          row.userId,
          board.workDate,
          `${String(Math.floor(start / 60)).padStart(2, '0')}:${String(start % 60).padStart(2, '0')}`,
        );
      }
      // Tizimda ishlayotgan odam haqida rahbarga «kelmadi» deyilmaydi —
      // u kelgan, faqat belgilamagan («Bugun» da alohida bo'lim).
      if (
        row.state === 'absent' &&
        !row.workedUnmarked &&
        sinceStart >=
          row.graceMinutes + AttendanceService.ABSENT_NOTICE_DELAY_MINUTES &&
        nowMs <
          scheduledEndAt(
            board.workDate,
            start,
            row.schedule.workEnd,
          ).getTime()
      ) {
        absent.push({ id: row.userId, fullName: row.fullName, role: row.role });
      }
    }
    if (absent.length > 0)
      await this.notifier.absent(companyId, absent, board.workDate);
  }

  /** Xodimning o'z tarixi (oy). */
  async myHistory(actor: AuthUser, from: string, to: string) {
    const companyId = this.requireCompany(actor);
    const sheet = await this.timesheet(companyId, from, to, actor.userId);
    return sheet.rows[0] ?? null;
  }

  // ── Rahbar: kun taxtasi va tabel ────────────────────────────────────────

  /**
   * Davrdagi xodimlar va yozuvlari. Hozir davomat so'raladiganlar, yana shu
   * davrda YOZUVI borlar: ishdan bo'shagan, bloklangan yoki keyin ozod
   * qilingan odam ilgari ishlagan kunlari bilan birga yo'qolib qolardi.
   */
  private async staff(
    companyId: string,
    from: string,
    to: string,
    onlyUserId?: string,
  ): Promise<{ members: StaffMember[]; records: AttendanceRecord[] }> {
    const q = this.userRepo
      .createQueryBuilder('u')
      .addSelect('u.attendanceScheduleHistory')
      .where('u.companyId = :companyId', { companyId })
      .orderBy('u.fullName', 'ASC');
    if (onlyUserId) q.andWhere('u.id = :onlyUserId', { onlyUserId });
    const [users, records] = await Promise.all([
      q.getMany(),
      this.recordRepo.find({
        where: {
          companyId,
          workDate: Between(from, to),
          ...(onlyUserId ? { userId: onlyUserId } : {}),
        },
      }),
    ]);
    const lastRecord = new Map<string, string>();
    for (const r of records) {
      if (r.workDate > (lastRecord.get(r.userId) ?? '')) {
        lastRecord.set(r.userId, r.workDate);
      }
    }
    const shown = users.filter(
      (u) =>
        lastRecord.has(u.id) ||
        (u.isActive && isAttendanceTracked(u.role, u.attendanceSchedule)),
    );
    const periods = shown.length
      ? await this.periodRepo.find({
          where: { companyId, workerId: In(shown.map((u) => u.id)) },
        })
      : [];
    const leaves = shown.length
      ? await loadLeaves(
          this.recordRepo.manager,
          companyId,
          from,
          addDays(to, LEAVE_LOOKAHEAD_DAYS),
          shown.map((u) => u.id),
        )
      : [];
    const members = shown.map((user) => {
      const own = periods.filter((p) => p.workerId === user.id);
      // Davri yozilmagan xodim — ishlayapti (ish haqidagi zaxira bilan bir xil).
      const spans: EmploymentSpan[] = own.length
        ? own
        : [{ startedOn: '0001-01-01', endedOn: null }];
      return {
        user,
        spans,
        countedUntil:
          !user.isActive && openSpan(spans)
            ? (lastRecord.get(user.id) ?? null)
            : null,
        leaves: leaves.filter((l) => l.userId === user.id),
      };
    });
    return { members, records };
  }

  /** «Bugun» taxtasi: avval xulosa, keyin har xodim. */
  async today(companyId: string, date?: string) {
    const ctx = await this.loadCompany(companyId);
    const now = new Date();
    const workDate = date ?? workDateOf(now);
    const [{ members, records }, faces] = await Promise.all([
      this.staff(companyId, workDate, workDate),
      this.faceAuth.companyEmbeddings(companyId),
    ]);
    const byUser = new Map(records.map((r) => [r.userId, r]));
    const withFace = new Set(faces.map((f) => f.userId));
    const rejected = new Map<string, number>();
    for (const e of await this.eventRepo.find({
      where: { companyId, workDate, type: 'face_rejected' },
      select: { userId: true },
    })) {
      rejected.set(e.userId, (rejected.get(e.userId) ?? 0) + 1);
    }

    const activity = await this.workActivity(
      companyId,
      workDate,
      workDate,
      members.map((m) => ({
        userId: m.user.id,
        shift: activityDayShift(this.scheduleOn(ctx, m.user, workDate)),
      })),
    );

    const rows = members.map((member) => {
      const u = member.user;
      const schedule = this.scheduleOn(ctx, u, workDate);
      const view = this.dayView({
        ctx,
        member,
        workDate,
        now,
        record: byUser.get(u.id) ?? null,
        firstActivityAt: activity.get(`${u.id}:${workDate}`) ?? null,
      });
      return {
        /** Tizimga kira oladi — eslatma va xabar faqat shunga. */
        active: u.isActive,
        userId: u.id,
        fullName: u.fullName,
        role: u.role,
        avatarUrl: u.avatarUrl,
        hasFace: withFace.has(u.id),
        customSchedule: hasOwnHours(u.attendanceSchedule),
        // Xom shaxsiy sozlama — oyna joy qoidasini ham ko'rsatishi uchun.
        ownSchedule: u.attendanceSchedule ?? null,
        graceMinutes: schedule.graceMinutes,
        // Shu hisobdan yuz mos kelmay rad etilgan urinishlar (bugun).
        rejectedAttempts: rejected.get(u.id) ?? 0,
        schedule: {
          workStart: schedule.workStart,
          workEnd: schedule.workEnd,
          workDays: schedule.workDays,
        },
        ...view,
      };
    });

    const expected = rows.filter(
      (r) => r.state !== 'day_off' && r.state !== 'none',
    );
    const count = (pred: (r: (typeof rows)[number]) => boolean) =>
      rows.filter(pred).length;
    return {
      enabled: ctx.company.attendanceEnabled,
      workDate,
      isToday: workDate === workDateOf(now),
      // Taxta shu ikki sanaga qarab «hali sanalmaydi» ni «hech kim
      // kutilmaydi» dan ajratadi va orqaga varaqlashni cheklaydi.
      trackedFrom: trackingFromFor(
        ctx.company.attendanceHistory,
        ctx.enabledFrom,
        workDate,
      ),
      enabledDate: ctx.enabledDate,
      summary: {
        expected: expected.length,
        arrived: count((r) => r.state === 'present' || r.state === 'left'),
        late: count((r) => r.late),
        earlyLeave: count((r) => r.earlyLeave),
        // Belgilamasdan ishlagan odam «kelmagan» ham, «hali kelmagan» ham
        // emas — u alohida sanaladi, aks holda xulosa yolg'on gapirardi.
        absent: count((r) => r.state === 'absent' && !r.workedUnmarked),
        notYet: count((r) => r.state === 'not_yet' && !r.workedUnmarked),
        excused: count((r) => r.state === 'excused'),
        dayOff: count((r) => r.state === 'day_off'),
        review: count((r) => r.review),
        missingCheckout: count((r) => r.missingCheckout),
        withoutFace: count((r) => r.active && !r.hasFace),
        workedUnmarked: count((r) => r.workedUnmarked),
      },
      rows,
    };
  }

  /**
   * Xodimlar davrning qaysi kunida tizimda ISH bajargani (kalit —
   * `xodim:kun`, qiymat — birinchi amal vaqti) — buyurtma
   * jurnalidagi o'z nomidan yozilgan amallar (qabul, yuvish, qadoqlash,
   * yetkazish, to'lov …). Barcha ish oqimlari shu jurnalga yozadi, shuning
   * uchun alohida jadvallarni birma-bir so'rash shart emas. `shift` — tungi
   * smenaning kun chegarasi (`activityDayShift`).
   */
  private async workActivity(
    companyId: string,
    from: string,
    to: string,
    people: { userId: string; shift: number }[],
  ): Promise<Map<string, Date>> {
    const out = new Map<string, Date>();
    if (!people.length) return out;
    const rows: { user_id: string; day: string; first_at: Date }[] =
      await this.recordRepo.manager.query(
        // `created_at` — mintaqasiz ustun (sessiya mintaqasida yoziladi).
        // Chegaralar shu mintaqaga, natija esa aniq vaqtga o'giriladi —
        // ilova jarayonining soat mintaqasi natijaga ta'sir qilmasin.
        `SELECT l.performed_by_id AS user_id,
                to_char((l.created_at AT TIME ZONE current_setting('TimeZone')) AT TIME ZONE 'UTC'
                  + make_interval(mins => $6::int - p.shift), 'YYYY-MM-DD') AS day,
                MIN(l.created_at) AT TIME ZONE current_setting('TimeZone') AS first_at
           FROM order_activity_logs l
           JOIN unnest($2::uuid[], $5::int[]) AS p(user_id, shift)
             ON p.user_id = l.performed_by_id
          WHERE l.company_id = $1
            AND l.created_at >= ($3::timestamptz AT TIME ZONE current_setting('TimeZone'))
            AND l.created_at < ($4::timestamptz AT TIME ZONE current_setting('TimeZone'))
          GROUP BY 1, 2`,
        [
          companyId,
          people.map((p) => p.userId),
          atMinuteOf(from, 0).toISOString(),
          // Tungi smenaning oxiri ertasi kunga o'tadi.
          atMinuteOf(addDays(to, 2), 0).toISOString(),
          people.map((p) => p.shift),
          BUSINESS_UTC_OFFSET_MINUTES,
        ],
      );
    for (const r of rows) {
      out.set(`${r.user_id}:${r.day}`, new Date(r.first_at));
    }
    return out;
  }

  /** Tabel: xodim × kun, jami bilan. */
  async timesheet(
    companyId: string,
    from: string,
    to: string,
    onlyUserId?: string,
  ) {
    if (to < from) throw new BadRequestException('Davr noto‘g‘ri');
    const days: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      days.push(d);
      if (days.length > TIMESHEET_MAX_DAYS) {
        throw new BadRequestException(
          `Davr ${TIMESHEET_MAX_DAYS} kundan oshmasin`,
        );
      }
    }
    const ctx = await this.loadCompany(companyId);
    const now = new Date();
    const { members, records } = await this.staff(
      companyId,
      from,
      to,
      onlyUserId,
    );
    const activity = await this.workActivity(
      companyId,
      from,
      to,
      members.map((m) => ({
        userId: m.user.id,
        shift: activityDayShift(
          resolveSchedule(ctx.rules, m.user.attendanceSchedule),
        ),
      })),
    );
    const byKey = new Map(records.map((r) => [`${r.userId}:${r.workDate}`, r]));

    const rows = members.map((member) => {
      const u = member.user;
      const dayViews = days.map((d) =>
        this.dayView({
          ctx,
          member,
          workDate: d,
          now,
          record: byKey.get(`${u.id}:${d}`) ?? null,
          firstActivityAt: activity.get(`${u.id}:${d}`) ?? null,
        }),
      );
      const totals = {
        workedDays: 0,
        lateCount: 0,
        lateMinutes: 0,
        absentDays: 0,
        /** Belgilamasdan ishlagan kunlar — «kelmadi» EMAS. */
        unmarkedDays: 0,
        excusedDays: 0,
        earlyLeaveCount: 0,
        earlyLeaveMinutes: 0,
        workedMinutes: 0,
        missingCheckout: 0,
        review: 0,
      };
      for (const d of dayViews) {
        if (d.state === 'present' || d.state === 'left') totals.workedDays += 1;
        if (d.workedUnmarked) totals.unmarkedDays += 1;
        else if (d.state === 'absent') totals.absentDays += 1;
        if (d.state === 'excused') totals.excusedDays += 1;
        if (d.late) {
          totals.lateCount += 1;
          totals.lateMinutes += d.record?.lateMinutes ?? 0;
        }
        if (d.earlyLeave) {
          totals.earlyLeaveCount += 1;
          totals.earlyLeaveMinutes += d.record?.earlyLeaveMinutes ?? 0;
        }
        if (d.missingCheckout) totals.missingCheckout += 1;
        if (d.review) totals.review += 1;
        totals.workedMinutes += d.record?.workedMinutes ?? 0;
      }
      return {
        userId: u.id,
        fullName: u.fullName,
        role: u.role,
        avatarUrl: u.avatarUrl,
        days: dayViews,
        totals,
      };
    });
    return { enabled: ctx.company.attendanceEnabled, from, to, days, rows };
  }

  // ── Rahbar: tuzatish va qaror ───────────────────────────────────────────

  /**
   * Qo'lda kiritish / tuzatish. Yozuv «qo'lda» deb belgilanadi va kim, qachon,
   * nega tuzatgani qatorning o'zida qoladi.
   */
  async upsertManual(actor: AuthUser, dto: UpsertAttendanceRecordDto) {
    const companyId = this.requireCompany(actor);
    const ctx = await this.loadCompany(companyId);
    this.assertEnabled(ctx);
    const now = new Date();
    if (dto.workDate > workDateOf(now)) {
      throw new BadRequestException('Kelajak kunga davomat yozib bo‘lmaydi');
    }
    const user = await this.userWithHistory(companyId, dto.userId);
    if (!user) throw new NotFoundException('Xodim topilmadi');
    this.assertNotOwnRecord(actor, user.id);

    const hasIn = dto.checkInMinute !== undefined && dto.checkInMinute !== null;
    const hasOut =
      dto.checkOutMinute !== undefined && dto.checkOutMinute !== null;
    if (dto.absenceKind && (hasIn || hasOut)) {
      throw new BadRequestException(
        'Kelmagan kunga kelish yoki ketish vaqti yozilmaydi',
      );
    }
    if (hasOut && !hasIn) {
      throw new BadRequestException(
        'Ketish vaqti uchun kelish vaqti ham kerak',
      );
    }

    const existing = await this.recordRepo.findOne({
      where: { userId: user.id, workDate: dto.workDate },
    });
    const before = this.stateOf(existing);
    const editor = { id: actor.userId, name: actor.fullName };
    if (!dto.absenceKind && !hasIn) {
      // Hech narsa qolmadi — yozuv o'chiriladi, kun jadval bo'yicha
      // hisoblanadi. Tarix va suratlar QOLADI.
      if (existing) {
        await this.recordRepo.delete({ id: existing.id });
        await this.logEvent({
          record: existing,
          type: 'removed',
          actor: editor,
          source: 'manual',
          before,
          after: this.stateOf(null),
          note: dto.note.trim(),
        });
        await this.notifier.changed(companyId, user, actor, dto.note.trim());
      }
      return { removed: true as const };
    }

    const record =
      existing ??
      this.recordRepo.create({
        companyId,
        userId: user.id,
        workDate: dto.workDate,
      });
    const schedule = this.scheduleOn(ctx, user, dto.workDate);
    // Dam olish / bayram kunida «kelmadi» bo'lmaydi — odam kutilmagan edi.
    // Ilgari yozilardi va oy hisobida soxta «kelmagan kun» paydo bo'lardi.
    // KELGANINI yozish esa mumkin: dam olish kuni ham ishlanadi (shoshilinch
    // buyurtma), u kun tabelda va «faqat ishlagan kuni» maoshda ko'rinsin.
    if (dto.absenceKind && !isWorkDay(schedule, dto.workDate)) {
      throw new BadRequestException(
        'Dam olish kunida «kelmadi» deb yozilmaydi — bu kuni xodim kutilmagan',
      );
    }

    const leave = leaveOn(
      await this.leavesAround(user, dto.workDate),
      dto.workDate,
    );
    if (dto.absenceKind && leave) {
      throw new BadRequestException(
        'Bu kuni xodimga ta’til yoki sababli kun yozilgan. Uni xodim sahifasidagi «Ta’til va sababli kunlar»da o‘zgartiring.',
      );
    }

    if (dto.absenceKind) {
      record.checkInAt = null;
      record.checkOutAt = null;
      record.checkInSource = null;
      record.checkOutSource = null;
      record.checkInMeta = null;
      record.checkOutMeta = null;
      record.lateMinutes = 0;
      record.earlyLeaveMinutes = 0;
      record.breaks = [];
      record.absenceKind = dto.absenceKind;
    } else {
      const start = record.scheduledStart ?? schedule.workStart;
      const end = record.scheduledEnd ?? schedule.workEnd;
      const inMinute = dto.checkInMinute as number;
      // Tungi smenaga yarim tundan keyin kelgan — vaqti ertasi kunniki
      // (22:00 dagi ishga 00:15), kuni esa o'sha smena.
      const inDate =
        isOvernight({ workStart: start, workEnd: end }) &&
        inMinute < Math.min(end, start - NEXT_SHIFT_LEAD_MINUTES)
          ? addDays(dto.workDate, 1)
          : dto.workDate;
      const checkIn = atMinuteOf(inDate, inMinute);
      if (checkIn.getTime() > now.getTime()) {
        throw new BadRequestException('Kelish vaqti kelajakda bo‘lolmaydi');
      }
      // Eski yozuv: umumiy izoh o'z vaqtiga ko'chiriladi — aks holda
      // pastda `note` tozalanganda sababi yo'qolardi.
      if (record.note && !record.absenceKind) {
        if (record.checkInSource === 'manual' && !record.checkInMeta?.note) {
          record.checkInMeta = { ...record.checkInMeta, note: record.note };
        }
        if (record.checkOutSource === 'manual' && !record.checkOutMeta?.note) {
          record.checkOutMeta = { ...record.checkOutMeta, note: record.note };
        }
      }
      // Sabab faqat O'ZGARGAN vaqtga yoziladi: kelish telefonda belgilangan
      // bo'lsa, ketishni qo'lda kiritish uni «qo'lda» qilib qo'ymaydi.
      const stamp: AttendanceMarkMeta = {
        note: dto.note.trim(),
        editedById: actor.userId,
        editedByName: actor.fullName,
        editedAt: now.toISOString(),
      };
      if (record.checkInAt?.getTime() !== checkIn.getTime()) {
        record.checkInSource = 'manual';
        record.checkInMeta = stamp;
      }
      record.checkInAt = checkIn;
      // Jadvali muzlatilmagan yozuv («kasal» deb yozilgan kun) — ruxsat ham
      // hali yo'q: undagi 0 «ruxsat berilmagan» degani emas.
      if (record.scheduledStart === null || record.scheduledStart === undefined) {
        record.graceMinutes = schedule.graceMinutes;
      }
      record.scheduledStart = start;
      record.scheduledEnd = end;
      record.lateMinutes = lateMinutesFor(
        {
          ...schedule,
          workStart: start,
          workEnd: end,
          graceMinutes: record.graceMinutes,
        },
        dto.workDate,
        checkIn,
      );
      if (hasOut) {
        const outMinute = dto.checkOutMinute as number;
        // Ketish kelishdan oldin — tungi smena, ertasi kun.
        const checkOut = atMinuteOf(
          outMinute > inMinute ? inDate : addDays(inDate, 1),
          outMinute,
        );
        if (checkOut.getTime() > now.getTime()) {
          throw new BadRequestException('Ketish vaqti kelajakda bo‘lolmaydi');
        }
        if (record.checkOutAt?.getTime() !== checkOut.getTime()) {
          record.checkOutSource = 'manual';
          record.checkOutMeta = stamp;
        }
        record.checkOutAt = checkOut;
        record.earlyLeaveMinutes = isWorkDay(schedule, dto.workDate)
          ? earlyLeaveMinutesFor(
              dto.workDate,
              start,
              end,
              checkOut,
              record.graceMinutes,
            )
          : 0;
      } else {
        record.checkOutAt = null;
        record.checkOutSource = null;
        record.checkOutMeta = null;
        record.earlyLeaveMinutes = 0;
      }
      record.absenceKind = null;
      // Sanoq boshlanmagan kunda (davomat yoqilishidan oldin) hukm yo'q.
      // Ta'til kuni ishlagan odamni ham hech kim aniq vaqtda kutmagan.
      if (leave || !this.isCounted(ctx, user, dto.workDate)) {
        record.lateMinutes = 0;
        record.earlyLeaveMinutes = 0;
      }
    }

    // Rahbar yozuvni o'zi ko'rib tuzatdi — kutayotgan qaror shu bilan yopiladi.
    if (
      record.reviewStatus === 'pending' ||
      record.reviewStatus === 'rejected'
    ) {
      record.reviewStatus = 'approved';
      record.reviewedById = actor.userId;
      record.reviewedAt = now;
    }
    record.reviewStatus ??= 'none';
    record.reviewReasons ??= [];
    // Umumiy izoh — faqat kelmagan kunniki; kelgan kunda sabab har vaqtning
    // o'zida turadi.
    record.note = dto.absenceKind ? dto.note.trim() : null;
    record.editedById = actor.userId;
    record.editedAt = now;
    const saved = await this.recordRepo.save(record);
    await this.logEvent({
      record: saved,
      type: dto.absenceKind ? 'absence' : 'manual',
      actor: editor,
      source: 'manual',
      before,
      after: this.stateOf(saved),
      note: dto.note.trim(),
    });
    await this.notifier.changed(companyId, user, actor, dto.note.trim());
    return { removed: false as const, record: this.toView(saved) };
  }

  /** Jadval tarixi yashirin ustun — faqat kerakli joyda so'raladi. */
  private userWithHistory(companyId: string, id: string) {
    return this.userRepo
      .createQueryBuilder('u')
      .addSelect('u.attendanceScheduleHistory')
      .where('u.id = :id AND u.companyId = :companyId', { id, companyId })
      .getOne();
  }

  /**
   * O'z davomatini o'zi tuzatmaydi va o'zi tasdiqlamaydi. Menejer ham
   * davomat belgilaydi — tuzatish huquqi bilan u o'z kechikishini o'zi
   * o'chirib qo'ya olardi. Uniki rahbar orqali.
   */
  private assertNotOwnRecord(actor: AuthUser, userId: string) {
    if (actor.userId === userId) {
      throw new ForbiddenException(
        'O‘z davomatingizni o‘zingiz tuzata olmaysiz — rahbarga murojaat qiling.',
      );
    }
  }

  /** Joyi shubhali belgilash bo'yicha qaror. */
  async review(actor: AuthUser, id: string, dto: ReviewAttendanceDto) {
    const companyId = this.requireCompany(actor);
    const record = await this.recordRepo.findOne({ where: { id, companyId } });
    if (!record) throw new NotFoundException('Yozuv topilmadi');
    if (record.reviewStatus === 'none') {
      throw new BadRequestException('Bu yozuv qaror kutmayapti');
    }
    this.assertNotOwnRecord(actor, record.userId);
    record.reviewStatus = dto.decision === 'approve' ? 'approved' : 'rejected';
    record.reviewedById = actor.userId;
    record.reviewedAt = new Date();
    const saved = await this.recordRepo.save(record);
    await this.logEvent({
      record: saved,
      type: dto.decision === 'approve' ? 'review_approved' : 'review_rejected',
      actor: { id: actor.userId, name: actor.fullName },
      before: this.stateOf(saved),
      after: this.stateOf(saved),
    });
    return this.toView(saved);
  }

  /** Xodimning shaxsiy jadvali (smena) yoki davomatdan ozod qilish. */
  async setUserSchedule(actor: AuthUser, userId: string, schedule: unknown) {
    const companyId = this.requireCompany(actor);
    const user = await this.userWithHistory(companyId, userId);
    if (!user) throw new NotFoundException('Xodim topilmadi');
    if (user.role === UserRole.COMPANY_ADMIN) {
      throw new BadRequestException('Rahbardan davomat so‘ralmaydi');
    }
    this.assertNotOwnRecord(actor, user.id);
    const clean = sanitizeUserSchedule(schedule);
    const before = user.attendanceSchedule ?? null;
    await this.userRepo.update(
      { id: user.id },
      {
        attendanceSchedule: clean,
        // Yangi jadval bugundan — o'tgan kunlar qayta hukm qilinmasin.
        attendanceScheduleHistory: withUserScheduleChange(
          user.attendanceScheduleHistory,
          before,
          clean,
          new Date(),
        ),
      },
    );
    // Jadval kechikishni belgilaydi — kim o'zgartirgani nazorat jurnalida.
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: companyId,
      action: DomainAuditAction.UPDATE,
      actor,
      note: 'attendance_schedule',
      snapshot: {
        userId: user.id,
        fullName: user.fullName,
        before,
        after: clean,
      },
      companyId,
    });
    return { userId: user.id, schedule: clean };
  }

  // ── Sozlama ─────────────────────────────────────────────────────────────

  /** Sex nuqtasi (yoki `null`) — rahbar/menejer belgilash joyini xaritada ko'radi. */
  async workshop(companyId: string) {
    const ctx = await this.loadCompany(companyId);
    return { location: ctx.rules.location };
  }

  /**
   * Bitta xodimning davomat qoidalari — xodim sahifasidagi «Davomat» tabi
   * uchun (rahbar VA menejer). Korxona sozlamalari faqat rahbarga ochiq,
   * menejer esa jadvalni tahrirlay oladi, ya'ni unga shu xodimning qoidasi
   * kerak. Yuz holati ham shu yerda — tab «yuzi kiritilmagan» deb aytadi.
   */
  async staffOne(companyId: string, userId: string) {
    const ctx = await this.loadCompany(companyId);
    const user = await this.userRepo.findOne({ where: { id: userId, companyId } });
    if (!user) throw new NotFoundException('Xodim topilmadi');
    const schedule = resolveSchedule(ctx.rules, user.attendanceSchedule);
    return {
      enabled: ctx.company.attendanceEnabled,
      // Rahbardan davomat so'ralmaydi; shaxsan ozod qilingan ham shu yerda.
      tracked: isAttendanceTracked(user.role, user.attendanceSchedule),
      ownerRole:
        user.role === UserRole.COMPANY_ADMIN || user.role === UserRole.SUPER_ADMIN,
      schedule: user.attendanceSchedule ?? null,
      effective: {
        workStart: schedule.workStart,
        workEnd: schedule.workEnd,
        workDays: schedule.workDays,
      },
      // Korxona jadvali — ekran shaxsiy jadvalning NIMASI farq qilishini
      // ko'rsatadi (`scheduleDiff`).
      company: {
        workStart: ctx.rules.workStart,
        workEnd: ctx.rules.workEnd,
        workDays: ctx.rules.workDays,
      },
      locationApplies: ctx.rules.methods.phone && Boolean(ctx.rules.location),
      locationChecked: this.locationBound(ctx, user),
      hasFace: await this.faceAuth.hasProfile(user.id),
    };
  }

  async settings(companyId: string) {
    const ctx = await this.loadCompany(companyId);
    const [users, faces] = await Promise.all([
      this.userRepo.find({
        where: { companyId, isActive: true },
        order: { fullName: 'ASC' },
      }),
      this.faceAuth.companyEmbeddings(companyId),
    ]);
    const withFace = new Set(faces.map((f) => f.userId));
    return {
      enabled: ctx.company.attendanceEnabled,
      enabledAt: ctx.company.attendanceEnabledAt?.toISOString() ?? null,
      engineReady: this.faceAuth.engineReady(),
      photoRetentionDays: this.photoDays(companyId),
      rules: ctx.rules,
      staff: users
        .filter(
          (u) =>
            u.role !== UserRole.COMPANY_ADMIN &&
            u.role !== UserRole.SUPER_ADMIN,
        )
        .map((u) => ({
          userId: u.id,
          fullName: u.fullName,
          role: u.role,
          avatarUrl: u.avatarUrl,
          hasFace: withFace.has(u.id),
          schedule: u.attendanceSchedule ?? null,
          locationChecked: this.locationBound(ctx, u),
        })),
    };
  }

  async updateSettings(actor: AuthUser, dto: UpdateAttendanceSettingsDto) {
    const companyId = this.requireCompany(actor);
    const { company } = await this.loadCompany(companyId);
    const now = new Date();
    const before = {
      attendanceEnabled: company.attendanceEnabled,
      attendanceRules: resolveAttendanceRules(company.attendanceRules),
    };

    if (dto.rules !== undefined) {
      const stored = company.attendanceRules;
      company.attendanceRules = resolveAttendanceRules(dto.rules);
      if (company.attendanceEnabledAt) {
        company.attendanceHistory = withHoursChange(
          company.attendanceHistory,
          stored,
          company.attendanceRules,
          now,
        );
      }
    }
    if (
      dto.enabled !== undefined &&
      dto.enabled !== company.attendanceEnabled
    ) {
      if (dto.enabled) await this.features.assert(company.id, 'attendance');
      if (dto.enabled && !this.faceAuth.engineReady()) {
        throw new BadRequestException(
          'Yuz modeli serverda o‘rnatilmagan — davomatni yoqib bo‘lmaydi.',
        );
      }
      company.attendanceHistory = withEnabledChange({
        history: company.attendanceHistory,
        enabledAt: company.attendanceEnabledAt,
        wasOn: company.attendanceEnabled,
        on: dto.enabled,
        rules: resolveAttendanceRules(company.attendanceRules),
        now,
      });
      company.attendanceEnabled = dto.enabled;
      // Ish haqi shu vaqtga qaraydi (`attendancePaysOfficeFrom`); kunlar
      // sanog'i esa tarixdan — oldingi yoqilgan davr yo'qolmasin.
      if (dto.enabled) company.attendanceEnabledAt = now;
    }
    await this.companyRepo.save(company);

    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: company.id,
      action: DomainAuditAction.UPDATE,
      actor,
      note: 'attendance_settings',
      snapshot: {
        before,
        after: {
          attendanceEnabled: company.attendanceEnabled,
          attendanceRules: resolveAttendanceRules(company.attendanceRules),
        },
      },
      companyId,
    });
    return this.settings(companyId);
  }
}
