import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { UserRole } from '../enums';
import {
  canUserDoActionAs,
  resolveActionRoles,
  resolveAllActionRoles,
  resolveAllowedActions,
  type CompanyActionCode,
  type CompanyActionPermissions,
} from '../permissions/action-permissions';
import {
  isWorkshopRole,
  workshopActingRoles,
} from '../utils/workshop-labor.util';

/**
 * Korxonaning amal huquqlarini o'qiydi.
 *
 * Kesh yo'q — bu birlamchi kalit bo'yicha bitta o'qish, va keshning eskirib
 * qolishi ruxsat masalasida xatoning eng yomon turi bo'lardi (huquq olib
 * tashlangan xodim yana bir necha daqiqa ishlayverardi).
 */
@Injectable()
export class CompanyPermissionsService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(User)
    private readonly userRepo?: Repository<User>,
  ) {}

  /**
   * Tsex xodimi — bo'limlardagi ishlari bo'yicha (`workshopActingRoles`).
   * Rol va ishlar BAZADAN o'qiladi: chaqiruvchi `actAsWorkshop` bilan
   * almashtirilgan rolni berishi mumkin, ruxsat esa odamning o'ziniki.
   */
  async actingRolesFor(
    companyId: string,
    userId: string | undefined,
    role: UserRole | undefined,
  ): Promise<UserRole[]> {
    if (!role) return [];
    if (!isWorkshopRole(role) || !userId || !this.userRepo) return [role];
    const user = await this.userRepo.findOne({
      where: { id: userId, companyId },
      select: ['id', 'role', 'workshopJobs'],
    });
    return user ? workshopActingRoles(user) : [role];
  }

  private async stored(
    companyId: string,
  ): Promise<CompanyActionPermissions | null> {
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'actionPermissions'],
    });
    return company?.actionPermissions ?? null;
  }

  /** Amalni bajara oladigan rollar (rahbar har doim ichida). */
  async rolesFor(
    companyId: string,
    action: CompanyActionCode,
  ): Promise<UserRole[]> {
    return resolveActionRoles(action, await this.stored(companyId));
  }

  async can(
    companyId: string,
    userId: string | undefined,
    role: UserRole | undefined,
    action: CompanyActionCode,
  ): Promise<boolean> {
    return canUserDoActionAs(
      userId,
      await this.actingRolesFor(companyId, userId, role),
      action,
      await this.stored(companyId),
    );
  }

  /** Barcha amallar — mijozga (menyu va sahifa ruxsatlari uchun) beriladi. */
  async resolveAll(
    companyId: string,
  ): Promise<Record<CompanyActionCode, UserRole[]>> {
    return resolveAllActionRoles(await this.stored(companyId));
  }

  /** Joriy foydalanuvchi bajara oladigan amallar (userIds filtri bilan). */
  async allowedActionsFor(
    companyId: string,
    userId: string | undefined,
    role: UserRole | undefined,
  ): Promise<CompanyActionCode[]> {
    return resolveAllowedActions(
      userId,
      role,
      await this.stored(companyId),
      await this.actingRolesFor(companyId, userId, role),
    );
  }
}
