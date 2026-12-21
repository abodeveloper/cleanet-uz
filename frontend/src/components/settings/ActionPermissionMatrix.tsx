import { useQuery } from '@tanstack/react-query';
import {
  Archive,
  Car,
  ChevronDown,
  ClipboardList,
  Package,
  QrCode,
  ReceiptText,
  ShieldCheck,
  TicketPercent,
  Gift,
  Trash2,
  TriangleAlert,
  Truck,
  UsersRound,
  Wallet,
  WashingMachine,
  type LucideIcon,
} from 'lucide-react';
import { useFormContext, useWatch, type Control } from 'react-hook-form';
import { api } from '@/api';
import { SectionHeader, UserAvatar } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { positionToneClass, roleToneClass } from '@/lib/role-tone';
import { useWashLines } from '@/modules/services/wash-lines';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { CompanySettingsFormData } from '@/modules/auth';
import {
  applyWorkshopGrantMode,
  workshopGrantMode,
  workshopGrantUserIds,
  type ActionPermissionFormValue,
  type ActionRoleFormGrant,
  type AssignableActionRole,
  type WorkshopGrantMode,
} from '@/modules/companies/action-permissions';

/**
 * «Kim nima qiladi» — korxona sozlaydigan amal huquqlari LAVOZIM kartalarida:
 * har lavozimda u bajara oladigan amallar o'chirgich bilan, yoqilganda —
 * «barcha xodimlar» yoki tanlanganlar. Rahbar odatda lavozimdan kelib
 * o'ylaydi («operatorim nima qila oladi?»). Ilgari har amal alohida karta
 * edi (7 ta, orasida boshqa sozlamalar); oddiy jadval varianti esa «juda
 * sodda» deb rad etilgan.
 *
 * Menejer bu yerda YO'Q — uning huquqlari guruhlangan o'chirgichlarda
 * («Menejer huquqlari»), aks holda bitta huquq ikki joyda boshqarilardi.
 * Saqlash formati o'zgarmagan: har amal — formaning o'sha maydoni.
 */

type PermissionField =
  | 'intakePermissions'
  | 'warehouseDispatchPermissions'
  | 'itemLabelReissuePermissions'
  | 'urgentPermissions'
  | 'itemRemovePermissions'
  | 'expenseApprovePermissions'
  | 'vehicleManagePermissions'
  | 'promotionsManagePermissions'
  | 'customerGiftPermissions';

const ACTIONS: Array<{ key: string; field: PermissionField; icon: LucideIcon }> = [
  { key: 'intake', field: 'intakePermissions', icon: ShieldCheck },
  { key: 'warehouse', field: 'warehouseDispatchPermissions', icon: Archive },
  { key: 'reissue', field: 'itemLabelReissuePermissions', icon: QrCode },
  { key: 'urgent', field: 'urgentPermissions', icon: TriangleAlert },
  { key: 'itemRemove', field: 'itemRemovePermissions', icon: Trash2 },
  { key: 'expense', field: 'expenseApprovePermissions', icon: ReceiptText },
  { key: 'vehicles', field: 'vehicleManagePermissions', icon: Car },
  { key: 'promotions', field: 'promotionsManagePermissions', icon: TicketPercent },
  { key: 'customerGift', field: 'customerGiftPermissions', icon: Gift },
];
const FIELDS = ACTIONS.map((a) => a.field);

const ROLES: Array<{ key: AssignableActionRole; icon: LucideIcon }> = [
  { key: 'operator', icon: ClipboardList },
  { key: 'cashier', icon: Wallet },
  { key: 'washer', icon: WashingMachine },
  { key: 'packager', icon: Package },
  { key: 'driver', icon: Truck },
];

/**
 * Yuvuvchi va qadoqlovchi — bitta «Tsex xodimi» kartasi (egasi 2026-12-21):
 * ruxsat ISHGA qarab beriladi («Yuvadiganlar» / «Qadoqlaydiganlar»), saqlash
 * esa avvalgidek `washer` / `packager` grant'lari (`applyWorkshopGrantMode`).
 */
const WORKSHOP_ROLES: AssignableActionRole[] = ['washer', 'packager'];
const WORKSHOP_MODES: Exclude<WorkshopGrantMode, 'off'>[] = ['wash', 'pack', 'all', 'selected'];

