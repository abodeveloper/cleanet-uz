import { Injectable, OnModuleInit } from '@nestjs/common';
import { DEMO_AVATAR_DIR, writeDemoAvatar } from './demo-avatars';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  SubscriptionStatus,
  UserRole,
  ServiceUnitType,
  ServiceFulfillmentScope,
  CustomerSegment,
  CustomerSource,
  StaffPenaltyType,
  OrderLifecycleStatus,
  WorkLogRole,
  WorkLogStatus,
  RewashCategory,
  ExpenseCategory,
  ExpensePaidBy,
  ExpenseStatus,
  PayrollPaymentType,
} from '../../common/enums';
import { TenantContext } from '../../common/context/tenant.context';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { AuthService } from '../auth/auth.service';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { Customer } from '../../entities/customer.entity';
import {
  PayModel,
  PayrollSettings,
} from '../../entities/payroll-settings.entity';
import {
  CompensationPlan,
  WageType,
} from '../../entities/compensation-plan.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import { PayrollService } from '../payroll/payroll.service';
import { RewashPenaltyService } from '../payroll/rewash-penalty.service';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { Expense } from '../../entities/expense.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { OrderNumberService } from '../../common/services/order-number.service';

/**
 * Demo korxona — faqat ish tariflari.
 * Yuvuvchi/qadoqlovchi/joyida: xizmatlardagi so‘m/birlik (foiz emas).
 * Haydovchi: olib kelish / yetkazish foizi.
 * Oylik maosh hech kimga yozilmaydi.
 */
const DEMO_PAYROLL_SETTINGS = {
  payModel: PayModel.PER_UNIT,
  driverPickupPercent: '10.000',
  driverDeliveryPercent: '5.000',
} as const;


