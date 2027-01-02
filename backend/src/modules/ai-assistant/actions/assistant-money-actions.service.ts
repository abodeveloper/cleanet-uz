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
import { Company } from '../../../entities/company.entity';
import { Customer } from '../../../entities/customer.entity';
import { Order } from '../../../entities/order.entity';
import { CompanyOnlinePayService } from '../../rahmat/company-online-pay.service';
import { companyHasCustomerBot } from '../../companies/company-telegram.util';
import { ExpensesService, FIELD_ROLES } from '../../expenses/expenses.service';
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
  type DecideRequestParams,
  type MoneyActionType,
  type ProposeOutcome,
  type ReceiveDebtParams,
  type RecordExpenseParams,
  type SendPayLinkParams,
} from './assistant-actions';
import { extractOrderRef } from '../tools/assistant-message.util';
import { foldText, extractUzPhone, stripPhones } from './action-text.util';
import type { ApprovalRequest } from './approval-rules';
import { AssistantApprovalActionsService } from './assistant-approval-actions.service';
import { AssistantActionUseService } from './assistant-action-use.service';
import {
  AssistantCustomerFinderService,
  customerLabel,
  type FoundCustomer,
} from './assistant-customer-finder.service';
import type { AskId, DirectCommand } from './direct-command';
import { parseMoneyAmounts, parseMoneyRequest } from './money-action-rules';
import { nameTokens } from './order-action-rules';

type Signer = (
  type: MoneyActionType,
  params: RecordExpenseParams | ReceiveDebtParams | SendPayLinkParams,
) => Promise<AssistantActionProposal>;

const fmt = (n: number) =>
  `${Math.round(n).toLocaleString('ru-RU').replace(/[  ]/g, ' ')} so‘m`;

