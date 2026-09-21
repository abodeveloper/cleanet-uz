import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { canAccessRoute, getNavItems, isNavGroup } from '@/lib/role-access';
import type { ActionPermissions } from '@/modules/companies/action-permissions';
import { uzLatn } from '@/i18n/locales/uz-latn';
import { uzCyrl } from '@/i18n/locales/uz-cyrl';
import { ru } from '@/i18n/locales/ru';
import { en } from '@/i18n/locales/en';

/**
 * Drift-guard: YO'QOTISH ISHI SAHIFASI.
 *
 * Uch narsani ushlab turadi:
 *  1. sahifa SOZLANADIGAN amal (`loss_resolve`) ostida — rol bo'yicha
 *     ochilib ketmasin (default faqat rahbar, sozlamada operator/kassirga
 *     berish mumkin);
 *  2. chiqib ketgan buyum belgisi ULASHILGAN helperdan chiziladi — aks
 *     holda «yo'qolgan», «sexga kelmadi» va «bekor qilingan» yana bitta
 *     belgi ostiga qo'shilib ketardi;
 *  3. natija va holat nomlari to'rtala tilda bor;
 *  4. ish HECH KIMGA biriktirilmaydi va uning o'rniga «qayerda va qachon»
 *     ko'rsatiladi — aynan shu ikkisi foydalanuvchini «ortiqcha va
 *     chalkash» degan xulosaga olib kelgan edi.
 */

const codeOf = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const web = codeOf(join(__dirname, 'LossesPage.tsx'));
const webDetail = codeOf(join(__dirname, 'LossCaseDetailPage.tsx'));
const mobile = codeOf(join(__dirname, '../../../mobile/app/losses.tsx'));
const mobileDetail = codeOf(
  join(__dirname, '../../../mobile/app/losses/[id].tsx'),
);
const appRoutes = codeOf(join(__dirname, '../App.tsx'));

/**
 * Ruxsat serverdan HISOBLANGAN ro'yxat bilan keladi (`allowedActions`) —
 * mijoz saqlangan rollarni o'zi talqin qilmaydi.
 */
const NO_PERMS: ActionPermissions = {};
const GRANTED = ['loss_resolve'] as const;

describe('/losses — ruxsat sozlamadan keladi', () => {
  it('rahbar har doim ocha oladi', () => {
    // Rahbar ro'yxatda saqlanmaydi — `resolveActionRoles` qo'shadi.
    expect(canAccessRoute('company_admin', '/losses', NO_PERMS)).toBe(true);
  });

  it('sozlanmagan korxonada operator ocholmaydi', () => {
    expect(canAccessRoute('operator', '/losses', NO_PERMS, [])).toBe(false);
  });

  it('sozlamada berilgan rol ocha oladi', () => {
    for (const role of ['operator', 'cashier'] as const) {
      expect(canAccessRoute(role, '/losses', NO_PERMS, [...GRANTED])).toBe(
        true,
      );
    }
  });

  it('menyu bandi ruxsat bilan birga paydo bo‘ladi', () => {
    const hrefs = (role: string, allowed?: string[]): string[] =>
      getNavItems(role as never, NO_PERMS, allowed as never).flatMap((entry) =>
        isNavGroup(entry)
          ? entry.children.map((child) => child.to)
          : [entry.to],
      );

    expect(hrefs('company_admin')).toContain('/losses');
    expect(hrefs('operator', [])).not.toContain('/losses');
    expect(hrefs('operator', [...GRANTED])).toContain('/losses');
    // Sex va haydovchi rollarida tovon/zarar qarori yo'q — sozlamada ham
    // tanlanmaydi, shuning uchun band chiqmaydi.
    for (const role of ['driver', 'washer', 'packager', 'on_site_washer']) {
      expect(hrefs(role, [...GRANTED])).not.toContain('/losses');
    }
  });
});

describe('/losses — marshrutni sahifaning O‘ZI ham yopadi', () => {
  it('mobil ekran ruxsatni tekshiradi', () => {
    // Mobilda `GuardedPage` yo'q: menyuni yashirish himoya emas, chuqur
    // havola bilan ekran baribir ochilardi.
    expect(mobile).toContain('canAccessLosses');
  });
});