/** `scripts/seed-demo-payday.ts` buyurtmalarining izohi. */
export const PAYDAY_DEMO_MARKER = 'Demo: maosh berish';
@Injectable()
export class SeedService implements OnModuleInit {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(PayrollSettings)
    private readonly payrollSettingsRepo: Repository<PayrollSettings>,
    @InjectRepository(CompensationPlan)
    private readonly compensationPlanRepo: Repository<CompensationPlan>,
    @InjectRepository(PayrollAdjustment)
    private readonly adjustmentRepo: Repository<PayrollAdjustment>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepo: Repository<OrderItem>,
    @InjectRepository(OrderItemWorkLog)
    private readonly workLogRepo: Repository<OrderItemWorkLog>,
    @InjectRepository(Expense)
    private readonly expenseRepo: Repository<Expense>,
    @InjectRepository(EmployeePayment)
    private readonly employeePaymentRepo: Repository<EmployeePayment>,
    private readonly orderNumberService: OrderNumberService,
    private readonly payrollService: PayrollService,
    private readonly rewashPenalty: RewashPenaltyService,
    private readonly dataSource: DataSource,
    private readonly authService: AuthService,
  ) {}

  async onModuleInit() {
    if (process.env.SEED_DATA !== 'true') {
      return;
    }
    await this.seed();
  }

  async seed() {
    // Korxona NOMI bo'yicha qidirmaymiz: nom o'zgartirilishi mumkin va
    // shunda seed keyingi ishga tushishda «yo'q ekan» deb yangisini
    // yaratardi — bazada rahbari yo'q ikkinchi korxona paydo bo'lardi.
    // Barqaror kalit — foydalanuvchi telefoni (u unikal).
    const superAdminPhone = '+998935221776';
    const superAdmin = await this.userRepo.findOne({
      where: { phone: superAdminPhone },
    });

    const platformCompany =
      (superAdmin?.companyId
        ? await this.companyRepo.findOne({
            where: { id: superAdmin.companyId },
          })
        : null) ??
      (await this.companyRepo.save(
        this.companyRepo.create({
          name: 'Cleanet Platform',
          phone: '+998000000000',
          subscriptionStatus: SubscriptionStatus.ACTIVE,
        }),
      ));

    if (!superAdmin) {
      await this.userRepo.save(
        this.userRepo.create({
          companyId: platformCompany.id,
          fullName: 'Super Admin',
          phone: superAdminPhone,
          passwordHash: await this.authService.hashPassword('admin123'),
          role: UserRole.SUPER_ADMIN,
        }),
      );
    }

    const adminPhone = '+998901234567';
    const companyAdmin = await this.userRepo.findOne({
      where: { phone: adminPhone },
    });

    const demoCompany =
      (companyAdmin?.companyId
        ? await this.companyRepo.findOne({
            where: { id: companyAdmin.companyId },
          })
        : null) ??
      (await this.companyRepo.save(
        this.companyRepo.create({
          name: 'Demo Gilam Yuvish',
          phone: '+998901112233',
          subscriptionStatus: SubscriptionStatus.ACTIVE,
        }),
      ));

    if (!companyAdmin) {
      await this.userRepo.save(
        this.userRepo.create({
          companyId: demoCompany.id,
          fullName: 'Abbos Ibragimov',
          phone: adminPhone,
          passwordHash: await this.authService.hashPassword('admin123'),
          role: UserRole.COMPANY_ADMIN,
        }),
      );
    }

    // Kassir va menejer — bittadan; qolgan ishchi rollar — ikkitadan.
    // Seed demo korxonada AYNAN shu ro'yxatni saqlaydi: yetishmaganini
    // qo'shadi, ortiqchasini o'chiradi (jami soni shu bo'lsin).
    const demoUsers = [
      {
        fullName: 'Jasur Toshmatov',
        phone: '+998901234568',
        role: UserRole.OPERATOR,
      },
      {
        fullName: 'Dilnoza Yusupova',
        phone: '+998901234578',
        role: UserRole.OPERATOR,
      },
      {
        fullName: 'Sevara Karimova',
        phone: '+998901234572',
        role: UserRole.CASHIER,
      },
      {
        fullName: 'Nilufar Xolmatova',
        phone: '+998901234573',
        role: UserRole.MANAGER,
      },
      {
        fullName: 'Bekzod Ergashev',
        phone: '+998901234569',
        role: UserRole.DRIVER,
      },
      {
        fullName: 'Sardor Nematov',
        phone: '+998901234580',
        role: UserRole.DRIVER,
      },
      // Logistika sinovi uchun (`npm run db:seed-logistics`): bitta korxonada
      // ishda, ketgan va kelmagan haydovchi bir vaqtda ko'rinsin. Ro'yxatda
      // bo'lmasa bu seed ularni «ortiqcha» deb o'chirib yuborardi.
      {
        fullName: 'Javohir Rahmonov',
        phone: '+998901234590',
        role: UserRole.DRIVER,
      },
      {
        fullName: 'Aziz Qodirov',
        phone: '+998901234591',
        role: UserRole.DRIVER,
      },
      {
        fullName: 'Rustam Saidov',
        phone: '+998901234592',
        role: UserRole.DRIVER,
      },
      {
        fullName: "Ulug'bek Hamidov",
        phone: '+998901234593',
        role: UserRole.DRIVER,
      },
      {
        fullName: 'Umid Qodirov',
        phone: '+998901234570',
        role: UserRole.WASHER,
      },
      {
        fullName: 'Azizbek Usmonov',
        phone: '+998901234582',
        role: UserRole.WASHER,
      },
      // Uchinchi yuvuvchi — rag'bat (jamoa minimumi) sinovi uchun: ikki
      // kishida o'rtacha va minimum farqi yaxshi ko'rinmaydi.
      {
        fullName: 'Sardor Aliyev',
        phone: '+998901234579',
        role: UserRole.WASHER,
      },
      {
        fullName: 'Doston Mahmudov',
        phone: '+998901234571',
        role: UserRole.PACKAGER,
      },
      {
        fullName: 'Nodira Soliyeva',
        phone: '+998901234584',
        role: UserRole.PACKAGER,
      },
      {
        fullName: 'Shoxrux Abdullayev',
        phone: '+998901234574',
        role: UserRole.ON_SITE_WASHER,
      },
      {
        fullName: 'Jahongir Tursunov',
        phone: '+998901234575',
        role: UserRole.ON_SITE_WASHER,
      },
    ];

    const keepPhones = new Set([adminPhone, ...demoUsers.map((u) => u.phone)]);
    const companyStaff = await this.userRepo.find({
      where: { companyId: demoCompany.id },
    });
    const extras = companyStaff.filter(
      (u) => u.role !== UserRole.COMPANY_ADMIN && !keepPhones.has(u.phone),
    );
    if (extras.length > 0) {
      await this.userRepo.remove(extras);
    }

    const passwordHash = await this.authService.hashPassword('admin123');
    for (const u of demoUsers) {
      const exists = await this.userRepo.findOne({
        where: { phone: u.phone },
      });
      if (!exists) {
        await this.userRepo.save(
          this.userRepo.create({
            companyId: demoCompany.id,
            fullName: u.fullName,
            phone: u.phone,
            passwordHash,
            role: u.role,
            isActive: true,
          }),
        );
        continue;
      }
      exists.companyId = demoCompany.id;
      exists.fullName = u.fullName;
      exists.role = u.role;
      exists.isActive = true;
      await this.userRepo.save(exists);
    }

    await this.seedDemoAvatars(demoCompany.id);

    const services = [
      {
        name: 'Gilam yuvish',
        pricePerUnit: '15000',
        unitType: ServiceUnitType.SQ_METER,
        fulfillmentScope: ServiceFulfillmentScope.BOTH,
        washerRate: '2500',
        packagerRate: '800',
        onSiteWasherRate: '3500',
      },
      {
        name: "Ko'rpacha yuvish",
        pricePerUnit: '50000',
        unitType: ServiceUnitType.PIECE,
        fulfillmentScope: ServiceFulfillmentScope.BOTH,
        washerRate: '8000',
        packagerRate: '2000',
        onSiteWasherRate: '10000',
      },
      {
        name: 'Parda yuvish',
        pricePerUnit: '8000',
        unitType: ServiceUnitType.KG,
        fulfillmentScope: ServiceFulfillmentScope.WORKSHOP,
        washerRate: '1500',
        packagerRate: '500',
        onSiteWasherRate: '0',
      },
      {
        name: 'Divan yuvish',
        pricePerUnit: '120000',
        unitType: ServiceUnitType.PIECE,
        fulfillmentScope: ServiceFulfillmentScope.ON_SITE,
        washerRate: '0',
        packagerRate: '0',
        onSiteWasherRate: '25000',
      },
    ];

    for (const s of services) {
      const exists = await this.serviceRepo.findOne({
        where: { companyId: demoCompany.id, name: s.name },
      });
      if (!exists) {
        await this.serviceRepo.save(
          this.serviceRepo.create({ ...s, companyId: demoCompany.id }),
        );
        continue;
      }

      let dirty = false;
      if (exists.fulfillmentScope !== s.fulfillmentScope) {
        exists.fulfillmentScope = s.fulfillmentScope;
        dirty = true;
      }
      // Bo'sh tariflarni demo default bilan to'ldiramiz — admin
      // belgilagan musbat tarifni bosib ketmaymiz.
      if (!(Number(exists.washerRate) > 0) && Number(s.washerRate) > 0) {
        exists.washerRate = s.washerRate;
        dirty = true;
      }
      if (!(Number(exists.packagerRate) > 0) && Number(s.packagerRate) > 0) {
        exists.packagerRate = s.packagerRate;
        dirty = true;
      }
      if (
        !(Number(exists.onSiteWasherRate) > 0) &&
        Number(s.onSiteWasherRate) > 0
      ) {
        exists.onSiteWasherRate = s.onSiteWasherRate;
        dirty = true;
      }
      if (dirty) await this.serviceRepo.save(exists);
    }

    const demoCustomers = [
      {
        fullName: 'Aziz Karimov',
        phoneNumber: '+998901111111',
        address: 'Toshkent sh., Chilonzor tumani, 12-kvartal',
        segment: CustomerSegment.PREMIUM,
        source: CustomerSource.INSTAGRAM,
      },
      {
        fullName: 'Nodira Yusupova',
        phoneNumber: '+998902222222',
        address: 'Toshkent sh., Yunusobod tumani, 5-mavze',
        segment: CustomerSegment.SIFAT,
        source: CustomerSource.TELEGRAM,
      },
      {
        fullName: 'Sardor Rahimov',
        phoneNumber: '+998903333333',
        address:
          "Toshkent sh., Mirzo Ulug'bek tumani, Buyuk Ipak Yo'li ko'chasi",
        segment: CustomerSegment.NARX,
        source: CustomerSource.REFERRAL,
      },
    ];

    for (const c of demoCustomers) {
      const exists = await this.customerRepo.findOne({
        where: { companyId: demoCompany.id, phoneNumber: c.phoneNumber },
      });
      if (!exists) {
        await this.customerRepo.save(
          this.customerRepo.create({ ...c, companyId: demoCompany.id }),
        );
      }
    }

    await this.seedPayrollDefaults(demoCompany.id);
    // «Maosh berish» demosi (`npm run db:seed-payday`) o'z hikoyasini
    // so'mma-so'm quradi. Bu yerdagi demo harakatlar (mukofot, xarajat
    // qoplash, qayta yuvish) har boot'da qayta qo'shilib, o'sha hikoyani
    // buzardi: to'lovlar va qoldiqlar mos kelmay qolardi.
    const paydayDemo = await this.orderRepo.exists({
      where: { companyId: demoCompany.id, notes: PAYDAY_DEMO_MARKER },
    });
    if (!paydayDemo) {
      await this.seedWasherWorkload(demoCompany.id, adminPhone);
      await this.seedDemoAdjustments(demoCompany.id, adminPhone);
    }

    console.log("✅ Seed ma'lumotlari yuklandi");
    console.log(`   Super Admin: ${superAdminPhone} / admin123`);
    console.log(`   Company Admin: ${adminPhone} / admin123`);
  }

  /**
   * Demo ish haqi defaultlari — faqat YO‘Q sozlama/reja uchun.
   * Mavjud rejalarni (admin Sozlash orqali qo‘ygan oylik va h.k.)
   * qayta yozmaydi: har bootda o‘chirib tashlash «saqlanmayapti»
   * taassurotini beradi.
   *
   * Operator/menejer/kassir ham rejasiz qolmasin — ish tariflari
   * (foiz/dona) va asosiy maosh demo qiymatlari bilan.
   */
  /**
   * Demo xodimlariga chizilgan avatar. Faqat rasmi YO'Q xodimga qo'yiladi —
   * qo'lda yuklangan rasm almashtirilmaydi. Rahbarga tegilmaydi.
   * Alohida ishlatish: `npm run db:seed-avatars`.
   */
  async seedDemoAvatars(companyId: string): Promise<number> {
    const staff = await this.userRepo.find({ where: { companyId } });
    let updated = 0;
    for (const user of staff) {
      if (user.role === UserRole.COMPANY_ADMIN) continue;
      if (user.avatarUrl && !user.avatarUrl.includes(`/${DEMO_AVATAR_DIR}/`)) continue;
      const avatarUrl = writeDemoAvatar(user.phone, user.fullName);
      if (user.avatarUrl !== avatarUrl) {
        await this.userRepo.update({ id: user.id }, { avatarUrl });
        updated += 1;
      }
    }
    return updated;
  }

  private async seedPayrollDefaults(companyId: string) {
    let settings = await this.payrollSettingsRepo.findOne({
      where: { companyId },
    });
    if (!settings) {
      settings = await this.payrollSettingsRepo.save(
        this.payrollSettingsRepo.create({
          companyId,
          payModel: DEMO_PAYROLL_SETTINGS.payModel,
          driverPickupPercent: DEMO_PAYROLL_SETTINGS.driverPickupPercent,
          driverDeliveryPercent: DEMO_PAYROLL_SETTINGS.driverDeliveryPercent,
          operatorCommissionPercent: '1.000',
          operatorPerOrder: '5000.00',
          operatorMinOrderAmount: '50000.00',
        }),
      );
    } else {
      // Bo‘sh operator tariflarini demo bilan to‘ldirish — admin
      // belgilagan musbat qiymatni bosib ketmaymiz.
      let dirty = false;
      if (!(Number(settings.operatorPerOrder) > 0)) {
        settings.operatorPerOrder = '5000.00';
        dirty = true;
      }
      if (!(Number(settings.operatorCommissionPercent) > 0)) {
        settings.operatorCommissionPercent = '1.000';
        dirty = true;
      }
      if (dirty) await this.payrollSettingsRepo.save(settings);
    }

    const workers = await this.userRepo.find({ where: { companyId } });
    for (const worker of workers) {
      const exists = await this.compensationPlanRepo.findOne({
        where: { companyId, workerId: worker.id },
      });
      // Demo rejalar ataylab to'ldirilgan — «sozlangan» bo'lmasa demo
      // xodimlar ishga qo'yilmasdi (`company-readiness.ts`). Xodim
      // yaratilganda yozilgan belgisiz qator ham shunday belgilanadi.
      if (exists) {
        if (!exists.configuredAt) {
          exists.configuredAt = new Date();
          await this.compensationPlanRepo.save(exists);
        }
        continue;
      }

      const draft = this.demoCompensationDraft(companyId, worker);
      await this.compensationPlanRepo.save(
        this.compensationPlanRepo.create({
          ...draft,
          configuredAt: new Date(),
        }),
      );
    }
  }

  /**
   * Yuvuvchining ISH TARIXI — demo buyurtma, ish yozuvlari, qayta yuvish
   * jarimasi va cho'ntak chiqimlari.
   *
   * Nega buyurtma ham yaratiladi: qayta yuvish jarimasi sozlamadan emas,
   * ISH YOZUVIDAN (`order_item_work_logs`, status RETURNED) kelib
   * chiqadi. Buyurtmasiz uni «qo'lda» yozib bo'lmaydi — jarima turi
   * `rewash` tizimniki, qo'lda kiritish ATAYLAB taqiqlangan
   * (`assertManualPenaltyForRole`). Shuning uchun demo haqiqiy oqimni
   * takrorlaydi: gilam yuvildi, biri qaytarildi.
   *
   * Bir marta: demo buyurtma IZOHI bo'yicha topiladi. «Korxonada
   * buyurtma bormi?» deb tekshirish noto'g'ri bo'lardi — haqiqiy ish
   * boshlangan bazaga demo ma'lumot hech qachon tushmay qolardi.
   */
  private async seedWasherWorkload(companyId: string, adminPhone: string) {
    const marker = 'Demo: yuvuvchining ish tarixi';
    const already = await this.orderRepo.findOne({
      where: { companyId, notes: marker },
    });
    if (already) return;

    const [admin, washer, operator, customer, service] = await Promise.all([
      this.userRepo.findOne({ where: { phone: adminPhone, companyId } }),
      // Umid Qodirov — yuvuvchi.
      this.userRepo.findOne({ where: { phone: '+998901234570', companyId } }),
      // Jasur Toshmatov — operator, gilamni qayta yuvishga qaytaradi.
      this.userRepo.findOne({ where: { phone: '+998901234568', companyId } }),
      this.customerRepo.findOne({
        where: { companyId, phoneNumber: '+998901111111' },
      }),
      this.serviceRepo.findOne({ where: { companyId, name: 'Gilam yuvish' } }),
    ]);
    if (!admin || !washer || !customer || !service) return;

    const daysAgo = (n: number) =>
      new Date(Date.now() - n * 24 * 60 * 60 * 1000);
    const unitPrice = Number(service.pricePerUnit) || 15000;
    const areaPerItem = 6;
    const itemTotal = unitPrice * areaPerItem;
    const itemCount = 3;
    const orderTotal = itemTotal * itemCount;

    const orderNumber =
      await this.orderNumberService.getNextOrderNumber(companyId);

    const order: Order = await this.orderRepo.save(
      this.orderRepo.create({
        companyId,
        orderNumber,
        customerId: customer.id,
        customerSource: customer.source ?? null,
        status: OrderLifecycleStatus.COMPLETED,
        operatorId: operator?.id ?? admin.id,
        pickedUpAt: daysAgo(7),
        promisedAt: daysAgo(4),
        completedAt: daysAgo(2),
        subtotalAmount: orderTotal.toFixed(2),
        totalAmount: orderTotal.toFixed(2),
        paidAmount: orderTotal.toFixed(2),
        notes: marker,
      }),
    );

    const items = await this.orderItemRepo.save(
      Array.from({ length: itemCount }, (_, i) =>
        this.orderItemRepo.create({
          companyId,
          orderId: order.id,
          serviceId: service.id,
          shortId: this.orderNumberService.buildShortId(orderNumber, i + 1),
          area: areaPerItem.toFixed(2),
          quantity: 1,
          unitPrice: unitPrice.toFixed(2),
          itemStatus: OrderLifecycleStatus.COMPLETED,
          workerId: washer.id,
          washedAt: daysAgo(6 - i),
          packagedAt: daysAgo(5 - i),
          kpiCounted: true,
        }),
      ),
    );

    // Ikkitasi hisobga kirdi, uchinchisi qayta yuvishga qaytdi.
    const logs = items.map((item, i) =>
      this.workLogRepo.create({
        companyId,
        orderId: order.id,
        orderItemId: item.id,
        workerId: washer.id,
        role: WorkLogRole.WASHER,
        share: '1.0000',
        unitRate: service.washerRate ?? '2500.00',
        completedAt: daysAgo(6 - i),
        ...(i === itemCount - 1
          ? {
              status: WorkLogStatus.RETURNED,
              returnedAt: daysAgo(2),
              returnedById: operator?.id ?? admin.id,
              returnedByRole: operator?.role ?? admin.role,
              rewashCategory: RewashCategory.STAIN,
              rewashReason: "Gilam chetida dog' qolgan — mijoz qaytardi",
            }
          : { status: WorkLogStatus.COUNTED }),
      }),
    );
    const savedLogs = await this.workLogRepo.save(logs);

    // Qaytarilgan yozuv jarimaga aylanishi uchun sozlama yoqilgan bo'lishi
    // kerak. Admin qo'ygan summani BOSIB KETMAYMIZ — faqat 0 bo'lsa.
    const settings = await this.payrollSettingsRepo.findOne({
      where: { companyId },
    });
    if (settings && !(Number(settings.rewashPenaltyFixed) > 0)) {
      settings.rewashPenaltyEnabled = true;
      settings.rewashPenaltyFixed = '30000.00';
      await this.payrollSettingsRepo.save(settings);
    }

    // Qaytarilgan gilam uchun jarima — haqiqiy oqimdagidek, qaytarish
    // paytida yoziladi (`RewashPenaltyService`). Seed uni QO'LDA yoza
    // olmaydi: `rewash` tizim turi, qo'lda kiritish taqiqlangan.
    const returnedLog = savedLogs.find(
      (l) => l.status === WorkLogStatus.RETURNED,
    );
    if (returnedLog) {
      // Servis defterga yozadi, defter esa tenant kontekstini talab
      // qiladi (odatda so'rov boshida qo'yiladi) — seed uni o'zi beradi.
      await TenantContext.run(
        { companyId, userId: admin.id, role: admin.role },
        () =>
          this.dataSource.transaction((manager) =>
            this.rewashPenalty.chargeForItemReturn(manager, {
              companyId,
              orderId: order.id,
              orderItemId: returnedLog.orderItemId,
              actorId: operator?.id ?? admin.id,
            }),
          ),
      );
    }

    // Cho'ntak chiqimlari — xodim o'z pulidan to'lagan, qoplash kutilmoqda.
    // Ataylab to'lovsiz qoldiriladi: «To'lov berish» bosilganda taqsimot
    // qanday ishlashini shu yerda ko'rish mumkin.
    const pocketExpenses = [
      {
        amount: '120000.00',
        category: ExpenseCategory.CHEMICALS,
        note: "Yuvish kimyosi — o'z pulidan oldi",
        daysAgo: 6,
      },
      {
        amount: '85000.00',
        category: ExpenseCategory.EQUIPMENT,
        note: "Cho'tka va shlang almashtirildi",
        daysAgo: 4,
      },
      {
        amount: '45000.00',
        category: ExpenseCategory.FOOD,
        note: 'Smenadagi jamoa uchun tushlik',
        daysAgo: 1,
      },
    ];
    const existingNotes = new Set(
      (
        await this.expenseRepo.find({
          where: { companyId, payerId: washer.id },
          select: ['note'],
        })
      ).map((e) => e.note),
    );
    await this.expenseRepo.save(
      pocketExpenses
        .filter((e) => !existingNotes.has(e.note))
        .map((e) =>
          this.expenseRepo.create({
            companyId,
            amount: e.amount,
            category: e.category,
            note: e.note,
            spentAt: daysAgo(e.daysAgo),
            status: ExpenseStatus.APPROVED,
            paidBy: ExpensePaidBy.EMPLOYEE,
            payerId: washer.id,
            createdById: admin.id,
            createdByRole: admin.role,
            reviewedById: admin.id,
            reviewedAt: daysAgo(e.daysAgo),
          }),
        ),
    );
  }

  /**
   * Demo mukofot/jarima — «Xodim hisobi» tablari bo'sh turmasin.
   *
   * Nega repozitoriy emas, SERVIS orqali: mukofot yozuvi yolg'iz emas —
   * SALARY chiqimi, naqd berilgan bo'lsa xodim to'lovi va defter (ledger)
   * yozuvlari bilan birga keladi. Qo'lda INSERT qilinsa demo bazada
   * qoldiq, chiqim hisoboti va defter bir-biriga zid bo'lib qolardi.
   *
   * Bir marta: korxonada bitta ham tuzatish bo'lsa, qayta yozilmaydi —
   * har bootda demo yozuv qo'shilib ketmasin.
   */
  private async seedDemoAdjustments(companyId: string, adminPhone: string) {
    const admin = await this.userRepo.findOne({
      where: { phone: adminPhone, companyId },
    });
    if (!admin) return;

    // Jarima turi ROLGA bog'liq (`assertManualPenaltyForRole`), shuning
    // uchun har yozuv aniq xodim telefoniga yozilgan — ism o'zgarsa ham
    // rol mos qoladi.
    const demo: Array<{
      phone: string;
      type: PayrollAdjustmentType;
      amount: number;
      note: string;
      daysAgo: number;
      paidInCash?: boolean;
      penaltyType?: StaffPenaltyType;
    }> = [
      {
        phone: '+998901234569', // Bekzod Ergashev — haydovchi
        type: PayrollAdjustmentType.BONUS,
        amount: 150000,
        note: 'Bayram kunida 12 ta yetkazish — reja ortidan bajarildi',
        daysAgo: 6,
        paidInCash: true,
      },
      {
        phone: '+998901234570', // Umid Qodirov — yuvuvchi
        type: PayrollAdjustmentType.BONUS,
        amount: 200000,
        note: "Oylik sifat nazoratida bitta ham qayta yuvish bo'lmadi",
        daysAgo: 4,
      },
      {
        phone: '+998901234571', // Doston Mahmudov — qadoqlovchi
        type: PayrollAdjustmentType.BONUS,
        amount: 80000,
        note: 'Javon tartibini tikladi — buyum qidirish vaqti qisqardi',
        daysAgo: 2,
      },
      {
        phone: '+998901234584', // Nodira Soliyeva — qadoqlovchi
        type: PayrollAdjustmentType.BONUS,
        amount: 60000,
        note: "Qo'shimcha smenada ishladi",
        daysAgo: 1,
        paidInCash: true,
      },
      {
        phone: '+998901234580', // Sardor Nematov — haydovchi
        type: PayrollAdjustmentType.PENALTY,
        amount: 50000,
        note: 'Mijozga yetkazish kelishilgan vaqtdan 2 soat kechikdi',
        daysAgo: 5,
        penaltyType: StaffPenaltyType.LATE_LOGISTICS,
      },
      {
        phone: '+998901234572', // Sevara Karimova — kassir
        type: PayrollAdjustmentType.PENALTY,
        amount: 35000,
        note: 'Kunlik kassa topshirishda kamomad chiqdi',
        daysAgo: 3,
        penaltyType: StaffPenaltyType.CASH_SHORTAGE,
      },
      {
        phone: '+998901234582', // Azizbek Usmonov — yuvuvchi
        type: PayrollAdjustmentType.PENALTY,
        amount: 40000,
        note: "Yuvilgan gilamda dog' qolgan — mijoz qayta yuvishni so'radi",
        daysAgo: 1,
        penaltyType: StaffPenaltyType.QUALITY,
      },
      {
        phone: '+998901234570', // Umid Qodirov — yuvuvchi
        type: PayrollAdjustmentType.PENALTY,
        amount: 25000,
        note: 'Smenaga yarim soat kech qoldi',
        daysAgo: 2,
        penaltyType: StaffPenaltyType.DISCIPLINE,
      },
    ];

    const actor: AuthUser = {
      userId: admin.id,
      sub: admin.id,
      companyId,
      role: admin.role,
      fullName: admin.fullName,
    };

    await TenantContext.run(
      { companyId, userId: admin.id, role: admin.role },
      async () => {
        for (const row of demo) {
          const worker = await this.userRepo.findOne({
            where: { phone: row.phone, companyId },
          });
          if (!worker) continue;

          // Har qator IZOHI bo'yicha bir marta. Korxonada tuzatish
          // bormi deb tekshirish noto'g'ri edi: rahbar bitta mukofot
          // yozsa demo ma'lumot boshqa hech qachon tushmasdi.
          const seeded = await this.adjustmentRepo.findOne({
            where: { companyId, workerId: worker.id, note: row.note },
          });
          if (seeded) continue;

          const recordedAt = new Date(
            Date.now() - row.daysAgo * 24 * 60 * 60 * 1000,
          );
          try {
            await this.payrollService.recordAdjustment(
              {
                workerId: worker.id,
                type: row.type,
                amount: row.amount,
                note: row.note,
                recordedAt: recordedAt.toISOString(),
                paidInCash: row.paidInCash ?? false,
                penaltyType: row.penaltyType,
              },
              actor,
            );
          } catch (e) {
            // Demo ma'lumot — davr yopilgan yoki rol mos kelmagan bo'lsa
            // seed butunlay to'xtamasin.
            console.warn(
              `⚠️  Demo mukofot/jarima yozilmadi (${row.phone}):`,
              e instanceof Error ? e.message : e,
            );
          }
        }

        // Yuvuvchiga cho'ntak chiqimlarining BIR QISMI qoplab berilgan —
        // uch xil holat (qoplangan / qisman / kutilmoqda) yonma-yon
        // ko'rinsin. Taqsimot FIFO, uni servisning o'zi bajaradi.
        const washer = await this.userRepo.findOne({
          where: { phone: '+998901234570', companyId },
        });
        const reimburseNote = 'Yuvish kimyosi uchun qoplab berildi';
        const alreadyReimbursed = washer
          ? await this.employeePaymentRepo.findOne({
              where: { companyId, workerId: washer.id, note: reimburseNote },
            })
          : null;
        if (washer && !alreadyReimbursed) {
          try {
            await this.payrollService.recordPayment(
              {
                workerId: washer.id,
                amount: 150000,
                type: PayrollPaymentType.REIMBURSEMENT,
                note: reimburseNote,
                paidAt: new Date(
                  Date.now() - 24 * 60 * 60 * 1000,
                ).toISOString(),
              },
              actor,
            );
          } catch (e) {
            console.warn(
              '⚠️  Demo xarajat qoplanishi yozilmadi:',
              e instanceof Error ? e.message : e,
            );
          }
        }
      },
    );
  }

  /** Yangi demo xodim uchun kompensatsiya reja shabloni. */
  /** Demo reja — ofisda «har kuni» kunlik stavka (oklad yo'q, `role-pay.ts`). */
  private demoCompensationDraft(companyId: string, worker: User) {
    switch (worker.role) {
      case UserRole.COMPANY_ADMIN:
        return {
          companyId,
          workerId: worker.id,
          wageType: WageType.DAILY_FIXED,
          baseMonthly: '0.00',
          dailyRate: '100000.00',
          inheritRates: true,
          workRatesEnabled: false,
        };
      case UserRole.MANAGER:
        return {
          companyId,
          workerId: worker.id,
          wageType: WageType.DAILY_FIXED,
          baseMonthly: '0.00',
          dailyRate: '85000.00',
          inheritRates: true,
          workRatesEnabled: true,
        };
      case UserRole.CASHIER:
        return {
          companyId,
          workerId: worker.id,
          wageType: WageType.DAILY_FIXED,
          baseMonthly: '0.00',
          dailyRate: '70000.00',
          inheritRates: true,
          workRatesEnabled: false,
        };
      case UserRole.OPERATOR:
        return {
          companyId,
          workerId: worker.id,
          // Operator — kunlik stavka, har kuni yoziladi (buyurtma tushishi
          // unga bog'liq emas).
          wageType: WageType.DAILY_FIXED,
          baseMonthly: '0.00',
          dailyRate: '120000.00',
          inheritRates: true,
          workRatesEnabled: true,
          operatorPerOrder: '5000.00',
          operatorCommissionPercent: '1.000',
          operatorMinOrderAmount: '50000.00',
        };
      default:
        // Haydovchi / yuvuvchi / qadoqlovchi / joyida — faqat ish tariflari
        // (kompaniya sozlamasi + xizmat stavkalari).
        return {
          companyId,
          workerId: worker.id,
          wageType: WageType.NONE,
          baseMonthly: '0.00',
          dailyRate: '0.00',
          inheritRates: true,
          workRatesEnabled: true,
        };
    }
  }
}
