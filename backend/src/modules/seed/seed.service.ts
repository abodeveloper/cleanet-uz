import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SubscriptionStatus,
  UserRole,
  ServiceUnitType,
  ServiceFulfillmentScope,
  CustomerSegment,
  CustomerSource,
} from '../../common/enums';
import { AuthService } from '../auth/auth.service';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { Customer } from '../../entities/customer.entity';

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
        ? await this.companyRepo.findOne({ where: { id: superAdmin.companyId } })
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
        ? await this.companyRepo.findOne({ where: { id: companyAdmin.companyId } })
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
        fullName: 'Madina Aliyeva',
        phone: '+998901234579',
        role: UserRole.CASHIER,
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
      {
        fullName: 'Oybek Rahimov',
        phone: '+998901234581',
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
      {
        fullName: 'Kamoljon Ismoilov',
        phone: '+998901234583',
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
        fullName: 'Farhod G‘aniyev',
        phone: '+998901234585',
        role: UserRole.PACKAGER,
      },
    ];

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
            passwordHash: await this.authService.hashPassword('admin123'),
            role: u.role,
          }),
        );
      }
    }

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

    console.log("✅ Seed ma'lumotlari yuklandi");
    console.log(`   Super Admin: ${superAdminPhone} / admin123`);
    console.log(`   Company Admin: ${adminPhone} / admin123`);
  }
}
