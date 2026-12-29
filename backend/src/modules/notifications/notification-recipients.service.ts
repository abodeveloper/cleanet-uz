import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import type { CompanyActionCode } from '../../common/permissions/action-permissions';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import {
  isWorkshopRole,
  workshopActingRoles,
  type WorkshopLaborSide,
} from '../../common/utils/workshop-labor.util';
import type { Order } from '../../entities/order.entity';
import type { OrderItem } from '../../entities/order-item.entity';
import { Service } from '../../entities/service.entity';
import {
  pendingWorkOf,
  workAccess,
  workshopRecipients,
} from '../../common/utils/workshop-worker';
import { User } from '../../entities/user.entity';

/** Logistika muammosi kimdan kimga chiqadi (`operations/logistics-escalation.ts`). */
export interface LogisticsChain {
  /** Topshirilgan gilamni qabul qiladiganlar. */
  workshop: string[];
  /** Operator va menejerlar; ofisda hal qiladigan odam yo'q bo'lsa — rahbar ham. */
  office: string[];
  owner: string[];
  /** Ofisdagi operatorlar — ularda «Menga tegishli» yorlig'i bor. */
  operators: string[];
  /** Mashina uchun javobgarlar va rahbar — xavfli nosozlik kutmaydi. */
  vehicles: string[];
}