describe('/losses — ish turi (`kind`) ko‘rsatiladi', () => {
  for (const [name, src] of [
    ['web', web],
    ['mobil', mobile],
    ['webDetail', webDetail],
    ['mobilDetail', mobileDetail],
  ] as const) {
    it(`${name}: losses.kind ishlatiladi (TerminalItemBadge emas)`, () => {
      // Yo'qotish ishida haqiqat manbai — `LossCaseKind`. Buyumdagi
      // TerminalItemBadge bilan birga chizilsa bir xil matn ikki marta
      // chiqardi («Sexdan berishda topilmadi» + «Yo'qolgan»).
      expect(src).toContain('losses.kind.');
      expect(src).not.toMatch(/TerminalItemBadge|resolveTerminalItem/);
    });
  }
});

describe('/losses — ish biriktirilmaydi, o‘rniga IZ ko‘rsatiladi', () => {
  for (const [name, src] of [
    ['web', web],
    ['mobil', mobile],
  ] as const) {
    it(`${name}: mas’ul tushunchasi qaytib kelmagan`, () => {
      expect(src).not.toMatch(/assignee/i);
      expect(src).not.toMatch(/losses\.actions\.take/);
    });

    it(`${name}: yo‘qolish ORALIG‘I chiziladi`, () => {
      // Jismoniy o'tish bosqichi `lastSeenStatus` dan — `fromStatus`
      // (yo'qolgan bosqich) emas: aks holda rejalashtirish operatori
      // «oxirgi ko'rilgan» bo'lib chiqardi.
      expect(src).toContain('lastSeenAt');
      expect(src).toContain('lastSeenStatus');
      expect(src).toMatch(/losses\.trace\.marked(ByKind)?/);
      expect(src).toMatch(/orderStatus|statusLabels/);
    });

    it(`${name}: yopilgan qatorda NATIJA ko‘rinadi (ochiq iz emas)`, () => {
      // Yopilgan ishda «Omborga qo'ydi / Yo'qolgan» izi chalkashtirardi —
      // odam «topildi» yoki «tovon» ekanini ko'rmasdi. Natija + yopilgan
      // sana + zarar yo'q matni majburiy.
      expect(src).toContain('losses.outcome.');
      expect(src).toMatch(/losses\.(openedAs|meta\.kind)/);
      expect(src).toMatch(/losses\.(closedOn|meta\.closed)/);
      expect(src).toContain('losses.netLossNone');
      expect(src).toContain("row.status === 'resolved'");
    });
  }

  it('tafsilot sahifasida iz amal bilan va tovon tahrirlash bor', () => {
    expect(webDetail).toContain('lastHandledActionKey');
    expect(webDetail).toContain('losses.trace.markedByKind');
    expect(webDetail).toContain('lastSeenByName');
    expect(webDetail).toContain('lastSeenByRole');
    expect(webDetail).toContain('openedByRole');
    expect(webDetail).toContain('usefulLossReason');
    expect(webDetail).toContain('lastSeenStatus');
    expect(webDetail).toContain('common.actions.edit');
    expect(webDetail).toContain('compensationToExpense');
    // Buyum konteksti — izlash uchun o'lchov/joy (buyum sahifasiga sakrashsiz).
    expect(webDetail).toContain('losses.detail.itemTitle');
    expect(webDetail).toContain('row.item');
    expect(webDetail).toContain('losses.detail.historyTitle');
    expect(webDetail).toContain('row.history');
    // Kind/holat — chapdagi iz kartasida, PageHeader ostida emas.
    expect(webDetail).toContain('losses.trace.title');
    expect(webDetail).toMatch(
      /CardTitle[\s\S]*losses\.kind\.|losses\.kind\.[\s\S]*CardTitle/,
    );
    expect(mobileDetail).toContain('lastHandledActionKey');
    expect(mobileDetail).toContain('losses.trace.markedByKind');
    expect(mobileDetail).toContain('lastSeenStatus');
  });
});

