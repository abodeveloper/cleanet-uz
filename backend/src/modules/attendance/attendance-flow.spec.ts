import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Davomat oqimi — manba matnidan tekshiriladigan qoidalar. Har biri bir
 * marta buzilsa jim ishlayveradigan xato: test yiqilmasa hech kim sezmaydi.
 */
const read = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');
const service = read('attendance.service.ts');
const kiosk = read('attendance-kiosk.service.ts');
const kioskController = read('attendance-kiosk.controller.ts');
const controller = read('attendance.controller.ts');
const challengeEntity = read('..', '..', 'entities', 'attendance-challenge.entity.ts');

describe('davomat oqimi', () => {
  it('yozuv BITTA joyda yoziladi — telefon ham, qurilma ham `mark` orqali', () => {
    expect(kiosk).toContain('this.attendance.mark(');
    expect(kiosk).not.toMatch(/recordRepo|AttendanceRecord\b/);
    expect(service.match(/async mark\(/g)).toHaveLength(1);
  });

  it('davomat sinovi kirish sinovidan ALOHIDA jadvalda (token olish yo‘li bo‘lmasin)', () => {
    expect(challengeEntity).toContain("@Entity('attendance_challenges')");
    expect(service).not.toContain('auth_face_challenges');
    expect(service).not.toContain('AuthFaceChallenge');
    expect(kiosk).not.toContain('AuthFaceChallenge');
  });

  it('yuz o‘tmasa 401 emas — mijoz xodimni tizimdan chiqarib yubormasin', () => {
    expect(service).not.toContain('UnauthorizedException');
  });

  it('urinish kadr tahlilidan OLDIN, atomar sanaladi', () => {
    const update = service.indexOf('SET attempts = attempts + 1');
    const analyze = service.indexOf('this.faceAuth.analyzeFrame(');
    expect(update).toBeGreaterThan(-1);
    expect(analyze).toBeGreaterThan(update);
  });

  it('surat DISKKA yozilmaydi — faqat bazaga, kichraytirilib, muddat bilan', () => {
    for (const src of [controller, kioskController]) {
      expect(src).toContain('memoryStorage()');
      expect(src).not.toContain('diskStorage');
    }
    for (const src of [service, kiosk]) {
      expect(src).not.toMatch(/writeFile|\/uploads/);
    }
    // Xom kadr saqlanmaydi: har ikki yo'l `shrinkPhoto` dan o'tadi.
    expect(service).toContain('photo: await this.shrinkPhoto(input.front)');
    expect(kiosk).toContain('photo: await this.attendance.shrinkPhoto(frame)');
    // Muddat korxona sozlamasidan; tozalash ham har korxona o'zinikida.
    expect(service).toContain('photoRetentionDays(');
    expect(service).toContain('c.attendance_photo_retention_days');
    expect(service).toMatch(/@Cron\([^)]*\)\s*async purgeExpired/);
  });

  it('suratni faqat rahbar va menejer oladi, keshlanmaydi; muddati o‘tgani berilmaydi', () => {
    const i = controller.indexOf("@Get('photos/:id')");
    expect(i).toBeGreaterThan(-1);
    const block = controller.slice(i, i + 320);
    expect(block).toContain('@Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)');
    expect(block).toContain("'private, no-store'");
    expect(service).toMatch(/p\.companyId = :companyId[\s\S]*p\.createdAt > :cutoff/);
  });

  it('kadr chiptada qolmaydi; suratlar qo‘lda tuzatishda O‘CHIRILMAYDI (tarixda qoladi)', () => {
    expect(kiosk).toContain('{ photo: null }');
    // Yagona o'chirish — muddati o'tganlarni tozalash.
    expect(service.match(/photoRepo\.delete\(/g)).toBeNull();
    expect(service.match(/DELETE FROM attendance_photos/g)).toHaveLength(1);
    expect(service).toContain('make_interval(days => c.attendance_photo_retention_days)');
  });

  it('davomatni o‘zgartiradigan HAR yo‘l tarixga yozadi', () => {
    // Belgilash, qo'lda tuzatish, o'chirish va joy bo'yicha qaror.
    for (const type of [
      "'check_out_undone'",
      "'check_in'",
      "'check_out'",
      "'removed'",
      "'absence'",
      "'manual'",
      "'review_approved'",
      "'review_rejected'",
    ]) {
      expect({ type, logged: service.includes(type) }).toEqual({ type, logged: true });
    }
    const saves = service.match(/recordRepo\.(save|delete)\(/g) ?? [];
    const logs = service.match(/await this\.logEvent\(/g) ?? [];
    // mark: 1 ta hodisa (ikki save); upsertManual: o'chirish va saqlash;
    // review; rad etilgan urinish.
    expect(saves.length).toBeGreaterThanOrEqual(4);
    expect(logs).toHaveLength(5);
    // Tarix faqat QO'SHILADI.
    expect(service).not.toMatch(/eventRepo\.(update|delete|remove)\(/);
  });

  it('yuz mos kelmagan urinish yoziladi — faqat XAVFSIZLIK sababida (telefonda)', () => {
    expect(service).toMatch(/if \(isSecurityReject\(verdict\.reason\)\) \{\s*await this\.(attendance\.)?recordRejectedAttempt\(/);
    expect(service).toContain("type: 'face_rejected'");
    // Surat soni cheklangan — baza spam bilan to'lmasin.
    expect(service).toContain('REJECTED_PHOTOS_PER_DAY');
  });

  it('qurilmada ISM TANLASH yo\'q — tanimasa faqat qayta urinish', () => {
    // Ism tanlanganda yuz yumshoqroq chegara (1:1) bilan solishtirilardi va
    // eshik oldida butun ro'yxat ko'rinardi — hamkasbiga o'xshagan odam uning
    // nomidan belgilay olardi. Qaytarilmasin.
    const controller = read('attendance-kiosk.controller.ts');
    expect(controller).not.toMatch(/@(Get|Post)\('(staff|verify)'\)/);
    expect(kiosk).not.toMatch(/async (staff|verify)\(/);
  });

  it('qurilma obuna tugaganda ham YOZMAYDI (u ochiq marshrut — guard o\'tkazadi)', () => {
    expect(kiosk).toMatch(/companyAccess\.getSnapshot\(kiosk\.companyId\)/);
    expect(kiosk).toMatch(/mode !== SubscriptionAccessMode\.FULL\)\s*\{\s*throw new SubscriptionBlockedException/);
  });

  it('telefonda joy mos kelmasa RAD ETILADI — urinish sanalishidan OLDIN', () => {
    // Qat'iy rejim: joy yo'q / noaniq / sexdan tashqarida bo'lsa yozilmaydi.
    const check = service.slice(service.indexOf('async checkByPhone('));
    const guard = check.indexOf('this.assertLocation(ctx, user, input.geo)');
    expect(guard).toBeGreaterThan(-1);
    // Yuz urinishi kuymasin va og'ir model bekorga chaqirilmasin.
    expect(guard).toBeLessThan(check.indexOf('SET attempts = attempts + 1'));
    expect(service).toMatch(/const message = locationRejection\(\{\s*mode: ctx\.rules\.locationMode/);
  });

  it('xabar AMALNI yiqitmaydi va takrorlanmaydi', () => {
    const notifier = read('attendance-notifier.service.ts');
    // Yuborish bitta joyda va xatoni yutadi (davomat allaqachon yozilgan).
    expect(notifier.match(/this\.notifications\.deliver\(/g)).toHaveLength(1);
    expect(notifier).toMatch(/try \{\s*await this\.notifications\.deliver\(/);
    for (const key of ['attFace:', 'attRemind:', 'attAbsent:']) {
      expect(notifier).toContain(key);
    }
    // Kuzatuvchi nusxasi belgilangan — shaxsiy sozlama ishlasin.
    for (const type of ['attendance_late', 'attendance_early_leave', 'attendance_absent']) {
      const i = notifier.indexOf(`type: '${type}'`);
      expect({ type, watch: notifier.slice(i, i + 60).includes('watch: true') }).toEqual({
        type,
        watch: true,
      });
    }
    // Qaror kerak bo'lgan ikkitasi kuzatuvchi EMAS — o'chirib bo'lmaydi.
    for (const type of ['attendance_review_pending', 'attendance_face_rejected']) {
      const i = notifier.indexOf(`type: '${type}'`);
      expect(notifier.slice(i, i + 60)).not.toContain('watch: true');
    }
  });

  it('o‘z davomatini o‘zi tuzatmaydi va tasdiqlamaydi (menejer ham belgilaydi)', () => {
    for (const fn of ['async upsertManual(', 'async review(', 'async setUserSchedule(']) {
      const i = service.indexOf(fn);
      const next = service.indexOf('\n  async ', i + 10);
      expect({ fn, guarded: service.slice(i, next).includes('this.assertNotOwnRecord(') }).toEqual({
        fn,
        guarded: true,
      });
    }
  });

  it('qurilma ulash kodi: bir martalik, muddatli, xesh, qattiq cheklangan', () => {
    expect(kiosk).toMatch(/WHERE pairing_code_hash = \$1[\s\S]*token_hash IS NULL[\s\S]*pairing_expires_at > now\(\)/);
    expect(kiosk).toContain('pairingCodeHash: hashKioskToken(normalizePairingCode(code))');
    // Yangi kod faqat ULANMAGAN qurilmaga: aks holda ikkinchi planshet
    // ishlab turgan qurilma nomi ostida ulanardi.
    const renew = kiosk.slice(kiosk.indexOf('async renewPairing('));
    expect(renew.slice(0, 500)).toContain('tokenHash: IsNull()');
    const i = kioskController.indexOf("@Post('pair')");
    expect(kioskController.slice(i, i + 120)).toContain('limit: 10');
  });

  it('qurilmaning har endpointi kalitni tekshiradi (ulashdan tashqari)', () => {
    const handlers = kioskController.match(/^ {2}async \w+\(/gm) ?? [];
    const resolves = kioskController.match(/await this\.kiosks\.resolve\(token\)/g) ?? [];
    expect(handlers.length).toBeGreaterThan(0);
    expect(resolves).toHaveLength(handlers.length);
  });

  it('qurilma kaliti bazada xesh holida', () => {
    expect(kiosk).toContain('tokenHash: hashKioskToken(token)');
    expect(kiosk).not.toMatch(/where: \{ token:/);
  });

  it('qurilma chiptasi bir martalik va o‘sha qurilmaga bog‘langan', () => {
    expect(kiosk).toMatch(/SET consumed_at = now\(\)[\s\S]*kiosk_id = \$2[\s\S]*consumed_at IS NULL[\s\S]*expires_at > now\(\)/);
  });

  it('joy faqat telefonda hukm qilinadi — qurilma joyidan qimirlamaydi', () => {
    expect(service).toMatch(/source === 'phone'\s*\?\s*judgeLocation/);
  });

  it('qo‘lda tuzatish sababi HAR VAQTNING o‘zida — kelish va ketish alohida', () => {
    // Sabab faqat o'zgargan tomonga yoziladi; umumiy `note` kelgan kunda bo'sh.
    expect(service).toMatch(/record\.checkInSource = 'manual';\s*record\.checkInMeta = stamp;/);
    expect(service).toMatch(/record\.checkOutSource = 'manual';\s*record\.checkOutMeta = stamp;/);
    expect(service).toContain('record.note = dto.absenceKind ? dto.note.trim() : null;');
    expect(service).toContain('checkInEdit: this.editInfo(');
    expect(service).toContain('checkOutEdit: this.editInfo(');
  });

  it('taxta, tabel va tuzatish — rahbar va menejer; sozlama va qurilma — faqat rahbar', () => {
    const rolesOf = (route: string) => {
      const i = controller.indexOf(route);
      expect(i).toBeGreaterThan(-1);
      return controller.slice(i, i + 160).match(/@Roles\(([^)]*)\)/)?.[1] ?? '';
    };
    for (const r of ["@Get('today')", "@Get('timesheet')", "@Put('records')"]) {
      expect(rolesOf(r)).toContain('MANAGER');
    }
    for (const r of [
      "@Put('settings')",
      "@Post('kiosks')",
      "@Post('kiosks/:id/pairing')",
      "@Delete('kiosks/:id')",
    ]) {
      expect(rolesOf(r)).toBe('UserRole.COMPANY_ADMIN');
    }
  });
});

describe('belgilamasdan ishlagan — «kelmadi» deyilmaydi', () => {
  it('«Bugun» buyurtma jurnalidan amalni o\'qiydi va alohida sanaydi', () => {
    expect(service).toContain('FROM order_activity_logs');
    expect(service).toContain('isWorkedUnmarked(verdict.state');
    expect(service).toMatch(/absent: count\(\(r\) => r\.state === 'absent' && !r\.workedUnmarked\)/);
  });

  it('rahbarga «kelmadi» xabari ishlayotgan odamga ketmaydi', () => {
    expect(service).toMatch(/row\.state === 'absent' &&\s+!row\.workedUnmarked/);
  });

  it('davomat ishni to\'smaydi — ish yo\'llarida davomat tekshiruvi yo\'q', () => {
    const readiness = readFileSync(
      join(__dirname, '..', 'payroll', 'pay-readiness.service.ts'),
      'utf8',
    );
    expect(readiness).not.toMatch(/attendance/i);
  });
});

describe('«Kelmasdan ish boshlab bo\'lmaydi» — faqat ish BOSHLASH nuqtalarida', () => {
  const orders = (f: string) =>
    readFileSync(join(__dirname, '..', 'orders', `${f}.service.ts`), 'utf8');
  const body = (src: string, method: string) => {
    const start = src.indexOf(`  async ${method}(`);
    expect(start).toBeGreaterThan(-1);
    const end = src.indexOf('\n  async ', start + 10);
    return src.slice(start, end === -1 ? undefined : end);
  };

  it('xodim ishni O\'ZI boshlaydigan to‘qqiz joyda chaqiriladi', () => {
    const starts: [string, string][] = [
      ['order-workshop', 'measureAndWash'],
      ['order-workshop', 'joinWash'],
      ['order-workshop', 'startPackaging'],
      ['order-workshop', 'joinPackaging'],
      ['order-on-site', 'claimOnSite'],
      ['order-on-site', 'startOnSiteWork'],
      ['order-on-site', 'joinOnSite'],
      ['order-intake', 'claimPickup'],
      // Yetkazish claim — olib kelishdagi kabi ish boshlash.
      ['order-delivery', 'claimDelivery'],
    ];
    for (const [file, method] of starts) {
      expect(body(orders(file), method)).toContain(
        'this.attendance.assertCanStartWork(companyId, user.userId)',
      );
    }
    // Boshqa hech qayerda (tugatish, tayinlash, buyurtma ochish) — yo'q.
    const total = ['order-workshop', 'order-on-site', 'order-intake', 'orders', 'order-delivery']
      .map((f) => orders(f).split('assertCanStartWork(').length - 1)
      .reduce((a, b) => a + b, 0);
    expect(total).toBe(starts.length);
  });

  it('rad etish KOD bilan — web belgilash oynasini ochadi', () => {
    expect(service).toContain('code: CHECK_IN_REQUIRED_CODE');
  });
});
