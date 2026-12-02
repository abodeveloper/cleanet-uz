import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  NotificationChannel,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerFamilyLink } from '../../entities/customer-family-link.entity';
import { NotificationsService } from '../notifications/notifications.service';
import type { RoutedOutbound } from '../notifications/notification.types';
import { COPY, esc } from '../telegram-bot/telegram-copy';
import { normalizeUzPhone } from '../telegram-bot/telegram.types';
import {
  FAMILY_SWITCH,
  FAMILY_MAX_MEMBERS,
  familyAddBlock,
  phoneLocal,
  type FamilyAddError,
} from './family-rules';

const ADD_ERROR_TEXT: Record<FamilyAddError, string> = {
  phone: 'Raqam noto‘g‘ri — 9 xonali raqamni kiriting',
  own_phone: 'Bu mijozning o‘z raqami',
  duplicate: 'Bu raqam allaqachon qo‘shilgan',
  limit: `Bitta kartaga ko‘pi bilan ${FAMILY_MAX_MEMBERS} kishi qo‘shiladi`,
  not_found: 'Mijoz topilmadi',
};

/** Kabinetda ko'rinadigan karta: o'ziniki yoki kuzatayotgani. */
export type FamilyCard = {
  customerId: string;
  name: string;
  self: boolean;
  muted: boolean;
};

/** Bayroq o'chiq — qo'shish so'rovi (eski ilova yoki to'g'ridan API). */
export function familyOff() {
  return new ForbiddenException({ message: 'Bu imkoniyat o‘chirilgan', code: 'FAMILY_OFF' });
}

/**
 * «Oila a'zosi» — bitta Telegram bir nechta mijoz kartasini kuzatadi.
 * Xodim qo'shadi va olib tashlaydi; karta egasi Kabinetda olib tashlaydi;
 * kuzatuvchi o'zi to'xtatadi va xabarlarni o'chiradi. Har o'zgarish mijoz
 * kartasining nazorat jurnaliga yoziladi.
 */
