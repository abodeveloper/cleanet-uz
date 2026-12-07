import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import {
  ExpenseCategory,
  ExpensePaidBy,
  ExpenseStatus,
  OrderLifecycleStatus,
  PaymentMethod,
} from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantActionUse } from '../../../entities/assistant-action-use.entity';
import { Company } from '../../../entities/company.entity';
import { Customer } from '../../../entities/customer.entity';
import { Order } from '../../../entities/order.entity';
import { CompanyClickService } from '../../click/company-click.service';
import { companyHasCustomerBot } from '../../companies/company-telegram.util';
import { ExpensesService } from '../../expenses/expenses.service';
import {
  CASH_RECEIVER_MESSAGE,
  isCashReceiver,
} from '../../ledger/money-place-rules';
import { PaymentsService } from '../../payments/payments.service';
import { WaiverRequestsService } from '../../payments/waiver-requests.service';
import { CustomerPayLinkService } from '../../telegram-bot/customer-pay-link.service';
import {
  ASSISTANT_ACTION_ROLES,
  type AssistantActionProposal,
  type AssistantActionResult,
  type MoneyActionType,
  type ProposeOutcome,
  type ReceiveDebtParams,
  type RecordExpenseParams,
  type SendPayLinkParams,
} from './assistant-actions';
import { parseMoneyRequest, type MoneyRequest } from './money-action-rules';

type Signer = (
  type: MoneyActionType,
  params: RecordExpenseParams | ReceiveDebtParams | SendPayLinkParams,
) => Promise<AssistantActionProposal>;

const fmt = (n: number) =>
  `${Math.round(n).toLocaleString('ru-RU').replace(/[  ]/g, ' ')} so‘m`;

/**
 * AI orqali PUL amallari (owner 2026-12-07). Taklif — modelsiz, xodimning
 * o'z so'zidan (`parseMoneyRequest`); bajarish — ekrandagi O'SHA servis:
 *  - `record_expense` → `ExpensesService.create` (kassa qoidasi, yopilgan
 *    kun, davr qulfi — hammasi o'sha yerda);
 *  - `receive_debt` → `PaymentsService.repayDebt` (faqat kassir, qarzdan
 *    oshmaydi, eng eski buyurtmadan);
 *  - `send_pay_link` → `createOrderClickCheckout` + `CustomerPayLinkService.send`.
 * Har karta BIR MARTA (`assistant_action_uses`, PK = `jti`).
 */
@Injectable()
export class AssistantMoneyActionsService {
  constructor(
    @InjectRepository(AssistantActionUse)
    private readonly uses: Repository<AssistantActionUse>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    @InjectRepository(Order)
    private readonly orders: Repository<Order>,
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
    private readonly expenses: ExpensesService,
    private readonly payments: PaymentsService,
    private readonly waivers: WaiverRequestsService,
    private readonly click: CompanyClickService,
    private readonly payLinks: CustomerPayLinkService,
  ) {}

  /** Xabar pul so'rovimi — `null` bo'lsa boshqa amallar yo'liga. */
  parse(message: string): MoneyRequest | null {
    return parseMoneyRequest(message);
  }

