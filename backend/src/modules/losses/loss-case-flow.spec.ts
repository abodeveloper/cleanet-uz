import { readFileSync } from 'fs';
import { join } from 'path';
import {
  LossCaseKind,
  LossCaseOutcome,
  LossCaseStatus,
  OrderLifecycleStatus,
} from '../../common/enums';
import { LossCaseService } from './loss-case.service';

/**
 * Yo'qotish ISHI oqim bilan bir tranzaksiyada ochiladi va yopiladi.
 *
 * Guard aynan shu bog'lanishni ushlab turadi: buyum `lost` bo'lib, ishi
 * ochilmasa yo'qotish HECH QAYERDA ko'rinmaydi — ro'yxatda ham, hisobotda
 * ham. Bu holat foydalanuvchini «yo'qolgan buyum bilan ishlaydigan qism
 * yo'q» degan xulosaga olib kelgan edi.
 */

/** Bitta jadval o'rnidagi soxta repozitoriy. */
function fakeRepo(rows: any[] = []) {
  return {
    rows,
    findOne: jest.fn(async ({ where, order }: any) => {
      const match = rows.filter((row) => {
        return Object.entries(where).every(([key, value]: [string, any]) => {
          // `Not(...)` — TypeORM operatori: `_value` ichida haqiqiy qiymat.
          if (value && typeof value === 'object' && '_value' in value) {
            return row[key] !== value._value;
          }
          return row[key] === value;
        });
      });
      if (!match.length) return null;
      if (order?.openedAt === 'DESC') {
        match.sort((a, b) => Number(b.openedAt) - Number(a.openedAt));
      }
      return match[0];
    }),
    create: jest.fn((data: any) => ({ ...data })),
    save: jest.fn(async (row: any) => {
      if (!rows.includes(row)) rows.push(row);
      return row;
    }),
  };
}

function fakeManager(caseRepo: any, timingRules: Record<string, number>) {
  return {
    getRepository: (target: any) =>
      target?.name === 'Company'
        ? { findOne: async () => ({ id: 'c1', timingRules }) }
        : caseRepo,
  } as any;
}

const OPEN_INPUT = {
  companyId: 'c1',
  orderId: 'o1',
  orderItemId: 'i1',
  kind: LossCaseKind.LOST,
  fromStatus: OrderLifecycleStatus.PACKAGED,
  reason: 'javonda topilmadi',
  openedById: 'u1',
};

describe('LossCaseService', () => {
  const service = new LossCaseService({} as any);

  it('sozlamadagi kun bo‘yicha tergov muddatini qo‘yadi', async () => {
    const repo = fakeRepo();
    const opened = await service.open(
      fakeManager(repo, { loss_investigation_days: 3 }),
      OPEN_INPUT,
    );

    expect(opened.status).toBe(LossCaseStatus.OPEN);
    const days = Math.round(
      (opened.dueAt!.getTime() - opened.openedAt.getTime()) / 86_400_000,
    );
    expect(days).toBe(3);
  });

  it('sozlama 0 bo‘lsa muddat YO‘Q, lekin ish baribir ochiladi', async () => {
    // Muddat — eslatma uchun. Uni o'chirish yo'qotishni kuzatishdan
    // voz kechish degani emas.
    const repo = fakeRepo();
    const opened = await service.open(
      fakeManager(repo, { loss_investigation_days: 0 }),
      OPEN_INPUT,
    );

    expect(opened.dueAt).toBeNull();
    expect(repo.rows).toHaveLength(1);
  });

  it('ochiq ish bo‘lsa ikkinchisini yaratmaydi', async () => {
    // Takroriy chaqiruv xavfsiz bo'lishi kerak: navbat kamida bir marta
    // yetkazadi, ba'zan ko'proq.
    const repo = fakeRepo([
      {
        id: 'existing',
        companyId: 'c1',
        orderItemId: 'i1',
        status: LossCaseStatus.OPEN,
        openedAt: new Date(),
      },
    ]);
    const opened = await service.open(
      fakeManager(repo, { loss_investigation_days: 3 }),
      OPEN_INPUT,
    );

    expect(opened.id).toBe('existing');
    expect(repo.rows).toHaveLength(1);
  });

  it('buyum topilganda ishni natija bilan yopadi', async () => {
    const repo = fakeRepo([
      {
        id: 'case1',
        companyId: 'c1',
        orderItemId: 'i1',
        status: LossCaseStatus.OPEN,
        openedAt: new Date(),
        outcome: null,
        conclusion: null,
      },
    ]);

    const closed = await service.closeFromFlow(
      fakeManager(repo, {}),
      {
        companyId: 'c1',
        orderItemId: 'i1',
        outcome: LossCaseOutcome.FOUND,
        conclusion: 'Buyum javondan topildi',
        closedById: 'u2',
      },
    );

    expect(closed?.status).toBe(LossCaseStatus.RESOLVED);
    expect(closed?.outcome).toBe(LossCaseOutcome.FOUND);
    expect(closed?.conclusion).toBe('Buyum javondan topildi');
    expect(closed?.closedAt).toBeInstanceOf(Date);
  });

  it('ochiq ish bo‘lmasa yopish jimgina o‘tadi', async () => {
    // Eski (ish tushunchasi kiritilgunga qadar yo'qolgan) buyum topilishi
    // mumkin — bu xato emas.
    const closed = await service.closeFromFlow(fakeManager(fakeRepo(), {}), {
      companyId: 'c1',
      orderItemId: 'i-yoq',
      outcome: LossCaseOutcome.FOUND,
      conclusion: 'topildi',
      closedById: null,
    });
    expect(closed).toBeNull();
  });
});