@Injectable()
export class CustomerFamilyService {
  constructor(
    @InjectRepository(CustomerFamilyLink)
    private readonly repo: Repository<CustomerFamilyLink>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly audit: DomainAuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // ─── Xodim ───────────────────────────────────────────────────────────

  /** Mijoz kartasidagi ro'yxat — kim, qachon qo'shildi, botga kirganmi. */
  async listForStaff(companyId: string, customerId: string) {
    await this.ownerOrFail(companyId, customerId);
    const links = await this.repo.find({
      where: { companyId, customerId, removedAt: IsNull() },
      relations: ['addedBy'],
      order: { createdAt: 'ASC' },
    });
    const members = await this.membersByPhone(
      companyId,
      links.map((l) => l.memberPhone),
    );
    return links.map((l) => {
      const m = members.get(phoneLocal(l.memberPhone) ?? '');
      return {
        id: l.id,
        phone: l.memberPhone,
        note: l.note,
        muted: l.muted,
        addedAt: l.createdAt,
        addedByName: l.addedBy?.fullName ?? null,
        member: m
          ? {
              id: m.id,
              name: m.nameUnknown ? null : m.fullName,
              joined: !!m.telegramChatId,
            }
          : null,
      };
    });
  }

  async addByStaff(
    companyId: string,
    customerId: string,
    input: { phone: string; note?: string | null },
    actor: AuthUser,
  ) {
    if (!FAMILY_SWITCH.enabled) throw familyOff();
    const owner = await this.ownerOrFail(companyId, customerId);
    const phone = normalizeUzPhone(input.phone ?? '');
    const active = await this.repo.find({
      where: { companyId, customerId, removedAt: IsNull() },
      select: ['id', 'memberPhone'],
    });
    const block = familyAddBlock({
      memberPhone: phone,
      ownerPhone: owner.phoneNumber,
      active: active.map((a) => a.memberPhone),
    });
    if (block) throw new BadRequestException(ADD_ERROR_TEXT[block]);
    const note = input.note?.replace(/\s+/g, ' ').trim().slice(0, 60) || null;
    const link = await this.repo.save(
      this.repo.create({
        companyId,
        customerId,
        memberPhone: phone!,
        note,
        addedByKind: 'staff',
        addedById: actor.userId,
      }),
    );
    await this.record(companyId, customerId, actor, 'family_add', {
      phone: link.memberPhone,
      note,
    });
    await this.notifyAdded(companyId, owner, link);
    return { id: link.id };
  }

  /**
   * Mijozning o'zi kod bilan qo'shdi (brauzer yoki Telegram Kabinet):
   * kuzatuvchi — kod so'ragan odam, kodni karta EGASI aytgan (rozilik
   * `CustomerAppLoginService.verifyFamily` da). Qoidalar xodim qo'shishi
   * bilan bir xil (`familyAddBlock`). `added_by_id` — xodimlar jadvaliga
   * bog'langan, shuning uchun bo'sh; kim so'ragani jurnalda.
   */
  async addByCustomer(
    companyId: string,
    ownerId: string,
    requester: Pick<Customer, 'id' | 'phoneNumber'>,
  ) {
    if (!FAMILY_SWITCH.enabled) throw familyOff();
    const owner = await this.ownerOrFail(companyId, ownerId);
    const phone = normalizeUzPhone(requester.phoneNumber ?? '');
    const active = await this.repo.find({
      where: { companyId, customerId: ownerId, removedAt: IsNull() },
      select: ['id', 'memberPhone'],
    });
    const block = familyAddBlock({
      memberPhone: phone,
      ownerPhone: owner.phoneNumber,
      active: active.map((a) => a.memberPhone),
    });
    if (block) throw new BadRequestException(ADD_ERROR_TEXT[block]);
    const link = await this.repo.save(
      this.repo.create({
        companyId,
        customerId: ownerId,
        memberPhone: phone!,
        note: null,
        addedByKind: 'customer',
        addedById: null,
      }),
    );
    await this.record(companyId, ownerId, null, 'family_add_code', {
      phone: link.memberPhone,
      requesterId: requester.id,
    });
    await this.notifyAdded(companyId, owner, link);
    return { id: link.id };
  }

  async removeByStaff(
    companyId: string,
    customerId: string,
    linkId: string,
    actor: AuthUser,
  ) {
    const link = await this.repo.findOne({
      where: { id: linkId, companyId, customerId, removedAt: IsNull() },
    });
    if (!link) throw new NotFoundException('Topilmadi');
    await this.close(link, 'staff');
    await this.record(companyId, customerId, actor, 'family_remove', {
      phone: link.memberPhone,
    });
    return { ok: true };
  }

  // ─── Kabinet ─────────────────────────────────────────────────────────

  /** O'zi va kuzatayotgan kartalari — Kabinet tepasidagi tanlov. */
  async cardsFor(companyId: string, selfId: string): Promise<FamilyCard[]> {
    const self = await this.customerRepo.findOne({
      where: { id: selfId, companyId },
      select: ['id', 'fullName', 'phoneNumber', 'nameUnknown'],
    });
    if (!self) return [];
    const own: FamilyCard = {
      customerId: self.id,
      name: self.fullName,
      self: true,
      muted: false,
    };
    if (!FAMILY_SWITCH.enabled) return [own];
    const links = await this.followedLinks(companyId, self);
    if (links.length === 0) return [own];
    const owners = await this.customerRepo.find({
      where: { companyId, id: In(links.map((l) => l.customerId)) },
      select: ['id', 'fullName'],
    });
    const byId = new Map(owners.map((o) => [o.id, o]));
    const others = links
      .filter((l) => byId.has(l.customerId))
      .map<FamilyCard>((l) => ({
        customerId: l.customerId,
        name: byId.get(l.customerId)!.fullName,
        self: false,
        muted: l.muted,
      }));
    return [own, ...others];
  }

  /** Kuzatuvchi shu kartani ko'ra oladimi (faol bog'lanish bor). */
  async canFollow(
    companyId: string,
    selfId: string,
    customerId: string,
  ): Promise<boolean> {
    if (selfId === customerId) return true;
    if (!FAMILY_SWITCH.enabled) return false;
    return !!(await this.linkFor(companyId, selfId, customerId));
  }

  async setMuted(
    companyId: string,
    selfId: string,
    customerId: string,
    muted: boolean,
  ) {
    const link = await this.linkFor(companyId, selfId, customerId);
    if (!link) throw new NotFoundException('Topilmadi');
    await this.repo.update({ id: link.id }, { muted });
    return { ok: true };
  }

  /** Kuzatuvchi o'zi to'xtatadi. */
  async leave(companyId: string, selfId: string, customerId: string) {
    const link = await this.linkFor(companyId, selfId, customerId);
    if (!link) throw new NotFoundException('Topilmadi');
    await this.close(link, 'member');
    await this.record(companyId, customerId, null, 'family_leave', {
      phone: link.memberPhone,
    });
    return { ok: true };
  }

  /** Karta egasi uchun — kim kuzatadi (Kabinet «Profil»). */
  async followersOf(companyId: string, ownerId: string) {
    if (!FAMILY_SWITCH.enabled) return [];
    const links = await this.repo.find({
      where: { companyId, customerId: ownerId, removedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
    const members = await this.membersByPhone(
      companyId,
      links.map((l) => l.memberPhone),
    );
    return links.map((l) => {
      const m = members.get(phoneLocal(l.memberPhone) ?? '');
      return {
        id: l.id,
        phone: l.memberPhone,
        name: m && !m.nameUnknown ? m.fullName : null,
        note: l.note,
      };
    });
  }

  async removeByOwner(companyId: string, ownerId: string, linkId: string) {
    const link = await this.repo.findOne({
      where: {
        id: linkId,
        companyId,
        customerId: ownerId,
        removedAt: IsNull(),
      },
    });
    if (!link) throw new NotFoundException('Topilmadi');
    await this.close(link, 'owner');
    await this.record(companyId, ownerId, null, 'family_remove_owner', {
      phone: link.memberPhone,
    });
    return { ok: true };
  }

  // ─── Ichki ───────────────────────────────────────────────────────────

  private async ownerOrFail(companyId: string, customerId: string) {
    const owner = await this.customerRepo.findOne({
      where: { id: customerId, companyId },
    });
    if (!owner) throw new NotFoundException(ADD_ERROR_TEXT.not_found);
    return owner;
  }

  /** Kuzatuvchining faol bog'lanishlari — uning ASOSIY raqami bo'yicha. */
  private async followedLinks(
    companyId: string,
    self: Pick<Customer, 'id' | 'phoneNumber'>,
  ) {
    const phone = normalizeUzPhone(self.phoneNumber ?? '');
    if (!phone) return [];
    const links = await this.repo.find({
      where: { companyId, memberPhone: phone, removedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
    return links.filter((l) => l.customerId !== self.id);
  }

  private async linkFor(companyId: string, selfId: string, customerId: string) {
    const self = await this.customerRepo.findOne({
      where: { id: selfId, companyId },
      select: ['id', 'phoneNumber'],
    });
    if (!self) return null;
    const links = await this.followedLinks(companyId, self);
    return links.find((l) => l.customerId === customerId) ?? null;
  }

  private async membersByPhone(companyId: string, phones: string[]) {
    const locals = [
      ...new Set(phones.map(phoneLocal).filter((p): p is string => !!p)),
    ];
    const map = new Map<string, Customer>();
    if (locals.length === 0) return map;
    const rows = await this.customerRepo
      .createQueryBuilder('c')
      .where('c.companyId = :companyId', { companyId })
      .andWhere(
        `RIGHT(regexp_replace(COALESCE("c"."phone_number", ''), '\\D', '', 'g'), 9) IN (:...locals)`,
        { locals },
      )
      .getMany();
    for (const c of rows) {
      const key = phoneLocal(c.phoneNumber);
      if (key && !map.has(key)) map.set(key, c);
    }
    return map;
  }

  private async close(
    link: CustomerFamilyLink,
    by: 'staff' | 'owner' | 'member',
  ) {
    await this.repo.update(
      { id: link.id },
      { removedAt: new Date(), removedByKind: by },
    );
  }

  private record(
    companyId: string,
    customerId: string,
    actor: AuthUser | null,
    note: string,
    data: Record<string, unknown>,
  ) {
    return this.audit.record({
      companyId,
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: customerId,
      action: DomainAuditAction.UPDATE,
      actor,
      note,
      snapshot: { family: data },
    });
  }

  /**
   * Qo'shilganda ikki xabar (botda): karta egasiga — kim kuzatadigan bo'ldi
   * va qanday olib tashlanadi; kuzatuvchiga (botga ulangan bo'lsa) — kimning
   * kartasi Kabinetda paydo bo'ldi.
   */
  private async notifyAdded(
    companyId: string,
    owner: Customer,
    link: CustomerFamilyLink,
  ) {
    try {
      const company = await this.companyRepo.findOne({
        where: { id: companyId },
        select: ['id', 'name'],
      });
      const members = await this.membersByPhone(companyId, [link.memberPhone]);
      const member = members.get(phoneLocal(link.memberPhone) ?? '');
      const memberName = member && !member.nameUnknown ? member.fullName : null;
      const who = memberName
        ? `${memberName} (${link.memberPhone})`
        : link.memberPhone;
      const outbound: RoutedOutbound[] = [];
      const card = (heading: string, body: string) =>
        [
          COPY.notify(company?.name ?? null, heading, null, '👪'),
          esc(body),
        ].join('\n\n');
      if (owner.telegramChatId) {
        outbound.push({
          channel: NotificationChannel.TELEGRAM,
          topic: 'customer_status',
          to: owner.telegramChatId,
          text: card(
            'Buyurtmalaringizni yaqiningiz kuzatadi',
            `${who} endi buyurtmalaringizni Kabinetdan ko‘radi. Kerak bo‘lmasa — Kabinet → Profil → «Kuzatadigan yaqinlaringiz» dan olib tashlang.`,
          ),
          meta: {
            audience: 'customer',
            // Egasining o'ziga — kuzatuvchilarga nusxa ketmaydi.
            familyNotice: true,
            textRu: card(
              'Ваши заказы будет видеть ваш близкий',
              `${who} теперь видит ваши заказы в Кабинете. Если не нужно — уберите в Кабинет → Профиль → «Кто видит ваши заказы».`,
            ),
          },
        });
      }
      if (member?.telegramChatId && member.id !== owner.id) {
        outbound.push({
          channel: NotificationChannel.TELEGRAM,
          topic: 'customer_status',
          to: member.telegramChatId,
          text: card(
            `${owner.fullName} buyurtmalari Kabinetingizga qo‘shildi`,
            'Kabinetni oching — «Profil → Kimning buyurtmalari» da o‘zingiznikiga va yaqiningiznikiga o‘tasiz.',
          ),
          meta: {
            audience: 'customer',
            familyNotice: true,
            textRu: card(
              `Заказы ${owner.fullName} добавлены в ваш Кабинет`,
              'Откройте Кабинет — в «Профиль → Чьи заказы» переключайтесь между своими заказами и заказами близкого.',
            ),
          },
        });
      }
      if (outbound.length > 0) {
        await this.notifications.deliver(companyId, [], outbound, null);
      }
    } catch {
      // Xabar yuborilmasa qo'shish bekor bo'lmaydi.
    }
  }
}