  async propose(
    req: MoneyRequest,
    orderRef: string | null,
    user: AuthUser,
    sign: Signer,
  ): Promise<ProposeOutcome> {
    const none = (reason: string): ProposeOutcome => ({
      proposals: [],
      rejected: [reason],
    });
    const type: MoneyActionType =
      req.kind === 'expense'
        ? 'record_expense'
        : req.kind === 'debt'
          ? 'receive_debt'
          : 'send_pay_link';
    if (!(await this.enabled(user.companyId!))) {
      return none(
        'AI orqali pul amallari o‘chiq — rahbar «Sozlamalar → AI yordamchi» da yoqadi. Hozircha buni tegishli sahifada qiling',
      );
    }
    if (!ASSISTANT_ACTION_ROLES[type].includes(user.role)) {
      return none(
        type === 'receive_debt'
          ? CASH_RECEIVER_MESSAGE
          : 'Bu amalga sizning lavozimingizda ruxsat yo‘q',
      );
    }
    const jti = randomUUID();

    if (type === 'record_expense') {
      if (req.category === ExpenseCategory.SALARY) {
        return none(
          'Maosh AI orqali yozilmaydi — «Maosh berish» sahifasidan bering',
        );
      }
      const amount = this.single(req.amounts);
      if (typeof amount === 'string') return none(amount);
      // Kassa qoidasi (2-qoida) — ekrandagi `create` bilan BIR hisob:
      // pulni ushlab turgan yozsa darhol, aks holda tasdiq kutadi. Ilgari
      // taxmin edi va rahbar kartasida «kassir kutadi» deb, aslida darhol
      // o'tardi (rahbar o'z kassasidan yozgan) — jonli sinovda topildi.
      // «O'z pulimdan» — to'lovchi yozayotganning O'ZI (ekranda tanlanadi).
      // Servis rad etsa (rahbarning o'z puli — «Pul kiritish» orqali) —
      // sababi chatda aytiladi, javob yiqilmaydi (jonli sinov 2026-12-07).
      let preview: 'approved' | 'pending';
      try {
        preview = await this.expenses.previewStatus(
          this.paidByOf(req.pocket, user),
          user,
        );
      } catch (err) {
        return none(err instanceof Error ? err.message : String(err));
      }
      const params: RecordExpenseParams = {
        jti,
        amount,
        category: req.category,
        note: req.note,
        pocket: req.pocket,
        holds: preview === 'approved',
      };
      return { proposals: [await sign(type, params)], rejected: [] };
    }

    if (!orderRef || !/^\d+$/.test(orderRef)) {
      return none(
        type === 'receive_debt'
          ? 'Qaysi mijoz ekanini buyurtma raqami bilan ayting (masalan «№ 12 qarzidan 200 000 naqd oldim»)'
          : 'Buyurtma raqamini ayting (masalan «№ 12 ga to‘lov havolasini yubor»)',
      );
    }
    const order = await this.orders.findOne({
      where: { companyId: user.companyId!, orderNumber: Number(orderRef) },
      relations: ['customer'],
    });
    if (!order) return none(`№ ${orderRef} buyurtma topilmadi`);
    const customerName = order.customer?.fullName?.trim() || 'Mijoz';

    if (type === 'receive_debt') {
      if (req.method === 'other') {
        return none(
          'Karta yoki o‘tkazma orqali to‘lov — kassada «Qarzni to‘lash» oynasida qabul qiling (u yerda chek tekshiriladi)',
        );
      }
      const amount = this.single(req.amounts);
      if (typeof amount === 'string') return none(amount);
      const debt = Number(order.customer?.debtBalance ?? 0);
      if (!(debt > 0)) {
        return none(
          `${customerName} da yopilgan buyurtmalar qarzi yo‘q — ochiq buyurtma to‘lovini buyurtma sahifasida qabul qiling`,
        );
      }
      if (amount > debt + 0.01) {
        return none(`Summa qarzdan katta: ${customerName} qarzi ${fmt(debt)}`);
      }
      const params: ReceiveDebtParams = {
        jti,
        customerId: order.customerId,
        customerName,
        amount,
        method: req.method,
        debt,
        orderNumber: order.orderNumber,
      };
      return { proposals: [await sign(type, params)], rejected: [] };
    }

    // send_pay_link
    const refusal = await this.payLinkRefusal(order, user.companyId!);
    if (refusal) return none(refusal);
    const remaining = this.waivers.orderRemainingBalance(order);
    if (req.amounts.length > 1) {
      return none('Bir nechta summa aytildi — bittasini ayting');
    }
    const amount = req.amounts[0] ?? remaining;
    if (amount > remaining + 0.01) {
      return none(
        `Summa qoldiqdan katta: № ${order.orderNumber} qoldig‘i ${fmt(remaining)}`,
      );
    }
    const params: SendPayLinkParams = {
      jti,
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerName,
      amount,
      remaining,
    };
    return { proposals: [await sign(type, params)], rejected: [] };
  }

  async confirm(
    type: MoneyActionType,
    params: RecordExpenseParams | ReceiveDebtParams | SendPayLinkParams,
    user: AuthUser,
  ): Promise<AssistantActionResult> {
    const companyId = user.companyId!;
    // O'chirgich taklifdan keyin o'chirilgan bo'lishi mumkin.
    if (!(await this.enabled(companyId))) {
      throw new ForbiddenException('AI orqali pul amallari o‘chirilgan');
    }
    if (type === 'receive_debt' && !isCashReceiver(user)) {
      throw new ForbiddenException(CASH_RECEIVER_MESSAGE);
    }
    await this.claim(params.jti, companyId, user, type);
    try {
      const { result, refId } = await this.run(type, params, user);
      await this.uses.update({ id: params.jti }, { refId });
      return result;
    } catch (err) {
      // Amal bajarilmadi — karta qayta urinib ko'rilishi mumkin (masalan
      // tarmoq). Bajarilgan amalda belgi QOLADI.
      await this.uses.delete({ id: params.jti }).catch(() => undefined);
      throw err;
    }
  }

