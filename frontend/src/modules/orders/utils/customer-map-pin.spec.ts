import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { needsCustomerMapPin } from './customer-map-pin';

describe('haydovchi: mijoz pin majburiy', () => {
  it('pin yo‘q — to‘siq', () => {
    expect(needsCustomerMapPin(null, null)).toBe(true);
    expect(needsCustomerMapPin('41', null)).toBe(true);
  });

  it('pin bor — ochiq', () => {
    expect(needsCustomerMapPin('41.3', '69.2')).toBe(false);
  });

  it('web va mobil eshik amallarida pin so‘raydi', () => {
    const web = readFileSync(
      join(__dirname, '../../../pages/tasks/DriverTaskCard.tsx'),
      'utf8',
    );
    const mobile = readFileSync(
      join(
        __dirname,
        '../../../../../mobile/src/features/tasks/DriverTaskCard.tsx',
      ),
      'utf8',
    );
    expect(web).toContain('needsCustomerMapPin');
    expect(web).toContain('openMapPinOr');
    expect(mobile).toContain('needsCustomerMapPin');
    expect(mobile).toContain('openMapPinOr');
  });
});
