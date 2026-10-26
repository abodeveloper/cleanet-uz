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

  it('mijoz pin saqlangach my-tasks prefiks bilan yangilanadi', () => {
    const src = readFileSync(
      join(__dirname, '../../customers/hooks/useCustomers.ts'),
      'utf8',
    );
    expect(src).toContain("queryKey: ['orders', 'my-tasks']");
    expect(src).not.toContain('queryKeys.orders.myTasks()');
  });

  it('vazifa oynasidan pin har doim buyurtmaga yoziladi', () => {
    const web = readFileSync(
      join(__dirname, '../../../pages/tasks/taskCardParts.tsx'),
      'utf8',
    );
    const mobile = readFileSync(
      join(
        __dirname,
        '../../../../../mobile/src/features/tasks/CustomerLocationSheet.tsx',
      ),
      'utf8',
    );
    expect(web).toContain('const useOrderTarget = Boolean(orderId)');
    expect(mobile).toContain('const useOrderTarget = Boolean(orderId)');
    expect(web).not.toContain(
      'Boolean(orderId && serviceAddressOverride)',
    );
    expect(mobile).not.toContain(
      'Boolean(orderId && serviceAddressOverride)',
    );
  });
});
