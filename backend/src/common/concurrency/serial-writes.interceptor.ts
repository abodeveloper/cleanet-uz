import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectDataSource } from '@nestjs/typeorm';
import { from, lastValueFrom, Observable } from 'rxjs';
import { DataSource } from 'typeorm';
import type { Request } from 'express';
import type { AuthUser } from '../interfaces/auth.interface';
import { KeyedQueue } from './keyed-queue';
import { RepeatMemory } from './repeat-memory';

/**
 * Yo'ldagi `:id` nimaning raqami — shundan buyurtma topiladi. `company` —
 * qoida butun korxonaga bitta (rag'bat o'rni): ikki rahbar bir vaqtda yaratsa
 * ham navbat bilan ketadi, yo'lda raqam bo'lishi shart emas.
 */
export type SerialIdKind = 'order' | 'payment' | 'company' | 'other';
const SERIAL_ID_KIND = 'serial_id_kind';
export const SerialId = (kind: SerialIdKind) =>
  SetMetadata(SERIAL_ID_KIND, kind);

const ONE_PER_REQUEST = 'one_per_request';
/**
 * Yangi yozuv ochadigan amal (maosh to'lovi, chiqim, buyurtma). Bunda holat
 * tekshiruvi yo'q: ikki marta bosilsa ikkita yozuv bo'lardi. Shu belgi bilan
 * aynan bir xil so'rov (o'sha odam, o'sha ma'lumot) bir necha soniya ichida
 * takrorlansa birinchi javob qaytadi.
 */
export const OnePerRequest = () => SetMetadata(ONE_PER_REQUEST, true);

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Hamma controller uchun BITTA navbat: to'lov va tsex amali ham bir-birini kutadi. */
const queue = new KeyedQueue();
const recent = new RepeatMemory();

/**
 * Yozadigan so'rovlar bitta buyurtma va bitta xodim bo'yicha navbat bilan ketadi.
 *
 * Nega (2026-12-23): servislar holatni o'qib, tekshirib, keyin tranzaksiyada
 * yozadi. «Yuvib bo'ldim» ikki marta bosilsa ikkala so'rov ham eski holatni
 * ko'rardi — ish haqi ikki baravar yozilardi, ikki yuvuvchi bitta gilamning
 * «asosiysi» bo'lib qolardi. Endi ikkinchi so'rov birinchisi tugagach boshlanadi
 * va odatdagi «Faqat navbatdagi buyumni yuvish mumkin» javobini oladi.
 *
 * Rad etilgan yo'l — har metodga alohida qulf: 60 dan ortiq amal, bittasi
 * unutilsa yana ochiq qoladi. Backend bitta nusxada ishlaydi (`deploy/`); pul
 * yoziladigan joyda baza qulfi ham bor (`OrderSupportService.lockItemAt`,
 * `recordWorkCompletions`) — bot va AI amallari shu orqali himoyalangan.
 */
@Injectable()
export class SerialWritesInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    if (request.method === 'GET') return next.handle();
    return from(this.inTurn(context, request, next));
  }

  private async inTurn(
    context: ExecutionContext,
    request: Request & { user?: AuthUser },
    next: CallHandler,
  ): Promise<unknown> {
    const kind =
      this.reflector.getAllAndOverride<SerialIdKind | undefined>(
        SERIAL_ID_KIND,
        [context.getHandler(), context.getClass()],
      ) ?? 'other';
    const target =
      kind === 'company'
        ? `company:${request.user?.companyId}`
        : await this.targetKey(
            request.params as Record<string, string | undefined>,
            kind,
          );
    // Tartib muhim: avval buyurtma, keyin xodim — ikki so'rov bir-birini kutib qolmaydi.
    const keys = [target, request.user ? `user:${request.user.userId}` : null];
    const once =
      request.user &&
      this.reflector.get<boolean | undefined>(
        ONE_PER_REQUEST,
        context.getHandler(),
      )
        ? `${request.user.userId} ${request.method} ${request.originalUrl} ${JSON.stringify(request.body ?? null)}`
        : null;
    return queue.run(
      keys.filter((k): k is string => k !== null),
      async () => {
        const repeat = once ? recent.recall(once) : null;
        if (repeat) return repeat.value;
        const value: unknown = await lastValueFrom(next.handle(), {
          defaultValue: undefined,
        });
        if (once) recent.remember(once, value);
        return value;
      },
    );
  }

  private async targetKey(
    params: Record<string, string | undefined>,
    kind: SerialIdKind,
  ): Promise<string | null> {
    if (params.orderId) return `order:${params.orderId}`;
    if (params.itemId) {
      return this.orderOf('order_items', params.itemId);
    }
    if (params.customerId) return `customer:${params.customerId}`;
    if (!params.id) return null;
    if (kind === 'order') return `order:${params.id}`;
    if (kind === 'payment') return this.orderOf('payments', params.id);
    return `id:${params.id}`;
  }

  /** Buyum va to'lov ham o'z buyurtmasi navbatida: summa va holat birga hisoblanadi. */
  private async orderOf(
    table: 'order_items' | 'payments',
    id: string,
  ): Promise<string> {
    if (!UUID.test(id)) return `id:${id}`;
    const rows: Array<{ order_id: string | null }> =
      await this.dataSource.query(
        `SELECT order_id FROM ${table} WHERE id = $1`,
        [id],
      );
    return rows[0]?.order_id ? `order:${rows[0].order_id}` : `id:${id}`;
  }
}
