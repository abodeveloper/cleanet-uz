import { Readable } from 'node:stream';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThan, MoreThan, Not, Repository } from 'typeorm';
import { CallStatus } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { TelephonyCall } from '../../entities/telephony-call.entity';
import { TelephonyProviderRegistry } from './providers/telephony-provider.registry';
import {
  RECORDING_STORAGE_DRIVER,
  type RecordingStorageDriver,
} from './storage/recording-storage.driver';
import { buildRecordingKey } from './storage/recording-key.util';

/** Shundan keyin urinishni to'xtatamiz — yozuv provayderda o'chirilgan bo'lishi mumkin. */
const MAX_ATTEMPTS = 8;

/** Zadarma yozuv faylini tayyorlash uchun so'ragan vaqt. */
const RECORDING_READY_DELAY_MS = 45_000;

/**
 * Provayder «yozuv yo'q» degandan keyin nechanchi urinishdan boshlab
 * butunlay voz kechamiz. Birinchi javob juda erta so'ralgan bo'lishi mumkin,
 * shuning uchun bittasiga ishonmaymiz.
 */
const GIVE_UP_AFTER_MISSING_ATTEMPTS = 2;

/**
 * Eski qo'ng'iroqlarni quvib olish oynasi. Bundan narisiga urinmaymiz:
 * provayderda ham yozuv qolmaydi, kron esa har yurishda butun tarixni
 * qayta ishlashi kerak bo'lardi.
 */
const BACKFILL_WINDOW_DAYS = 30;

/** Bir yurishda nechta yozuv yuklab olinadi — provayder limitini urmaslik uchun. */
const FETCH_BATCH = 25;

/** Tozalashda bir so'rovda nechta yozuv olinadi — xotirani to'ldirmaslik uchun. */
const CLEANUP_BATCH = 500;

/**
 * Suhbat yozuvlarini provayderdan tortib olib, o'z saqlagichimizga yozadi.
 *
 * Nega kerak: provayderdagi joy cheklangan (Zadarma'da 200 MB) va havolalar
 * qisqa muddatli. Nizo bir oydan keyin chiqsa, yozuv provayderda qolmagan
 * bo'ladi. Fayl bizda bo'lsa — provayder almashtirilsa ham tarix saqlanadi.
 *
 * Saqlash joyi `RecordingStorageDriver` orqali — disk yoki S3, servis buni
 * bilmaydi.
 */
@Injectable()
export class RecordingStorageService {
  private readonly logger = new Logger(RecordingStorageService.name);

  /** Ayni damda yuklanayotgan qo'ng'iroqlar — takroriy urinishning oldini oladi. */
  private readonly inFlight = new Set<string>();

  constructor(
    @InjectRepository(TelephonyCall)
    private readonly callRepo: Repository<TelephonyCall>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly registry: TelephonyProviderRegistry,
    @Inject(RECORDING_STORAGE_DRIVER)
    private readonly storage: RecordingStorageDriver,
  ) {}

  /**
   * Bitta yozuvni yuklab olib saqlaydi. Webhook javobini kutdirmaslik uchun
   * chaqiruvchi buni `void` bilan fonda ishga tushiradi.
   */
  async store(company: Company, call: TelephonyCall): Promise<boolean> {
    if (!call.recordingId || call.recordingPath) {
      return false;
    }

    // Urinishlar chegarasi SHU YERDA tekshiriladi — ilgari u faqat
    // `fetchPending` so'rovida edi, ya'ni import yo'li orqali kelgan
    // qo'ng'iroq provayderda yozuvi yo'q bo'lsa ham har safar qayta
    // so'ralaverardi. Sinxronizatsiya tez-tez ishlaganda bu bekorga
    // yuzlab so'rov degani.
    if (call.recordingAttempts >= MAX_ATTEMPTS) {
      return false;
    }

    // Bitta qo'ng'iroq bo'yicha ikki hodisa ketma-ket kelishi mumkin
    // (`NOTIFY_OUT_END`, so'ng `NOTIFY_RECORD`) — ikkalasi ham yuklab olishga
    // urinsa, biri ikkinchisining urinishini behuda sarflaydi va ikkalasi
    // bir faylga yozadi.
    if (this.inFlight.has(call.id)) {
      return false;
    }
    this.inFlight.add(call.id);
    try {
      return await this.fetchAndSave(company, call);
    } finally {
      this.inFlight.delete(call.id);
    }
  }

