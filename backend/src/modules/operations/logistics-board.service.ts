import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { claimAges, openersOf } from './logistics-claims.query';
import {
  problemHolder,
  problemsOf,
  stageKeys,
  withStages,
  type FailedVisitRow,
  type ProblemHolder,
} from './logistics-problems';
import type { AttentionItem } from './logistics-rules';
import { OperationsService } from './operations.service';

/**
 * «Haydovchilar» sahifasi: taxta va har muammo HOZIR KIMDA turgani.
 * `OperationsService.getLogistics` dan alohida: uni skaner va taqsimlash ham
 * chaqiradi, ularga «kimda» kerak emas.
 */
@Injectable()
export class LogisticsBoardService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly operations: OperationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly tenant: TenantService,
  ) {}

  async forViewer(user: AuthUser) {
    const companyId = this.tenant.requireCompanyId();
    const board = await this.operations.getLogistics();
    const problems = problemsOf(
      { attention: board.attention, failedVisits: board.failedVisits },
      new Date(),
    );
    const holders = new Map<AttentionItem | FailedVisitRow, ProblemHolder>();
    if (problems.length > 0) {
      const tracked = withStages(
        problems,
        await this.recipients.logisticsChain(companyId),
      );
      const ages = await claimAges(this.db, companyId, stageKeys(tracked));
      for (const p of tracked) {
        const holder = problemHolder(p, ages, user.userId);
        if (holder && p.source) holders.set(p.source, holder);
      }
    }
    // Operatorga avval O'ZI ochgan buyurtmalar — xabarlardagi «Menga tegishli»
    // bilan bir qoida. Boshqa rolda egalik tartibi yo'q.
    const openers =
      user.role === UserRole.OPERATOR
        ? await openersOf(this.db, companyId, [
            ...board.attention.map((item) => item.orderId),
            ...board.failedVisits.map((row) => row.order.id),
          ])
        : new Map<string, string>();
    const openerOf = (orderId?: string) => {
      const opener = orderId ? openers.get(orderId) : undefined;
      if (!opener) return null;
      return opener === user.userId ? ('me' as const) : ('other' as const);
    };
    return {
      ...board,
      attention: board.attention.map((item) => ({
        ...item,
        holder: holders.get(item) ?? null,
        opener: openerOf(item.orderId),
      })),
      failedVisits: board.failedVisits.map((row) => ({
        ...row,
        holder: holders.get(row) ?? null,
        opener: openerOf(row.order.id),
      })),
    };
  }
}
