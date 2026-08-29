import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ORDER_ACTIVITY_EVENT } from '../../common/events/order-activity.event';
import type { OrderActivityEvent } from '../../common/events/order-activity.event';
import {
  OPS_TOPICS_BY_ACTIVITY,
  type OpsStreamEvent,
  type OpsStreamTopic,
} from '../../common/events/ops-stream.event';
import { RealtimeStreamService } from '../../common/services/realtime-stream.service';

/** Bir korxona + bir topic uchun eng ko'p shuncha vaqtda bitta signal. */
const THROTTLE_MS = 1_000;

/**
 * Buyurtma faoliyatini operatsiya doskalarining real vaqt signaliga aylantiradi.
 * Buyurtma moduli doskalar haqida bilmaydi — bildirishnoma listeneri bilan bir
 * xil naqsh (decoupling).
 *
 * Signallar to'planadi: qadoqlovchi 10 ta buyumni ketma-ket yopsa, har biriga
 * alohida emas, sekundiga bitta signal ketadi — aks holda har bir ochiq doska
 * 10 marta og'ir so'rov yuborardi.
 */
@Injectable()
export class OpsStreamListener implements OnModuleDestroy {
  private readonly logger = new Logger(OpsStreamListener.name);
  /** `${companyId}:${topic}` → kutayotgan taymer. */
  private readonly pending = new Map<string, NodeJS.Timeout>();

  constructor(private readonly stream: RealtimeStreamService) {}

  @OnEvent(ORDER_ACTIVITY_EVENT, { async: true })
  handleOrderActivity(event: OrderActivityEvent): void {
    try {
      const topics = OPS_TOPICS_BY_ACTIVITY[event.activityType] ?? [];
      for (const topic of topics) {
        this.scheduleSignal(event.companyId, topic);
      }
    } catch (err) {
      // Signal yetkazilmasligi biznes oqimini to'xtatmasin — doska zaxira
      // intervalda baribir yangilanadi.
      this.logger.error(
        `Operatsiya signalida xatolik (${event.activityType}): ${String(err)}`,
      );
    }
  }

  onModuleDestroy(): void {
    for (const timer of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
  }

  private scheduleSignal(companyId: string, topic: OpsStreamTopic): void {
    const key = `${companyId}:${topic}`;
    if (this.pending.has(key)) return;

    const timer = setTimeout(() => {
      this.pending.delete(key);
      const payload: OpsStreamEvent = { kind: 'ops', topic };
      this.stream.pushToCompany(companyId, { ...payload });
    }, THROTTLE_MS);
    // Test va graceful shutdown'da jarayonni ushlab qolmasin.
    timer.unref?.();
    this.pending.set(key, timer);
  }
}
