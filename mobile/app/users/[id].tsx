import {
  Briefcase,
  Calendar,
  Hash,
  IdCard,
  Phone,
  PhoneCall,
  Shield,
  Trash2,
  User,
  Wallet,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Linking, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import {
  CREATABLE_ROLES,
  formatPresenceLabel,
  useDeleteUser,
  useToggleUserActive,
  useUpdateUser,
  useUser,
} from "@/modules/users";
import { useTelephonyEnabled } from "@/modules/companies/hooks/useCompanyBranding";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmSheet,
  MetricCard,
  MetricGrid,
  NumberField,
  PasswordField,
  PhoneField,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Select,
  Sheet,
  SkeletonList,
  StatRow,
  Text,
  TextField,
} from "~/components/ui";
import { useFormatDate, useLabels, useTranslation } from "~/i18n";
import { formatMoney } from "~/lib/format";
import { useAuthStore } from "~/stores/auth-store";

type Tab = "profile" | "pay" | "telephony";
type EditScope = Tab;

/** Xodim sahifasi — ko‘rish tabda, tahrir Sheet da. */
export default function UserDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();
  const currentUserId = useAuthStore((s) => s.user?.id);
  const telephonyEnabled = useTelephonyEnabled();
  const { data: user, isLoading, error } = useUser(id);
  const update = useUpdateUser(id ?? "");
  const remove = useDeleteUser();
  const toggle = useToggleUserActive();

  const [tab, setTab] = useState<Tab>("profile");
  const [editScope, setEditScope] = useState<EditScope | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("washer");
  const [monthlySalary, setMonthlySalary] = useState("");
  const [extension, setExtension] = useState("");
  const [isActive, setIsActive] = useState(true);

  const tabOptions = useMemo(() => {
    const options: { value: Tab; label: string }[] = [
      { value: "profile", label: t("users.tabs.profile") },
      { value: "pay", label: t("users.tabs.pay") },
    ];
    if (telephonyEnabled) {
      options.push({ value: "telephony", label: t("users.tabs.telephony") });
    }
    return options;
  }, [t, telephonyEnabled]);

  const resetFromUser = () => {
    if (!user) return;
    setFullName(user.fullName);
    setPhone(user.phone);
    setPassword("");
    setRole(user.role);
    setMonthlySalary(
      user.monthlySalary && Number(user.monthlySalary) > 0
        ? String(Number(user.monthlySalary))
        : "",
    );
    setExtension(user.telephonyExtension ?? "");
    setIsActive(user.isActive);
  };

  useEffect(() => {
    if (!user || editScope) return;
    setFullName(user.fullName);
    setPhone(user.phone);
    setPassword("");
    setRole(user.role);
    setMonthlySalary(
      user.monthlySalary && Number(user.monthlySalary) > 0
        ? String(Number(user.monthlySalary))
        : "",
    );
    setExtension(user.telephonyExtension ?? "");
    setIsActive(user.isActive);
  }, [user, editScope]);

  useEffect(() => {
    if (tab === "telephony" && !telephonyEnabled) {
      setTab("profile");
    }
  }, [tab, telephonyEnabled]);

  const openEdit = (scope: EditScope) => {
    resetFromUser();
    setEditScope(scope);
  };

  if (isLoading) {
    return (
      <>
        <ScreenHeader
          title={t("users.detail.title")}
          onBack={() => router.back()}
        />
        <Screen>
          <SkeletonList count={4} />
        </Screen>
      </>
    );
  }

  if (error || !user) {
    return (
      <>
        <ScreenHeader
          title={t("users.detail.title")}
          onBack={() => router.back()}
        />
        <Screen>
          <Card>
            <Text variant="body">{t("users.empty.title")}</Text>
            <Button
              label={t("common.actions.back")}
              variant="outline"
              onPress={() => router.back()}
            />
          </Card>
        </Screen>
      </>
    );
  }

  const isSelf = user.id === currentUserId;
  const salary = Number(user.monthlySalary);

  const saveDisabled =
    !fullName.trim() ||
    phone.length !== 13 ||
    (password.length > 0 && password.length < 6);

  const save = () => {
    update.mutate(
      {
        fullName: fullName.trim(),
        phone,
        password,
        role: role as (typeof CREATABLE_ROLES)[number]["value"],
        isActive: isActive ? "true" : "false",
        monthlySalary: monthlySalary || "0",
        telephonyExtension: extension.trim(),
        includeTelephonyExtension: telephonyEnabled,
      },
      { onSuccess: () => setEditScope(null) },
    );
  };

  const editTitle =
    editScope === "pay"
      ? t("users.tabs.pay")
      : editScope === "telephony"
        ? t("users.tabs.telephony")
        : t("users.edit.title");
  const editSubtitle =
    editScope === "pay"
      ? t("users.tabs.payHint")
      : editScope === "telephony"
        ? t("users.tabs.telephonyHint")
        : t("users.edit.description");

  return (
    <>
      <ScreenHeader
        title={user.fullName}
        subtitle={t("users.detail.description")}
        onBack={() => router.back()}
      />

      <Screen>
        <Card>
          <View className="flex-row items-center gap-3">
            <View className="relative">
              <Avatar name={user.fullName} url={user.avatarUrl} size={44} />
              <View
                className={`absolute bottom-0.5 right-0.5 size-2.5 rounded-full border-2 border-card ${
                  user.isOnline ? "bg-success" : "bg-muted-foreground/40"
                }`}
              />
            </View>
            <View className="flex-1 gap-1">
              <Text variant="subheading" numberOfLines={1}>
                {user.fullName}
              </Text>
              <Text variant="caption" tone="muted">
                {user.phone}
              </Text>
              <View className="flex-row flex-wrap items-center gap-1.5">
                <Badge
                  label={labels.roles[user.role] ?? user.role}
                  tone="primary"
                />
                <Badge
                  label={
                    user.isActive
                      ? t("users.accountStatus.open")
                      : t("users.accountStatus.blocked")
                  }
                  tone={user.isActive ? "success" : "destructive"}
                />
              </View>
            </View>
            <Button
              label={t("common.actions.call")}
              icon={Phone}
              variant="outline"
              size="sm"
              onPress={() => void Linking.openURL(`tel:${user.phone}`)}
            />
          </View>
        </Card>

        <MetricGrid>
          <MetricCard
            icon={Briefcase}
            label={t("common.fields.role")}
            value={labels.roles[user.role] ?? user.role}
            tone="primary"
          />
          <MetricCard
            icon={Shield}
            label={t("users.accountStatus.column")}
            value={
              user.isActive
                ? t("users.accountStatus.open")
                : t("users.accountStatus.blocked")
            }
            tone={user.isActive ? "success" : "destructive"}
          />
          <MetricCard
            icon={Wallet}
            label={t("users.fields.monthlySalary")}
            value={
              salary > 0
                ? formatMoney(user.monthlySalary)
                : t("common.empty.notProvided")
            }
            tone={salary > 0 ? "success" : "default"}
          />
          <MetricCard
            icon={PhoneCall}
            label={t("users.presence.column")}
            value={
              user.isOnline
                ? t("users.presence.online")
                : formatPresenceLabel(user, t, formatDateTime)
            }
            tone={user.isOnline ? "success" : "default"}
          />
        </MetricGrid>

        {!user.isActive ? (
          <Card tone="destructive">
            <CardHeader
              title={t("users.accountStatus.blocked")}
              icon={Shield}
              iconTone="destructive"
            />
            <Text variant="body">{t("users.detail.blockedBanner")}</Text>
          </Card>
        ) : null}

        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          options={tabOptions}
        />

        {tab === "profile" ? (
          <Card>
            <CardHeader
              title={t("users.detail.title")}
              subtitle={t("users.tabs.profileHint")}
              icon={IdCard}
              iconTone="primary"
              right={
                <Button
                  label={t("common.actions.edit")}
                  variant="outline"
                  size="sm"
                  onPress={() => openEdit("profile")}
                />
              }
            />
            <StatRow
              icon={User}
              label={t("common.fields.fullName")}
              value={user.fullName}
            />
            <StatRow
              icon={Phone}
              label={t("common.fields.phone")}
              value={user.phone}
            />
            <StatRow
              icon={Briefcase}
              label={t("common.fields.role")}
              value={labels.roles[user.role] ?? user.role}
            />
            <StatRow
              icon={Shield}
              label={t("users.accountStatus.column")}
              value={
                user.isActive
                  ? t("users.accountStatus.open")
                  : t("users.accountStatus.blocked")
              }
            />
            <StatRow
              icon={Calendar}
              label={t("common.fields.createdAt")}
              value={formatDateTime(user.createdAt)}
            />
          </Card>
        ) : null}

        {tab === "pay" ? (
          <>
            <Card>
              <CardHeader
                title={t("users.tabs.pay")}
                subtitle={t("users.tabs.payHint")}
                icon={Wallet}
                iconTone="success"
                right={
                  <Button
                    label={t("common.actions.edit")}
                    variant="outline"
                    size="sm"
                    onPress={() => openEdit("pay")}
                  />
                }
              />
              <StatRow
                icon={Wallet}
                label={t("users.fields.monthlySalary")}
                value={
                  salary > 0
                    ? formatMoney(user.monthlySalary)
                    : t("common.empty.notProvided")
                }
              />
            </Card>

            <Card>
              <CardHeader
                title={t("compensationPlan.title")}
                subtitle={t("compensationPlan.completedOnlyNote")}
                icon={Briefcase}
                iconTone="warning"
              />
              <Button
                label={t("users.tabs.openAccount")}
                icon={IdCard}
                variant="outline"
                fullWidth
                onPress={() =>
                  router.push(`/payroll/accounts/${user.id}` as Href)
                }
              />
            </Card>
          </>
        ) : null}

        {tab === "telephony" && telephonyEnabled ? (
          <Card>
            <CardHeader
              title={t("users.tabs.telephony")}
              subtitle={t("users.tabs.telephonyHint")}
              icon={PhoneCall}
              iconTone="info"
              right={
                <Button
                  label={t("common.actions.edit")}
                  variant="outline"
                  size="sm"
                  onPress={() => openEdit("telephony")}
                />
              }
            />
            <StatRow
              icon={Hash}
              label={t("users.fields.telephonyExtension")}
              value={user.telephonyExtension || t("common.empty.notProvided")}
            />
          </Card>
        ) : null}

        {!isSelf ? (
          <View className="gap-2">
            <Button
              label={
                user.isActive
                  ? t("users.block.block")
                  : t("users.block.activate")
              }
              icon={Shield}
              variant="outline"
              fullWidth
              onPress={() => setConfirmBlock(true)}
            />
            <Button
              label={t("users.delete.title")}
              icon={Trash2}
              variant="ghost"
              fullWidth
              onPress={() => setConfirmDelete(true)}
            />
          </View>
        ) : null}
      </Screen>

      <Sheet
        visible={editScope !== null}
        onClose={() => setEditScope(null)}
        title={editTitle}
        subtitle={editSubtitle}
        scrollable
      >
        {editScope === "profile" ? (
          <>
            <TextField
              label={t("common.fields.fullNameLong")}
              value={fullName}
              onChangeText={setFullName}
              required
            />
            <PhoneField
              label={t("common.fields.phone")}
              value={phone}
              onChangeValue={setPhone}
              required
            />
            <PasswordField
              label={t("common.fields.password")}
              value={password}
              onChangeText={setPassword}
              hint={t("users.edit.passwordHint")}
            />
            <Select
              label={t("common.fields.role")}
              value={role}
              onChange={setRole}
              options={CREATABLE_ROLES.map((option) => ({
                value: option.value,
                label: labels.roles[option.value] ?? option.label,
              }))}
            />
          </>
        ) : null}
        {editScope === "pay" ? (
          <NumberField
            label={t("users.fields.monthlySalary")}
            value={monthlySalary}
            onChangeValue={setMonthlySalary}
            hint={t("users.fields.monthlySalaryHint")}
          />
        ) : null}
        {editScope === "telephony" ? (
          <TextField
            label={t("users.fields.telephonyExtension")}
            placeholder="101"
            value={extension}
            onChangeText={setExtension}
            hint={t("users.fields.telephonyExtensionHint")}
            keyboardType="number-pad"
          />
        ) : null}

        <Button
          label={t("common.actions.save")}
          size="lg"
          fullWidth
          haptic="success"
          loading={update.isPending}
          disabled={saveDisabled}
          onPress={save}
        />
      </Sheet>

      <ConfirmSheet
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t("users.delete.title")}
        description={t("users.delete.description", { name: user.fullName })}
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(user.id, {
            onSuccess: () => {
              setConfirmDelete(false);
              router.replace("/users" as Href);
            },
          })
        }
      />

      <ConfirmSheet
        visible={confirmBlock}
        onClose={() => setConfirmBlock(false)}
        title={
          user.isActive
            ? t("users.block.blockTitle")
            : t("users.block.activateTitle")
        }
        description={
          user.isActive
            ? t("users.block.blockDescription", { name: user.fullName })
            : t("users.block.activateDescription", { name: user.fullName })
        }
        destructive={user.isActive}
        loading={toggle.isPending}
        onConfirm={() =>
          toggle.mutate(
            { id: user.id, isActive: !user.isActive },
            { onSuccess: () => setConfirmBlock(false) },
          )
        }
      />
    </>
  );
}
