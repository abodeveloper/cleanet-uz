import type { EntityManager } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { resolveAttendanceRules } from './attendance-rules';
import {
  sanitizeServiceArea,
  type GeoPoint,
  type ServiceArea,
} from './service-area';

/**
 * Korxonaning xizmat hududi va uning markazi (sex nuqtasi) — bitta so'rov.
 * Hukm `serviceAreaCheck` da; bu yerda faqat ma'lumot olinadi.
 */
export async function loadServiceArea(
  manager: EntityManager,
  companyId: string,
): Promise<{ area: ServiceArea; center: GeoPoint | null; phone: string | null }> {
  const company = await manager.getRepository(Company).findOne({
    where: { id: companyId },
    select: ['id', 'serviceArea', 'attendanceRules', 'customerPhone', 'phone'],
  });
  const loc = company
    ? resolveAttendanceRules(company.attendanceRules).location
    : null;
  return {
    area: sanitizeServiceArea(company?.serviceArea),
    center: loc ? { lat: loc.lat, lng: loc.lng } : null,
    phone: company?.customerPhone?.trim() || company?.phone?.trim() || null,
  };
}