describe('yo‘qotish ishi oqimga ULANGAN', () => {
  const SRC = join(__dirname, '..', '..');

  function read(path: string): string {
    return readFileSync(join(SRC, path), 'utf8');
  }

  it('buyumni yo‘qolgan deb belgilaydigan servis ish ham ochadi', () => {
    // `lost` holatiga o'tkazadigan, lekin ish ochmaydigan shox —
    // ro'yxatga tushmaydigan yo'qotish.
    for (const file of [
      'modules/orders/orders.service.ts',
      'modules/orders/order-intake.service.ts',
    ]) {
      expect(read(file)).toContain('this.lossCases.open(');
    }
  });

  it('«Topildi» xabari yo‘qotish ishini yuritadiganlarga ham ketadi', () => {
    const router = read(
      'modules/notifications/notification-router.service.ts',
    );
    const fn = router.slice(
      router.indexOf('case OrderActivityType.ORDER_ITEM_FOUND'),
      router.indexOf('case OrderActivityType.LOSS_CASE_RESOLVED'),
    );
    expect(fn).toContain('lossResolvers');
    expect(fn).toContain('operatorsAndAdmins');
  });

  it('buyum qaytgan yoki bekor qilingan joyda ish yopiladi', () => {
    expect(read('modules/orders/orders.service.ts')).toContain(
      'this.lossCases.closeFromFlow(',
    );
  });

  it('tovon va jarima ISHGA bog‘lanadi', () => {
    // Bog'lanishsiz «yo'qotishlar bizga qancha turdi?» degan savolga
    // javob berib bo'lmaydi: izohdagi matnni qo'lda o'qish kerak bo'lardi.
    for (const file of [
      'modules/expenses/expenses.service.ts',
      'modules/payroll/payroll.service.ts',
    ]) {
      const source = read(file);
      expect(source).toContain('findCaseIdForItem(');
      expect(source).toContain('lossCaseId');
    }
  });

  it('qo‘lda yopish faqat tovon/zararga yozish', () => {
    // DTO `@IsEnum(LossCaseOutcome)` bo'lsa `found`/`entry_error` validatsiyadan
    // o'tib, servisgacha yetardi. Endi DTO ham rad etadi.
    const dto = read('modules/losses/dto/losses.dto.ts');
    expect(dto).toContain('@IsIn([');
    expect(dto).toContain('LossCaseOutcome.COMPENSATED');
    expect(dto).toContain('LossCaseOutcome.WRITTEN_OFF');
    expect(dto).not.toMatch(
      /class ResolveLossCaseDto[\s\S]*@IsEnum\(LossCaseOutcome\)/,
    );
  });

  it('oxirgi iz — jismoniy o‘tish; yetkazish REJASI sanamaydi', () => {
    // Operator ready_for_delivery ga o'tkazganda gilamni ko'rmaydi.
    // Uni lastSeen deb olish izlashni noto'g'ri odamga yuboradi.
    const source = read('modules/losses/losses.service.ts');
    expect(source).toContain("to_status::text = 'ready_for_delivery'");
    expect(source).toContain("'packaged', 'pending_storage', 'in_storage'");
    expect(source).toContain('last_seen_status');
    expect(source).not.toMatch(/l\.to_status::text = c\.from_status/);
  });

  it('jarima xodimlari — faqat lost_item rollari', () => {
    // Ofis (operator/kassir) selectda bo'lsa saqlash «tur mos emas»
    // deb yiqilardi. Filtr katalogdan keladi.
    const source = read('modules/losses/losses.service.ts');
    expect(source).toContain('rolesForManualPenalty');
    expect(source).toContain('StaffPenaltyType.LOST_ITEM');
    expect(source).toContain('u.role::text = ANY');
  });

  it('qo‘lda yopilgan ishni qayta ochish mumkin', () => {
    const service = read('modules/losses/losses.service.ts');
    const controller = read('modules/losses/losses.controller.ts');
    expect(controller).toContain("':id/reopen'");
    expect(service).toContain('LOSS_CASE_REOPENED');
    expect(service).toContain('previousOutcome');
    expect(service).toContain('lossCaseId');
    expect(service).toContain('history');
    expect(service).toContain('REOPENABLE_OUTCOMES');
    expect(service).toContain('canReopen');
  });
});
