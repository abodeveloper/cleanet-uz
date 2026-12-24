import type { DataSource } from 'typeorm';
import type { TenantService } from '../../common/services/tenant.service';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { DriverTripService } from './driver-trip.service';

/** AI savoli safarga tegmasin: `current` yo'qolgan safarni ochib, kechagisini yopadi. */
describe('DriverTripService.peek', () => {
  const user = { userId: 'd1' } as AuthUser;
  const make = (rows: unknown[]) => {
    const query = jest.fn().mockResolvedValue(rows);
    const service = new DriverTripService(
      { manager: { query } } as unknown as DataSource,
      { requireCompanyId: () => 'c1' } as unknown as TenantService,
      {} as never,
      {} as never,
    );
    return { service, query };
  };

  it('ochiq safar yo‘q — hech narsa yozmaydi', async () => {
    const { service, query } = make([]);
    expect(await service.peek(user)).toEqual({ mode: 'plan', trip: null });
    expect(query).toHaveBeenCalledTimes(1);
    expect(String(query.mock.calls[0][0])).not.toMatch(/INSERT|UPDATE/);
  });

  it('kechagi yopilmagan safar bugungi deb aytilmaydi va yopilmaydi', async () => {
    const { service, query } = make([
      { id: 't', started_at: new Date(Date.now() - 3 * 86_400_000) },
    ]);
    expect((await service.peek(user)).mode).toBe('plan');
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('bugungi safar ko‘rinadi', async () => {
    const { service } = make([{ id: 't', started_at: new Date() }]);
    expect((await service.peek(user)).trip?.startedAt).toBeInstanceOf(Date);
  });
});