  private async fetchAndSave(
    company: Company,
    call: TelephonyCall,
  ): Promise<boolean> {
    const resolved = this.registry.resolveForCompany(company);
    if (!resolved) {
      return false;
    }

    // Urinishni oldindan yozamiz: jarayon o'rtada uzilsa ham hisob oshadi va
    // cheksiz qayta urinish bo'lmaydi.
    const attempts = call.recordingAttempts + 1;
    await this.callRepo.update(
      { id: call.id },
      { recordingAttempts: attempts },
    );

    // Zadarma faylni tayyorlash uchun ~45 soniya so'raydi. Kutish urinish
    // raqamiga emas, qo'ng'iroq TUGAGAN vaqtiga bog'liq: kron quvib olayotgan
    // yoki xodim yozuvni o'zi so'ragan holatda kutish shart emas.
    const finishedAt = call.endedAt ?? call.startedAt;
    const waitMs = Math.min(
      Math.max(finishedAt.getTime() + RECORDING_READY_DELAY_MS - Date.now(), 0),
      RECORDING_READY_DELAY_MS,
    );
    if (waitMs > 0) {
      await sleep(waitMs);
    }

    const key = buildRecordingKey(company.id, call.id);
    try {
      const link = await resolved.adapter.getRecordingUrl(
        resolved.credentials,
        call.recordingId,
        call.externalId,
      );

      if (link.status === 'missing') {
        await this.markMissing(call, attempts);
        return false;
      }
      if (link.status === 'retry') {
        throw new Error(link.reason);
      }

      const response = await fetch(link.url);
      if (!response.ok || !response.body) {
        throw new Error(`Yuklab olinmadi: HTTP ${response.status}`);
      }

      // Oqim bilan yozamiz — uzun suhbat xotiraga to'liq yuklanmasin.
      const { size } = await this.storage.save(
        key,
        Readable.fromWeb(
          response.body as Parameters<typeof Readable.fromWeb>[0],
        ),
      );

      await this.callRepo.update(
        { id: call.id },
        {
          recordingPath: key,
          recordingSize: String(size),
          recordingFetchedAt: new Date(),
        },
      );

      this.logger.log(
        `Yozuv saqlandi (${this.storage.kind}): ${key} — ${Math.round(size / 1024)} KB`,
      );
      return true;
    } catch (error) {
      this.logger.warn(
        `Yozuvni saqlab bo‘lmadi (call=${call.id}, urinish=${attempts}): ${
          (error as Error).message
        }`,
      );
      return false;
    }
  }

  /**
   * Provayder «bunday yozuv yo'q» dedi.
   *
   * Yozuv identifikatori taxmin bo'lgan bo'lsa (`pbx_call_id` dan olingan) uni
   * tozalaymiz — aks holda interfeysda tinglash tugmasi turaveradi-yu, bosilsa
   * xato beradi. Aniq `call_id_with_rec` esa qoladi: u dalil, faqat
   * urinishlar to'xtatiladi.
   */
  private async markMissing(
    call: TelephonyCall,
    attempts: number,
  ): Promise<void> {
    if (attempts < GIVE_UP_AFTER_MISSING_ATTEMPTS) {
      this.logger.debug(
        `Yozuv hali topilmadi (call=${call.id}, urinish=${attempts}) — keyinroq qayta uriniladi`,
      );
      return;
    }

    const wasGuess = call.recordingId === call.externalId;
    await this.callRepo.update(
      { id: call.id },
      {
        recordingAttempts: MAX_ATTEMPTS,
        ...(wasGuess ? { recordingId: null } : {}),
      },
    );
    this.logger.debug(
      `Bu qo‘ng‘iroqda yozuv yo‘q (call=${call.id}) — urinishlar to‘xtatildi`,
    );
  }

