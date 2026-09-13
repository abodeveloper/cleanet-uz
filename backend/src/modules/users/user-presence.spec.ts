import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Presence: last_seen_at + SSE isOnline xodimlar API javobida bo‘lishi shart.
 */
describe('user presence wiring', () => {
  const root = join(__dirname, '../..');

  it('entity va migratsiyada last_seen_at bor', () => {
    const entity = readFileSync(
      join(root, 'entities/user.entity.ts'),
      'utf8',
    );
    const migration = readFileSync(
      join(root, 'migrations/1791300000000-UserLastSeenAt.ts'),
      'utf8',
    );
    expect(entity).toContain('lastSeenAt');
    expect(entity).toContain('last_seen_at');
    expect(migration).toContain('last_seen_at');
  });

  it('UsersService isOnline va lastSeenAt ni chiqaradi', () => {
    const service = readFileSync(
      join(root, 'modules/users/users.service.ts'),
      'utf8',
    );
    expect(service).toContain('lastSeenAt');
    expect(service).toContain('isOnline');
    expect(service).toContain('withPresence');
    expect(service).toContain('isUserOnline');
  });

  it('login va SSE presence.touch chaqiradi', () => {
    const auth = readFileSync(
      join(root, 'modules/auth/auth.service.ts'),
      'utf8',
    );
    const stream = readFileSync(
      join(root, 'modules/notifications/notifications.controller.ts'),
      'utf8',
    );
    const interceptor = readFileSync(
      join(root, 'common/interceptors/tenant.interceptor.ts'),
      'utf8',
    );
    expect(auth).toContain('presence.touchNow');
    expect(stream).toContain('presence.touch');
    expect(interceptor).toContain('presence.touch');
  });
});