/** «Qarzini to'liq / hammasini to'ladi». */
const WHOLE_DEBT = /hammasi|toliq|butunlay|polnostyu|vsyu/;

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
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    @InjectRepository(Order)
    private readonly orders: Repository<Order>,
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
    private readonly expenses: ExpensesService,
    private readonly payments: PaymentsService,
    private readonly waivers: WaiverRequestsService,
    private readonly onlinePay: CompanyOnlinePayService,
    private readonly payLinks: CustomerPayLinkService,
    private readonly finder: AssistantCustomerFinderService,
    private readonly uses: AssistantActionUseService,
    private readonly approvals: AssistantApprovalActionsService,
  ) {}

  /** Bor so'rovga qaror — boshqa pul amallari bilan bitta o'chirgich ostida. */
  async proposeDecision(
    message: string,
    req: ApprovalRequest,
    user: AuthUser,
    sign: (
      type: 'decide_request',
      params: DecideRequestParams,
    ) => Promise<AssistantActionProposal>,
  ): Promise<ProposeOutcome> {
    if (!(await this.enabled(user.companyId!))) {
      return {
        proposals: [],
        rejected: [
          'AI orqali pul amallari o‘chiq — rahbar «Sozlamalar → AI yordamchi» da yoqadi. Hozircha tegishli sahifada hal qiling',
        ],
      };
    }
    return this.approvals.propose(message, req, user, sign);
  }

  async propose(
    cmd: DirectCommand,
    user: AuthUser,
    sign: Signer,
  ): Promise<ProposeOutcome> {
    const none = (reason: string): ProposeOutcome => ({
      proposals: [],
      rejected: [reason],
    });
    const ask = (id: AskId, options?: string[]): ProposeOutcome => ({
      proposals: [],
      rejected: [],
      ask: { id, options },
    });
    const req = parseMoneyRequest(cmd.command);
    if (!req)
      return none('So‘rov tushunarsiz — summa va nima uchunligini yozing');
    const answer = (id: AskId) =>
      cmd.answers.filter((a) => a.ask === id).pop()?.text;
    const amountAnswer = answer('money_amount');
    if (amountAnswer) req.amounts = parseMoneyAmounts(amountAnswer);
    const orderRef =
      /\d{1,8}/.exec(answer('money_link_order') ?? '')?.[0] ??
      this.orderRefOf(cmd.command, req.kind === 'pay_link') ??
      cmd.context?.orderRef ??
      null;
    if (
      req.kind === 'order_payment' &&
      orderRef &&
      (await this.closedWithDebt(Number(orderRef), user.companyId!))
    ) {
      // «№ 13 dan 408 ming click orqali tushdi» — buyurtma yopilgan, bu qarz.
      req.kind = 'debt';
    }
    if (req.kind === 'order_payment') {
      // Kirim CHIQIM bo'lib yozilmasin (2026-12-22) — yangi pul amali esa
      // rahbar qarorisiz qo'shilmaydi.
      return none(
        `Buyurtma to‘lovini AI qabul qilmaydi — ${orderRef ? `№ ${orderRef} ` : ''}buyurtma sahifasida yozing. Agar bu korxona chiqimi bo‘lsa, «xarajat» so‘zi bilan qayta yozing`,
      );
    }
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
          ? FIELD_ROLES.includes(user.role)
            ? 'Mijozdan olgan pulingizni o‘sha buyurtma sahifasida yozing, keyin «Kassaga topshirish» da kassirga bering. AI orqali qabul qilinmaydi'
            : CASH_RECEIVER_MESSAGE.replace(/\.$/, '')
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
      if (req.amounts.length === 0) return ask('money_amount');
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
        // Dala xodimida kassa yo'q — servis baribir o'z puli deb yozadi;
        // kartada ham shunday ko'rinsin.
        pocket: req.pocket || FIELD_ROLES.includes(user.role),
        holds: preview === 'approved',
      };
      return { proposals: [await sign(type, params)], rejected: [] };
    }

    if (type === 'receive_debt') {
      if (req.method === 'other') {
        return none(
          'Karta yoki o‘tkazma orqali to‘lov — kassada «Qarzni to‘lash» oynasida qabul qiling (u yerda chek tekshiriladi)',
        );
      }
      // «Qarz» so'zisiz («Bekzod 200 ming berdi») pulni xodim yoki rahbar ham
      // bergan bo'lishi mumkin — adash mijozning qarziga yozilmasin.
      const implicit = !/qarz|dolg|debt/.test(foldText(cmd.command));
      if (implicit && !orderRef && !extractUzPhone(cmd.command)) {
        const other = await this.notFromCustomer(cmd.command, user.companyId!);
        if (other) return none(other);
      }
      const who = await this.debtor(cmd, orderRef, user.companyId!);
      if ('outcome' in who) return who.outcome;
      const { customer } = who;
      const debt = Number(customer.debtBalance ?? 0);
      if (!(debt > 0)) {
        return none(
          `${customer.fullName}ning yopilgan buyurtmalar bo‘yicha qarzi yo‘q — ochiq buyurtma to‘lovini buyurtma sahifasida qabul qiling`,
        );
      }
      // «Qarzini hammasini to'ladi» — summa aytilgan: butun qarz (kartada turadi).
      if (req.amounts.length === 0 && WHOLE_DEBT.test(foldText(cmd.command))) {
        req.amounts = [debt];
      }
      if (req.amounts.length === 0) return ask('money_amount');
      const amount = this.single(req.amounts);
      if (typeof amount === 'string') return none(amount);
      if (amount > debt + 0.01) {
        return none(
          `Summa qarzdan katta: ${customer.fullName} qarzi ${fmt(debt)}`,
        );
      }
      const params: ReceiveDebtParams = {
        jti,
        customerId: customer.id,
        customerName: customer.fullName,
        amount,
        method: req.method,
        debt,
        ...(who.orderNumber ? { orderNumber: who.orderNumber } : {}),
      };
      return { proposals: [await sign(type, params)], rejected: [] };
    }

    if (!orderRef) return ask('money_link_order');
    const order = await this.orders.findOne({
      where: { companyId: user.companyId!, orderNumber: Number(orderRef) },
      relations: ['customer'],
    });
    if (!order) return none(`№ ${orderRef} buyurtma topilmadi`);
    const customerName = order.customer?.fullName?.trim() || 'Mijoz';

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
        `Summa qoldiqdan katta: № ${order.orderNumber} qoldig‘i ${fmt(remaining)}`,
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
    params:
      | RecordExpenseParams
      | ReceiveDebtParams
      | SendPayLinkParams
      | DecideRequestParams,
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
    return this.uses.once(params.jti, type, user, () =>
      type === 'decide_request'
        ? this.approvals.run(params as DecideRequestParams, user)
        : this.run(
            type,
            params as
              RecordExpenseParams | ReceiveDebtParams | SendPayLinkParams,
            user,
          ),
    );
  }

  /** Pulni mijoz emas, xodim yoki rahbar bergan bo'lsa — qayerda qabul qilinadi. */
  private async notFromCustomer(
    command: string,
    companyId: string,
  ): Promise<string | null> {
    if (/(?<![a-z])(xojayin|rahbar|direktor|boshliq)/.test(foldText(command))) {
      return 'Rahbar korxonaga kiritgan pul «Rahbar hisobi» sahifasidagi «Pul kiritish» orqali yoziladi';
    }
    const tokens = nameTokens(command);
    if (!tokens.length) return null;
    const staff: { full_name: string }[] = await this.orders.manager.query(
      `SELECT full_name FROM users WHERE company_id = $1 AND is_active = true`,
      [companyId],
    );
    const one = staff.find((u) => {
      const words = foldText(u.full_name).split(/[\s-]+/);
      return tokens.every((t) => t.variants.some((v) => words.includes(v)));
    });
    return one
      ? `${one.full_name} — xodim. Xodim topshirgan pul «To‘lov qabul qilish» sahifasida qabul qilinadi. Shu ismli mijoz bergan bo‘lsa, «qarzidan» so‘zi bilan yozing (masalan «${tokens[0].text} qarzidan 200 000 oldim»)`
      : null;
  }

  private async closedWithDebt(
    orderNumber: number,
    companyId: string,
  ): Promise<boolean> {
    const order = await this.orders.findOne({
      where: { companyId, orderNumber },
      relations: ['customer'],
    });
    return (
      order?.status === OrderLifecycleStatus.COMPLETED &&
      Number(order.customer?.debtBalance ?? 0) > 0
    );
  }

  /** Buyurtma raqami; havolada «12 ga havola yubor» — yagona son ham raqam. */
  private orderRefOf(message: string, loose: boolean): string | null {
    const clean = stripPhones(message);
    const ref = extractOrderRef(clean);
    if (ref) return /^\d+$/.test(ref) ? ref : null;
    return loose
      ? (/(?<![\d ])\s*(\d{1,8})\s*-?(?:ga|chi|нчи|га)(?![a-zа-я])/i.exec(
          clean,
        )?.[1] ?? null)
      : null;
  }

  /**
   * Kimning qarzi: buyurtma raqami, telefon yoki ism bilan (2026-12-22;
   * ilgari faqat raqam — kassada odam «Kamola qarzidan 200 ming berdi» deydi).
   * Bir ismli bir nechta mijozdan faqat BITTASI qarzdor bo'lsa — o'sha.
   */
  private async debtor(
    cmd: DirectCommand,
    orderRef: string | null,
    companyId: string,
  ): Promise<
    | { customer: FoundCustomer; orderNumber?: number }
    | { outcome: ProposeOutcome }
  > {
    const reject = (r: string) => ({
      outcome: { proposals: [], rejected: [r] } as ProposeOutcome,
    });
    const asked = (options?: string[]) => ({
      outcome: {
        proposals: [],
        rejected: [],
        ask: { id: 'money_debtor' as const, options },
      } as ProposeOutcome,
    });
    const answer = cmd.answers.filter((a) => a.ask === 'money_debtor').pop();
    const text = answer?.text ?? cmd.command;
    const phone = extractUzPhone(text) ?? cmd.context?.phone ?? null;
    const tail = answer ? /^\D*(\d{4})\D*$/.exec(answer.text)?.[1] : undefined;
    let found: FoundCustomer[] = [];
    if (phone) {
      found = await this.finder.byPhone(phone, companyId);
      if (found.length === 0) return reject('Bu raqamli mijoz topilmadi');
    } else {
      const ref = answer
        ? (this.orderRefOf(answer.text, false) ??
          (tail ? null : (/^\D*(\d{1,8})\D*$/.exec(answer.text)?.[1] ?? null)))
        : orderRef;
      if (ref) {
        const order = await this.orders.findOne({
          where: { companyId, orderNumber: Number(ref) },
          relations: ['customer'],
        });
        if (!order?.customer) return reject(`№ ${ref} buyurtma topilmadi`);
        return { customer: order.customer, orderNumber: order.orderNumber };
      }
      if (tail) found = await this.finder.byTail(tail, companyId);
      else {
        // «Yana 50 ming berdi» — «yana» ism emas: kimdanligi so'raladi.
        const tokens = nameTokens(text).filter(
          (t) => !t.variants.includes('yana'),
        );
        const named =
          tokens.length || !cmd.context?.name
            ? tokens
            : nameTokens(cmd.context.name);
        if (named.length === 0) return asked();
        found = await this.finder.byName(named, companyId);
      }
      if (found.length === 0) {
        return reject(
          'Bunday mijoz topilmadi — telefonini yoki buyurtma raqamini yozing (masalan «№ 12 qarzidan 200 000 naqd oldim»)',
        );
      }
    }
    const owing = found.filter((c) => Number(c.debtBalance) > 0);
    const pick = owing.length ? owing : found;
    return pick.length === 1
      ? { customer: pick[0] }
      : asked(
          pick
            .slice(0, 5)
            .map(
              (c) => `${customerLabel(c)}, qarzi ${fmt(Number(c.debtBalance))}`,
            ),
        );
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
      // Pul QABUL QILINDI — qoldiqni o'qish yiqilsa ham amal xato emas.
      const after = await this.customers
        .findOne({
          where: { id: p.customerId, companyId: user.companyId! },
          select: ['id', 'debtBalance'],
        })
        .catch(() => null);
      return {
        result: {
          ok: true,
          type: 'receive_debt',
          amount: p.amount,
          customerName: p.customerName,
          debtAfter: after
            ? Number(after.debtBalance)
            : Math.max(0, p.debt - p.amount),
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

  async enabled(companyId: string): Promise<boolean> {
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
      return `№ ${order.orderNumber} bekor qilingan`;
    }
    if (!(await this.onlinePay.isCheckoutReady(companyId))) {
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
      return `№ ${order.orderNumber} to‘liq to‘langan`;
    }
    return null;
  }
}
