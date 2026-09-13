import {
  Archive,
  ClipboardList,
  Coins,
  MapPin,
  PhoneCall,
  ReceiptText,
  Sun,
  TriangleAlert,
  Warehouse,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import type { CompanySettingsFormData } from "@/modules/auth/schemas/auth.schema";
import type { FieldMode } from "~/lib/field-rules";
import type {
  ActionPermissionFormValue,
  ActionRoleFormGrant,
  AssignableFieldRole,
} from "@/modules/companies/action-permissions";
import {
  Button,
  Card,
  CardHeader,
  NumberField,
  OptionList,
  Screen,
  ScreenHeader,
  SkeletonList,
  Switch,
  Text,
  ToggleRow,
} from "~/components/ui";
import {
  useCompanySettings,
  type ActionPermissionFormValue as FormValue,
} from "~/features/settings/use-company-settings";
import { useLabels, useTranslation } from "~/i18n";
import { toNumberValue } from "~/lib/format";
import { useThemeColors } from "~/theme/ThemeProvider";

const LOCATION_FIELDS = [
  "intake_location",
  "drying_location",
  "packaging_rack",
  "warehouse_location",
] as const;

const LOCATION_FIELD_ICONS = {
  intake_location: MapPin,
  drying_location: Sun,
  packaging_rack: Archive,
  warehouse_location: Warehouse,
} as const;

const FIELD_MODES: FieldMode[] = ["off", "optional", "required"];

type WorkRulesDraft = {
  intakePermissions: FormValue;
  warehouseDispatchPermissions: FormValue;
  urgentPermissions: FormValue;
  expenseApprovePermissions: FormValue;
  fieldRules: Record<(typeof LOCATION_FIELDS)[number], FieldMode>;
  qualityCallEnabled: boolean;
  waiverMaxAmount: string;
  waiverCommentThreshold: string;
};

function toDraft(values: CompanySettingsFormData): WorkRulesDraft {
  return {
    intakePermissions: values.intakePermissions,
    warehouseDispatchPermissions: values.warehouseDispatchPermissions,
    urgentPermissions: values.urgentPermissions,
    expenseApprovePermissions: values.expenseApprovePermissions,
    fieldRules: values.fieldRules,
    qualityCallEnabled: values.qualityCallEnabled,
    waiverMaxAmount: values.waiverMaxAmount,
    waiverCommentThreshold: values.waiverCommentThreshold,
  };
}

function patchGrant(
  value: ActionPermissionFormValue,
  role: AssignableFieldRole,
  patch: Partial<ActionRoleFormGrant>,
): ActionPermissionFormValue {
  return {
    grants: value.grants.map((g) => (g.role === role ? { ...g, ...patch } : g)),
  };
}

function ActionPermissionCard({
  title,
  subtitle,
  icon,
  value,
  onChange,
}: {
  title: string;
  subtitle: string;
  icon: typeof ClipboardList;
  value: ActionPermissionFormValue;
  onChange: (next: ActionPermissionFormValue) => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();

  return (
    <Card contentClassName="gap-3">
      <CardHeader title={title} subtitle={subtitle} icon={icon} />
      <ToggleRow
        label={labels.roles.company_admin}
        description={t("settings.company.actionPermissions.alwaysOn")}
        value
        disabled
      />
      {value.grants.map((grant) => (
        <View key={grant.role} className="gap-2">
          <ToggleRow
            label={labels.roles[grant.role]}
            value={grant.enabled}
            onChange={(on) =>
              onChange(
                patchGrant(value, grant.role, {
                  enabled: on,
                  scope: on ? grant.scope : "all",
                  userIds: on ? grant.userIds : [],
                }),
              )
            }
          />
        </View>
      ))}
    </Card>
  );
}

export default function WorkRulesScreen() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { values, isLoading, isSaving, save, refetch, isRefetching } =
    useCompanySettings();

  const serverSnapshot = useMemo(
    () => (values ? JSON.stringify(toDraft(values)) : null),
    [values],
  );

  const [draft, setDraft] = useState<WorkRulesDraft | null>(null);
  const [loadedSnapshot, setLoadedSnapshot] = useState<string | null>(null);

  useEffect(() => {
    if (!values || !serverSnapshot) {
      setDraft(null);
      setLoadedSnapshot(null);
      return;
    }
    if (serverSnapshot === loadedSnapshot) return;
    setDraft(toDraft(values));
    setLoadedSnapshot(serverSnapshot);
  }, [values, serverSnapshot, loadedSnapshot]);

  const thresholdTooBig =
    draft != null &&
    (toNumberValue(draft.waiverCommentThreshold) ?? 0) >
      (toNumberValue(draft.waiverMaxAmount) ?? 0);

  const canSave = Boolean(draft) && !isSaving && !thresholdTooBig;

  const modeOptions = FIELD_MODES.map((mode) => ({
    value: mode,
    label: t(`settings.company.fieldRules.modes.${mode}`),
  }));

  return (
    <>
      <ScreenHeader
        title={t("settings.tabs.workRules")}
        subtitle={t("settings.company.workRulesDescription")}
      />

      <Screen
        onRefresh={() => void refetch()}
        refreshing={isRefetching}
        footer={
          <Button
            label={t("settings.company.workRulesSubmit")}
            size="lg"
            fullWidth
            haptic="success"
            loading={isSaving}
            disabled={!canSave}
            onPress={() => {
              if (!draft) return;
              save(
                {
                  intakePermissions: draft.intakePermissions,
                  warehouseDispatchPermissions:
                    draft.warehouseDispatchPermissions,
                  urgentPermissions: draft.urgentPermissions,
                  expenseApprovePermissions: draft.expenseApprovePermissions,
                  fieldRules: draft.fieldRules,
                  qualityCallEnabled: draft.qualityCallEnabled,
                  waiverMaxAmount: draft.waiverMaxAmount || "0",
                  waiverCommentThreshold: draft.waiverCommentThreshold || "0",
                },
                {
                  onSuccess: () => {
                    setLoadedSnapshot(null);
                  },
                },
              );
            }}
          />
        }
      >
        {isLoading || !draft ? (
          <SkeletonList count={4} />
        ) : (
          <>
            <ActionPermissionCard
              title={t("settings.company.intakeRoles.title")}
              subtitle={t("settings.company.intakeRoles.description")}
              icon={ClipboardList}
              value={draft.intakePermissions}
              onChange={(intakePermissions) =>
                setDraft((prev) =>
                  prev ? { ...prev, intakePermissions } : prev,
                )
              }
            />

            {/* Ombor va berib yuborish — BITTA huquq: javonga qo'ygan
                odam o'sha javondan olib topshiradi ham. */}
            <ActionPermissionCard
              title={t("settings.company.warehouseDispatchRoles.title")}
              subtitle={t(
                "settings.company.warehouseDispatchRoles.description",
              )}
              icon={Archive}
              value={draft.warehouseDispatchPermissions}
              onChange={(warehouseDispatchPermissions) =>
                setDraft((prev) =>
                  prev ? { ...prev, warehouseDispatchPermissions } : prev,
                )
              }
            />

            <ActionPermissionCard
              title={t("settings.company.urgentRoles.title")}
              subtitle={t("settings.company.urgentRoles.description")}
              icon={TriangleAlert}
              value={draft.urgentPermissions}
              onChange={(urgentPermissions) =>
                setDraft((prev) =>
                  prev ? { ...prev, urgentPermissions } : prev,
                )
              }
            />

            <ActionPermissionCard
              title={t("settings.company.expenseApproveRoles.title")}
              subtitle={t("settings.company.expenseApproveRoles.description")}
              icon={ReceiptText}
              value={draft.expenseApprovePermissions}
              onChange={(expenseApprovePermissions) =>
                setDraft((prev) =>
                  prev ? { ...prev, expenseApprovePermissions } : prev,
                )
              }
            />

            <Card contentClassName="gap-4">
              <CardHeader
                title={t("settings.company.fieldRules.title")}
                subtitle={t("settings.company.fieldRules.description")}
                icon={MapPin}
              />
              {LOCATION_FIELDS.map((field) => {
                const Icon = LOCATION_FIELD_ICONS[field];
                return (
                <View key={field} className="gap-2.5">
                  <View className="flex-row items-start gap-2.5">
                    <View className="mt-0.5 size-8 items-center justify-center rounded-lg bg-primary/10">
                      <Icon size={16} color={colors.primary} />
                    </View>
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text variant="bodyStrong">
                        {t(`settings.company.fieldRules.fields.${field}.label`)}
                      </Text>
                      <Text variant="caption" tone="muted" className="leading-4">
                        {t(`settings.company.fieldRules.fields.${field}.hint`)}
                      </Text>
                    </View>
                  </View>
                  <OptionList
                    value={draft.fieldRules[field]}
                    onChange={(mode) =>
                      setDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              fieldRules: { ...prev.fieldRules, [field]: mode },
                            }
                          : prev,
                      )
                    }
                    options={modeOptions}
                  />
                </View>
                );
              })}
            </Card>

            <Card>
              <CardHeader
                icon={PhoneCall}
                iconTone="info"
                title={t("settings.company.qualityCall.title")}
                subtitle={t("settings.company.qualityCall.description")}
                right={
                  <Switch
                    value={draft.qualityCallEnabled}
                    onValueChange={(on) =>
                      setDraft((prev) =>
                        prev ? { ...prev, qualityCallEnabled: on } : prev,
                      )
                    }
                  />
                }
              />
            </Card>

            <Card>
              <CardHeader
                title={t("settings.company.waiver.title")}
                subtitle={t("settings.company.waiver.description")}
                icon={Coins}
                iconTone="warning"
              />
              <NumberField
                label={t("settings.company.waiver.maxLabel")}
                hint={t("settings.company.waiver.maxHint")}
                value={draft.waiverMaxAmount}
                onChangeValue={(value) =>
                  setDraft((prev) =>
                    prev ? { ...prev, waiverMaxAmount: value } : prev,
                  )
                }
              />
              <NumberField
                label={t("settings.company.waiver.thresholdLabel")}
                hint={t("settings.company.waiver.thresholdHint")}
                value={draft.waiverCommentThreshold}
                onChangeValue={(value) =>
                  setDraft((prev) =>
                    prev ? { ...prev, waiverCommentThreshold: value } : prev,
                  )
                }
                error={
                  thresholdTooBig
                    ? t("settings.company.waiver.thresholdHint")
                    : undefined
                }
              />
            </Card>
          </>
        )}
      </Screen>
    </>
  );
}
