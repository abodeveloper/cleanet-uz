import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { serviceItemKind } from '../../common/settings/service-catalog';
import { TenantService } from '../../common/services/tenant.service';
import { START_GROUPS, startView } from '../../common/utils/item-start.util';
import { workKey } from '../../common/utils/service-addons.util';
import type { LiveItem } from '../../common/utils/workshop-items.query';
import {
  loadWorkshopStarts,
  type WaitingItem,
} from '../../common/utils/workshop-starts.query';

/** «Hozir nima qilaman?» — xodimning bosh sahifasidagi blok. */
@Injectable()
export class WorkshopTodayService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
  ) {}

  async mine(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const now = new Date();
    const starts = await loadWorkshopStarts(
      this.dataSource.manager,
      companyId,
      now,
    );
    const { waiting, counts, due, hand, lines } = starts.forWorker(user.userId);
    const [first] = waiting;
    const [held] = hand;
    const workName = held?.job === 'work' ? (held.work?.name ?? null) : null;
    return {
      due,
      /** Bitta bo'limda ishlasa — nomi; bir nechta bo'lsa matn bo'limsiz. */
      lineName: lines.length === 1 ? lines[0].name : null,
      first: first
        ? {
            ...itemView(first),
            customerName: first.item.order.customer?.fullName ?? null,
            job: first.job,
            workName: first.job === 'work' ? (first.work?.name ?? null) : null,
            lineId: first.lineId,
            stepKey: first.stepKey,
            start: startView(first.start, now),
          }
        : null,
      groups: START_GROUPS.map((group) => ({
        group,
        count: counts[group],
        places: placesOf(waiting.filter((w) => w.start.group === group)),
      })),
      hand: {
        count: hand.length,
        first: held
          ? {
              ...itemView(held),
              job: held.job,
              workName,
              lineId: held.lineId,
              stepKey: workName ? `work:${workKey(workName)}` : held.job,
              since: held.since,
            }
          : null,
      },
    };
  }
}

const itemView = ({ item, kindName }: LiveItem) => ({
  itemId: item.id,
  shortId: item.shortId,
  kindName,
  itemKind: item.service ? serviceItemKind(item.service) : null,
});

/** Guruh qaysi navbat sahifalarida turibdi — eng zaruri birinchi. */
function placesOf(items: WaitingItem[]) {
  const out = new Map<
    string,
    {
      lineId: string;
      stepKey: string;
      job: WaitingItem['job'];
      workName: string | null;
      count: number;
    }
  >();
  for (const { lineId, stepKey, job, work } of items) {
    const key = `${lineId}/${stepKey}`;
    const place = out.get(key) ?? {
      lineId,
      stepKey,
      job,
      workName: job === 'work' ? (work?.name ?? null) : null,
      count: 0,
    };
    place.count += 1;
    out.set(key, place);
  }
  return [...out.values()];
}
