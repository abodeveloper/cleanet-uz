import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Drift-guard: yetkazish ochiq navbatidan «Olish» tugmasi web + mobil.
 * Backend claim bo‘lsa ham UI yo‘q bo‘lsa haydovchi pool’da qolib ketardi.
 */
describe('yetkazish claim — UI', () => {
  const web = readFileSync(join(__dirname, 'DriverTaskCard.tsx'), 'utf8');
  const mobile = readFileSync(
    join(
      __dirname,
      '../../../../mobile/src/features/tasks/DriverTaskCard.tsx',
    ),
    'utf8',
  );
  const api = readFileSync(
    join(__dirname, '../../modules/orders/api/orders.api.ts'),
    'utf8',
  );

  it('API claim-delivery endpointlari bor', () => {
    expect(api).toContain('claim-delivery');
    expect(api).toContain('release-delivery-claim');
  });

  it('web: pool’da claim, sexdan qabul faqat biriktirilganda', () => {
    expect(web).toContain('useClaimDelivery');
    expect(web).toContain('!task.deliveryDriverId');
    // Dual qabul — isAssignedToMe majburiy (null driver emas).
    const workshop = web.slice(
      web.indexOf('const canClaimWorkshop ='),
      web.indexOf('const awaitingStaffAfterClaim ='),
    );
    expect(workshop).toContain('task.isAssignedToMe');
    expect(workshop).not.toContain('!task.deliveryDriverId');
  });

  it('mobil: delivery pool’da ham claim tugmasi', () => {
    expect(mobile).toContain('useClaimDelivery');
    expect(mobile).toContain(
      '(phase === "pickup" || phase === "delivery") && stage === "pool"',
    );
  });
});
