import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  IsNull,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { VehicleAssignment } from '../../entities/vehicle-assignment.entity';
import { VehicleEngineCommand } from '../../entities/vehicle-engine-command.entity';
import { VehicleTracker } from '../../entities/vehicle-tracker.entity';
import { Vehicle } from '../../entities/vehicle.entity';
import {
  TraccarCommandClient,
  TraccarCommandError,
  type TraccarSendError,
} from './traccar-command.client';
import {
  ENGINE_REPLY_WAIT_MS,
  TRACCAR_ENGINE_COMMAND,
  engineCommandBlock,
  engineState,
  parseCommandResult,
  type EngineAction,
  type EngineBlockReason,
  type EngineChannel,
  type EngineCommandFact,
  type EngineCommandStatus,
} from './vehicle-engine-rules';
import { VehicleNotifier } from './vehicle-notifier.service';

/** Ekranda rad etish sababini ushlash uchun (`AttendanceWorkNudge` naqshi). */
export const ENGINE_COMMAND_BLOCKED_CODE = 'VEHICLE_ENGINE_BLOCKED';

/** Tracker javobi shu oynada kelgan buyruqqa bog'lanadi (kechikkan javob ham). */
const RESULT_MATCH_WINDOW_MS = 15 * 60_000;

const BLOCK_MESSAGE: Record<EngineBlockReason | TraccarSendError, string> = {
  noTracker: 'Mashinada tracker yo‘q',
  offline: 'Tracker hozir serverga ulanmagan — buyruqni SMS bilan yuboring',
  noFix:
    'Mashinaning oxirgi joyi eski — u turganini bilib bo‘lmaydi. Signal kelishini kuting yoki SMS bilan yuboring',
  tooFast:
    'Mashina tez yuryapti — tracker 20 km/soatdan tez yurganda dvigatelni o‘chirmaydi. Mashina sekinlaganda qayta urining',
  movingConfirm: 'Mashina yuryapti — bloklash uchun buni alohida tasdiqlang',
  alreadyBlocked:
    'Dvigatel allaqachon bloklangan yoki buyruq javobi kutilmoqda',
  reasonRequired: 'Bloklash sababini yozing',
  notConfigured:
    'Serverda tracker buyruqlari yoqilmagan — buyruqni SMS bilan yuboring',
  unknownDevice:
    'Tracker serverda hali ko‘rinmagan — signal kelishini kuting yoki SMS bilan yuboring',
  notConnected:
    'Tracker hozir serverga ulanmagan — buyruqni SMS bilan yuboring',
  server:
    'Tracker serveri javob bermadi — birozdan keyin urining yoki SMS bilan yuboring',
};

export interface EngineCommandInput {
  action: EngineAction;
  channel: EngineChannel;
  reason?: string | null;
  confirmMoving?: boolean;
}

/**
 * Dvigatelni masofadan bloklash / yoqish. Qaror — sof qoidalarda
 * (`vehicle-engine-rules.ts`), bu yerda faqat jurnal, Traccar va xabar.
 *
 * Tartib ATAYLAB: avval tekshiruv va jurnal qatori (mashina qulfi ostida —
 * ikki odam bir vaqtda bossa ikkinchisi «allaqachon» deb rad etiladi),
 * commitdan KEYIN Traccar'ga yuboriladi. Yuborib bo'lmasa qator `failed`
 * bo'ladi — iz qoladi, holatga ta'sir qilmaydi.
 */
@Injectable()
export class VehicleEngineService {
  private readonly logger = new Logger(VehicleEngineService.name);

  constructor(
    @InjectRepository(VehicleEngineCommand)
    private readonly commandRepo: Repository<VehicleEngineCommand>,
    @InjectRepository(VehicleAssignment)
    private readonly assignmentRepo: Repository<VehicleAssignment>,
    private readonly dataSource: DataSource,
    private readonly tenant: TenantService,
    private readonly traccar: TraccarCommandClient,
    private readonly notifier: VehicleNotifier,
  ) {}

