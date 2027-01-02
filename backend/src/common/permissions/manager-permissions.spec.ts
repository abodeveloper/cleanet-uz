import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, resolve } from 'path';
import { UserRole } from '../enums';
import {
  COMPANY_ACTION_CATALOG,
  COMPANY_ACTIONS,
  type CompanyActionCode,
  MANAGER_PERMISSION_GROUPS,
  resolveActionRoles,
} from './action-permissions';
import { stripStaffPay } from '../../modules/reports/staff-pay-visibility';

const MODULES = resolve(__dirname, '../../modules');

function controllers(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return controllers(path);
    return name.endsWith('.controller.ts') ? [path] : [];
  });
}

/**
 * Menejer ochiq, lekin ATAYLAB sozlamaga bog'lanmagan yozish yo'llari.
 * Yangi endpoint bu yerga o'zicha tushmaydi: nazorat lavozimiga yozish
 * ochilayotganini test qizil qilib aytadi.
 */
const NOT_GATED = new Set([
  'ai-assistant/ai-assistant.controller.ts POST actions/confirm', // servis tekshiradi
  'ai-assistant/ai-assistant.controller.ts POST ask', // savol
  'ai-assistant/ai-assistant.controller.ts POST ask/stream', // savol — bosqichlar bilan
  'ai-assistant/ai-assistant.controller.ts POST feedback', // o'z javobiga baho
  'ai-assistant/ai-assistant.controller.ts DELETE alerts/:kind/:id', // o'z eslatmasi
  'ai-assistant/ai-assistant.controller.ts POST alerts/reminder', // o'ziga eslatma
  'ai-assistant/ai-assistant.controller.ts PATCH alerts/reminder/:id', // o'z eslatmasi
  'ai-assistant/ai-assistant.controller.ts POST transcribe', // ovozdan matn
  'ai-assistant/ai-assistant.controller.ts POST speak', // matndan ovoz (TTS)
  // Xodimning O'Z AI suhbatlari — korxona ma'lumotiga tegmaydi.
  'ai-assistant/threads/assistant-threads.controller.ts PUT :id',
  'ai-assistant/threads/assistant-threads.controller.ts PATCH :id',
  'ai-assistant/threads/assistant-threads.controller.ts DELETE :id',
  'ai-assistant/threads/assistant-threads.controller.ts POST :id/restore',
  'driver-tracking/vehicle-tracking.controller.ts POST requests/:requestId/decide', // huquq servisda: VEHICLE_MANAGE
  'ai-assistant/ai-insights.controller.ts PATCH findings/:id/ack', // nazoratning o'zi
  'orders/orders.controller.ts POST lookup/short-id', // o'qish
  'orders/orders.controller.ts POST labels/lookup', // o'qish
  'driver-tracking/vehicle-tracking.controller.ts POST places', // joy nomi — o'qish
  'expenses/expenses.controller.ts POST ', // hamma xodim o'z chiqimini yozadi
  'expenses/expenses.controller.ts PATCH :id',
  'expenses/expenses.controller.ts DELETE :id',
  // O'ziga berilgan pulni tasdiqlaydi; begona pulni servis rad etadi (`workerId`).
  'payroll/payroll.controller.ts POST me/receipts/:id/answer',
]);

/** Xodim O'Z hisobi bilan ishlaydigan yoki token bilan kiriladigan bo'limlar. */
const SELF_SERVICE = [
  'attendance/attendance-kiosk',
  'attendance/attendance.controller',
  'auth/',
  'click/',
  'customer-app/',
  'driver-tracking/vehicle-tracking.controller',
  'notifications/',
  'telegram-bot/',
  'telephony/telephony-webhook',
  'uploads/',
];