  /**
   * Saqlanmay qolganlarni qayta uradi. Webhook paytida tarmoq uzilishi yoki
   * provayder xatosi bo'lsa, yozuv shu yerda quvib olinadi.
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async fetchPending(): Promise<void> {
    const since = new Date(
      Date.now() - BACKFILL_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    );

    const pending = await this.callRepo.find({
      where: {
        recordingId: Not(IsNull()),
        recordingPath: IsNull(),
        recordingAttempts: LessThan(MAX_ATTEMPTS),
        startedAt: MoreThan(since),
      },
      order: { startedAt: 'DESC' },
      take: FETCH_BATCH,
    });

    /**
     * Yozuv identifikatorisiz qolgan javob berilgan qo'ng'iroqlar.
     *
     * Zadarma `is_recorded` ni chiquvchi qo'ng'iroqlarda yubormaydi va
     * `NOTIFY_RECORD` ni ham faqat kiruvchilarga yuboradi — shuning uchun bu
     * yerda xom payloaddagi bayroqqa tayanib bo'lmaydi (ilgari shunday edi va
     * chiquvchi qo'ng'iroqlar yozuvi umuman quvib olinmasdi). Javob berilgan
     * va davomiyligi bor qo'ng'iroqni nomzod deb olamiz: yozuv chindan yo'q
     * bo'lsa provayder shuni aytadi va urinish to'xtaydi.
     */
    const candidates = await this.callRepo
      .createQueryBuilder('call')
      .where('call.recording_id IS NULL')
      .andWhere('call.recording_path IS NULL')
      .andWhere('call.recording_attempts < :maxAttempts', {
        maxAttempts: MAX_ATTEMPTS,
      })
      .andWhere('call.status = :answered', { answered: CallStatus.ANSWERED })
      .andWhere('call.duration_sec > 0')
      .andWhere('call.started_at > :since', { since })
      .orderBy('call.started_at', 'DESC')
      .take(FETCH_BATCH)
      .getMany();

    const queue = [...pending];
    for (const call of candidates) {
      // Zadarma yozuvni `pbx_call_id` bo'yicha ham beradi — aniq
      // `call_id_with_rec` kelmagan bo'lsa shuni ishlatamiz.
      await this.callRepo.update(
        { id: call.id },
        { recordingId: call.externalId },
      );
      queue.push(this.callRepo.merge(call, { recordingId: call.externalId }));
    }
    if (!queue.length) return;

    // Korxonani har qo'ng'iroq uchun qayta o'qimaymiz.
    const companies = new Map<string, Company | null>();
    for (const call of queue) {
      if (!companies.has(call.companyId)) {
        companies.set(
          call.companyId,
          await this.companyRepo.findOne({ where: { id: call.companyId } }),
        );
      }
      const company = companies.get(call.companyId);
      if (company) {
        await this.store(company, call);
      }
    }
  }

  /**
   * Muddati o'tgan yozuvlarni o'chiradi. Yozuv shaxsiy ma'lumot — uni cheksiz
   * saqlash mumkin emas. Muddat har korxona sozlamasida (sukut bo'yicha 6 oy).
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupExpired(): Promise<void> {
    const companies = await this.companyRepo.find({
      select: ['id', 'recordingRetentionDays'],
    });

    for (const company of companies) {
      const days = company.recordingRetentionDays;
      if (!days || days <= 0) continue;

      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      let removed = 0;

      // Bo'lak-bo'lak o'chiramiz: yillar o'tib yig'ilgan yozuvlarni bir
      // so'rovda xotiraga olib bo'lmaydi.
      for (;;) {
        const expired = await this.callRepo.find({
          where: {
            companyId: company.id,
            recordingPath: Not(IsNull()),
            startedAt: LessThan(cutoff),
          },
          select: ['id', 'recordingPath'],
          take: CLEANUP_BATCH,
        });
        if (!expired.length) break;

        for (const call of expired) {
          if (call.recordingPath) {
            await this.storage.remove(call.recordingPath);
          }
          await this.callRepo.update(
            { id: call.id },
            { recordingPath: null, recordingSize: null },
          );
        }
        removed += expired.length;
        if (expired.length < CLEANUP_BATCH) break;
      }

      if (removed) {
        this.logger.log(
          `Muddati o‘tgan ${removed} ta yozuv o‘chirildi (korxona ${company.id}, ${days} kun)`,
        );
      }
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
