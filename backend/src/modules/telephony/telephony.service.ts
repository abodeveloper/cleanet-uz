import { CompanyFeaturesService } from '../../common/services/company-features.service';
import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { CallDirection, CallStatus } from '../../common/enums';
import {
  TELEPHONY_CALL_FINISHED_EVENT,
  type TelephonyCallFinishedEvent,
} from '../../common/events/telephony-call.event';
import { TenantService } from '../../common/services/tenant.service';
import { RealtimeStreamService } from '../../common/services/realtime-stream.service';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { TelephonyCall } from '../../entities/telephony-call.entity';
import { User } from '../../entities/user.entity';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import {
  DEFAULT_IMPORT_DAYS,
  ImportCallsDto,
  MAX_IMPORT_DAYS,
  StartCallDto,
  TelephonyCallsQueryDto,
  UpdateTelephonySettingsDto,
} from './dto/telephony.dto';
import { PHONE_MATCH_LENGTH, phoneMatchKey } from './phone-match.util';
import type {
  NormalizedCallEvent,
  ProviderCallRecord,
  TelephonyCredentials,
  TelephonyProviderAdapter,
} from './providers/telephony-provider.interface';
import { TelephonyProviderRegistry } from './providers/telephony-provider.registry';
import { RecordingStorageService } from './recording-storage.service';
import {
  RECORDING_STORAGE_DRIVER,
  type ByteRange,
  type RecordingStorageDriver,
} from './storage/recording-storage.driver';

/** Postgres unique violation. */
const UNIQUE_VIOLATION = '23505';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Zadarma statistika so'rovi bir marta 30 kundan ko'pini bermaydi. */
const HISTORY_CHUNK_DAYS = 30;

/**
 * Soatlik moslashtirish qancha orqaga qaraydi.
 *
 * Webhook server o'chgan yoki imzo qoidasi mos kelmagan paytda yo'qolgan
 * qo'ng'iroqlar shu oyna ichida o'z-o'zidan tiklanadi.
 */
const HISTORY_SYNC_DAYS = 3;

type CompanyTelephony = {
  company: Company;
  adapter: TelephonyProviderAdapter;
  credentials: TelephonyCredentials;
};

@Injectable()
export class TelephonyService {
  private readonly logger = new Logger(TelephonyService.name);

  constructor(
    @InjectRepository(TelephonyCall)
    private readonly callRepo: Repository<TelephonyCall>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly registry: TelephonyProviderRegistry,
    private readonly recordings: RecordingStorageService,
    @Inject(RECORDING_STORAGE_DRIVER)
    private readonly storage: RecordingStorageDriver,
    private readonly events: EventEmitter2,
    private readonly tenantService: TenantService,
    private readonly platformSettings: PlatformSettingsService,
    private readonly stream: RealtimeStreamService,
    private readonly features: CompanyFeaturesService,
  ) {}

  /**
   * Kiruvchi qo'ng'iroq bosqichi ochiq ekranlarga (2026-11-20, 2-bosqich):
   * chalinyapti → javob berildi → tugadi. Faqat id va bosqich — mijoz
   * ma'lumotini ekran huquq bilan o'zi so'raydi (`/order-requests/call-context`),
   * korxona kanalida esa haydovchi va kassir ham bor. Kim ko'rishi ekranda:
   * javob berilgach faqat javob bergan operator.
   */
  private announceIncoming(
    companyId: string,
    call: TelephonyCall,
    type: NormalizedCallEvent['type'],
  ): void {
    if (call.direction !== CallDirection.INCOMING) return;
    const phase =
      type === 'start' ? 'ringing' : type === 'answer' ? 'answered' : type === 'end' ? 'ended' : null;
    if (!phase) return;
    this.stream.pushToCompany(companyId, {
      kind: 'call',
      callId: call.id,
      phase,
      status: call.status,
      operatorId: call.operatorId ?? null,
    });
  }