function openManagerWrites(): string[] {
  const out: string[] = [];
  for (const file of controllers(MODULES)) {
    const src = readFileSync(file, 'utf8');
    const lists = new Map<string, string>();
    for (const m of src.matchAll(/const (\w+) = \[([^\]]*)\]/g)) {
      lists.set(m[1], m[2]);
    }
    const rel = relative(MODULES, file);
    // Bir faylda bir nechta controller bo'lishi mumkin (`promo-sms`): har
    // endpoint O'Z klassining dekoratorlarini oladi (rol va amal huquqi).
    const classes = [...src.matchAll(/((?:^@[^\n]*\n)+)export class/gm)].map(
      (m) => ({
        at: m.index,
        roles: /^@Roles\(([^)]*)\)/m.exec(m[1])?.[1] ?? '',
        gated:
          m[1].includes('@RequiresAction(') || m[1].includes('@ManagerGate('),
      }),
    );
    const routes = [
      ...src.matchAll(/@(Get|Post|Patch|Put|Delete)\(([^)]*)\)/g),
    ];
    routes.forEach((route, i) => {
      if (route[1] === 'Get') return;
      const owner = classes.filter((c) => c.at < route.index).pop();
      const classRoles = owner?.roles ?? '';
      const block = src.slice(route.index, routes[i + 1]?.index ?? src.length);
      if (
        owner?.gated ||
        block.includes('@ManagerGate(') ||
        block.includes('@RequiresAction(')
      ) {
        return;
      }
      // `@Public()` route dekoratoridan OLDIN ham yozilishi mumkin.
      const above = src.slice(0, route.index).split('\n').slice(0, -1);
      const decorators: string[] = [];
      for (let k = above.length - 1; k >= 0; k--) {
        const line = above[k].trim();
        if (!line.startsWith('@') && !line.startsWith('//')) break;
        decorators.push(line);
      }
      if (
        block.includes('@Public(') ||
        decorators.some((d) => d.startsWith('@Public('))
      )
        return;
      const raw = /@Roles\(([\s\S]*?)\)\n/.exec(block)?.[1] ?? classRoles;
      const roles = raw.replace(
        /\.\.\.(\w+)/g,
        (_, n: string) => lists.get(n) ?? '',
      );
      // `@Roles` umuman yo'q endpoint har qanday xodimga, menejerga ham ochiq.
      if (raw && !roles.includes('MANAGER')) return;
      if (!raw && SELF_SERVICE.some((name) => rel.startsWith(name))) return;
      const path = route[2].replace(/['"`]/g, '');
      const key = `${rel} ${route[1].toUpperCase()} ${path}`;
      if (!NOT_GATED.has(key)) out.push(key);
    });
  }
  return out;
}

describe('Menejer huquqlari', () => {
  it('menejerga ochiq har bir yozish amali sozlamaga bog‘langan', () => {
    expect(openManagerWrites()).toEqual([]);
  });

  it('standartda menejerda hech qanday amal yoqilmagan', () => {
    for (const group of MANAGER_PERMISSION_GROUPS) {
      for (const action of group.actions) {
        expect(resolveActionRoles(action)).not.toContain(UserRole.MANAGER);
      }
    }
  });

  it('har guruh amali menejerga berilishi mumkin va faqat bir guruhda', () => {
    const seen = MANAGER_PERMISSION_GROUPS.flatMap((g) => [...g.actions]);
    expect(new Set(seen).size).toBe(seen.length);
    // Sanoq emas, manba: menejerga berilishi mumkin bo'lgan HAR amal biror
    // guruhda — aks holda rahbar uni menejerga yoqa olmaydi.
    const assignableToManager = (
      Object.keys(COMPANY_ACTION_CATALOG) as CompanyActionCode[]
    ).filter((a) =>
      COMPANY_ACTION_CATALOG[a].assignableRoles.includes(UserRole.MANAGER),
    );
    expect([...seen].sort()).toEqual([...assignableToManager].sort());
    for (const action of seen) {
      expect(
        resolveActionRoles(action, { [action]: [UserRole.MANAGER] }),
      ).toContain(UserRole.MANAGER);
    }
  });

  it('operatorning shoshilinch huquqi o‘zgarmagan', () => {
    expect(resolveActionRoles(COMPANY_ACTIONS.ORDER_MARK_URGENT)).toContain(
      UserRole.OPERATOR,
    );
  });

  it('maosh yashirilganda shakl qoladi, summa chiqmaydi', () => {
    const at = new Date();
    expect(
      stripStaffPay({
        at,
        totalPay: '900.00',
        rows: [{ earned: '100.00', workCount: '3', perOrder: 5 }],
        daily: [{ earned: 40 }],
        earnedGrowth: 12,
        monthlySalary: '3000000.00',
        payBreakdown: { baseSegments: [{ rate: '70000.00' }] },
      }),
    ).toEqual({
      at,
      totalPay: '0.00',
      rows: [{ earned: '0.00', workCount: '3', perOrder: null }],
      daily: [{ earned: 0 }],
      earnedGrowth: null,
      monthlySalary: '0.00',
      payBreakdown: null,
    });
  });
});
