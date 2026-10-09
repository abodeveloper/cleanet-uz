import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThan, MoreThan, Repository } from 'typeorm';
import { SecurityAlertService } from '../../common/services/security-alert.service';
import type { ClientRequestMeta } from '../../common/utils/request-meta.util';
import {
  FaceAttemptIncident,
  type FaceIncidentResolution,
} from '../../entities/face-attempt-incident.entity';
import { FaceLoginAttempt } from '../../entities/face-login-attempt.entity';
import { User } from '../../entities/user.entity';
import { UserSession } from '../../entities/user-session.entity';
import { deviceFingerprint } from '../../common/utils/device-fingerprint.util';
import { toStoredFacePhoto } from './face-photo';
import {
  FACE_ATTEMPT_PHOTOS_PER_DAY,
  FACE_ATTEMPT_RETENTION_DAYS,
  FACE_INCIDENT_AUTO_CLOSE_MS,
  FACE_INCIDENT_GROUP_MS,
  FACE_MULTI_ACCOUNT_WINDOW_MS,
  assessIncidentRisk,
  incidentExplainedBySuccess,
  moreSevereReason,
  type RejectedAttemptEvidence,
} from './face-rules';

const DAY_MS = 24 * 60 * 60_000;

export type FaceAttemptFrame = 'front' | 'action';
export type FaceIncidentView = 'open' | 'closed';
export type FaceIncidentVerdict = 'employee' | 'intruder';

/** Rahbar ro'yxatidagi hodisa — rasmlarning o'zi emas, borligi. */
export interface FaceIncidentRow {
  id: string;
  userId: string;
  userName: string | null;
  status: string;
  resolution: string | null;
  reason: string;
  /** Xavf darajasi — hukm emas (`assessIncidentRisk`). */
  riskLevel: 'high' | 'normal';
  riskReasons: string[];
  attemptCount: number;
  firstAt: string;
  lastAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  hasPhotos: boolean;
  resolvedAt: string | null;
  resolvedByName: string | null;
}

export interface FaceIncidentDetail extends FaceIncidentRow {
  attempts: {
    id: string;
    reason: string;
    hasPhotos: boolean;
    createdAt: string;
  }[];
}

/**
 * Yuz tasdiqlanmagan kirish HODISALARI — jurnal emas, ISH navbati.
 *
 * Rad etishlarning aksariyati xodimning o'zi (qorong'i, burchak), shuning
 * uchun har urinish alohida qator va xabar bo'lsa ro'yxat shovqinga to'lib,
 * haqiqiy hujum ko'milib ketardi. Uch qatlam:
 * 1. bir akkauntga qisqa oraliqdagi urinishlar BITTA hodisa;
 * 2. bazadan aniq bilinadigani o'zi yopiladi — keyin yuz bilan kirildi va
 *    kadrdagi odam o'sha (`incidentExplainedBySuccess`), kadrlar o'chadi;
 * 3. xabar hodisaga bitta va faqat sinov O'TMAY tugaganda — xodim keyingi
 *    urinishda o'tib ketsa rahbar bezovta qilinmaydi.
 * Qolganini rahbar hal qiladi: «Xodimning o'zi» (kadrlar o'chadi) yoki
 * «Begona» (dalil 90 kun saqlanadi).
 *
 * Bu servisdagi xatolar kirish oqimini BUZMAYDI (`record*`, `resolveOnSuccess`
 * ichida ushlanadi): aks holda hujumchi 500 javobidan qaysi tekshiruv
 * ushlaganini taxmin qilishi, xodim esa kira olmay qolishi mumkin edi.
 */
@Injectable()
export class FaceAttemptsService {
  private readonly logger = new Logger(FaceAttemptsService.name);

  constructor(
    @InjectRepository(FaceAttemptIncident)
    private readonly incidents: Repository<FaceAttemptIncident>,
    @InjectRepository(FaceLoginAttempt)
    private readonly attempts: Repository<FaceLoginAttempt>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(UserSession)
    private readonly sessions: Repository<UserSession>,
    private readonly securityAlert: SecurityAlertService,
  ) {}