const K = 'settings.company.actionMatrix';

interface StaffOption {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
}

/** Lavozimlarning faol xodimlari — kartadagi rasmlar va «faqat tanlanganlar». */
function useStaffByRole() {
  return useQuery({
    queryKey: ['users', 'action-staff-options', ROLES.map((r) => r.key).join(',')],
    queryFn: async () => {
      const entries = await Promise.all(
        ROLES.map(async ({ key }) => {
          const data = await api
            .get<{ data: StaffOption[] }>('/users', {
              params: { role: key, isActive: 'true', limit: 100 },
            })
            .then((r) => r.data.data ?? []);
          return [key, data] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<AssignableActionRole, StaffOption[]>;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function ActionPermissionMatrix({
  control,
  itemLabelsEnabled,
}: {
  control: Control<CompanySettingsFormData>;
  itemLabelsEnabled: boolean;
}) {
  const { t } = useTranslation();
  const { setValue } = useFormContext<CompanySettingsFormData>();
  const values = useWatch({ control, name: FIELDS }) as ActionPermissionFormValue[];
  const { data: staff } = useStaffByRole();

  const update = (
    field: PermissionField,
    role: AssignableActionRole,
    patch: Partial<ActionRoleFormGrant>,
  ) => {
    const current = values[FIELDS.indexOf(field)];
    setValue(
      field,
      { grants: current.grants.map((g) => (g.role === role ? { ...g, ...patch } : g)) },
      { shouldDirty: true },
    );
  };

  return (
    <Card>
      <SectionHeader icon={UsersRound} title={t(`${K}.title`)} description={t(`${K}.description`)} />
      <CardContent>
        <div className="grid gap-4 md:grid-cols-2">
          {ROLES.map((role) => {
            if (role.key === 'packager') return null;
            if (role.key === 'washer') {
              const rows = ACTIONS.flatMap((action) => {
                const value = values[FIELDS.indexOf(action.field)];
                return value?.grants.some((g) => WORKSHOP_ROLES.includes(g.role))
                  ? [{ action, grants: value.grants }]
                  : [];
              });
              if (rows.length === 0) return null;
              return (
                <WorkshopCard
                  key="workshop"
                  rows={rows}
                  staff={[...(staff?.washer ?? []), ...(staff?.packager ?? [])]}
                  onChange={(field, grants) => setValue(field, { grants }, { shouldDirty: true })}
                />
              );
            }
            const rows = ACTIONS.flatMap((action) => {
              const grant = values[FIELDS.indexOf(action.field)]?.grants.find(
                (g) => g.role === role.key,
              );
              return grant ? [{ action, grant }] : [];
            });
            if (rows.length === 0) return null;
            return (
              <RoleCard
                key={role.key}
                role={role}
                rows={rows}
                staff={staff?.[role.key]}
                itemLabelsEnabled={itemLabelsEnabled}
                onChange={(field, patch) => update(field, role.key, patch)}
              />
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function RoleCard({
  role,
  rows,
  staff,
  itemLabelsEnabled,
  onChange,
}: {
  role: (typeof ROLES)[number];
  rows: Array<{ action: (typeof ACTIONS)[number]; grant: ActionRoleFormGrant }>;
  staff: StaffOption[] | undefined;
  itemLabelsEnabled: boolean;
  onChange: (field: PermissionField, patch: Partial<ActionRoleFormGrant>) => void;
}) {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const tone = roleToneClass(role.key);
  const enabledCount = rows.filter((r) => r.grant.enabled).length;

  return (
    <div className="flex flex-col rounded-xl border border-border/70 bg-card">
      <div className="flex items-center gap-3 border-b border-border/60 px-4 py-3">
        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tone)}>
          <role.icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{roles[role.key]}</p>
          <p className="text-xs text-muted-foreground">
            {t(`${K}.enabledCount`, { on: enabledCount, total: rows.length })}
          </p>
        </div>
        <StaffStack staff={staff} tone={tone} />
      </div>
      <div className="divide-y divide-border/50">
        {rows.map(({ action, grant }) => (
          <div key={action.key} className="flex items-center gap-3 px-4 py-2.5">
            <action.icon className="size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t(`${K}.rows.${action.key}.title`)}</p>
              {action.key === 'reissue' && !itemLabelsEnabled ? (
                <p className="text-xs text-muted-foreground">{t(`${K}.labelsOff`)}</p>
              ) : null}
              {grant.enabled ? (
                <ScopePicker
                  grant={grant}
                  staff={staff ?? []}
                  roleLabel={roles[role.key]}
                  onChange={(patch) => onChange(action.field, patch)}
                />
              ) : null}
            </div>
            <Switch
              aria-label={t(`${K}.rows.${action.key}.title`)}
              checked={grant.enabled}
              onCheckedChange={(on) =>
                onChange(action.field, {
                  enabled: on,
                  scope: on ? grant.scope : 'all',
                  userIds: on ? grant.userIds : [],
                })
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function WorkshopCard({
  rows,
  staff,
  onChange,
}: {
  rows: Array<{ action: (typeof ACTIONS)[number]; grants: ActionRoleFormGrant[] }>;
  staff: StaffOption[];
  onChange: (field: PermissionField, grants: ActionRoleFormGrant[]) => void;
}) {
  const { t } = useTranslation();
  const { positions } = useLabels();
  const { data: lines } = useWashLines();
  const tone = positionToneClass('washer');
  const enabledCount = rows.filter((r) => workshopGrantMode(r.grants) !== 'off').length;
  // Kim hozir shu ishni qiladi — bo'limlardagi ishlaridan (server ham shunday
  // o'qiydi: `workshopActingRoles`); ikkalasi bo'sh — asosiy ishi.
  const doers = (side: 'wash' | 'pack') =>
    (lines?.workers ?? []).filter((w) =>
      w.wash.length || w.pack.length
        ? w[side].length > 0
        : w.role === (side === 'wash' ? 'washer' : 'packager'),
    );
  const W = `${K}.workshop`;

  return (
    <div className="flex flex-col rounded-xl border border-border/70 bg-card">
      <div className="flex items-center gap-3 border-b border-border/60 px-4 py-3">
        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tone)}>
          <WashingMachine className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{positions.workshop}</p>
          <p className="text-xs text-muted-foreground">
            {t(`${K}.enabledCount`, { on: enabledCount, total: rows.length })}
          </p>
        </div>
        <StaffStack staff={staff} tone={tone} />
      </div>
      <div className="divide-y divide-border/50">
        {rows.map(({ action, grants }) => {
          const mode = workshopGrantMode(grants);
          const userIds = workshopGrantUserIds(grants);
          const who =
            mode === 'wash' || mode === 'pack'
              ? doers(mode)
              : mode === 'all'
                ? (lines?.workers ?? [])
                : null;
          return (
            <div key={action.key} className="flex items-start gap-3 px-4 py-2.5">
              <action.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm font-medium">{t(`${K}.rows.${action.key}.title`)}</p>
                {mode !== 'off' ? (
                  <>
                    <p className="text-xs text-muted-foreground">{t(`${W}.who`)}</p>
                    <Select
                      value={mode}
                      onValueChange={(v) =>
                        v !== 'mixed' &&
                        onChange(
                          action.field,
                          applyWorkshopGrantMode(
                            grants,
                            v as WorkshopGrantMode,
                            v === 'selected' ? (userIds.length ? userIds : staff.map((u) => u.id)) : [],
                          ),
                        )
                      }
                    >
                      <SelectTrigger aria-label={t(`${W}.who`)} className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(mode === 'mixed' ? [...WORKSHOP_MODES, 'mixed' as const] : WORKSHOP_MODES).map((m) => (
                          <SelectItem key={m} value={m}>
                            {t(`${W}.mode.${m}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {mode === 'mixed' ? (
                      <p className="text-xs text-muted-foreground">{t(`${W}.mixedHint`)}</p>
                    ) : mode === 'selected' ? (
                      <ScopePicker
                        grant={{ role: 'washer', enabled: true, scope: 'selected', userIds }}
                        staff={staff}
                        roleLabel={positions.workshop}
                        onChange={(patch) =>
                          onChange(
                            action.field,
                            patch.scope === 'all'
                              ? applyWorkshopGrantMode(grants, 'all')
                              : applyWorkshopGrantMode(grants, 'selected', patch.userIds ?? userIds),
                          )
                        }
                      />
                    ) : who ? (
                      <p className="text-xs text-muted-foreground">
                        {who.length
                          ? t(`${W}.now`, { count: who.length, names: who.map((w) => w.fullName).join(', ') })
                          : t(`${W}.nowNone`)}
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>
              <Switch
                aria-label={t(`${K}.rows.${action.key}.title`)}
                checked={mode !== 'off'}
                onCheckedChange={(on) => onChange(action.field, applyWorkshopGrantMode(grants, on ? 'all' : 'off'))}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Lavozim xodimlari — rasmlari (ko'pi bilan 3 ta) va qolganlari soni. */
function StaffStack({ staff, tone }: { staff: StaffOption[] | undefined; tone: string }) {
  const { t } = useTranslation();
  if (!staff) return null;
  if (staff.length === 0) {
    return <span className="text-xs text-muted-foreground">{t(`${K}.noStaff`)}</span>;
  }
  return (
    <div className="flex -space-x-1.5">
      {staff.slice(0, 3).map((u) => (
        <UserAvatar
          key={u.id}
          avatarUrl={u.avatarUrl}
          fullName={u.fullName}
          className="size-7 ring-2 ring-card"
          fallbackClassName={cn('text-[11px] font-semibold', tone)}
        />
      ))}
      {staff.length > 3 ? (
        <span className="flex size-7 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground ring-2 ring-card">
          +{staff.length - 3}
        </span>
      ) : null}
    </div>
  );
}

/** «Barcha N xodim ⌄» — bosilsa faqat ayrim xodimlarni tanlash. */
function ScopePicker({
  grant,
  staff,
  roleLabel,
  onChange,
}: {
  grant: ActionRoleFormGrant;
  staff: StaffOption[];
  roleLabel: string;
  onChange: (patch: Partial<ActionRoleFormGrant>) => void;
}) {
  const { t } = useTranslation();
  const P = 'settings.company.actionPermissions';
  const selected = grant.scope === 'selected' && grant.userIds.length > 0;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'mt-0.5 inline-flex items-center gap-0.5 rounded text-xs transition-colors hover:text-foreground',
            selected ? 'font-medium text-primary' : 'text-muted-foreground',
          )}
        >
          {selected
            ? t(`${K}.scopeSelected`, { count: grant.userIds.length })
            : staff.length > 0
              ? t(`${K}.scopeAllCount`, { count: staff.length })
              : t(`${K}.scopeAll`)}
          <ChevronDown className="size-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 space-y-2 p-3">
        <p className="text-xs font-medium text-muted-foreground">{roleLabel}</p>
        <div className="flex flex-wrap gap-2">
          <ScopeChip active={grant.scope === 'all'} onClick={() => onChange({ scope: 'all', userIds: [] })}>
            {t(`${P}.allInRole`)}
          </ScopeChip>
          <ScopeChip
            active={grant.scope === 'selected'}
            onClick={() =>
              onChange({
                scope: 'selected',
                userIds: grant.userIds.length ? grant.userIds : staff.map((u) => u.id),
              })
            }
          >
            {t(`${P}.onlySelected`)}
          </ScopeChip>
        </div>
        {grant.scope === 'selected' ? (
          staff.length === 0 ? (
            <p className="py-2 text-center text-xs text-muted-foreground">{t(`${P}.noStaff`)}</p>
          ) : (
            <div className="max-h-56 space-y-0.5 overflow-y-auto rounded-md border border-border/40 bg-muted/20 p-1.5">
              {staff.map((user) => (
                <label
                  key={user.id}
                  className="flex cursor-pointer select-none items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/40"
                >
                  <Checkbox
                    className="size-4"
                    checked={grant.userIds.includes(user.id)}
                    onCheckedChange={(on) =>
                      onChange({
                        userIds: on
                          ? [...grant.userIds, user.id]
                          : grant.userIds.filter((id) => id !== user.id),
                      })
                    }
                  />
                  <span>{user.fullName}</span>
                </label>
              ))}
            </div>
          )
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function ScopeChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-2.5 py-1 text-xs transition-colors',
        active
          ? 'border-primary bg-primary/10 text-primary'
          : 'border-border text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