  private async run(
    type: MoneyActionType,
    params: RecordExpenseParams | ReceiveDebtParams | SendPayLinkParams,
    user: AuthUser,
  ): Promise<{ result: AssistantActionResult; refId: string | null }> {
    if (type === 'record_expense') {
      const p = params as RecordExpenseParams;
      const expense = await this.expenses.create(
        {
          amount: p.amount,
          category: p.category as ExpenseCategory,
          note: p.note,
          ...this.paidByOf(p.pocket, user),
        },
        user,
      );
      if (!expense) throw new BadRequestException('Chiqim yozilmadi');
      return {
        result: {
          ok: true,
          type: 'record_expense',
          amount: p.amount,
          status:
            expense.status === ExpenseStatus.APPROVED ? 'approved' : 'pending',
        },
        refId: expense.id,
      };
    }
    if (type === 'receive_debt') {
      const p = params as ReceiveDebtParams;
      await this.payments.repayDebt(
        p.customerId,
        {
          amount: p.amount,
          paymentMethod:
            p.method === 'click' ? PaymentMethod.CLICK : PaymentMethod.CASH,
        },
        user,
      );
      const after = await this.customers.findOne({
        where: { id: p.customerId, companyId: user.companyId! },
        select: ['id', 'debtBalance'],
      });
      return {
        result: {
          ok: true,
          type: 'receive_debt',
          amount: p.amount,
          customerName: p.customerName,
          debtAfter: Number(after?.debtBalance ?? 0),
        },
        refId: p.customerId,
      };
    }
    const p = params as SendPayLinkParams;
    const checkout = await this.payments.createOrderClickCheckout(
      p.orderId,
      { amount: p.amount },
      user,
    );
    await this.payLinks.send(checkout.paymentId, user);
    return {
      result: {
        ok: true,
        type: 'send_pay_link',
        orderNumber: p.orderNumber,
        amount: Number(checkout.amount),
      },
      refId: checkout.paymentId,
    };
  }

  private paidByOf(
    pocket: boolean,
    user: AuthUser,
  ): { paidBy?: ExpensePaidBy; payerId?: string } {
    return pocket
      ? { paidBy: ExpensePaidBy.EMPLOYEE, payerId: user.userId }
      : {};
  }

  /** Bitta summa — aks holda sabab (karta chiqmaydi, AI aniqlashtiradi). */
  private single(amounts: number[]): number | string {
    if (amounts.length === 0) {
      return 'Summa aytilmagan — raqam bilan yozing (masalan «85 000» yoki «85 ming»)';
    }
    if (amounts.length > 1) {
      return 'Bir nechta summa aytildi — har birini alohida yozing';
    }
    return amounts[0];
  }

  private async enabled(companyId: string): Promise<boolean> {
    const c = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'aiMoneyActions'],
    });
    return c?.aiMoneyActions === true;
  }

  private async payLinkRefusal(
    order: Order,
    companyId: string,
  ): Promise<string | null> {
    if (order.status === OrderLifecycleStatus.CANCELLED) {
      return `№ ${order.orderNumber} bekor qilingan`;
    }
    if (!(await this.click.isCheckoutReady(companyId))) {
      return 'Click onlayn to‘lov yoqilmagan yoki sozlanmagan';
    }
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'telegramBotToken', 'telegramBotUsername'],
    });
    if (!companyHasCustomerBot(company)) {
      return 'Korxona mijoz boti ulanmagan — havolani buyurtma sahifasidan SMS yoki nusxa orqali yuboring';
    }
    if (!order.customer?.telegramChatId) {
      return 'Mijoz korxona botiga ulanmagan — havolani buyurtma sahifasidan SMS yoki nusxa orqali yuboring';
    }
    if (!(this.waivers.orderRemainingBalance(order) > 0)) {
      return `№ ${order.orderNumber} to‘liq to‘langan`;
    }
    return null;
  }

  /** Bir martalik belgi: ikkinchi urinish PK ga uriladi. */
  private async claim(
    jti: string,
    companyId: string,
    user: AuthUser,
    type: MoneyActionType,
  ): Promise<void> {
    if (!jti) throw new BadRequestException('Taklif eskirgan — qayta so‘rang');
    try {
      await this.uses.insert({
        id: jti,
        companyId,
        userId: user.userId,
        type,
        refId: null,
      });
    } catch {
      throw new BadRequestException('Bu karta allaqachon bajarilgan');
    }
  }
}
