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
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Linking, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import {
  CREATABLE_ROLES,
  formatPresenceLabel,
  hasNeverSignedIn,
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
import { useAuthStore } from "~/stores/auth-store";
import { EmploymentSection } from "~/features/users/EmploymentSection";
import { EmployeeAccountView } from "~/features/payroll/EmployeeAccountView";
import { WorkerResultsView } from "~/features/reports/WorkerResultsView";

type Tab = "profile" | "account" | "results" | "telephony";
type EditScope = Tab;

/**
 * Xodim kartasi (web bilan bir xil): Profil | Hisob | Natijalar — tablar
 * xodimning o'z «Hisobim» va «Natijalarim» sahifalarini takrorlaydi. Tab
 * ROLGA qarab: kassir hisob va natijani, menejer faqat natijani ko'radi.
 * Ko'rish tabda, tahrir Sheet da.
 */
export default function UserDetailScreen() {
  const { id, tab: tabParam } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const { formatDateTime } = useFormatDate();
  const currentUserId = useAuthStore((s) => s.user?.id);
  const currentRole = useAuthStore((s) => s.user?.role);
  const isAdmin = currentRole === "company_admin";
  // Pulni rahbar va kassir ko'radi; menejer — faqat ish natijasini.
  const canSeePay = isAdmin || currentRole === "cashier";
  const telephonyEnabled = useTelephonyEnabled();
  const { data: user, isLoading, error } = useUser(id);
  const update = useUpdateUser(id ?? "");
  const remove = useDeleteUser();
  const toggle = useToggleUserActive();

  const [tab, setTab] = useState<Tab>(() => {
    const wanted = tabParam === "pay" ? "account" : tabParam === "activity" ? "results" : tabParam;
    if (wanted === "account" && canSeePay) return "account";
    if (wanted === "results") return "results";
    if (wanted === "telephony" && isAdmin) return "telephony";
    return isAdmin ? "profile" : canSeePay ? "account" : "results";
  });
  const [editScope, setEditScope] = useState<EditScope | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("washer");
  const [extension, setExtension] = useState("");
  const [isActive, setIsActive] = useState(true);

  const tabOptions = useMemo(() => {
    const options: { value: Tab; label: string }[] = [];
    if (isAdmin) options.push({ value: "profile", label: t("users.tabs.profile") });
    if (canSeePay) options.push({ value: "account", label: t("users.tabs.account") });
    options.push({ value: "results", label: t("users.tabs.results") });
    if (isAdmin && telephonyEnabled) {
      options.push({ value: "telephony", label: t("users.tabs.telephony") });
    }
    return options;
  }, [t, telephonyEnabled, isAdmin, canSeePay]);

  const resetFromUser = () => {
    if (!user) return;
    setFullName(user.fullName);
    setPhone(user.phone);
    setPassword("");
    setRole(user.role);
    setExtension(user.telephonyExtension ?? "");
    setIsActive(user.isActive);
  };

  useEffect(() => {
    if (!user || editScope) return;
    setFullName(user.fullName);
    setPhone(user.phone);
    setPassword("");
    setRole(user.role);
    setExtension(user.telephonyExtension ?? "");
    setIsActive(user.isActive);
  }, [user, editScope]);

  useEffect(() => {
    if (tab === "telephony" && !telephonyEnabled) {
      setTab(isAdmin ? "profile" : "results");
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
        // Maosh bu yerda o'zgarmaydi (tarif oynasi) — API uni yubormaydi.
        monthlySalary: "",
        telephonyExtension: extension.trim(),
        includeTelephonyExtension: telephonyEnabled,
      },
      { onSuccess: () => setEditScope(null) },
    );
  };

  const editTitle =
    editScope === "telephony"
        ? t("users.tabs.telephony")
        : t("users.edit.title");
  const editSubtitle =
    editScope === "telephony"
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
            icon={PhoneCall}
            label={t("users.presence.column")}
            value={
              user.isOnline
                ? t("users.presence.online")
                : formatPresenceLabel(user, t, formatDateTime)
            }
            tone={
              user.isOnline
                ? "success"
                : hasNeverSignedIn(user)
                  ? "warning"
                  : "default"
            }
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

        {tabOptions.length > 1 ? (
          <SegmentedControl<Tab>
            value={tab}
            onChange={setTab}
            options={tabOptions}
          />
        ) : null}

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

        {tab === "profile" ? (
          <EmploymentSection workerId={user.id} canManage={!isSelf} />
        ) : null}

        {tab === "account" && canSeePay ? (
          <EmployeeAccountView workerId={user.id} />
        ) : null}

        {tab === "results" ? <WorkerResultsView workerId={user.id} /> : null}

        {tab === "telephony" && isAdmin && telephonyEnabled ? (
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
