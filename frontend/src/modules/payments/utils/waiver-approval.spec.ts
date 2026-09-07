import { describe, expect, it } from 'vitest';
import {
  isFieldStaffRole,
  waiverNeedsApproval,
} from './waiver-approval';

describe('waiverNeedsApproval', () => {
  it('sex stoli (packager/washer) limitdan oshsa tasdiq kutadi', () => {
    expect(isFieldStaffRole('packager')).toBe(true);
    expect(isFieldStaffRole('washer')).toBe(true);
    expect(waiverNeedsApproval('packager', 50_000, 5_000)).toBe(true);
    expect(waiverNeedsApproval('washer', 50_000, 5_000)).toBe(true);
  });

  it('limit ichida darhol kechiladi', () => {
    expect(waiverNeedsApproval('packager', 5_000, 5_000)).toBe(false);
    expect(waiverNeedsApproval('driver', 1_000, 5_000)).toBe(false);
  });

  it('kassir/operator/admin tasdiqsiz kechadi', () => {
    expect(waiverNeedsApproval('cashier', 50_000, 5_000)).toBe(false);
    expect(waiverNeedsApproval('operator', 50_000, 5_000)).toBe(false);
    expect(waiverNeedsApproval('company_admin', 50_000, 5_000)).toBe(false);
  });
});
