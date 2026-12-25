import { UserRole } from '../../../common/enums';
import { nearStaffText } from './near-staff';

const staff = [
  { id: 'a', fullName: 'Abbos Ibragimov', role: UserRole.COMPANY_ADMIN },
  { id: 'b', fullName: 'Umid Qodirov', role: UserRole.WASHER },
];

it('familiyasi noto‘g‘ri eshitilsa — ismi o‘xshashi aytiladi', () => {
  const text = nearStaffText('Abbos Faragimov', staff, { userId: 'a' });
  expect(text).toMatch(/Abbos Ibragimov.*o‘zi/);
  expect(text).not.toContain('Umid');
  expect(nearStaffText('Умид Кадыров', staff, { userId: 'a' })).toContain(
    'Umid Qodirov',
  );
  expect(nearStaffText('Sardor', staff, { userId: 'a' })).toBe('');
});
