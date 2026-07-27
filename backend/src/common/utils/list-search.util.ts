import { Brackets, SelectQueryBuilder } from 'typeorm';

export function applyIlikeSearch<T extends object>(
  qb: SelectQueryBuilder<T>,
  search: string | undefined,
  fields: string[],
  paramName = 'searchPattern',
): SelectQueryBuilder<T> {
  const term = search?.trim();
  if (!term || !fields.length) return qb;

  const pattern = `%${term}%`;
  return qb.andWhere(
    new Brackets((sub) => {
      fields.forEach((field, index) => {
        const clause = `${field} ILIKE :${paramName}`;
        if (index === 0) {
          sub.where(clause, { [paramName]: pattern });
        } else {
          sub.orWhere(clause, { [paramName]: pattern });
        }
      });
    }),
  );
}