describe('/losses — buyum sahifasi PUL yozmaydi', () => {
  const card = codeOf(
    join(__dirname, '../components/orders/LossResolutionCard.tsx'),
  );
  const itemPage = codeOf(join(__dirname, 'ItemDetailPage.tsx'));

  it('LossResolutionCard faqat havola — tovon/jarima tugmasi yo‘q', () => {
    expect(card).toContain('itemDetail.loss.openCase');
    expect(card).not.toContain('writeCompensation');
    expect(card).not.toContain('RecordAdjustmentDialog');
    expect(card).not.toContain('addPenaltyFor');
  });

  it('yo‘qolgan buyumda sex tarixi yig‘iladi', () => {
    expect(itemPage).toContain('workshopHistoryTitle');
    expect(itemPage).toContain("item.itemStatus === 'lost'");
  });
});

describe('/losses — «Topildi» tasdiqlanadi', () => {
  it('web: ConfirmDialog orqali ishlaydi', () => {
    expect(web).toContain('ConfirmDialog');
    expect(web).toContain('losses.foundConfirm');
    expect(web).toContain('foundConfirmWarnings');
    expect(web).toContain('setFinding');
    // Darrov mutate qilish qaytib kelmasin.
    expect(web).not.toMatch(/onClick=\{\(\)\s*=>\s*foundCase/);
  });

  it('mobil: ConfirmSheet orqali ishlaydi', () => {
    expect(mobile).toContain('ConfirmSheet');
    expect(mobile).toContain('foundConfirmDescription');
  });
});
describe('/losses — ish joyi ALOHIDA sahifa (modal emas)', () => {
  it('web: /losses/:id marshruti bor, ro‘yxat modal ochmaydi', () => {
    // Tovon + jarima + iz bitta tor oynaga sig‘maydi — shuning uchun
    // tafsilot sahifa. Modal qaytib kelsa chalkashlik qaytadi.
    expect(appRoutes).toContain('losses/:id');
    expect(appRoutes).toContain('LossCaseDetailPage');
    expect(web).toContain('/losses/${row.id}');
    expect(web).not.toMatch(/LossCaseDetailDialog|detailOpen|setDetail\(/);
    expect(webDetail).toContain('AddExpenseDialog');
    expect(webDetail).toContain("category: 'compensation'");
    expect(webDetail).toContain('RecordAdjustmentDialog');
    expect(webDetail).toContain('kind="penalty"');
    expect(webDetail).toContain('lockPenaltyType');
    expect(webDetail).toContain('staffOptions={penaltyStaff}');
    expect(webDetail).toContain('roleAcceptsManualPenalty');
    expect(webDetail).toContain("'lost_item'");
    expect(webDetail).toContain('foundConfirmWarnings');
    expect(webDetail).toContain('useDeleteExpense');
    // Yo'qotish jarimasi — tizim yozuvi: o'chirilmaydi, sabab bilan BEKOR
    // qilinadi (backend `adjustment-removal.ts`).
    expect(webDetail).toContain('useCancelAdjustment');
    expect(webDetail).not.toContain('useDeleteAdjustment');
    expect(webDetail).toContain('useReopenLossCase');
    expect(webDetail).toContain('canReopen');
    expect(webDetail).toContain('losses.reopen');
    expect(webDetail).toContain('losses.actions.reopen');
    expect(webDetail).toContain('setDeleteMoney');
  });

  it('mobil: kartadan /losses/[id] ga o‘tadi', () => {
    expect(mobile).toContain('/losses/${row.id}');
    expect(mobileDetail).toContain('useLossCase');
    expect(mobileDetail).toContain('ConfirmSheet');
  });

  it('mobil: faqat o‘qish + «Topildi» — pul/yopish yo‘q', () => {
    /*
     * Tovon/jarima web'da. Telefonda resolve/expense dialogi paydo
     * bo'lsa xodim yarim yozuv bilan ishni yopib qo'yardi.
     */
    expect(mobileDetail).toContain('useMarkLossItemFound');
    expect(mobileDetail).not.toContain('AddExpense');
    expect(mobileDetail).not.toContain('RecordAdjustment');
    expect(mobileDetail).not.toContain('useResolveLossCase');
    expect(mobileDetail).not.toContain('useReopenLossCase');
  });
});

describe('/losses — matnlar to‘rtala tilda', () => {
  const locales = { uzLatn, uzCyrl, ru, en } as const;

  it('holat va natija nomlari bor', () => {
    for (const [name, locale] of Object.entries(locales)) {
      const losses = (locale as Record<string, any>).losses;
      expect(losses, name).toBeTruthy();
      // Holat IKKITA. «Tergovda» ATAYLAB yo'q — u biriktirish bilan
      // qo'yilardi va endi biriktirish yo'q.
      expect(Object.keys(losses.status).sort(), `${name}.status`).toEqual([
        'open',
        'resolved',
      ]);
      for (const key of [
        'found',
        'compensated',
        'written_off',
        'entry_error',
      ]) {
        expect(losses.outcome[key], `${name}.outcome.${key}`).toBeTruthy();
      }
      for (const key of ['not_arrived', 'missing_at_dispatch', 'lost']) {
        expect(losses.kind?.[key], `${name}.kind.${key}`).toBeTruthy();
        expect(
          losses.trace.markedByKind?.[key],
          `${name}.trace.markedByKind.${key}`,
        ).toBeTruthy();
      }
      expect(
        losses.trace.dispatchContext,
        `${name}.trace.dispatchContext`,
      ).toBeTruthy();
      for (const key of [
        'title',
        'lastSeen',
        'marked',
        'stageUnknown',
        'gap',
        'hint',
        'noLastSeen',
      ]) {
        expect(losses.trace[key], `${name}.trace.${key}`).toBeTruthy();
      }
      for (const key of [
        'packaged',
        'in_storage',
        'washed',
        'fallback',
        'unknown',
      ]) {
        expect(
          losses.trace.action?.[key],
          `${name}.trace.action.${key}`,
        ).toBeTruthy();
      }
      expect(
        losses.detail.noCompensation,
        `${name}.detail.noCompensation`,
      ).toBeTruthy();
      expect(losses.detail.noPenalty, `${name}.detail.noPenalty`).toBeTruthy();
      expect(losses.detail.itemTitle, `${name}.detail.itemTitle`).toBeTruthy();
      expect(losses.detail.itemHint, `${name}.detail.itemHint`).toBeTruthy();
      expect(losses.detail.historyTitle, `${name}.detail.historyTitle`).toBeTruthy();
      expect(
        losses.detail.historyReopened,
        `${name}.detail.historyReopened`,
      ).toBeTruthy();
      expect(losses.columns.result, `${name}.columns.result`).toBeTruthy();
      expect(losses.columns.caseInfo, `${name}.columns.caseInfo`).toBeTruthy();
      expect(losses.netLossNone, `${name}.netLossNone`).toBeTruthy();
      expect(losses.netLossPending, `${name}.netLossPending`).toBeTruthy();
      expect(losses.netLossCompChip, `${name}.netLossCompChip`).toBeTruthy();
      expect(losses.netLossPenaltyChip, `${name}.netLossPenaltyChip`).toBeTruthy();
      expect(losses.meta?.kind, `${name}.meta.kind`).toBeTruthy();
      expect(losses.meta?.closed, `${name}.meta.closed`).toBeTruthy();
      expect(losses.meta?.compensation, `${name}.meta.compensation`).toBeTruthy();
      expect(losses.meta?.penalty, `${name}.meta.penalty`).toBeTruthy();
      expect(losses.openedAs, `${name}.openedAs`).toBeTruthy();
      expect(losses.closedOn, `${name}.closedOn`).toBeTruthy();
      expect(losses.foundConfirm?.title, `${name}.foundConfirm.title`).toBeTruthy();
      expect(
        losses.foundConfirm?.description,
        `${name}.foundConfirm.description`,
      ).toBeTruthy();
      expect(
        losses.foundConfirm?.moneyWarning,
        `${name}.foundConfirm.moneyWarning`,
      ).toBeTruthy();
      expect(
        losses.foundConfirm?.orderReopenWarning,
        `${name}.foundConfirm.orderReopenWarning`,
      ).toBeTruthy();
      expect(losses.actions?.reopen, `${name}.actions.reopen`).toBeTruthy();
      expect(losses.reopen?.title, `${name}.reopen.title`).toBeTruthy();
      expect(losses.toast?.reopened, `${name}.toast.reopened`).toBeTruthy();
      expect(
        (locale as Record<string, any>).nav.losses,
        `${name}.nav.losses`,
      ).toBeTruthy();
    }
  });
});
