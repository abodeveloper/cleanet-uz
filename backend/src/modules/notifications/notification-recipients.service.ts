import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import { User } from '../../entities/user.entity';

// Rol bo'yicha qabul qiluvchilarni aniqlaydi. Router ham, scheduler ham shu servisdan foydalanadi (DRY).
@Injectable()
export class NotificationRecipientsService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async byRole(companyId: string, role: UserRole): Promise<string[]> {
    const users = await this.userRepo.find({
      where: { companyId, role, isActive: true },
      select: ['id'],
    });
    return users.map((u) => u.id);
  }

  async byRoles(companyId: string, roles: UserRole[]): Promise<string[]> {
    const users = await this.userRepo.find({
      where: { companyId, role: In(roles), isActive: true },
      select: ['id'],
    });
    return users.map((u) => u.id);
  }

  operatorsAndAdmins(companyId: string): Promise<string[]> {
    return this.byRoles(companyId, [UserRole.OPERATOR, UserRole.COMPANY_ADMIN]);
  }

  // Moliyaviy hodisalar (to'lov, Kassa, qarz, kechirim) — hisobchi va admin.
  financeStaffAndAdmins(companyId: string): Promise<string[]> {
    return this.byRoles(companyId, [UserRole.CASHIER, UserRole.COMPANY_ADMIN]);
  }

  // Buyurtma yopilishi — operatsion (operator) + moliyaviy (hisobchi) + admin.
  operatorsFinanceAndAdmins(companyId: string): Promise<string[]> {
    return this.byRoles(companyId, [
      UserRole.OPERATOR,
      UserRole.CASHIER,
      UserRole.COMPANY_ADMIN,
    ]);
  }

  admins(companyId: string): Promise<string[]> {
    return this.byRole(companyId, UserRole.COMPANY_ADMIN);
  }

  // Sexga qabul qilish — admin va qadoqlovchi (sexda doim bo'ladi).
  intakeReceivers(companyId: string): Promise<string[]> {
    return this.byRoles(companyId, [UserRole.COMPANY_ADMIN, UserRole.PACKAGER]);
  }

  // Foydalanuvchi ismini id bo'yicha oladi (bildirishnoma matnida ishlatiladi).
  async nameById(companyId: string, userId: string): Promise<string | null> {
    const user = await this.userRepo.findOne({
      where: { id: userId, companyId },
      select: ['id', 'fullName'],
    });
    return user?.fullName ?? null;
  }
}