  /** Serverdan GPRS buyruq yuborish mumkinmi (aks holda faqat SMS yo'li). */
  gprsReady(): boolean {
    return this.traccar.configured();
  }

  async command(vehicleId: string, input: EngineCommandInput, actorId: string) {
    const companyId = this.tenant.requireCompanyId();
    const reason = input.reason?.trim().slice(0, 300) || null;
    const now = new Date();

    const { row, vehicle } = await this.dataSource.transaction(async (m) => {
      const vehicle = await m.findOne(Vehicle, {
        where: { id: vehicleId, companyId, archivedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!vehicle) throw new NotFoundException('Mashina topilmadi');
      const tracker = await m.findOne(VehicleTracker, {
        where: { vehicleId, removedAt: IsNull() },
      });
      const last = await m.findOne(VehicleEngineCommand, {
        where: { vehicleId, status: Not('failed') },
        order: { requestedAt: 'DESC' },
      });
      const block = engineCommandBlock({
        action: input.action,
        channel: input.channel,
        reason,
        confirmMoving: Boolean(input.confirmMoving),
        tracker,
        last:
          vehicle.lastFixAt && vehicle.lastLat != null
            ? { speed: vehicle.lastSpeed, recordedAt: vehicle.lastFixAt }
            : null,
        state: engineState(last ? fact(last) : null, now),
        now,
      });
      if (block) this.reject(block);
      if (input.channel === 'gprs' && !this.traccar.configured())
        this.reject('notConfigured');
      const speedKmh =
        vehicle.lastSpeed != null
          ? Math.round(vehicle.lastSpeed * 3.6 * 10) / 10
          : null;
      const row = await m.save(
        VehicleEngineCommand,
        m.create(VehicleEngineCommand, {
          companyId,
          vehicleId,
          trackerUniqueId: tracker!.uniqueId,
          action: input.action,
          channel: input.channel,
          status: (input.channel === 'sms'
            ? 'manual'
            : 'sent') satisfies EngineCommandStatus,
          reason,
          requestedById: actorId,
          requestedAt: now,
          speedKmh,
        }),
      );
      return { row, vehicle };
    });

    if (input.channel === 'gprs') {
      try {
        await this.traccar.send(
          row.trackerUniqueId,
          TRACCAR_ENGINE_COMMAND[input.action],
        );
      } catch (err) {
        const code = err instanceof TraccarCommandError ? err.code : 'server';
        await this.commandRepo.update(
          { id: row.id },
          { status: 'failed', result: code },
        );
        this.logger.warn(
          `Dvigatel buyrug'i yuborilmadi (${vehicleId}): ${String(err)}`,
        );
        throw new ConflictException({
          statusCode: 409,
          message: BLOCK_MESSAGE[code],
          code: ENGINE_COMMAND_BLOCKED_CODE,
          reason: code,
        });
      }
    }

    const driverId =
      (
        await this.assignmentRepo.findOne({
          where: { vehicleId, endedAt: IsNull() },
          select: ['id', 'driverId'],
        })
      )?.driverId ?? null;
    await this.notifier
      .engineCommand(
        companyId,
        {
          id: vehicle.id,
          name: vehicle.name,
          plateNumber: vehicle.plateNumber,
        },
        input.action,
        input.channel,
        actorId,
        reason,
        driverId,
      )
      .catch((err) =>
        this.logger.error(`Dvigatel xabari yiqildi: ${String(err)}`),
      );

    return this.engineFor(companyId, vehicleId);
  }

  /**
   * Traccar `commandResult` — tracker buyruqqa javob berdi. Shu trackerga
   * oxirgi `sent` buyruq tasdiqlanadi (javob matni dalil bo'lib qoladi).
   * Bog'lanadigan buyruq bo'lmasa (sozlash buyrug'i va h.k.) — `false`.
   */
  async onCommandResult(
    body: Parameters<typeof parseCommandResult>[0],
  ): Promise<boolean> {
    const parsed = parseCommandResult(body, new Date());
    if (!parsed) return false;
    const row = await this.commandRepo.findOne({
      where: {
        trackerUniqueId: parsed.trackerId,
        status: 'sent',
        requestedAt: MoreThan(
          new Date(parsed.at.getTime() - RESULT_MATCH_WINDOW_MS),
        ),
      },
      order: { requestedAt: 'DESC' },
    });
    if (!row) return false;
    await this.commandRepo.update(
      { id: row.id, status: 'sent' },
      {
        status: 'confirmed',
        confirmedAt: parsed.at,
        result: parsed.result || null,
      },
    );
    return true;
  }

  /** Mashinalarning dvigatel holati — ro'yxat va sahifa uchun (bitta so'rov). */
  async engineByVehicle(companyId: string, vehicleIds: string[]) {
    const result = new Map<string, ReturnType<typeof toEngineView>>();
    if (vehicleIds.length === 0) return result;
    const rows = await this.commandRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.requestedBy', 'u')
      .distinctOn(['c.vehicleId'])
      .where('c.companyId = :companyId', { companyId })
      .andWhere('c.vehicleId IN (:...ids)', { ids: vehicleIds })
      .andWhere("c.status <> 'failed'")
      .orderBy('c.vehicleId')
      .addOrderBy('c.requestedAt', 'DESC')
      .getMany();
    const now = new Date();
    for (const r of rows) result.set(r.vehicleId, toEngineView(r, now));
    return result;
  }

  async engineFor(companyId: string, vehicleId: string) {
    const map = await this.engineByVehicle(companyId, [vehicleId]);
    return map.get(vehicleId) ?? NORMAL_ENGINE;
  }

  /** Kun xronologiyasi uchun — shu kundagi barcha urinishlar (yiqilgani ham). */
  async dayCommands(
    companyId: string,
    vehicleId: string,
    from: Date,
    to: Date,
  ) {
    const rows = await this.commandRepo.find({
      where: { companyId, vehicleId, requestedAt: Between(from, to) },
      relations: { requestedBy: true },
      order: { requestedAt: 'ASC' },
    });
    return rows.map((r) => ({
      action: r.action as EngineAction,
      channel: r.channel as EngineChannel,
      status: r.status as EngineCommandStatus,
      at: r.requestedAt.toISOString(),
      byName: r.requestedBy?.fullName ?? null,
      reason: r.reason,
      result: r.result,
    }));
  }

  private reject(reason: EngineBlockReason | TraccarSendError): never {
    throw new BadRequestException({
      statusCode: 400,
      message: BLOCK_MESSAGE[reason],
      code: ENGINE_COMMAND_BLOCKED_CODE,
      reason,
    });
  }
}

function fact(r: VehicleEngineCommand): EngineCommandFact {
  return {
    action: r.action as EngineAction,
    status: r.status as EngineCommandStatus,
    requestedAt: r.requestedAt,
  };
}

const NORMAL_ENGINE = {
  state: 'normal' as const,
  last: null,
  replyWaitMs: ENGINE_REPLY_WAIT_MS,
};

function toEngineView(r: VehicleEngineCommand, now: Date) {
  return {
    state: engineState(fact(r), now),
    last: {
      action: r.action as EngineAction,
      channel: r.channel as EngineChannel,
      status: r.status as EngineCommandStatus,
      requestedAt: r.requestedAt.toISOString(),
      byName: r.requestedBy?.fullName ?? null,
      reason: r.reason,
      confirmedAt: r.confirmedAt?.toISOString() ?? null,
      // Trackerning O'Z javobi — «qabul qildi» bilan «bajardi» farqini shu matn aytadi.
      result: r.result,
    },
    replyWaitMs: ENGINE_REPLY_WAIT_MS,
  };
}
