import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { IsNull, Repository } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  isAttendanceTracked,
  type AttendanceDirection,
} from '../../common/settings/attendance-rules';
import { AttendanceChallenge } from '../../entities/attendance-challenge.entity';
import { AttendanceKiosk } from '../../entities/attendance-kiosk.entity';
import { User } from '../../entities/user.entity';
import { FaceAuthService } from '../face-auth/face-auth.service';
import {
  FACE_REJECT_MESSAGES,
  identifyFace,
  isSecurityReject,
  judgePresence,
  type FacePresenceReject,
  type FaceRejectReason,
} from '../face-auth/face-rules';
import { AttendanceService } from './attendance.service';

/** Qurilma taniganidan keyin «Ha, bu men» deyish uchun beriladigan vaqt. */
const KIOSK_TICKET_TTL_MS = 60_000;
/** `last_seen_at` shundan tez-tez yozilmaydi. */
const KIOSK_SEEN_THROTTLE_MS = 60_000;

/** Kadr sifati — odam qayta qaraydi; boshqasi — ismini o'zi tanlaydi. */
const RETRY_REASONS: ReadonlySet<FacePresenceReject> = new Set([
  'no_face',
  'multiple_faces',
  'face_too_small',
  'not_frontal',
]);

export function hashKioskToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Korxonadagi davomat qurilmasi (eshik oldidagi planshet).
 *
 * Qurilma xodim sessiyasi EMAS — u faqat shu servisdagi amallarni qila
 * oladi: kim ekanini tanish va davomat yozish. Yozuvning o'zi
 * `AttendanceService.mark` da (telefon bilan bitta joy).
 */
@Injectable()
export class AttendanceKioskService {
  constructor(
    @InjectRepository(AttendanceKiosk)
    private readonly kioskRepo: Repository<AttendanceKiosk>,
    @InjectRepository(AttendanceChallenge)
    private readonly challengeRepo: Repository<AttendanceChallenge>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly attendance: AttendanceService,
    private readonly faceAuth: FaceAuthService,
  ) {}

  // ── Rahbar: qurilmalarni boshqarish ─────────────────────────────────────

  private view(k: AttendanceKiosk) {
    return {
      id: k.id,
      name: k.name,
      createdAt: k.createdAt.toISOString(),
      lastSeenAt: k.lastSeenAt?.toISOString() ?? null,
    };
  }

