import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { OrderSequence } from '../../entities/order-sequence.entity';

@Injectable()
export class OrderNumberService {
  constructor(private readonly dataSource: DataSource) {}

  async getNextOrderNumber(
    companyId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const allocate = async (repo: Repository<OrderSequence>) => {
      let sequence = await repo.findOne({
        where: { companyId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!sequence) {
        sequence = repo.create({ companyId, lastNumber: 0 });
        await repo.save(sequence);
      }

      sequence.lastNumber += 1;
      await repo.save(sequence);
      return sequence.lastNumber;
    };

    if (manager) {
      return allocate(manager.getRepository(OrderSequence));
    }

    return this.dataSource.transaction((tx) =>
      allocate(tx.getRepository(OrderSequence)),
    );
  }

  buildShortId(orderNumber: number, index: number): string {
    return `${orderNumber}-${index}`;
  }
}
