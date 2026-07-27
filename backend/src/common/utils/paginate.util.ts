import { FindManyOptions, ObjectLiteral, Repository } from 'typeorm';
import {
  PaginationQueryDto,
  PaginatedResult,
  buildPaginatedResult,
  resolvePagination,
} from '../dto/pagination.dto';

export async function paginateRepository<T extends ObjectLiteral>(
  repo: Repository<T>,
  query: PaginationQueryDto,
  options: Omit<FindManyOptions<T>, 'skip' | 'take'>,
): Promise<PaginatedResult<T>> {
  const { page, limit, skip } = resolvePagination(query);
  const [data, total] = await repo.findAndCount({
    ...options,
    skip,
    take: limit,
  });
  return buildPaginatedResult(data, total, page, limit);
}
