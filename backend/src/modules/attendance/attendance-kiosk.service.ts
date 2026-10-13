import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, randomInt } from 'crypto';
import { IsNull, Repository } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  type AttendanceDirection,
  type AttendanceRules,
  kioskConfirmDirection,
  isAttendanceTracked,
} from '../../common/settings/attendance-rules';
import { AttendanceChallenge } from '../../entities/attendance-challenge.entity';
import { AttendanceKiosk } from '../../entities/attendance-kiosk.entity';
import { User } from '../../entities/user.entity';
import { SubscriptionAccessMode } from '../../common/enums';
import { SubscriptionBlockedException } from '../../common/exceptions/subscription-blocked.exception';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { FaceAuthService } from '../face-auth/face-auth.service';
import {
  FACE_REJECT_MESSAGES,
  identifyFace,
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

/** Ulash kodi shuncha vaqt amal qiladi. */
export const KIOSK_PAIRING_TTL_MS = 10 * 60_000;
/** Adashtirmaydigan belgilar: 0/O, 1/I/L yo'q. */
const PAIRING_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PAIRING_LENGTH = 8;

/** «K7QM-3XPA» — ikki bo'lak, o'qish va yozish oson. */
function pairingCode(): string {
  let out = '';
  for (let i = 0; i < PAIRING_LENGTH; i++) {
    out += PAIRING_ALPHABET[randomInt(PAIRING_ALPHABET.length)];
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

/** Kiritilgan kod: chiziq, bo'shliq va kichik harf ahamiyatsiz. */
export function normalizePairingCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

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
    private readonly companyAccess: CompanyAccessService,
  ) {}

  // ── Rahbar: qurilmalarni boshqarish ─────────────────────────────────────

  private view(k: AttendanceKiosk) {
    return {
      id: k.id,
      name: k.name,
      createdAt: k.createdAt.toISOString(),
      lastSeenAt: k.lastSeenAt?.toISOString() ?? null,
      /** `false` — kod berilgan, planshet hali ulanmagan. */
      paired: Boolean(k.tokenHash),
      pairingExpiresAt: k.tokenHash
        ? null
        : (k.pairingExpiresAt?.toISOString() ?? null),
    };
  }

  /** Ulangan qurilmalar va muddati o'tmagan ulash kodlari. */
  async list(companyId: string) {
    const rows = await this.kioskRepo.find({
      where: { companyId, revokedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
    const now = Date.now();
    return rows
      .filter(
        (k) =>
          k.tokenHash ||
          (k.pairingExpiresAt && k.pairingExpiresAt.getTime() > now),
      )
      .map((k) => this.view(k));
  }

  /**
   * Ulash kodi. Kod FAQAT shu javobda ko'rinadi (bazada xeshi), bir
   * martalik va `KIOSK_PAIRING_TTL_MS` ichida amal qiladi. Belgilar
   * adashtirmaydigan to'plamdan (0/O, 1/I yo'q) — planshetga qo'lda yoziladi.
   */
  async createPairing(actor: AuthUser, name: string) {
    if (!actor.companyId) throw new ForbiddenException('Korxona topilmadi');
    const code = pairingCode();
    const saved = await this.kioskRepo.save(
      this.kioskRepo.create({
        companyId: actor.companyId,
        name: name.trim(),
        tokenHash: null,
        pairingCodeHash: hashKioskToken(normalizePairingCode(code)),
        pairingExpiresAt: new Date(Date.now() + KIOSK_PAIRING_TTL_MS),
        createdById: actor.userId,
      }),
    );
    return { ...this.view(saved), code };
  }

  /**
   * Hali ULANMAGAN qurilmaga yangi kod. Kod bazada xesh bo'lib turadi va
   * qayta ko'rsatib bo'lmaydi — oyna yopilgach yagona yo'l yangisini berish
   * (eskisi shu zahoti ishlamay qoladi). Avval oyna yopilsa qator
   * «Ulanmoqda» bo'lib qolar, kodni esa hech qayerdan olib bo'lmasdi.
   * Ulangan qurilmaga kod BERILMAYDI: u ikkinchi planshetni o'sha nom
   * ostida ulash yo'li bo'lardi.
   */
  async renewPairing(companyId: string, id: string) {
    const code = pairingCode();
    const res = await this.kioskRepo.update(
      { id, companyId, revokedAt: IsNull(), tokenHash: IsNull() },
      {
        pairingCodeHash: hashKioskToken(normalizePairingCode(code)),
        pairingExpiresAt: new Date(Date.now() + KIOSK_PAIRING_TTL_MS),
      },
    );
    if (!res.affected) {
      throw new BadRequestException(
        'Qurilma allaqachon ulangan yoki o‘chirilgan.',
      );
    }
    const saved = await this.kioskRepo.findOneByOrFail({ id, companyId });
    return { ...this.view(saved), code };
  }

  /**
   * Planshet kodni kiritdi. Kod muddati o'tmagan va hali ishlatilmagan
   * bo'lsa — qurilma kaliti beriladi (FAQAT shu javobda), kod esa o'chadi.
   * Atomar: bitta kod ikki planshetni ulay olmaydi.
   */
  async pair(code: string) {
    const token = randomBytes(32).toString('hex');
    const raw: unknown = await this.kioskRepo.query(
      `UPDATE attendance_kiosks
          SET token_hash = $2, pairing_code_hash = NULL, pairing_expires_at = NULL,
              paired_at = now(), last_seen_at = now()
        WHERE pairing_code_hash = $1
          AND token_hash IS NULL
          AND revoked_at IS NULL
          AND pairing_expires_at > now()
      RETURNING id`,
      [hashKioskToken(normalizePairingCode(code)), hashKioskToken(token)],
    );
    const rows = (
      Array.isArray(raw) && Array.isArray(raw[0]) ? raw[0] : raw
    ) as { id: string }[];
    if (!rows[0]) {
      throw new BadRequestException(
        'Kod noto‘g‘ri yoki muddati o‘tgan. Rahbardan yangi kod so‘rang.',
      );
    }
    return { token };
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
    if (
      !kiosk.lastSeenAt ||
      now - kiosk.lastSeenAt.getTime() > KIOSK_SEEN_THROTTLE_MS
    ) {
      await this.kioskRepo.update(
        { id: kiosk.id },
        { lastSeenAt: new Date(now) },
      );
    }
    return kiosk;
  }

  private async context(kiosk: AttendanceKiosk) {
    const ctx = await this.attendance.loadCompany(kiosk.companyId);
    // Qurilma xodim sessiyasi emas — korxona holati shu yerda tekshiriladi.
    if (!ctx.company.isActive) {
      throw new BadRequestException(
        'Korxona faol emas — davomat belgilanmaydi.',
      );
    }
    // Qurilma ochiq (`@Public`) marshrut — obuna guard'i uni o'tkazib
    // yuboradi. Telefonda belgilash (POST) obuna tugaganda to'xtaydi,
    // qurilmada ham shunday bo'lsin: qoida BITTA — `getSnapshot`.
    const access = await this.companyAccess.getSnapshot(kiosk.companyId);
    if (access.mode !== SubscriptionAccessMode.FULL) {
      throw new SubscriptionBlockedException(
        access,
        await this.companyAccess.getSupportContacts(),
      );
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

  private async ticket(
    kiosk: AttendanceKiosk,
    rules: AttendanceRules,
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
      ...(await this.stepView(user.id, rules.repeatMinutes)),
    };
  }

  /**
   * Ekranga qadam: `next` (eski sahifalar ham o'qiydi) va `step`. «Qayta
   * qaradi» bo'lsa `next` ham bor — lekin tasdiqlash baribir rad etiladi.
   */
  private async stepView(userId: string, repeatMinutes: number) {
    const step = await this.attendance.kioskStepFor(userId, repeatMinutes);
    return {
      next: step.action === 'repeat' ? step.direction : step.action,
      step:
        step.action === 'repeat'
          ? {
              action: 'repeat' as const,
              direction: step.direction,
              at: step.at.toISOString(),
              earlyMinutes: step.direction === 'in' ? step.earlyMinutes : 0,
            }
          : step,
    };
  }

  private rejected(reason: FacePresenceReject) {
    if (RETRY_REASONS.has(reason)) {
      return {
        status: 'retry' as const,
        message: FACE_REJECT_MESSAGES[reason as FaceRejectReason],
      };
    }
    // Tanimadi, ikki nomzod yaqin yoki tirik emas — tizim taxmin qilmaydi,
    // odam qayta qaraydi. Ism tanlash ATAYLAB yo'q: u yuzni yumshoqroq
    // chegara (1:1) bilan solishtirar va eshik oldida butun ro'yxatni
    // ko'rsatardi — hamkasbiga o'xshagan odam uning nomidan belgilay olardi.
    return { status: 'unknown' as const };
  }

  /** Kadrdagi odam kim. Topilsa — tasdiqlash uchun qisqa muddatli chipta. */
  async identify(kiosk: AttendanceKiosk, frame: Buffer | undefined) {
    if (!frame) throw new BadRequestException('Kadr yuborilmadi');
    const ctx = await this.context(kiosk);
    const { tracked, faces } = await this.candidates(kiosk.companyId);
    const analysis = await this.faceAuth.analyzeFrame(frame);
    const verdict = identifyFace(analysis, faces);
    if (!verdict.ok) return this.rejected(verdict.reason);
    return this.ticket(
      kiosk,
      ctx.rules,
      tracked.get(verdict.userId)!,
      verdict.similarity,
      frame,
    );
  }

  /**
   * Tanilgan xodimning KIRITILGAN yuz rasmi — u ekranda o'zini ko'rib,
   * «bu menmi?» ni tekshirsin. Faqat amaldagi (ishlatilmagan, muddati
   * o'tmagan) va SHU qurilmaga berilgan chipta bilan: chipta esa faqat yuz
   * mos kelganda beriladi, ya'ni ism tanlab birovning rasmini ochib
   * bo'lmaydi.
   */
  async ticketPhoto(
    kiosk: AttendanceKiosk,
    ticket: string,
  ): Promise<Buffer | null> {
    const row = await this.challengeRepo.findOne({
      where: {
        id: ticket,
        kioskId: kiosk.id,
        kind: 'kiosk',
        consumedAt: IsNull(),
      },
    });
    if (!row || row.expiresAt.getTime() < Date.now()) return null;
    return this.faceAuth.photo(kiosk.companyId, row.userId);
  }

  /** «Ha, bu men» — chipta bir marta ishlatiladi. */
  /**
   * Yo'nalishni (kelish/ketish) MIJOZ emas, server aytadi — bazadagi ochiq
   * kelishdan (`nextDirection`). Qurilmada «keldim/ketdim» tanlovi yo'q:
   * odam faqat «bu menmi?» ni tasdiqlaydi. Tanlov berilsa xato bosilgan
   * «ketdim» kelgan odamni ishdan ketgan qilib yozardi.
   */
  async confirm(
    kiosk: AttendanceKiosk,
    ticket: string,
    requested?: AttendanceDirection,
  ) {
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
    const user = await this.attendance.trackedUser(
      kiosk.companyId,
      row.user_id,
    );
    const step = await this.attendance.kioskStepFor(
      user.id,
      ctx.rules.repeatMinutes,
    );
    // Yaqinda belgilangan bo'lsa qayta qarash «ketdi» bo'lib yozilmaydi —
    // faqat ATAYLAB bosilgan «Ishdan ketyapman» o'tadi.
    const direction = kioskConfirmDirection(step, requested);
    if (!direction) {
      throw new BadRequestException(
        step.action === 'repeat' && step.direction === 'out'
          ? 'Ketganingiz allaqachon belgilangan.'
          : 'Kelganingiz allaqachon belgilangan.',
      );
    }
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