  // ── Kirish oqimidan ──────────────────────────────────────────────────

  /**
   * Xavfsizlik sababi bilan rad etilgan urinishni hodisaga yozadi.
   * `challengeFinished` — sinov shu urinish bilan tugadi (urinishlar
   * qolmadi): xabar darhol. Aks holda xabar sinov muddati o'tgach
   * (`notifyDue`) — xodim keyingi urinishda o'tsa, xabar umuman ketmaydi.
   */
  async recordRejection(input: {
    user: Pick<User, 'id' | 'companyId'>;
    challenge: { id: string; expiresAt: Date };
    reason: string;
    similarity: number | null;
    frames: { front: Buffer; action: Buffer };
    embeddings: { front: number[] | null; action: number[] | null };
    meta: ClientRequestMeta;
    challengeFinished: boolean;
  }): Promise<void> {
    try {
      const now = new Date();
      const incident =
        (await this.incidents.findOne({
          where: {
            userId: input.user.id,
            status: 'open',
            lastAt: MoreThan(new Date(now.getTime() - FACE_INCIDENT_GROUP_MS)),
          },
          order: { lastAt: 'DESC' },
        })) ??
        this.incidents.create({
          companyId: input.user.companyId,
          userId: input.user.id,
          status: 'open',
          reason: input.reason,
          attemptCount: 0,
          firstAt: now,
          notifiedAt: null,
        });
      incident.attemptCount += 1;
      incident.lastAt = now;
      incident.reason = moreSevereReason(incident.reason, input.reason);
      incident.ipAddress = input.meta.ipAddress;
      incident.userAgent = input.meta.userAgent;
      incident.challengeExpiresAt = input.challenge.expiresAt;
      const saved = await this.incidents.save(incident);

      const today = await this.attempts.count({
        where: {
          userId: input.user.id,
          hasPhotos: true,
          createdAt: MoreThan(new Date(now.getTime() - DAY_MS)),
        },
      });
      const withPhotos = today < FACE_ATTEMPT_PHOTOS_PER_DAY;
      const [frontPhoto, actionPhoto] = withPhotos
        ? await Promise.all([
            toStoredFacePhoto(input.frames.front),
            toStoredFacePhoto(input.frames.action),
          ])
        : [null, null];
      const nonEmpty = (e: number[] | null) => (e && e.length > 0 ? e : null);

      await this.attempts.save(
        this.attempts.create({
          companyId: input.user.companyId,
          incidentId: saved.id,
          userId: input.user.id,
          challengeId: input.challenge.id,
          reason: input.reason,
          similarity: input.similarity,
          ipAddress: input.meta.ipAddress,
          userAgent: input.meta.userAgent,
          frontEmbedding: nonEmpty(input.embeddings.front),
          actionEmbedding: nonEmpty(input.embeddings.action),
          frontPhoto,
          actionPhoto,
          hasPhotos: withPhotos,
        }),
      );

      await this.refreshRisk(saved.id);
      if (input.challengeFinished) await this.notifyOnce(saved.id);
    } catch (err) {
      this.logger.error(
        `Rad etilgan yuz urinishi saqlanmadi (${input.user.id})`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  /**
   * Yuz bilan MUVAFFAQIYATLI kirildi — shu akkauntning yaqindagi ochiq
   * hodisalari «xodimning o'zi edi» deb izohlansa yopiladi va kadrlari
   * o'chiriladi. Faqat aniq fakt bo'yicha (`incidentExplainedBySuccess`).
   */
  async resolveOnSuccess(
    userId: string,
    challengeId: string,
    embedding: number[],
  ): Promise<void> {
    try {
      const open = await this.incidents.find({
        where: {
          userId,
          status: 'open',
          lastAt: MoreThan(new Date(Date.now() - FACE_INCIDENT_AUTO_CLOSE_MS)),
        },
      });
      if (open.length === 0) return;

      const passed = { challengeId, embedding };
      for (const incident of open) {
        const evidence = await this.evidenceOf(incident.id);
        if (!incidentExplainedBySuccess(evidence, passed)) continue;
        const resolution: FaceIncidentResolution = evidence.every(
          (a) => a.challengeId === challengeId,
        )
          ? 'passed_same_challenge'
          : 'passed_later';
        await this.closeAsEmployee(incident.id, resolution, null);
      }
    } catch (err) {
      this.logger.error(
        `Yuz hodisasi avtomatik yopilmadi (${userId})`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  private async evidenceOf(incidentId: string): Promise<RejectedAttemptEvidence[]> {
    const rows = await this.attempts
      .createQueryBuilder('a')
      .select(['a.id', 'a.challengeId', 'a.reason'])
      .addSelect(['a.frontEmbedding', 'a.actionEmbedding'])
      .where('a.incidentId = :incidentId', { incidentId })
      .getMany();
    return rows.map((a) => ({
      reason: a.reason,
      challengeId: a.challengeId,
      embeddings: [a.frontEmbedding, a.actionEmbedding].filter(
        (e): e is number[] => Array.isArray(e) && e.length > 0,
      ),
    }));
  }

  /** «Xodimning o'zi» — kadrlar VA izlar darhol o'chiriladi. */
  private async closeAsEmployee(
    incidentId: string,
    resolution: FaceIncidentResolution,
    actorId: string | null,
  ): Promise<void> {
    await this.incidents.update(
      { id: incidentId, status: 'open' },
      {
        status: 'employee',
        resolution,
        resolvedAt: new Date(),
        resolvedById: actorId,
      },
    );
    await this.attempts.update(
      { incidentId },
      {
        frontPhoto: null,
        actionPhoto: null,
        frontEmbedding: null,
        actionEmbedding: null,
        hasPhotos: false,
      },
    );
  }

  // ── Xavf darajasi ────────────────────────────────────────────────────

  /**
   * Bazadagi faktlardan xavf bahosi (`assessIncidentRisk`). Hukm EMAS —
   * qarorni rahbar beradi; baho navbat tartibi va xabar ohangi uchun.
   */
  private async refreshRisk(incidentId: string): Promise<void> {
    const incident = await this.incidents.findOne({ where: { id: incidentId } });
    if (!incident) return;

    const attempts = await this.attempts.find({
      select: ['reason', 'similarity'],
      where: { incidentId },
    });

    const otherAccountsFromIp = incident.ipAddress
      ? Number(
          (
            await this.attempts
              .createQueryBuilder('a')
              .select('COUNT(DISTINCT a.user_id)', 'n')
              .where('a.companyId = :companyId', { companyId: incident.companyId })
              .andWhere('a.ipAddress = :ip', { ip: incident.ipAddress })
              .andWhere('a.userId <> :userId', { userId: incident.userId })
              .andWhere('a.createdAt > :since', {
                since: new Date(Date.now() - FACE_MULTI_ACCOUNT_WINDOW_MS),
              })
              .getRawOne<{ n: string }>()
          )?.n ?? 0,
        )
      : 0;

    const risk = assessIncidentRisk({
      attempts: attempts.map((a) => ({
        reason: a.reason,
        similarity: a.similarity,
      })),
      otherAccountsFromIp,
      deviceSeenBefore: await this.deviceSeenBefore(incident),
    });
    await this.incidents.update(
      { id: incidentId },
      { riskLevel: risk.level, riskReasons: risk.reasons },
    );
  }

  /**
   * Bu akkauntga shu qurilma YOKI shu IP'dan ilgari muvaffaqiyatli
   * kirilganmi (`user_sessions`). Kirish tarixi yo'q bo'lsa `null` —
   * solishtirib bo'lmaydi, ya'ni «notanish» deb aytilmaydi.
   */
  private async deviceSeenBefore(
    incident: FaceAttemptIncident,
  ): Promise<boolean | null> {
    const sessions = await this.sessions.find({
      select: ['ipAddress', 'lastIp', 'userAgent'],
      where: { userId: incident.userId },
      order: { createdAt: 'DESC' },
      take: 200,
    });
    if (sessions.length === 0) return null;
    const fp = incident.userAgent ? deviceFingerprint(incident.userAgent) : null;
    return sessions.some(
      (s) =>
        (incident.ipAddress &&
          (s.ipAddress === incident.ipAddress || s.lastIp === incident.ipAddress)) ||
        (fp !== null && fp !== 'unknown' && deviceFingerprint(s.userAgent) === fp),
    );
  }

  // ── Xabar ────────────────────────────────────────────────────────────

  /**
   * Hodisaga BITTA xabar. `notified_at` atomar egallanadi — tez yo'l
   * (sinov tugadi) va cron bir vaqtda kelsa ham ikki marta ketmaydi.
   */
  private async notifyOnce(incidentId: string): Promise<void> {
    const claim = await this.incidents.update(
      { id: incidentId, notifiedAt: IsNull(), status: 'open' },
      { notifiedAt: new Date() },
    );
    if (!claim.affected) return;

    // Oradagi daqiqalarda boshqa akkauntlarga ham urinilgan bo'lishi mumkin.
    await this.refreshRisk(incidentId);
    const incident = await this.incidents.findOne({ where: { id: incidentId } });
    const user = incident
      ? await this.users.findOne({ where: { id: incident.userId } })
      : null;
    if (!incident || !user) return;

    await this.securityAlert.notifyFaceRejected({
      companyId: incident.companyId,
      userId: user.id,
      userName: user.fullName,
      phone: user.phone,
      meta: { ipAddress: incident.ipAddress, userAgent: incident.userAgent },
      incidentId: incident.id,
      attemptCount: incident.attemptCount,
      risk: { level: incident.riskLevel, reasons: incident.riskReasons },
    });
  }

  /**
   * Sinovi o'tmay tugagan (muddati o'tgan) va hali xabar ketmagan ochiq
   * hodisalar. Kechikish — sinov muddati (2 daqiqa) + bir daqiqa.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async notifyDue(): Promise<void> {
    const due = await this.incidents.find({
      select: ['id'],
      where: {
        status: 'open',
        notifiedAt: IsNull(),
        challengeExpiresAt: LessThan(new Date()),
      },
      take: 100,
    });
    for (const { id } of due) {
      try {
        await this.notifyOnce(id);
      } catch (err) {
        this.logger.warn(
          `Yuz hodisasi xabari yuborilmadi (${id}): ${err instanceof Error ? err.message : err}`,
        );
      }
    }
  }

  // ── Rahbar ───────────────────────────────────────────────────────────

  /**
   * `open` — rahbar qarorini kutayotganlar (faqat xabari ketganlar: sinov
   * hali davom etayotgan hodisa navbatda chaqnab-yo'qolmasin); `closed` —
   * hal qilinganlar.
   */
  async list(companyId: string, view: FaceIncidentView) {
    const base = () =>
      this.incidents
        .createQueryBuilder('i')
        .where('i.companyId = :companyId', { companyId })
        .andWhere('i.lastAt > :since', { since: this.cutoff() });
    const openScope = (qb: ReturnType<typeof base>) =>
      qb.andWhere("i.status = 'open'").andWhere('i.notifiedAt IS NOT NULL');
    const closedScope = (qb: ReturnType<typeof base>) =>
      qb.andWhere("i.status <> 'open'");

    const [open, closed] = await Promise.all([
      openScope(base()).getCount(),
      closedScope(base()).getCount(),
    ]);

    const qb = (view === 'open' ? openScope : closedScope)(base())
      .leftJoinAndSelect('i.user', 'u')
      .leftJoinAndSelect('i.resolvedBy', 'rb')
      // Ochiq navbatda yuqori xavf tepada — rahbar avval shuni ko'rsin.
      .addSelect("CASE WHEN i.risk_level = 'high' AND i.status = 'open' THEN 0 ELSE 1 END", 'risk_rank')
      .orderBy('risk_rank', 'ASC')
      .addOrderBy(view === 'open' ? 'i.lastAt' : 'i.resolvedAt', 'DESC')
      .take(100);
    const rows = await qb.getMany();
    const withPhotos = await this.incidentsWithPhotos(rows.map((r) => r.id));

    return {
      counts: { open, closed },
      items: rows.map((r) => this.toRow(r, withPhotos.has(r.id))),
    };
  }

  async detail(companyId: string, id: string): Promise<FaceIncidentDetail> {
    const incident = await this.incidents.findOne({
      where: { id, companyId },
      relations: ['user', 'resolvedBy'],
    });
    if (!incident) throw new NotFoundException('Hodisa topilmadi');
    const attempts = await this.attempts.find({
      where: { incidentId: id },
      select: ['id', 'reason', 'hasPhotos', 'createdAt'],
      order: { createdAt: 'ASC' },
    });
    return {
      ...this.toRow(incident, attempts.some((a) => a.hasPhotos)),
      attempts: attempts.map((a) => ({
        id: a.id,
        reason: a.reason,
        hasPhotos: a.hasPhotos,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Rahbar qarori. Faqat OCHIQ hodisaga: yopilgan qarorni qayta yozish
   * («xodimning o'zi» bo'lganda kadrlar allaqachon o'chgan) iz qoldirmasdi.
   */
  async resolve(
    companyId: string,
    id: string,
    verdict: FaceIncidentVerdict,
    actorId: string,
  ): Promise<FaceIncidentDetail> {
    const incident = await this.incidents.findOne({ where: { id, companyId } });
    if (!incident) throw new NotFoundException('Hodisa topilmadi');
    if (incident.status !== 'open') {
      throw new BadRequestException('Bu hodisa allaqachon hal qilingan');
    }
    if (verdict === 'employee') {
      await this.closeAsEmployee(id, 'manual', actorId);
    } else {
      await this.incidents.update(
        { id, status: 'open' },
        {
          status: 'intruder',
          resolution: 'manual',
          resolvedAt: new Date(),
          resolvedById: actorId,
        },
      );
    }
    return this.detail(companyId, id);
  }

  /** Bitta kadr — faqat o'z korxonasidan. */
  async photo(
    companyId: string,
    attemptId: string,
    frame: FaceAttemptFrame,
  ): Promise<Buffer | null> {
    const column = frame === 'front' ? 'frontPhoto' : 'actionPhoto';
    const row = await this.attempts
      .createQueryBuilder('a')
      .select('a.id')
      .addSelect(`a.${column}`)
      .where('a.id = :id', { id: attemptId })
      .andWhere('a.companyId = :companyId', { companyId })
      .getOne();
    return row?.[column] ?? null;
  }

  private async incidentsWithPhotos(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const rows = await this.attempts.find({
      select: ['incidentId'],
      where: { incidentId: In(ids), hasPhotos: true },
    });
    return new Set(rows.map((r) => r.incidentId));
  }

  private toRow(i: FaceAttemptIncident, hasPhotos: boolean): FaceIncidentRow {
    return {
      id: i.id,
      userId: i.userId,
      userName: i.user?.fullName ?? null,
      status: i.status,
      resolution: i.resolution,
      reason: i.reason,
      riskLevel: i.riskLevel,
      riskReasons: i.riskReasons ?? [],
      attemptCount: i.attemptCount,
      firstAt: i.firstAt.toISOString(),
      lastAt: i.lastAt.toISOString(),
      ipAddress: i.ipAddress,
      userAgent: i.userAgent,
      hasPhotos,
      resolvedAt: i.resolvedAt ? i.resolvedAt.toISOString() : null,
      resolvedByName: i.resolvedBy?.fullName ?? null,
    };
  }

  private cutoff(): Date {
    return new Date(Date.now() - FACE_ATTEMPT_RETENTION_DAYS * DAY_MS);
  }

  /** Muddati o'tgan hodisalar urinishlari va kadrlari bilan o'chiriladi. */
  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async purgeExpired(): Promise<number> {
    const res = await this.incidents.delete({ lastAt: LessThan(this.cutoff()) });
    const count = res.affected ?? 0;
    if (count > 0) this.logger.log(`Eskirgan yuz hodisalari o'chirildi: ${count}`);
    return count;
  }

}