  async list(companyId: string) {
    const rows = await this.kioskRepo.find({
      where: { companyId, revokedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
    return rows.map((k) => this.view(k));
  }

  /**
   * Kalit FAQAT shu javobda ko'rinadi — bazada xeshi turadi. Rahbar uni
   * qurilmaning o'zida yaratadi va brauzer saqlab qoladi.
   */
  async create(actor: AuthUser, name: string) {
    if (!actor.companyId) throw new ForbiddenException('Korxona topilmadi');
    const token = randomBytes(32).toString('hex');
    const saved = await this.kioskRepo.save(
      this.kioskRepo.create({
        companyId: actor.companyId,
        name: name.trim(),
        tokenHash: hashKioskToken(token),
        createdById: actor.userId,
      }),
    );
    return { ...this.view(saved), token };
  }

  async revoke(companyId: string, id: string) {
    const res = await this.kioskRepo.update(
      { id, companyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    if (!res.affected) throw new NotFoundException('Qurilma topilmadi');
    return { id, revoked: true };
  }

  // ── Qurilmaning o'zi ────────────────────────────────────────────────────

  /** Kalit bo'yicha qurilma. Topilmasa yoki o'chirilgan bo'lsa — 401. */
  async resolve(token: string | undefined): Promise<AttendanceKiosk> {
    const kiosk = token
      ? await this.kioskRepo.findOne({
          where: { tokenHash: hashKioskToken(token), revokedAt: IsNull() },
        })
      : null;
    if (!kiosk) {
      throw new UnauthorizedException(
        'Bu qurilma davomat uchun ulanmagan yoki o‘chirilgan.',
      );
    }
    const now = Date.now();
    if (!kiosk.lastSeenAt || now - kiosk.lastSeenAt.getTime() > KIOSK_SEEN_THROTTLE_MS) {
      await this.kioskRepo.update({ id: kiosk.id }, { lastSeenAt: new Date(now) });
    }
    return kiosk;
  }

  private async context(kiosk: AttendanceKiosk) {
    const ctx = await this.attendance.loadCompany(kiosk.companyId);
    // Qurilma xodim sessiyasi emas — korxona holati shu yerda tekshiriladi.
    if (!ctx.company.isActive) {
      throw new BadRequestException('Korxona faol emas — davomat belgilanmaydi.');
    }
    if (!ctx.company.attendanceEnabled || !ctx.rules.methods.kiosk) {
      throw new BadRequestException(
        'Qurilma orqali belgilash bu korxonada o‘chirilgan.',
      );
    }
    return ctx;
  }

  async info(kiosk: AttendanceKiosk) {
    const ctx = await this.attendance.loadCompany(kiosk.companyId);
    return {
      kioskName: kiosk.name,
      companyName: ctx.company.name,
      logoUrl: ctx.company.logoUrl,
      enabled: ctx.company.attendanceEnabled && ctx.rules.methods.kiosk,
      engineReady: this.faceAuth.engineReady(),
    };
  }

  /** Yuzi kiritilgan, davomat so'raladigan faol xodimlar. */
  private async candidates(companyId: string) {
    const [users, faces] = await Promise.all([
      this.userRepo.find({ where: { companyId, isActive: true } }),
      this.faceAuth.companyEmbeddings(companyId),
    ]);
    const tracked = new Map(
      users
        .filter((u) => isAttendanceTracked(u.role, u.attendanceSchedule))
        .map((u) => [u.id, u]),
    );
    return {
      tracked,
      faces: faces.filter((f) => tracked.has(f.userId)),
    };
  }

  /** Tanimaganda xodim ismini o'zi tanlaydigan ro'yxat. */
  async staff(kiosk: AttendanceKiosk) {
    await this.context(kiosk);
    const { tracked, faces } = await this.candidates(kiosk.companyId);
    return faces
      .map((f) => tracked.get(f.userId)!)
      .map((u) => ({ userId: u.id, fullName: u.fullName }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  private async ticket(
    kiosk: AttendanceKiosk,
    user: User,
    similarity: number,
    frame: Buffer,
  ) {
    const saved = await this.challengeRepo.save(
      this.challengeRepo.create({
        companyId: kiosk.companyId,
        userId: user.id,
        kind: 'kiosk',
        kioskId: kiosk.id,
        similarity,
        // Tasdiqlansa davomat suratiga ko'chadi (`confirm`).
        photo: await this.attendance.shrinkPhoto(frame),
        expiresAt: new Date(Date.now() + KIOSK_TICKET_TTL_MS),
      }),
    );
    return {
      status: 'matched' as const,
      ticket: saved.id,
      user: { id: user.id, fullName: user.fullName, avatarUrl: user.avatarUrl },
      next: await this.attendance.nextDirection(user.id),
    };
  }

  private rejected(reason: FacePresenceReject) {
    if (RETRY_REASONS.has(reason)) {
      return {
        status: 'retry' as const,
        message: FACE_REJECT_MESSAGES[reason as FaceRejectReason],
      };
    }
    // Tanimadi, ikki nomzod yaqin yoki tirik emas — tizim taxmin qilmaydi.
    return { status: 'unknown' as const };
  }

  /** Kadrdagi odam kim. Topilsa — tasdiqlash uchun qisqa muddatli chipta. */
  async identify(kiosk: AttendanceKiosk, frame: Buffer | undefined) {
    if (!frame) throw new BadRequestException('Kadr yuborilmadi');
    await this.context(kiosk);
    const { tracked, faces } = await this.candidates(kiosk.companyId);
    const analysis = await this.faceAuth.analyzeFrame(frame);
    const verdict = identifyFace(analysis, faces);
    if (!verdict.ok) return this.rejected(verdict.reason);
    return this.ticket(kiosk, tracked.get(verdict.userId)!, verdict.similarity, frame);
  }

  /** Xodim ismini o'zi tanladi — kadr AYNAN shu odam bilan solishtiriladi. */
  async verify(kiosk: AttendanceKiosk, userId: string, frame: Buffer | undefined) {
    if (!frame) throw new BadRequestException('Kadr yuborilmadi');
    await this.context(kiosk);
    const user = await this.attendance.trackedUser(kiosk.companyId, userId);
    const enrolled = await this.faceAuth.embeddingOf(user.id);
    if (!enrolled) {
      throw new BadRequestException(
        'Bu xodimning yuzi tizimga kiritilmagan. Rahbarga murojaat qiling.',
      );
    }
    const verdict = judgePresence(await this.faceAuth.analyzeFrame(frame), enrolled);
    if (!verdict.ok) {
      // Ismni tanlab, yuzi mos kelmadi — birovning nomidan belgilashga urinish.
      if (isSecurityReject(verdict.reason)) {
        await this.attendance.recordRejectedAttempt({
          companyId: kiosk.companyId,
          user,
          source: 'kiosk',
          reason: verdict.reason,
          frame,
        });
      }
      const out = this.rejected(verdict.reason);
      return out.status === 'retry'
        ? out
        : { status: 'retry' as const, message: FACE_REJECT_MESSAGES.face_mismatch };
    }
    return this.ticket(kiosk, user, verdict.similarity, frame);
  }

  /** «Ha, bu men» — chipta bir marta ishlatiladi. */
  async confirm(kiosk: AttendanceKiosk, ticket: string, direction: AttendanceDirection) {
    const ctx = await this.context(kiosk);
    const raw: unknown = await this.challengeRepo.query(
      `UPDATE attendance_challenges
          SET consumed_at = now()
        WHERE id = $1
          AND kiosk_id = $2
          AND kind = 'kiosk'
          AND consumed_at IS NULL
          AND expires_at > now()
      RETURNING id, user_id, similarity, photo`,
      [ticket, kiosk.id],
    );
    const rows = (
      Array.isArray(raw) && Array.isArray(raw[0]) ? raw[0] : raw
    ) as Array<{
      id: string;
      user_id: string;
      similarity: number | null;
      photo: Buffer | null;
    }>;
    const row = rows[0];
    if (!row) {
      throw new BadRequestException('Vaqt tugadi — kameraga qaytadan qarang.');
    }
    // Kadr chiptada qolmaydi — yozuvga ko'chadi (yoki pastda xato bo'lsa yo'qoladi).
    await this.challengeRepo.update({ id: row.id }, { photo: null });
    const user = await this.attendance.trackedUser(kiosk.companyId, row.user_id);
    const result = await this.attendance.mark({
      photo: row.photo,
      ctx,
      user,
      direction,
      source: 'kiosk',
      geo: null,
      meta: {
        kioskId: kiosk.id,
        ...(row.similarity !== null
          ? { similarity: Number(Number(row.similarity).toFixed(3)) }
          : {}),
      },
    });
    return { ...result, fullName: user.fullName };
  }
}