// Rol bo'yicha qabul qiluvchilarni aniqlaydi. Router ham, scheduler ham shu servisdan foydalanadi (DRY).
@Injectable()
export class NotificationRecipientsService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly companyPermissions: CompanyPermissionsService,
  ) {}

  async byRole(companyId: string, role: UserRole): Promise<string[]> {
    const users = await this.userRepo.find({
      where: { companyId, role, isActive: true },
      select: ['id'],
    });
    return users.map((u) => u.id);
  }

  /** Yuvish/qadoqlash ishi kimga: ishi va yuvish bo'limi bo'yicha. */
  forWorkshop(
    companyId: string,
    side: WorkshopLaborSide,
    serviceIds: (string | null | undefined)[],
  ): Promise<string[]> {
    return workshopRecipients(
      this.userRepo.manager,
      companyId,
      side,
      serviceIds.filter((id): id is string => !!id),
    );
  }

  /** Buyum hozir kutayotgan qo'shimcha ish va uni kim qiladi; `null` — kutmayapti. */
  async forPendingWork(
    order: Order,
    item: OrderItem,
  ): Promise<{ name: string; ids: string[] } | null> {
    const { manager } = this.userRepo;
    const work = await pendingWorkOf(manager, item, order);
    if (!work) return null;
    const service = await manager.findOne(Service, {
      where: { id: item.serviceId, companyId: item.companyId },
      select: ['id', 'name', 'itemName', 'washLineId'],
    });
    const doers = await workAccess(manager, item.companyId);
    return { name: work.name, ids: service ? doers(work, service) : [] };
  }

  /** Buyurtmani ochgan odam — hozir ham faol OPERATOR bo'lsa. */
  async openerOf(order: Pick<Order, 'companyId' | 'operatorId'>) {
    if (!order.operatorId) return null;
    const user = await this.userRepo.findOne({
      where: {
        id: order.operatorId,
        companyId: order.companyId,
        role: UserRole.OPERATOR,
        isActive: true,
      },
      select: ['id'],
    });
    return user?.id ?? null;
  }

  async byRoles(companyId: string, roles: UserRole[]): Promise<string[]> {
    const users = await this.userRepo.find({
      where: { companyId, role: In(roles), isActive: true },
      select: ['id'],
    });
    return users.map((u) => u.id);
  }

  /**
   * Ish bo'yicha: tsex rollari «yuvadiganlar» / «qadoqlaydiganlar» deb
   * o'qiladi (`workshopActingRoles`) — rag'bat va boshqa ishga bog'liq
   * xabarlar uchun. Tsexdan tashqari rollar — `byRoles` bilan bir xil.
   */
  async byActingRoles(companyId: string, roles: UserRole[]): Promise<string[]> {
    const queryRoles = roles.some((r) => isWorkshopRole(r))
      ? [...new Set([...roles, UserRole.WASHER, UserRole.PACKAGER])]
      : roles;
    const users = await this.userRepo.find({
      where: { companyId, role: In(queryRoles), isActive: true },
      select: ['id', 'role', 'workshopJobs'],
    });
    return users
      .filter((u) => workshopActingRoles(u).some((r) => roles.includes(r)))
      .map((u) => u.id);
  }

  /**
   * Murojaat (lead) xabari KIMGA — BITTA qoida (2026-11-21): mas'ul bor va
   * faol bo'lsa — faqat unga; yo'q bo'lsa — operatorlarga, operator ham
   * bo'lmasa — rahbar va menejerga (bajaruvchi sifatida). `watch` — mas'ulsiz
   * holatda rahbar/menejerga kuzatuvchi nusxasi (yangi murojaat). Ilgari har
   * joy o'zicha tanlardi: Instagram davomi natijani oxirgi yozganga, qayta
   * qo'ng'iroq eslatmasi «Keyinroq» bosganga ketardi — murojaat boshqaga
   * berilgach xabar eski odamga borardi.
   */
  async forLead(
    companyId: string,
    ownerId: string | null | undefined,
    opts: { watch?: boolean } = {},
  ): Promise<{ doers: string[]; watchers: string[] }> {
    if (ownerId) {
      const owner = await this.userRepo.findOne({
        where: { id: ownerId, companyId, isActive: true },
        select: ['id'],
      });
      if (owner) return { doers: [owner.id], watchers: [] };
    }
    const operators = await this.byRole(companyId, UserRole.OPERATOR);
    const supervisors = await this.byRoles(companyId, [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
    ]);
    if (!operators.length) return { doers: supervisors, watchers: [] };
    return {
      doers: operators,
      watchers: opts.watch
        ? supervisors.filter((id) => !operators.includes(id))
        : [],
    };
  }

  operatorsAndAdmins(companyId: string): Promise<string[]> {
    return this.byRoles(companyId, [
      UserRole.OPERATOR,
      UserRole.MANAGER,
      UserRole.COMPANY_ADMIN,
    ]);
  }

  /**
   * Menejer standart holatda faqat KO'RADI (`MANAGER_ORDERS` o'chiq): operator
   * ham bo'lmasa ofisda muammoni hal qiladigan odam yo'q — rahbar shu
   * bosqichning o'zida biladi, yana yarim soat kutmaydi.
   */
  async logisticsChain(companyId: string): Promise<LogisticsChain> {
    const [operators, managers, owner, intake, orderRoles, vehicles] = await Promise.all([
      this.byRole(companyId, UserRole.OPERATOR),
      this.byRole(companyId, UserRole.MANAGER),
      this.admins(companyId),
      this.intakeReceivers(companyId),
      this.companyPermissions.rolesFor(companyId, COMPANY_ACTIONS.MANAGER_ORDERS),
      this.vehicleManagers(companyId),
    ]);
    const someoneActs =
      operators.length > 0 || (managers.length > 0 && orderRoles.includes(UserRole.MANAGER));
    // Rahbar qabul huquqiga doim ega, lekin tsexda odam bo'lsa ish o'shaniki.
    const staff = intake.filter((id) => !owner.includes(id));
    return {
      workshop: staff.length > 0 ? staff : owner,
      office: [...operators, ...managers, ...(someoneActs ? [] : owner)],
      owner,
      operators,
      vehicles: [...new Set([...owner, ...vehicles])],
    };
  }

  /** Haydovchi yoki tizim ofisdan qaror kutyapti — birinchi bosqich. */
  async logisticsOffice(companyId: string): Promise<string[]> {
    return (await this.logisticsChain(companyId)).office;
  }

  /**
   * Pulni QABUL QILADIGANLAR — faqat kassir (kassa-model.md, 0-qoida).
   * «Tasdiqlang / qabul qiling» buyrug'i faqat shularga: rahbar pul qabul
   * qilmaydi, unga bunday buyruq ma'nosiz turardi.
   */
  cashReceivers(companyId: string): Promise<string[]> {
    return this.byRoles(companyId, [UserRole.CASHIER]);
  }

  // Moliyaviy hodisalar (to'lov, Kassa, qarz, kechirim) — hisobchi va admin.
  financeStaffAndAdmins(companyId: string): Promise<string[]> {
    return this.byRoles(companyId, [UserRole.CASHIER, UserRole.COMPANY_ADMIN]);
  }

  // Buyurtma yopilishi — operatsion (operator/menejer) + moliyaviy (hisobchi) + admin.
  operatorsFinanceAndAdmins(companyId: string): Promise<string[]> {
    return this.byRoles(companyId, [
      UserRole.OPERATOR,
      UserRole.MANAGER,
      UserRole.CASHIER,
      UserRole.COMPANY_ADMIN,
    ]);
  }

  /** Rahbar va menejer — qaror kerak bo'lgan sifat shikoyatlari. */
  supervisors(companyId: string): Promise<string[]> {
    return this.byRoles(companyId, [UserRole.COMPANY_ADMIN, UserRole.MANAGER]);
  }

  admins(companyId: string): Promise<string[]> {
    return this.byRole(companyId, UserRole.COMPANY_ADMIN);
  }

  /**
   * Amal huquqi bo'yicha qabul qiluvchilar — rollar + ixtiyoriy userIds filtri.
   */
  async byAction(
    companyId: string,
    action: CompanyActionCode,
  ): Promise<string[]> {
    const roles = await this.companyPermissions.rolesFor(companyId, action);
    // Tsex grant'i ishga qaraydi: «qadoqlaydiganlar»ga asosiy ishi yuvish
    // bo'lgan odam ham kiradi — ikkala tsex rolini olib, `can` saralaydi.
    const queryRoles = roles.some((r) => isWorkshopRole(r))
      ? [...new Set([...roles, UserRole.WASHER, UserRole.PACKAGER])]
      : roles;
    const users = await this.userRepo.find({
      where: { companyId, role: In(queryRoles), isActive: true },
      select: ['id', 'role'],
    });
    const filtered: string[] = [];
    for (const user of users) {
      if (
        await this.companyPermissions.can(companyId, user.id, user.role, action)
      ) {
        filtered.push(user.id);
      }
    }
    return filtered;
  }

  /**
   * Sexga qabul qilish — rollar korxona sozlamasidan olinadi (endpoint guardi
   * bilan bir manba). Aks holda yangi ruxsat berilgan xodimga «sexga buyum
   * keldi» xabari bormay qolardi.
   */
  async intakeReceivers(companyId: string): Promise<string[]> {
    return this.byAction(companyId, COMPANY_ACTIONS.INTAKE_CONFIRM);
  }

  /**
   * Ombor va berib yuborish — BITTA amal (`WAREHOUSE_DISPATCH`), shuning
   * uchun ikkala xabar ham bir xil ro'yxatga boradi. Ikki nom saqlanib
   * qolgan: chaqiruv joyida qaysi hodisa haqida ekani o'qilsin.
   */
  async warehouseReceivers(companyId: string): Promise<string[]> {
    return this.byAction(companyId, COMPANY_ACTIONS.WAREHOUSE_DISPATCH);
  }

  /** @see warehouseReceivers — bir xil amal. */
  async dispatchReceivers(companyId: string): Promise<string[]> {
    return this.warehouseReceivers(companyId);
  }

  /**
   * Yo'qotish bo'yicha QAROR chiqaradigan xodimlar (`LOSS_RESOLVE`).
   *
   * Rol ro'yxati sozlanadi, shuning uchun bu yerda qotirilmaydi: bir
   * korxonada bu faqat rahbar, boshqasida operator yoki kassir ham. Aks
   * holda huquq berilgan xodimga yo'qotish haqida xabar bormay qolardi.
   */
  async lossResolvers(companyId: string): Promise<string[]> {
    return this.byAction(companyId, COMPANY_ACTIONS.LOSS_RESOLVE);
  }

  /**
   * Mashinalarni boshqaradigan xodimlar (`VEHICLE_MANAGE`) — tracker
   * signallari va haydovchi almashinuvi shularga boradi. Operator emas:
   * u mashina haqida qaror qilmaydi, huquq berilgan bo'lsa — keladi.
   */
  async vehicleManagers(companyId: string): Promise<string[]> {
    return this.byAction(companyId, COMPANY_ACTIONS.VEHICLE_MANAGE);
  }

  /**
   * Dvigatelni bloklay / yoqa oladiganlar (`VEHICLE_ENGINE_CONTROL`) —
   * bloklash va yoqish xabarlari shularga: kimdir mashinani to'xtatgani
   * huquqi bor har kimga ko'rinsin.
   */
  async vehicleEngineControllers(companyId: string): Promise<string[]> {
    return this.byAction(companyId, COMPANY_ACTIONS.VEHICLE_ENGINE_CONTROL);
  }

  // Foydalanuvchi ismini id bo'yicha oladi (bildirishnoma matnida ishlatiladi).
  async nameById(companyId: string, userId: string): Promise<string | null> {
    return (await this.actorById(companyId, userId)).name;
  }

  /**
   * Hodisani bajargan xodim: ism + rol. Bildirishnomada «kim qildi» shu
   * yerdan chiqadi, shuning uchun rol hodisadagi `performedByRole` emas,
   * bazadagi joriy roldan olinadi — eski jurnal yozuvi ham to'g'ri ko'rinadi.
   */
  async actorById(
    companyId: string,
    userId: string,
  ): Promise<{
    name: string | null;
    role: string | null;
    phone: string | null;
  }> {
    const user = await this.userRepo.findOne({
      where: { id: userId, companyId },
      select: ['id', 'fullName', 'role', 'phone'],
    });
    return {
      name: user?.fullName ?? null,
      role: user?.role ?? null,
      phone: user?.phone ?? null,
    };
  }
}
