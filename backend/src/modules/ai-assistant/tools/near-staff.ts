import type { AuthUser } from '../../../common/interfaces/auth.interface';
import type { User } from '../../../entities/user.entity';
import { isNamePart } from '../actions/name-spelling';
import { ROLE_LABELS } from './role-labels';

type Row = Pick<User, 'id' | 'fullName' | 'role'>;

/**
 * Xodim topilmadi — lekin familiyasi boshqacha eshitilgan bo'lishi mumkin:
 * egasi ovozda o'zini so'raganda («Abbos Faragimov») AI «bunday odam yo'q»
 * degan (2026-12-25). Ismi mos kelganlar aytiladi: faqat ism va lavozim.
 */
export function nearStaffText(
  search: string,
  staff: Row[],
  user: Pick<AuthUser, 'userId'>,
): string {
  const words = search.split(/\s+/).filter((w) => w.length > 2);
  const near = staff
    .filter((p) => words.some((w) => isNamePart(w, p.fullName)))
    .slice(0, 5)
    .map(
      (p) =>
        `${p.fullName.replace(/\s+/g, ' ').slice(0, 40)} (${ROLE_LABELS[p.role] ?? p.role}${p.id === user.userId ? ', savol berayotgan odamning o‘zi' : ''})`,
    );
  return near.length
    ? ` Ismi o‘xshash xodimlar: ${near.join(', ')}. Javobda shularni ayting va qaysi birini nazarda tutganini so‘rang.`
    : '';
}