  /**
   * Webhook token bo'yicha korxonani va uning adapterini topadi.
   * Webhook autentifikatsiyasiz kelgani uchun tenant konteksti bu yerda yo'q —
   * korxona faqat token orqali aniqlanadi.
   */
  async resolveByWebhookToken(token: string): Promise<CompanyTelephony> {
    const normalized = token?.trim();
    if (!normalized) {
      throw new NotFoundException('Telefoniya sozlanmagan');
    }

    const company = await this.companyRepo.findOne({
      where: { telephonyWebhookToken: normalized },
    });
    if (!company || !company.telephonyEnabled) {
      throw new NotFoundException('Telefoniya sozlanmagan');
    }

    return this.buildTelephony(company);
  }

  /** Joriy korxona uchun adapter (autentifikatsiyali so'rovlarda). */
  async resolveForCurrentCompany(): Promise<CompanyTelephony> {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company || !company.telephonyEnabled) {
      throw new BadRequestException('Telefoniya sozlanmagan');
    }
    return this.buildTelephony(company);
  }

  private buildTelephony(company: Company): CompanyTelephony {
    if (!company.telephonyProvider) {
      throw new BadRequestException('Telefoniya provayderi tanlanmagan');
    }
    const adapter = this.registry.get(company.telephonyProvider);
    if (!adapter) {
      throw new BadRequestException(
        `Telefoniya provayderi qo‘llab-quvvatlanmaydi: ${company.telephonyProvider}`,
      );
    }
    const apiKey = company.telephonyApiKey?.trim();
    const apiSecret = company.telephonyApiSecret?.trim();
    if (!apiKey || !apiSecret) {
      throw new BadRequestException('Telefoniya kalitlari sozlanmagan');
    }
    return { company, adapter, credentials: { apiKey, apiSecret } };
  }

  /**
   * Hodisani qo'llaydi. Bir qo'ng'iroq bo'yicha bir necha hodisa keladi
   * (start → answer → end → record), hammasi bitta yozuvni to'ldiradi.
   */
  async applyEvent(
    company: Company,
    event: NormalizedCallEvent,
  ): Promise<TelephonyCall> {
    const call = await this.findOrCreateCall(company, event);
    await this.backfill(company, call, event);

    if (event.type === 'answer') {
      call.answeredAt = event.occurredAt;
      call.status = CallStatus.ANSWERED;
      // Kiruvchi qo'ng'iroqda xodim — javob bergan kishi. Chiquvchi va ichki
      // qo'ng'iroqda esa qo'ng'iroqni boshlagan xodim biriktirilgan bo'ladi,
      // uni javob beruvchi bilan almashtirmaymiz.
      if (
        event.internalExtension &&
        call.direction === CallDirection.INCOMING &&
        event.internalExtension !== call.internalExtension
      ) {
        call.internalExtension = event.internalExtension;
        call.operatorId = await this.findOperatorId(
          company.id,
          event.internalExtension,
        );
      }
    }

    if (event.type === 'end') {
      call.endedAt = event.occurredAt;
      call.durationSec = event.durationSec ?? 0;
      call.status = event.status ?? CallStatus.FAILED;
      if (event.recordingId) {
        call.recordingId = event.recordingId;
      } else if (event.isRecorded && !call.recordingId) {
        // Tashqi qo'ng'iroqlarda `call_id_with_rec` NOTIFY_RECORD bilan keyinroq
        // kelishi mumkin — hozircha `pbx_call_id` orqali yuklab olamiz.
        call.recordingId = call.externalId;
      }
      // Javob berilmagan kiruvchi qo'ng'iroq — eng qimmatli signal.
      if (
        call.direction === CallDirection.INCOMING &&
        call.status !== CallStatus.ANSWERED &&
        !call.answeredAt
      ) {
        call.status = CallStatus.MISSED;
      }
    }

    if (event.type === 'record' && event.recordingId) {
      call.recordingId = event.recordingId;
    }

    // Xom payloadni hodisa nomi bo'yicha yig'amiz. Ilgari har hodisa
    // oldingisini o'chirib yozardi — `NOTIFY_RECORD` (unda faqat ikkita
    // maydon bor) qo'ng'iroq yakuni haqidagi butun ma'lumotni yo'q qilardi va
    // nosozlikni keyin tekshirib bo'lmasdi.
    call.rawPayload = this.mergeRawPayload(call.rawPayload, event);
    const saved = await this.callRepo.save(call);

    // Yozuvni o'z saqlagichimizga ko'chiramiz. Webhook javobini kutdirmaymiz:
    // provayder 200 ni tez kutadi, yuklab olish esa sekundlar olishi mumkin.
    // Xato bo'lsa `fetchPending` cron'i quvib oladi.
    if (saved.recordingId && !saved.recordingPath) {
      void this.recordings.store(company, saved);
    }

    this.announceIncoming(company.id, saved, event.type);

    if (event.type === 'end') {
      const payload: TelephonyCallFinishedEvent = {
        companyId: company.id,
        callId: saved.id,
        direction: saved.direction,
        status: saved.status,
        callerNumber: saved.callerNumber,
        customerId: saved.customerId,
        operatorId: saved.operatorId,
        durationSec: saved.durationSec,
      };
      this.events.emit(TELEPHONY_CALL_FINISHED_EVENT, payload);
    }

    return saved;
  }

  /**
   * Hodisalar tartibsiz kelishi yoki birinchisi yo'qolishi mumkin — masalan
   * `NOTIFY_RECORD` da raqamlar umuman yo'q. Shuning uchun har hodisada
   * yozuvning hali bo'sh maydonlarini to'ldiramiz. To'lgan maydonga tegmaymiz:
   * birinchi hodisadagi ma'lumot eng ishonchlisi.
   */
  private async backfill(
    company: Company,
    call: TelephonyCall,
    event: NormalizedCallEvent,
  ): Promise<void> {
    // Raqamsiz yaratilgan yozuvda yo'nalish taxminiy — raqamlar kelgach
    // uni ham qayta belgilaymiz.
    const hadNoNumbers = !call.callerNumber && !call.calleeNumber;

    if (!call.callerNumber && event.callerNumber) {
      call.callerNumber = event.callerNumber;
    }
    if (!call.calleeNumber && event.calleeNumber) {
      call.calleeNumber = event.calleeNumber;
    }
    if (!call.internalExtension && event.internalExtension) {
      call.internalExtension = event.internalExtension;
    }
    if (hadNoNumbers && (event.callerNumber || event.calleeNumber)) {
      call.direction = event.direction;
    }
    if (!call.customerId) {
      // Mijoz yozuvdagi yakuniy yo'nalish bo'yicha izlanadi, hodisadagi
      // taxmin bo'yicha emas: `NOTIFY_ANSWER` da yo'nalish noaniqroq va
      // noto'g'ri tomondan izlash korxonaning o'z DID raqamini «mijoz» deb
      // topib berishi mumkin.
      call.customerId = await this.findCustomerId(company.id, {
        direction: call.direction,
        callerNumber: call.callerNumber,
        calleeNumber: call.calleeNumber,
      });
    }
    if (!call.operatorId && call.internalExtension) {
      call.operatorId = await this.findOperatorId(
        company.id,
        call.internalExtension,
      );
    }
  }

  private async findOrCreateCall(
    company: Company,
    event: NormalizedCallEvent,
  ): Promise<TelephonyCall> {
    const where = {
      companyId: company.id,
      provider: company.telephonyProvider!,
      externalId: event.externalId,
    };

    const existing = await this.callRepo.findOne({ where });
    if (existing) {
      return existing;
    }

    const created = this.callRepo.create({
      ...where,
      direction: event.direction,
      status: event.status ?? CallStatus.RINGING,
      callerNumber: event.callerNumber,
      calleeNumber: event.calleeNumber,
      internalExtension: event.internalExtension,
      startedAt: event.occurredAt,
      customerId: await this.findCustomerId(company.id, event),
      operatorId: event.internalExtension
        ? await this.findOperatorId(company.id, event.internalExtension)
        : null,
      durationSec: 0,
    });

    try {
      return await this.callRepo.save(created);
    } catch (error) {
      // Hodisalar parallel kelsa ikkalasi ham yozuv yaratmoqchi bo'ladi —
      // unique indeks buni to'xtatadi, mavjudini o'qiymiz.
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
        const found = await this.callRepo.findOne({ where });
        if (found) {
          return found;
        }
      }
      throw error;
    }
  }

  /**
   * Tashqi raqam bo'yicha mijozni topadi. Ichki qo'ng'iroqda mijoz yo'q.
   */
  private async findCustomerId(
    companyId: string,
    call: {
      direction: CallDirection;
      callerNumber: string | null;
      calleeNumber: string | null;
    },
  ): Promise<string | null> {
    if (call.direction === CallDirection.INTERNAL) {
      return null;
    }
    const externalNumber =
      call.direction === CallDirection.OUTGOING
        ? call.calleeNumber
        : call.callerNumber;

    const key = phoneMatchKey(externalNumber);
    if (!key) {
      return null;
    }

    const customer = await this.customerRepo
      .createQueryBuilder('customer')
      .select('customer.id', 'id')
      .where('customer.company_id = :companyId', { companyId })
      .andWhere(
        new Brackets((qb) => {
          qb.where(
            "RIGHT(regexp_replace(customer.phone_number, '\\D', '', 'g'), :len) = :key",
          ).orWhere(
            "customer.phone_number2 IS NOT NULL AND RIGHT(regexp_replace(customer.phone_number2, '\\D', '', 'g'), :len) = :key",
          );
        }),
      )
      .setParameters({ len: PHONE_MATCH_LENGTH, key })
      .limit(1)
      .getRawOne<{ id: string }>();

    return customer?.id ?? null;
  }

  /**
   * Xom payloadlar hodisa nomi bo'yicha saqlanadi:
   * `{ NOTIFY_OUT_START: {...}, NOTIFY_OUT_END: {...} }`. Bir hodisa qayta
   * kelsa oxirgisi qoladi.
   */
  private mergeRawPayload(
    current: Record<string, unknown> | null,
    event: NormalizedCallEvent,
  ): Record<string, unknown> {
    const name =
      typeof event.raw.event === 'string' && event.raw.event.trim()
        ? event.raw.event.trim()
        : event.type;
    return { ...(current ?? {}), [name]: event.raw };
  }

  private async findOperatorId(
    companyId: string,
    extension: string,
  ): Promise<string | null> {
    const user = await this.userRepo.findOne({
      where: { companyId, telephonyExtension: extension.trim() },
      select: ['id'],
    });
    return user?.id ?? null;
  }

  // --- tarixni import qilish ----------------------------------------------

  /**
   * Rahbar «eski qo'ng'iroqlarni tortib olish» tugmasini bosganda.
   * Oraliq berilmasa — oxirgi oy.
   */
  async importForCurrentCompany(dto: ImportCallsDto) {
    const { company } = await this.resolveForCurrentCompany();

    const to = dto.to ? new Date(dto.to) : new Date();
    const from = dto.from
      ? new Date(dto.from)
      : new Date(to.getTime() - DEFAULT_IMPORT_DAYS * DAY_MS);

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      throw new BadRequestException('Sana noto‘g‘ri');
    }
    if (from >= to) {
      throw new BadRequestException(
        'Boshlanish sanasi tugash sanasidan oldin bo‘lishi kerak',
      );
    }
    if (to.getTime() - from.getTime() > MAX_IMPORT_DAYS * DAY_MS) {
      throw new BadRequestException(
        `Bir marta ko‘pi bilan ${MAX_IMPORT_DAYS} kunlik tarix olinadi`,
      );
    }

    return this.importHistory(company, from, to);
  }

  /**
   * Provayder tarixidan yo'qolgan qo'ng'iroqlarni tiklaydi.
   *
   * Webhook «jonli» oqim: server o'chgan, tarmoq uzilgan yoki imzo qoidasi
   * mos kelmagan paytdagi qo'ng'iroqlar bazaga umuman tushmaydi. Provayderda
   * esa ular qoladi va API orqali beriladi — shu yerda qaytarib olinadi.
   *
   * Muhim: bu yerda `TELEPHONY_CALL_FINISHED_EVENT` TARQATILMAYDI. Import
   * o'tmishni tiklaydi, hodisa esa «hozir shu bo'ldi» degani — aks holda ikki
   * hafta oldingi javobsiz qo'ng'iroq bugun bildirishnoma bo'lib kelardi.
   */
  async importHistory(
    company: Company,
    from: Date,
    to: Date,
  ): Promise<{ fetched: number; created: number; updated: number }> {
    const { adapter, credentials } = this.buildTelephony(company);

    let fetched = 0;
    let created = 0;
    let updated = 0;
    const withRecordings: TelephonyCall[] = [];

    // Provayder oraliqni cheklaydi, shuning uchun bo'lak-bo'lak so'raymiz.
    for (const range of splitRange(from, to, HISTORY_CHUNK_DAYS)) {
      const records = await adapter.fetchCallHistory(credentials, range);
      fetched += records.length;

      for (const record of records) {
        const { outcome, call } = await this.applyHistoryRecord(
          company,
          record,
        );
        if (outcome === 'created') created += 1;
        if (outcome === 'updated') updated += 1;
        if (call?.recordingId && !call.recordingPath) {
          withRecordings.push(call);
        }
      }
    }

    // Yozuvlarni fonda va KETMA-KET tortamiz: bir yurishda o'nlab fayl
    // bo'lishi mumkin, ularni bir vaqtda so'rash provayder limitiga uriladi
    // va hammasi xato bilan qaytadi.
    void this.drainRecordings(company, withRecordings);

    // Sinxronizatsiya tez-tez ishlaydi va ko'pincha yangilik bo'lmaydi —
    // o'sha holatni `log` bilan yozish jurnalni foydasiz qatorlar bilan
    // to'ldiradi. Haqiqiy o'zgarish bo'lgandagina ko'rinadi.
    const message =
      `Telefoniya tarixi (korxona ${company.id}): ` +
      `topildi=${fetched}, yangi=${created}, to‘ldirildi=${updated}`;
    if (created || updated) {
      this.logger.log(message);
    } else {
      this.logger.debug(message);
    }

    return { fetched, created, updated };
  }

  /**
   * Bitta tarix satrini bazaga qo'yadi.
   *
   * Mavjud yozuvda faqat BO'SH maydonlar to'ldiriladi: webhook'dan kelgan
   * ma'lumot aniqroq (u qo'ng'iroq davomida bosqichma-bosqich yig'ilgan),
   * statistika esa umumlashtirilgan.
   */
  private async applyHistoryRecord(
    company: Company,
    record: ProviderCallRecord,
  ): Promise<{
    outcome: 'created' | 'updated' | 'skipped';
    call: TelephonyCall | null;
  }> {
    const where = {
      companyId: company.id,
      provider: company.telephonyProvider!,
      externalId: record.externalId,
    };
    const endedAt = new Date(
      record.startedAt.getTime() + record.durationSec * 1000,
    );
    const recordingId =
      record.recordingId ?? (record.isRecorded ? record.externalId : null);

    const existing = await this.callRepo.findOne({ where });
    if (existing) {
      const before = JSON.stringify(existing);

      if (!existing.callerNumber) existing.callerNumber = record.callerNumber;
      if (!existing.calleeNumber) existing.calleeNumber = record.calleeNumber;
      if (!existing.internalExtension) {
        existing.internalExtension = record.internalExtension;
      }
      if (!existing.endedAt) existing.endedAt = endedAt;
      if (!existing.durationSec) existing.durationSec = record.durationSec;
      // `ringing` — tugallanmagan holat: `NOTIFY_END` yetib kelmagan.
      if (existing.status === CallStatus.RINGING) {
        existing.status = record.status;
      }
      if (!existing.recordingId && recordingId) {
        existing.recordingId = recordingId;
      }
      if (!existing.customerId) {
        existing.customerId = await this.findCustomerId(company.id, existing);
      }
      if (!existing.operatorId && existing.internalExtension) {
        existing.operatorId = await this.findOperatorId(
          company.id,
          existing.internalExtension,
        );
      }

      if (JSON.stringify(existing) === before) {
        return { outcome: 'skipped', call: existing };
      }
      return { outcome: 'updated', call: await this.callRepo.save(existing) };
    }

    const call = this.callRepo.create({
      ...where,
      direction: record.direction,
      status: record.status,
      callerNumber: record.callerNumber,
      calleeNumber: record.calleeNumber,
      internalExtension: record.internalExtension,
      startedAt: record.startedAt,
      endedAt,
      durationSec: record.durationSec,
      recordingId,
      customerId: await this.findCustomerId(company.id, record),
      operatorId: record.internalExtension
        ? await this.findOperatorId(company.id, record.internalExtension)
        : null,
      rawPayload: { history: record.raw },
    });

    try {
      return { outcome: 'created', call: await this.callRepo.save(call) };
    } catch (error) {
      // Ayni damda webhook ham shu qo'ng'iroqni yozayotgan bo'lishi mumkin.
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
        return { outcome: 'skipped', call: null };
      }
      throw error;
    }
  }

  /**
   * Import topgan yozuvlarni birin-ketin tortib oladi.
   *
   * Fonda ishlaydi — foydalanuvchi natijani darhol ko'radi, fayllar esa
   * o'z navbatida keladi. Xato bo'lsa `fetchPending` cron'i quvib oladi.
   */
  private async drainRecordings(
    company: Company,
    calls: TelephonyCall[],
  ): Promise<void> {
    for (const call of calls) {
      try {
        await this.recordings.store(company, call);
      } catch (error) {
        this.logger.warn(
          `Import: yozuvni saqlab bo‘lmadi (call=${call.id}): ${
            (error as Error).message
          }`,
        );
      }
    }
  }

  /**
   * Har soatda oxirgi kunlarni provayder tarixi bilan solishtiradi.
   *
   * Bu telefoniyaning «xavfsizlik to'ri»: webhook biror sababga ko'ra
   * kelmagan bo'lsa ham qo'ng'iroq bazaga o'z-o'zidan tushadi va nosozlikni
   * hech kim qo'lda payqashi shart bo'lmaydi.
   */
  // VAQTINCHA: har 5 daqiqada. Webhook manzili (ngrok) ishlamayotgani uchun
  // hozircha qo'ng'iroqlar FAQAT shu yo'l bilan tushadi va soatlik oyna juda
  // sekin. Webhook tiklangach `EVERY_HOUR` ga qaytarilsin — u paytda bu
  // atigi zaxira nusxa bo'lib qoladi.
  @Cron(CronExpression.EVERY_5_MINUTES)
  async syncRecentHistory(): Promise<void> {
    const companies = await this.companyRepo.find({
      where: { telephonyEnabled: true },
    });

    const to = new Date();
    const from = new Date(to.getTime() - HISTORY_SYNC_DAYS * DAY_MS);

    for (const company of companies) {
      try {
        await this.importHistory(company, from, to);
      } catch (error) {
        // Bitta korxonaning sozlamasi buzuq bo'lsa qolganlari ishlayversin.
        this.logger.warn(
          `Telefoniya tarixini moslashtirib bo‘lmadi (korxona ${company.id}): ${
            (error as Error).message
          }`,
        );
      }
    }
  }

  // --- sozlamalar ---------------------------------------------------------

  /** Joriy korxona telefoniya sozlamalari. Secret hech qachon qaytarilmaydi. */
  async getSettings() {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company) {
      throw new NotFoundException('Korxona topilmadi');
    }

    return {
      provider: company.telephonyProvider,
      apiKey: company.telephonyApiKey,
      hasApiSecret: Boolean(company.telephonyApiSecret),
      enabled: company.telephonyEnabled,
      webhookUrl: await this.buildWebhookUrl(company.telephonyWebhookToken),
    };
  }

  /**
   * Sozlamalarni yangilaydi. Webhook tokeni birinchi marta avtomatik
   * yaratiladi — uni foydalanuvchi o'ylab topishi shart emas.
   */
  async updateSettings(dto: UpdateTelephonySettingsDto) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
    });
    if (!company) {
      throw new NotFoundException('Korxona topilmadi');
    }

    if (dto.provider !== undefined) {
      company.telephonyProvider = dto.provider;
    }
    if (dto.apiKey !== undefined) {
      company.telephonyApiKey = dto.apiKey.trim() || null;
    }
    // Bo'sh secret — «o'zgartirmaslik» degani, aks holda interfeysga qayta
    // kiritmasdan saqlash secretni o'chirib yuborardi.
    if (dto.apiSecret?.trim()) {
      company.telephonyApiSecret = dto.apiSecret.trim();
    }
    if (dto.enabled !== undefined) {
      if (dto.enabled && !company.telephonyEnabled) {
        await this.features.assert(company.id, 'telephony');
      }
      company.telephonyEnabled = dto.enabled;
    }

    if (!company.telephonyWebhookToken) {
      company.telephonyWebhookToken = randomBytes(24).toString('hex');
    }

    if (company.telephonyEnabled) {
      // Yoqishdan oldin to'liqligini tekshiramiz — aks holda webhook
      // kelganda tushunarsiz xato chiqadi.
      this.buildTelephony(company);
    }

    await this.companyRepo.save(company);
    return this.getSettings();
  }

  private async buildWebhookUrl(token: string | null): Promise<string | null> {
    if (!token) {
      return null;
    }
    const base = await this.platformSettings.getPublicApiBaseUrl();
    const path = `/telephony/webhook/${token}`;
    return base ? `${base}${path}` : path;
  }

  // --- autentifikatsiyali API ---------------------------------------------

  async findAll(query: TelephonyCallsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.callRepo
      .createQueryBuilder('call')
      .leftJoinAndSelect('call.customer', 'customer')
      .leftJoinAndSelect('call.operator', 'operator')
      .where('call.companyId = :companyId', { companyId })
      .orderBy('call.startedAt', 'DESC');

    if (query.direction) {
      qb.andWhere('call.direction = :direction', {
        direction: query.direction,
      });
    }
    if (query.status) {
      qb.andWhere('call.status = :status', { status: query.status });
    }
    if (query.customerId) {
      qb.andWhere('call.customerId = :customerId', {
        customerId: query.customerId,
      });
    }
    if (query.dateFrom) {
      qb.andWhere('call.startedAt >= :dateFrom', { dateFrom: query.dateFrom });
    }
    if (query.dateTo) {
      qb.andWhere('call.startedAt <= :dateTo', { dateTo: query.dateTo });
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('call.callerNumber ILIKE :pattern', { pattern })
            .orWhere('call.calleeNumber ILIKE :pattern', { pattern })
            .orWhere('customer.fullName ILIKE :pattern', { pattern });
        }),
      );
    }

    const [items, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return buildPaginatedResult(
      items.map((item) => this.mapCall(item)),
      total,
      page,
      limit,
    );
  }

  /** Click-to-call: provayder avval xodimga, javob berilgach mijozga ulaydi. */
  async startCall(dto: StartCallDto, userId: string) {
    const { adapter, credentials } = await this.resolveForCurrentCompany();
    const companyId = this.tenantService.requireCompanyId();

    const user = await this.userRepo.findOne({
      where: { id: userId, companyId },
      select: ['id', 'telephonyExtension'],
    });
    const extension = user?.telephonyExtension?.trim();
    if (!extension) {
      throw new BadRequestException(
        'Sizga ichki raqam biriktirilmagan — administratorga murojaat qiling',
      );
    }

    await adapter.requestCallback(credentials, {
      from: extension,
      to: dto.phoneNumber.trim(),
    });

    return { success: true };
  }

  /**
   * Tinglash uchun yozuv faylini topadi.
   *
   * Fayl o'z saqlagichimizdan beriladi — provayder havolasi brauzerga
   * umuman chiqmaydi. Hali ko'chirilmagan bo'lsa (webhook yangi kelgan
   * bo'lsa) shu yerda darhol ko'chiriladi.
   */
  async resolveRecordingFile(
    callId: string,
  ): Promise<{ key: string; size: number; fileName: string }> {
    const companyId = this.tenantService.requireCompanyId();
    let call = await this.callRepo.findOne({
      where: { id: callId, companyId },
    });
    if (!call) {
      throw new NotFoundException('Qo‘ng‘iroq topilmadi');
    }
    if (!call.recordingId) {
      throw new NotFoundException('Bu qo‘ng‘iroqda yozuv yo‘q');
    }

    if (!call.recordingPath) {
      const company = await this.companyRepo.findOne({
        where: { id: companyId },
      });
      if (company) {
        await this.recordings.store(company, call);
        call =
          (await this.callRepo.findOne({ where: { id: callId, companyId } })) ??
          call;
      }
    }

    const stored = call.recordingPath
      ? await this.storage.stat(call.recordingPath)
      : null;
    if (!call.recordingPath || !stored) {
      throw new NotFoundException('Yozuv fayli topilmadi');
    }

    return {
      key: call.recordingPath,
      size: stored.size,
      fileName: `call-${call.startedAt.toISOString().slice(0, 19)}.mp3`,
    };
  }

  /** Controller uchun — oqim saqlagich turiga bog'liq emas. */
  createRecordingStream(key: string, range?: ByteRange) {
    return this.storage.createReadStream(key, range);
  }

  private mapCall(call: TelephonyCall) {
    return {
      id: call.id,
      direction: call.direction,
      status: call.status,
      callerNumber: call.callerNumber,
      calleeNumber: call.calleeNumber,
      internalExtension: call.internalExtension,
      startedAt: call.startedAt,
      answeredAt: call.answeredAt,
      endedAt: call.endedAt,
      durationSec: call.durationSec,
      hasRecording: Boolean(call.recordingId),
      customer: call.customer
        ? {
            id: call.customer.id,
            fullName: call.customer.fullName,
            phoneNumber: call.customer.phoneNumber,
          }
        : null,
      operator: call.operator
        ? { id: call.operator.id, fullName: call.operator.fullName }
        : null,
    };
  }
}

/**
 * Uzun oraliqni bo'laklarga bo'ladi — provayder bir so'rovda cheklangan
 * oraliqni beradi.
 */
function splitRange(
  from: Date,
  to: Date,
  chunkDays: number,
): { from: Date; to: Date }[] {
  const chunkMs = chunkDays * 24 * 60 * 60 * 1000;
  const ranges: { from: Date; to: Date }[] = [];

  for (let start = from.getTime(); start < to.getTime(); start += chunkMs) {
    ranges.push({
      from: new Date(start),
      to: new Date(Math.min(start + chunkMs, to.getTime())),
    });
  }
  return ranges;
}
