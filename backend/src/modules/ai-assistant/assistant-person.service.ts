import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import type { AssistantPerson } from './dialog-memory';
import { AssistantMemoryService } from './memory/assistant-memory.service';
import { ROLE_LABELS } from './tools/role-labels';

const clean = (s: string | null | undefined, max: number): string =>
  (s ?? '')
    .replace(/[\s<>`#*]+/g, ' ')
    .trim()
    .slice(0, max);

/**
 * AI kim bilan gaplashayotgani. Bazadan, tokendan emas: ismini profilda
 * o'zgartirgan odamni eski ismi bilan chaqirmasin. Baza javob bermasa —
 * tokendagi ism: savol baribir javobsiz qolmasin.
 */
@Injectable()
export class AssistantPersonService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly memory: AssistantMemoryService,
  ) {}

  async of(user: AuthUser): Promise<AssistantPerson> {
    const role = ROLE_LABELS[user.role] ?? user.role;
    const [row, company, memories] = await Promise.all([
      this.dataSource.getRepository(User).findOne({
        where: { id: user.userId || user.sub },
        select: ['id', 'fullName'],
      }),
      user.companyId
        ? this.dataSource.getRepository(Company).findOne({
            where: { id: user.companyId },
            select: ['id', 'name'],
          })
        : null,
      this.memory.list(user),
    ]).catch(() => [null, null, []] as const);
    return {
      name: clean(row?.fullName ?? user.fullName, 60),
      role,
      company: clean(company?.name, 60),
      memories: memories.map((m) => clean(m.text, 200)),
    };
  }
}
