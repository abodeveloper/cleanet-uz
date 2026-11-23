import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Yuz orqali kirish — OQIM guardi (manba matnidan).
 *
 * Himoya bitta joyda buzilsa butunlay yo'qoladi: token yuzsiz berilsa, yoki
 * yuzsiz token qabul qilinsa, parolni bilgan begona odam kiradi. Shuning
 * uchun aylanib o'tish yo'llari shu yerda sanab qo'yilgan.
 */
const src = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

const auth = src('auth/auth.service.ts');
const jwt = src('auth/jwt.strategy.ts');
const face = src('face-auth/face-auth.service.ts');
const companies = src('companies/companies.service.ts');

describe('Yuz orqali kirish — token faqat bitta joyda beriladi', () => {
  it('`signAsync` faqat `AuthService.signToken` da', () => {
    const modules = join(__dirname, '..');
    const hits = execSync(
      `grep -rlE "signAsync|jwtService\\.sign\\(" "${modules}" --include="*.ts" || true`,
      { encoding: 'utf8' },
    )
      .split('\n')
      .filter((f) => f && !f.endsWith('.spec.ts'));
    // Mijoz Mini App tokeni va AI amal taklifi — xodim tokeni EMAS: boshqa
    // sir va auditoriya, xodim strategiyasi ularni qabul qilmaydi (pastda).
    expect(hits.map((f) => f.replace(modules, '')).sort()).toEqual([
      '/ai-assistant/actions/assistant-action.service.ts',
      '/auth/auth.service.ts',
      '/customer-app/customer-app.service.ts',
    ]);
    expect(auth.match(/signAsync\(/g)).toHaveLength(1);
  });

  it('mijoz ilovasi tokeni xodim siri bilan IMZOLANMAYDI', () => {
    const app = src('customer-app/customer-app.service.ts');
    // Ikki token: mijoz va mehmon (raqamsiz — faqat ochiq ma'lumot). Ikkalasi
    // ham O'Z siri va auditoriyasi bilan, xodim siri bilan emas.
    expect(app.match(/signAsync\(/g)).toHaveLength(2);
    expect(app).toMatch(/secret: this\.secret, audience: AUDIENCE/);
    expect(app).toMatch(/secret: this\.guestSecret, audience: GUEST_AUDIENCE/);
    expect(app).toMatch(/this\.secret = `\$\{getJwtSecret\(config\)\}:\$\{AUDIENCE\}`/);
    expect(app).toMatch(/this\.guestSecret = `\$\{getJwtSecret\(config\)\}:\$\{GUEST_AUDIENCE\}`/);
  });

  it('AI amal tokeni xodim siri bilan IMZOLANMAYDI', () => {
    const action = src('ai-assistant/actions/assistant-action.service.ts');
    expect(action.match(/signAsync\(/g)).toHaveLength(1);
    expect(action).toMatch(/secret: this\.secret,\s*audience: AUDIENCE/);
    expect(action).toMatch(/this\.secret = `\$\{getJwtSecret\(config\)\}:\$\{AUDIENCE\}`/);
  });

  it('yuz servisi token bermaydi', () => {
    expect(face).not.toMatch(/JwtService|signToken/);
  });

  it('har `signToken` chaqiruvi yuz belgisini ANIQ uzatadi', () => {
    const calls = auth.match(/this\.signToken\([^)]*\)/g) ?? [];
    expect(calls.length).toBeGreaterThanOrEqual(4);
    for (const c of calls) expect(c).toMatch(/,\s*face\)/);
  });
});

describe('Yuz orqali kirish — parol yolg‘iz o‘zi token bermaydi', () => {
  const login = auth.slice(
    auth.indexOf('async login('),
    auth.indexOf('async loginWithFace('),
  );

  it('majburiy korxonada parol qadami sinov qaytaradi', () => {
    expect(login).toContain('this.faceAuth.requiresFace(user)');
    expect(login).toContain('this.faceAuth.openChallenge(user, meta)');
    // Yuz tekshiruvi token berishdan OLDIN turadi.
    expect(login.indexOf('requiresFace')).toBeLessThan(
      login.indexOf('this.completeLogin(user, meta, false'),
    );
    expect(login).not.toContain('signToken');
  });

  it('eski mijoz (faceCapable yo‘q) token ololmaydi', () => {
    expect(login).toContain('!dto.faceCapable');
    expect(login).toContain("reason: 'face_client_outdated'");
  });

  it('`face: true` faqat sinov o‘tgandan keyin', () => {
    expect(auth.match(/completeLogin\(user, meta, true/g)).toHaveLength(1);
    const withFace = auth.slice(
      auth.indexOf('async loginWithFace('),
      auth.indexOf('private async assertCompanyOpen('),
    );
    expect(withFace.indexOf('verifyChallenge')).toBeLessThan(
      withFace.indexOf('completeLogin(user, meta, true'),
    );
    // Sinov ochilgandan beri korxona yopilgan bo'lishi mumkin.
    expect(withFace).toContain('assertCompanyOpen');
  });
});

describe('Yuz orqali kirish — yuzsiz token qabul qilinmaydi', () => {
  it('strategiya korxona sozlamasini o‘qib, belgisiz tokenni rad etadi', () => {
    expect(jwt).toContain(
      "addSelect('c.faceLoginRequired', 'faceLoginRequired')",
    );
    expect(jwt).toMatch(
      /user\.faceLoginRequired &&\s*user\.role !== UserRole\.SUPER_ADMIN &&\s*!face/,
    );
  });

  it('kesh kaliti belgini o‘z ichiga oladi', () => {
    // Aks holda yuzli sessiya tekshiruvi yuzsiz tokenni ham o'tkazib yuborardi.
    expect(jwt).toMatch(/const key = `[^`]*\$\{face \? 1 : 0\}`/);
  });

  it('belgi faqat aniq `true` bo‘lsa hisoblanadi', () => {
    expect(jwt).toContain('payload.face === true');
  });
});

describe('Yuz orqali kirish — sinov', () => {
  it('urinish kadr tahlilidan OLDIN, atomar sanaladi', () => {
    const verify = face.slice(face.indexOf('async verifyChallenge('));
    expect(verify.indexOf('SET attempts = attempts + 1')).toBeLessThan(
      verify.indexOf('this.engine.analyze('),
    );
    expect(verify).toContain('consumed_at IS NULL');
    expect(verify).toContain('expires_at > now()');
    expect(verify).toContain('attempts < $2');
  });

  it('yuzi kiritilmagan xodimga sinov ochilmaydi', () => {
    const open = face.slice(
      face.indexOf('async openChallenge('),
      face.indexOf('async verifyChallenge('),
    );
    expect(open).toContain('currentProfile(user.id)');
    expect(open).toContain('ForbiddenException');
  });

  it('rasm diskka yozilmaydi', () => {
    for (const f of [
      'face-auth/face-auth.controller.ts',
      'auth/auth.controller.ts',
    ]) {
      const text = src(f);
      expect(text).toContain('faceImageUpload(memoryStorage())');
      expect(text).not.toMatch(/faceImageUpload\(diskStorage/);
    }
    expect(face).not.toMatch(/writeFile|avatarUrl|\/uploads/);
  });
});

describe('Yuz orqali kirish — kiritilgan rasm', () => {
  const entity = src('../entities/user-face-profile.entity.ts');
  const controller = src('face-auth/face-auth.controller.ts');

  it('rasm bazada va odatiy so‘rovlarda o‘qilmaydi', () => {
    // Har kirishda iz bilan birga rasm ham o'qilmasin va tasodifan
    // javobga tushib qolmasin.
    expect(entity).toMatch(
      /@Column\(\{ type: 'bytea', nullable: true, select: false \}\)\s*photo:/,
    );
  });

  it('faqat rahbar ko‘radi, o‘z korxonasi doirasida, keshsiz', () => {
    expect(controller).toMatch(
      /@UseGuards\(RolesGuard\)\s*@Roles\(UserRole\.COMPANY_ADMIN\)\s*export class/,
    );
    expect(controller).toContain(
      "@Header('Cache-Control', 'private, no-store')",
    );
    const photo = face.slice(face.indexOf('async photo('));
    expect(photo.slice(0, 400)).toContain('p.companyId = :companyId');
  });

  it('EXIF tashlanadi va rasm kichraytiriladi', () => {
    // Kiritilgan yuz ham, rad etilgan urinish kadri ham BITTA yordamchidan.
    const helper = src('face-auth/face-photo.ts');
    expect(helper).toMatch(/sharp\(image\)\s*\.rotate\(\)\s*\.resize\(/);
    expect(helper).not.toContain('withMetadata');
    const enroll = face.slice(face.indexOf('async enroll('));
    expect(enroll).toContain('toStoredFacePhoto(photo)');
  });
});

describe('Yuz orqali kirish — rad etilgan urinish kadrlari', () => {
  const attempts = src('face-auth/face-attempts.service.ts');
  const entity = src('../entities/face-login-attempt.entity.ts');
  const controller = src('face-auth/face-auth.controller.ts');
  const alert = src('../common/services/security-alert.service.ts');

  it('faqat XAVFSIZLIK sababi bilan rad etilganda saqlanadi', () => {
    // Sifat xatolari (qorong'i, yuz topilmadi) — xodimning o'zi, saqlanmaydi.
    const verify = face.slice(face.indexOf('async verifyChallenge('));
    const guard = verify.indexOf('isSecurityReject(verdict.reason)');
    expect(guard).toBeGreaterThan(-1);
    expect(verify.indexOf('this.attempts.recordRejection(')).toBeGreaterThan(guard);
    expect(face.match(/this\.attempts\.recordRejection\(/g)).toHaveLength(1);
  });

  it('muvaffaqiyatli kirish yaqindagi hodisani izohlashga uriniladi', () => {
    const verify = face.slice(face.indexOf('async verifyChallenge('));
    const ok = verify.slice(verify.indexOf('if (verdict.ok) {'));
    expect(ok.slice(0, ok.indexOf('return user;'))).toContain(
      'this.attempts.resolveOnSuccess(user.id, row.id, front.embedding)',
    );
  });

  it('xabar hodisaga BITTA — faqat hodisa servisidan, atomar egallab', () => {
    // Har urinishda xabar ketganda rahbar shovqinga ko'milardi.
    expect(face).not.toContain('notifyFaceRejected');
    const once = attempts.slice(attempts.indexOf('private async notifyOnce('));
    expect(once).toMatch(/notifiedAt: IsNull\(\), status: 'open' \}/);
    expect(attempts.match(/notifyFaceRejected\(/g)).toHaveLength(1);
  });

  it('«xodimning o‘zi» bo‘lsa kadr VA izlar darhol o‘chiriladi', () => {
    const close = attempts.slice(attempts.indexOf('private async closeAsEmployee('));
    for (const col of ['frontPhoto: null', 'actionPhoto: null', 'frontEmbedding: null', 'actionEmbedding: null']) {
      expect(close).toContain(col);
    }
  });

  it('kadrlar kichraytirilib bazada turadi, diskka yozilmaydi', () => {
    expect(attempts).toContain('toStoredFacePhoto(input.frames.front)');
    expect(attempts).toContain('toStoredFacePhoto(input.frames.action)');
    expect(attempts).not.toMatch(/writeFile|\/uploads/);
    expect(entity).toMatch(/name: 'front_photo', type: 'bytea', nullable: true, select: false/);
    expect(entity).toMatch(/name: 'action_photo', type: 'bytea', nullable: true, select: false/);
  });

  it('muddati o‘tgani o‘chiriladi va kunlik chegara bor', () => {
    expect(src('face-auth/face-rules.ts')).toContain(
      'FACE_ATTEMPT_RETENTION_DAYS = 90',
    );
    expect(attempts).toMatch(/@Cron\([^)]*\)\s*async purgeExpired\(/);
    expect(attempts).toContain('FACE_ATTEMPT_PHOTOS_PER_DAY');
  });

  it('kadr faqat rahbarga, token bilan va keshlanmasdan', () => {
    expect(controller).toMatch(/@Roles\(UserRole\.COMPANY_ADMIN\)\s*export class FaceAuthController/);
    const photo = controller.slice(controller.indexOf("@Get('attempts/:id/photo/:frame')"));
    expect(photo).toContain("@Header('Cache-Control', 'private, no-store')");
    // Boshqa korxonaning urinishi id bilan ochilmasin.
    expect(attempts).toMatch(/andWhere\('a\.companyId = :companyId'/);
  });

  it('xabardagi havola faqat rahbarga — akkaunt egasiga emas', () => {
    const fn = alert.slice(alert.indexOf('async notifyFaceRejected('));
    expect(fn).toMatch(/admin && attemptUrl/);
    expect(fn).toContain('body: admin ? adminBody : ownerBody');
  });
});

describe('Yuz orqali kirish — yoqish va o‘chirish', () => {
  it('rahbar yoqayotganda shartlar tekshiriladi', () => {
    expect(companies).toMatch(
      /dto\.faceLoginRequired && !company\.faceLoginRequired\) \{\s*await this\.faceAuth\.assertCanEnable\(/,
    );
    const can = face.slice(face.indexOf('async assertCanEnable('));
    expect(can).toContain('this.engine.isReady()');
    expect(can).toContain('currentProfile(actorUserId)');
  });

  it('platforma faqat O‘CHIRA oladi', () => {
    const update = companies.slice(
      companies.indexOf('async update(id: string'),
    );
    expect(update).toContain(
      'dto.faceLoginRequired === true && !company.faceLoginRequired',
    );
    expect(update).toMatch(
      /if \(dto\.faceLoginRequired === false\) \{\s*company\.faceLoginRequired = false;/,
    );
    expect(update).not.toContain(
      'company.faceLoginRequired = dto.faceLoginRequired',
    );
  });

  it('super admin tekshirilmaydi', () => {
    const req = face.slice(
      face.indexOf('requiresFace('),
      face.indexOf('private async currentProfile('),
    );
    expect(req).toContain('user.role !== UserRole.SUPER_ADMIN');
  });
});
