import { readFileSync, readdirSync, statSync } from 'fs';
import { join, relative } from 'path';

/**
 * Guard: parol o'zgarsa yoki hisob yopilsa — boshqa qurilmalar CHIQADI.
 *
 * Ilgari token faqat imzo bo'yicha tekshirilardi va parol o'zgargandan
 * keyin ham ikkinchi qurilma 7 kungacha ishlayverardi. Endi har kirish
 * `user_sessions` qatori, tekshiruv esa uch qatlamda; bittasi unutilsa
 * «chiqarildi» yarim bo'lib qoladi. Tekshiruv manba matnidan.
 */
const MODULES = join(__dirname, '..');
const src = (p: string) => readFileSync(join(MODULES, p), 'utf8');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.ts$/.test(name) && !/\.spec\.ts$/.test(name)) out.push(full);
  }
  return out;
}

/** Moslik joylashgan metodning qolgan qismi (keyingi metodgacha). */
function restOfMethod(text: string, from: number): string {
  const next = text.slice(from).search(/\n {2}(?:private |public )?async \w+\(/);
  return next === -1 ? text.slice(from) : text.slice(from, from + next);
}

describe('Qurilma sessiyalari — parol o‘zgarsa boshqalar chiqadi', () => {
  it('mavjud parolni almashtirgan har bir joy sessiyalarni yopadi', () => {
    const offenders: string[] = [];
    let found = 0;
    for (const file of walk(MODULES)) {
      const text = readFileSync(file, 'utf8');
      // `const passwordHash = ...` — yangi hisob, eski qurilmasi yo'q.
      for (const m of text.matchAll(/\b\w+\.passwordHash\s*=/g)) {
        found += 1;
        if (!/this\.sessions\.revokeAll\(/.test(restOfMethod(text, m.index))) {
          offenders.push(relative(MODULES, file));
        }
      }
    }
    // O'zi o'zgartirish, SMS bilan tiklash, rahbar va platforma tiklashi.
    expect(found).toBeGreaterThanOrEqual(4);
    expect(offenders).toEqual([]);
  });

  it('hisob bloklanganda va ishdan bo‘shatilganda ham yopiladi', () => {
    expect(src('users/users.service.ts')).toContain('SessionRevokeReason.DEACTIVATED');
    expect(src('users/employment.service.ts')).toContain(
      'SessionRevokeReason.DEACTIVATED',
    );
  });

  it('lavozim o‘zgarganda ham yopiladi, eski rolli token rad etiladi', () => {
    // Ruxsat tokendagi rol bo'yicha — eski token 7 kun eski ruxsat berardi.
    expect(src('users/users.service.ts')).toContain('SessionRevokeReason.ROLE_CHANGED');
    expect(src('auth/jwt.strategy.ts')).toContain('user.role !== payload.role');
  });

  it('o‘zi o‘zgartirganda joriy qurilma qoladi', () => {
    const auth = src('auth/auth.service.ts');
    const change = auth.slice(auth.indexOf('async changePassword('));
    expect(change).toMatch(/exceptSessionId: current\.sid/);
  });
});

describe('Qurilma sessiyalari — tekshiruv har so‘rovda', () => {
  const jwt = src('auth/jwt.strategy.ts');

  it('`sid` li token o‘z qatori yopilgani bo‘yicha rad etiladi', () => {
    expect(jwt).toContain("addSelect('s.revokedAt', 'sessionRevokedAt')");
    expect(jwt).toMatch(/!user\.sessionId \|\| user\.sessionRevokedAt/);
  });

  it('`sid` siz eski token vaqt chegarasi bo‘yicha rad etiladi', () => {
    expect(jwt).toContain('legacyInvalidBefore');
    expect(jwt).toMatch(/payload\.iat \?\? 0\) \* 1000 </);
  });

  it('kesh kaliti sessiyani o‘z ichiga oladi va foydalanuvchi bilan boshlanadi', () => {
    // `SessionsService.forgetUser` `<userId>:` prefiksi bo'yicha tozalaydi.
    expect(jwt).toMatch(/const key = `\$\{payload\.sub\}:\$\{session\}:/);
  });

  it('token qayta berilganda `sid` uzatiladi', () => {
    const auth = src('auth/auth.service.ts');
    const calls = auth.match(/this\.signToken\([^)]*\)/g) ?? [];
    expect(calls.length).toBeGreaterThanOrEqual(4);
    for (const c of calls) expect(c).toMatch(/,\s*sid,\s*face\)/);
  });
});

describe('Qurilma sessiyalari — yopish to‘liq', () => {
  const sessions = src('auth/sessions.service.ts');

  it('push token va real vaqt oqimi ham yopiladi', () => {
    const close = sessions.slice(sessions.indexOf('private async close('));
    expect(close).toContain('this.pushRepo.delete({ sessionId: In(sessionIds) })');
    expect(close).toContain('RealtimeStreamService.sessionChannel(id)');
    expect(close).toContain('this.forgetUser(userId)');
  });

  it('oqim sessiya kanaliga, push token sessiyaga bog‘lanadi', () => {
    const controller = src('notifications/notifications.controller.ts');
    expect(controller).toContain('RealtimeStreamService.sessionChannel(user.sid)');
    expect(controller).toContain('RealtimeStreamService.legacySessionChannel(user.userId)');
    expect(controller).toMatch(/dto\.platform,\s*user\.sid \?\? null/);
  });

  it('boshqa odamning sessiyasini raqami bilan yopib bo‘lmaydi', () => {
    const one = sessions.slice(sessions.indexOf('async revokeOne('));
    expect(one).toMatch(/where: \{ id: sessionId, userId, revokedAt: IsNull\(\) \}/);
  });
});

describe('Birinchi kirish — «yangi qurilma» EMAS', () => {
  const auth = src('auth/auth.service.ts');
  const login = auth.slice(auth.indexOf('private async completeLogin('));

  it('birinchi kirish atomar belgilanadi va alohida xabar ketadi', () => {
    expect(auth).toMatch(/first_login_at IS NULL/);
    expect(login).toContain('this.securityAlert.notifyFirstLogin(');
  });

  it('birinchi kirishda «yangi qurilma» tekshirilmaydi ham, yuborilmaydi ham', () => {
    // Ilgari oldingi kirish topilmasa ham «Yangi qurilmadan kirish» ketardi.
    expect(login).toMatch(/!firstLogin &&\s*\(await this\.securityAudit\.isNewDeviceLogin/);
    expect(login).toMatch(/\} else if \(newDevice && user\.companyId\)/);
  });

  it('ro‘yxat va tafsilot birinchi kirishni qaytaradi', () => {
    const users = src('users/users.service.ts');
    expect(users).toContain("'user.firstLoginAt'");
    expect(users).toContain("'firstLoginAt'");
  });
});

describe('profil o‘zgarishi boshqa qurilmalarga yetadi', () => {
  it('ism, telefon va rasm o‘zgarganda `profile` signali yuboriladi', () => {
    // Mijoz profilni o'z xotirasida saqlaydi — signal bo'lmasa ikkinchi
    // qurilmada eski rasm keyingi kirishgacha turardi.
    const auth = readFileSync(join(__dirname, 'auth.service.ts'), 'utf8');
    expect(auth).toContain("pushToUser(userId, { kind: 'profile' })");
    expect(auth.match(/this\.announceProfile\(saved\.id\)/g)).toHaveLength(3);
    const web = readFileSync(
      join(__dirname, '..', '..', '..', '..', 'frontend', 'src', 'modules',
        'notifications', 'hooks', 'useRealtimeStream.tsx'),
      'utf8',
    );
    expect(web).toContain("event.kind === 'profile'");
  });
});
