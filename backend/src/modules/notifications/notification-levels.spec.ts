import { readFileSync } from 'fs';
import { join } from 'path';
import { UserRole } from '../../common/enums';
import {
  defaultWatchPreferences,
  resolveWatchPreferences,
  sanitizeWatchPreferences,
  WATCH_LEVEL_BY_TYPE,
} from './notification-levels';
import { TOPIC_BY_TYPE } from './notification-topics';
import { NotificationsService } from './notifications.service';
import type { RoutedNotification } from './notification.types';

/**
 * Kuzatuvchi bildirishnomalari — shaxsiy sozlama.
 *
 * Nega kerak: rahbarga «haydovchi buyurtmani oldi» kabi oddiy jarayon
 * xabarlari kun bo'yi yog'ilib, muhimlari ko'milardi. Endi kuzatuvchi
 * nusxasi darajaga tushadi va odam uni o'zi o'chiradi — lekin QAROR
 * kerak bo'lgan xabar va bajaruvchining o'z vazifasi hech qachon o'chmaydi.
 */
describe('notification levels', () => {
  it('har bir tur haqiqiy bildirishnoma turi (xato yozilgan kalit yo‘q)', () => {
    const unknown = Object.keys(WATCH_LEVEL_BY_TYPE).filter(
      (type) => !(type in TOPIC_BY_TYPE),
    );
    expect(unknown).toEqual([]);
  });

  it('«faqat siz hal qilasiz» xabarlari darajaga TUSHMAYDI (o‘chirib bo‘lmaydi)', () => {
    const decisions = [
      'waiver_requested',
      'expense_pending',
      'self_payout_requested',
      'cash_handover_disputed',
      'pay_not_received',
      'money_transfer_pending',
      'cash_close_shortage',
      'cash_close_surplus',
      'loss_case_overdue',
      'quality_complaint',
      'quality_complaint_overdue',
      'security_face_rejected',
      'security_new_device',
      'security_login_bruteforce',
      'security_first_login',
      'subscription_expiring',
      'payroll_closed_auto',
    ];
    expect(decisions.filter((t) => t in WATCH_LEVEL_BY_TYPE)).toEqual([]);
  });

  it('rol defaultlari: rahbarga faqat muammo, menejerga sex ham, operatorga hammasi', () => {
    const on = (role: UserRole) =>
      Object.fromEntries(
        Object.entries(defaultWatchPreferences(role)).map(([k, v]) => [k, v.inApp]),
      );
    expect(on(UserRole.COMPANY_ADMIN)).toEqual({
      problem: true,
      workshop: false,
      routine: false,
    });
    expect(on(UserRole.MANAGER)).toEqual({
      problem: true,
      workshop: true,
      routine: false,
    });
    expect(on(UserRole.OPERATOR)).toEqual({
      problem: true,
      workshop: true,
      routine: true,
    });
  });

  it('ilovada o‘chiq daraja telefonga ham bormaydi; noma’lum kalit tashlanadi', () => {
    expect(
      sanitizeWatchPreferences({
        routine: { inApp: false, phone: true },
        bogus: { inApp: true, phone: true },
      }),
    ).toEqual({ routine: { inApp: false, phone: false } });
    expect(
      resolveWatchPreferences(UserRole.COMPANY_ADMIN, {
        routine: { inApp: true, phone: false },
      }).routine,
    ).toEqual({ inApp: true, phone: false });
  });

  it('routerda kuzatuvchi ro‘yxati bor har shox `addWatchers` bilan belgilaydi', () => {
    const src = readFileSync(
      join(__dirname, 'notification-router.service.ts'),
      'utf8',
    );
    const blocks = src.split('case OrderActivityType.').slice(1);
    // Kechish so'rovi — rahbar QARORI, kuzatuv emas.
    const exempt = ['WAIVER_REQUESTED'];
    const missing = blocks
      .filter((b) =>
        /operatorsAndAdmins\(|financeStaffAndAdmins\(|operatorsFinanceAndAdmins\(/.test(
          b,
        ),
      )
      .map((b) => b.slice(0, b.indexOf(':')))
      .filter((name) => !exempt.includes(name))
      .filter((name) => {
        const block = blocks.find((b) => b.startsWith(name + ':'))!;
        return !block.includes('addWatchers(');
      });
    expect(missing).toEqual([]);
  });

  describe('deliver', () => {
    function makeService(prefs: Map<string, unknown>) {
      const saved: string[] = [];
      const pushed: string[] = [];
      const repo = {
        create: (x: Record<string, unknown>) => x,
        save: (x: Record<string, unknown>) => {
          saved.push(x.recipientId as string);
          return Promise.resolve({ ...x, id: 'n', createdAt: new Date() });
        },
        count: () => Promise.resolve(0),
        manager: { query: () => Promise.resolve([]) },
      };
      const service = new NotificationsService(
        repo as never,
        { findOne: () => Promise.resolve(null) } as never,
        {} as never,
        { pushToUser: () => undefined } as never,
        { dispatch: () => Promise.resolve(undefined) } as never,
        {
          isTypeEnabled: () => Promise.resolve(true),
          isEnabled: () => Promise.resolve(true),
        } as never,
        {
          sendToUser: (id: string) => {
            pushed.push(id);
            return Promise.resolve(undefined);
          },
        } as never,
        { forRecipients: () => Promise.resolve(prefs) } as never,
      );
      jest.spyOn(service, 'unreadCount').mockResolvedValue(0);
      return { service, saved, pushed };
    }

    const routed = (
      recipientId: string,
      type: string,
      watch?: boolean,
    ): RoutedNotification => ({
      recipientId,
      type,
      title: 't',
      category: 'order' as never,
      ...(watch ? { watch } : {}),
    });

    it('rahbarga oddiy jarayon kelmaydi, bajaruvchiga va qarorga keladi', async () => {
      const admin = resolveWatchPreferences(UserRole.COMPANY_ADMIN, null);
      const { service, saved } = makeService(new Map([['admin', admin]]));
      await service.deliver('co', [
        routed('admin', 'order_claimed', true), // oddiy jarayon — o'chiq
        routed('admin', 'order_item_lost', true), // muammo — yoniq
        routed('admin', 'waiver_requested', true), // qaror — darajasiz
        routed('admin', 'storage_requested'), // bajaruvchi — filtrsiz
      ], []);
      expect(saved).toEqual(['admin', 'admin', 'admin']);
    });

    it('«faqat ilovada» — qo‘ng‘iroqchaga tushadi, telefonga push ketmaydi', async () => {
      const admin = resolveWatchPreferences(UserRole.COMPANY_ADMIN, {
        routine: { inApp: true, phone: false },
      });
      const { service, saved, pushed } = makeService(
        new Map([['admin', admin]]),
      );
      await service.deliver('co', [routed('admin', 'order_claimed', true)], []);
      expect(saved).toEqual(['admin']);
      expect(pushed).toEqual([]);
    });
  });
});
