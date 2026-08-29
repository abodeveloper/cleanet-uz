import { useRouter } from "expo-router";
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Droplets,
  Navigation,
  Package,
  Percent,
  Play,
  RefreshCw,
  Users,
  Zap,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import type { OnSiteTask } from "@/modules/orders";
import { resolveOrderHighlightTone } from "@/modules/orders/utils/order-highlight";
import {
  useApproveOnSiteWasher,
  useClaimOnSite,
  useCompleteOnSite,
  useConfirmOnSiteEnRoute,
  useJoinOnSite,
  useRejectOnSiteWasher,
  useStartOnSiteRewashWork,
  useStartOnSiteWork,
} from "@/modules/orders";
import { useFormatDate, useTranslation } from "~/i18n";
import { formatMoney, formatSqMeterLabel } from "~/lib/format";
import { formatShortId } from "~/lib/short-id";
import {
  ActionRow,
  Badge,
  Button,
  Card,
  ConfirmSheet,
  StatRow,
  StatPanel,
  Text,
} from "~/components/ui";
import {
  CorrectSheet,
  type CorrectableItem,
} from "~/features/orders/OrderItemActionsSheet";
import { PaymentSheet } from "~/features/payments/PaymentSheet";
import { CustomerLocationBlock } from "./CustomerLocationBlock";
import { CustomerLocationSheet } from "./CustomerLocationSheet";
import { TaskCardOrderRef, TaskCardPhoneRow } from "./TaskCardMeta";
import { OnSiteTeamSheet } from "./OnSiteTeamSheet";
import { OnSiteStartSheet } from "./OnSiteStartSheet";
import { TeamShareList } from "./TeamShareList";
import { OrderHighlightStrip } from "~/features/orders/OrderHighlightStrip";
import { useCurrentUser } from "~/stores/auth-store";
import { useThemeColors } from "~/theme/ThemeProvider";

/**
 * Joyida yuvish vazifasi — mijoz manzilida bajariladi.
 * Oqim: navbatdan olish → yo'lga chiqish → ishni boshlash (xizmat qatorlari)
 * → yakunlash (kerak bo'lsa to'lov bilan).
 */
export function OnSiteTaskCard({
  task,
  stage,
}: {
  task: OnSiteTask;
  stage: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();
  const { formatDateTime } = useFormatDate();
  const user = useCurrentUser();

  const [confirm, setConfirm] = useState<
    null | "claim" | "enRoute" | "rewash" | "complete"
  >(null);
  const [linesOpen, setLinesOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [confirmJoin, setConfirmJoin] = useState(false);
  const [editItem, setEditItem] = useState<CorrectableItem | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);

  const claim = useClaimOnSite();
  const enRoute = useConfirmOnSiteEnRoute();
  const startWork = useStartOnSiteWork();
  const startRewash = useStartOnSiteRewashWork();
  const complete = useCompleteOnSite();
  const join = useJoinOnSite();
  const approve = useApproveOnSiteWasher();
  const reject = useRejectOnSiteWasher();

  const washers = task.washers ?? [];
  const pendingWashers = task.pendingWashers ?? [];
  const isLead = Boolean(task.isLead);
  const isMyWash = Boolean(task.isMyWash);
  const isMyPending = Boolean(task.isMyPending);
  // Yakunlash va buyum tahriri — jamoa a'zosiga; jamoani esa faqat
  // yetakchi o'zgartira oladi (web bilan bir xil qoida).
  const canComplete = stage === "working" && (isLead || isMyWash);
  const canManage = stage === "working" && isLead;
  const myPercent = (() => {
    const mine = washers.find((washer) => washer.workerId === user?.id);
    if (!mine?.share) return 0;
    const value = Number(mine.share);
    if (Number.isNaN(value)) return 0;
    return value <= 1
      ? Math.round(value * 1000) / 10
      : Math.round(value * 10) / 10;
  })();

  const total = Number(task.totalAmount ?? 0);
  const paid = Number(task.paidAmount ?? 0);
  const waived = Number(task.waivedAmount ?? 0);
  const due = Math.max(0, total - paid - waived);
  const isRewashVisit = task.items?.some((item) => item.isRewash);
  const cardTone = (() => {
    const highlight = resolveOrderHighlightTone({
      priority: task.priority,
      status: task.status,
    });
    if (highlight !== "default") return highlight;
    return isRewashVisit ? "warning" : "default";
  })();

  return (
    <>
      <Card tone={cardTone} onPress={() => router.push(`/orders/${task.id}`)}>
        <OrderHighlightStrip priority={task.priority} status={task.status} />
        <View className="flex-row items-start gap-3">
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-2">
              {task.priority === "express" && cardTone !== "destructive" ? (
                <Zap size={14} color={colors.warning} />
              ) : null}
              {isRewashVisit ? (
                <Badge
                  label={t("tasks.fields.rewash")}
                  tone="warning"
                  icon={RefreshCw}
                />
              ) : null}
            </View>
            <TaskCardOrderRef
              orderNumber={task.orderNumber}
              customerName={task.customer?.fullName ?? "—"}
            />
          </View>
          <View className="items-end gap-1">
            <Text variant="subheading">{formatMoney(total)}</Text>
            {due > 0 ? (
              <Text variant="caption" tone="destructive">
                {formatMoney(due)}
              </Text>
            ) : null}
          </View>
        </View>

        <TaskCardPhoneRow phone={task.customer?.phoneNumber} />

        <CustomerLocationBlock
          address={task.customer?.address}
          locationLat={task.customer?.locationLat}
          locationLng={task.customer?.locationLng}
          onEditLocation={
            task.customer?.id && stage !== "done"
              ? () => setLocationOpen(true)
              : undefined
          }
        />

        <StatPanel className="mt-2">
          {(task.items ?? []).length === 0 ? (
            <StatRow
              icon={Package}
              iconTone="neutral"
              label={t("tasks.fields.items")}
              value={String(task.itemCount ?? 0)}
            />
          ) : null}
          {task.onSiteScheduledAt ? (
            <StatRow
              icon={Calendar}
              iconTone="green"
              label={t("tasks.fields.visitAt")}
              value={formatDateTime(task.onSiteScheduledAt)}
            />
          ) : null}
          {washers.length > 0 ? (
            <StatRow
              label={
                washers.length > 1
                  ? t("tasks.washers.countLabel", { count: washers.length })
                  : t("orderDetail.fields.washer")
              }
              icon={Droplets}
              iconTone="blue"
              value={<TeamShareList members={washers} />}
            />
          ) : null}
          {/* O'z ulushi — ish haqiga aynan shu foiz bo'yicha yoziladi. */}
          {myPercent > 0 && myPercent < 100 ? (
            <StatRow
              label={t("tasks.washers.myShare")}
              icon={Percent}
              iconTone="purple"
              value={`${myPercent}%`}
            />
          ) : null}
          {stage === "working" && due > 0 ? (
            <StatRow
              label={t("tasks.onSite.amountDue")}
              icon={Banknote}
              iconTone="amber"
              value={formatMoney(due)}
            />
          ) : null}
        </StatPanel>

        {/* Buyumlar — joyida o'lchov va narx aynan shu ro'yxatdan
            tuzatiladi, aks holda yuvuvchi ofisga qo'ng'iroq qilishga
            majbur bo'ladi. */}
        {(task.items ?? []).length > 0 ? (
          <View className="mb-3 gap-2 rounded-xl bg-muted p-3">
            <Text variant="label" tone="muted" className="uppercase">
              {t("tasks.fields.items")} ({task.items.length})
            </Text>
            {task.items.map((item) => (
              <View key={item.id} className="flex-row items-center gap-2">
                <View className="flex-1">
                  <Text variant="body" numberOfLines={1}>
                    {formatShortId(item.shortId)} ·{" "}
                    {item.service?.name ?? item.serviceName ?? "—"}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {formatSqMeterLabel({
                      width: item.width,
                      length: item.length,
                      area: item.area,
                    }) ||
                      t("tasks.fields.pieceCount", {
                        count: item.quantity ?? 1,
                      })}
                    {item.unitPrice ? ` · ${formatMoney(item.unitPrice)}` : ""}
                  </Text>
                </View>
                {canComplete ? (
                  <Button
                    label={t("tasks.onSite.editItem.action")}
                    variant="ghost"
                    size="sm"
                    onPress={() => setEditItem(item)}
                  />
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {/* Qo'shilish so'rovlari — yetakchi tasdiqlamaguncha yordamchining
            ishi ish haqiga tushmaydi, shuning uchun kartaning ustida. */}
        {canManage && pendingWashers.length > 0 ? (
          <View className="mb-3 gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3">
            <Text variant="label" tone="warning">
              {t("tasks.washers.pendingRequests")}
            </Text>
            {pendingWashers.map((washer) => (
              <View
                key={washer.workerId}
                className="flex-row items-center gap-2"
              >
                <Text variant="body" className="flex-1" numberOfLines={1}>
                  {washer.workerName}
                </Text>
                <Button
                  label={t("tasks.washers.approve")}
                  size="sm"
                  variant="secondary"
                  loading={approve.isPending}
                  onPress={() =>
                    approve.mutate({
                      orderId: task.id,
                      workerId: washer.workerId,
                    })
                  }
                />
                <Button
                  label={t("tasks.washers.reject")}
                  size="sm"
                  variant="ghost"
                  loading={reject.isPending}
                  onPress={() =>
                    reject.mutate({
                      orderId: task.id,
                      workerId: washer.workerId,
                    })
                  }
                />
              </View>
            ))}
          </View>
        ) : null}

        {isRewashVisit ? (
          <Text variant="caption" tone="warning" className="mb-2">
            {t("tasks.onSite.rewashBannerBody")}
          </Text>
        ) : null}

        <ActionRow>
          {stage === "pool" ? (
            <Button
              label={t("tasks.onSite.actions.claim")}
              fullWidth
              haptic="medium"
              onPress={() => setConfirm("claim")}
            />
          ) : null}

          {stage === "assigned" ? (
            <Button
              label={t("tasks.onSite.actions.enRoute")}
              icon={Navigation}
              fullWidth
              haptic="medium"
              onPress={() => setConfirm("enRoute")}
            />
          ) : null}

          {stage === "en_route" ? (
            isRewashVisit ? (
              <Button
                label={t("tasks.onSite.actions.startRewashWork")}
                icon={Play}
                fullWidth
                haptic="medium"
                onPress={() => setConfirm("rewash")}
              />
            ) : (
              <Button
                label={t("tasks.onSite.actions.startWork")}
                icon={Play}
                fullWidth
                haptic="medium"
                onPress={() => setLinesOpen(true)}
              />
            )
          ) : null}

          {canComplete ? (
            <>
              {due > 0 ? (
                <Button
                  label={t("tasks.onSite.actions.completeWithPayment")}
                  icon={Banknote}
                  fullWidth
                  haptic="success"
                  onPress={() => setPaymentOpen(true)}
                />
              ) : null}
              {/* To'lovsiz yakunlash — mijoz keyin to'laydigan holat.
                  Web'da ham ikkala yo'l ochiq. */}
              <Button
                label={
                  due > 0
                    ? t("tasks.onSite.actions.completeWithoutPayment")
                    : t("tasks.onSite.actions.complete")
                }
                icon={CheckCircle2}
                variant={due > 0 ? "outline" : "primary"}
                fullWidth={due === 0}
                haptic="success"
                loading={complete.isPending}
                onPress={() => setConfirm("complete")}
              />
              {canManage ? (
                <Button
                  label={t("tasks.washers.edit")}
                  icon={Users}
                  variant="outline"
                  onPress={() => setTeamOpen(true)}
                />
              ) : null}
            </>
          ) : null}
        </ActionRow>

        {/* Boshqa joyida yuvuvchi ishga qo'shilishi mumkin — yetakchi
            tasdiqlagach ish haqi ulushga bo'linadi. */}
        {stage === "working" && !isMyWash && !isLead ? (
          isMyPending ? (
            <Text variant="caption" tone="warning">
              {t("tasks.washers.requestPending")}
            </Text>
          ) : (
            <View className="gap-2">
              <Text variant="caption" tone="muted">
                {t("tasks.onSite.joinHint")}
              </Text>
              <Button
                label={t("tasks.onSite.actions.join")}
                icon={Users}
                variant="outline"
                onPress={() => setConfirmJoin(true)}
              />
            </View>
          )
        ) : null}
      </Card>

      <ConfirmSheet
        visible={confirm !== null}
        onClose={() => setConfirm(null)}
        loading={
          claim.isPending ||
          enRoute.isPending ||
          startRewash.isPending ||
          complete.isPending
        }
        title={
          confirm === "claim"
            ? t("tasks.confirm.claimTitle")
            : confirm === "rewash"
              ? t("tasks.onSite.actions.startRewashWork")
              : confirm === "complete"
                ? t("tasks.confirm.completeOnSiteTitle")
                : t("tasks.confirm.enRouteTitle")
        }
        description={
          confirm === "claim"
            ? t("tasks.confirm.claimDesc")
            : confirm === "rewash"
              ? t("tasks.onSite.rewashBannerBody")
              : confirm === "complete"
                ? t("tasks.confirm.completeOnSiteDesc")
                : t("tasks.confirm.enRouteDesc")
        }
        onConfirm={() => {
          const done = { onSuccess: () => setConfirm(null) };
          if (confirm === "claim") claim.mutate(task.id, done);
          else if (confirm === "enRoute") enRoute.mutate(task.id, done);
          else if (confirm === "rewash")
            startRewash.mutate({ orderId: task.id }, done);
          else if (confirm === "complete")
            complete.mutate({ orderId: task.id }, done);
        }}
      />

      <OnSiteStartSheet
        visible={linesOpen}
        onClose={() => setLinesOpen(false)}
        loading={startWork.isPending}
        onSubmit={(data) =>
          startWork.mutate(
            { orderId: task.id, ...data },
            { onSuccess: () => setLinesOpen(false) },
          )
        }
      />

      {editItem ? (
        <CorrectSheet
          orderId={task.id}
          item={editItem}
          visible
          onClose={() => setEditItem(null)}
        />
      ) : null}

      {task.customer?.id && stage !== "done" ? (
        <CustomerLocationSheet
          visible={locationOpen}
          onClose={() => setLocationOpen(false)}
          customerId={task.customer.id}
          address={task.customer.address}
          lat={task.customer.locationLat}
          lng={task.customer.locationLng}
        />
      ) : null}

      <OnSiteTeamSheet
        visible={teamOpen}
        onClose={() => setTeamOpen(false)}
        orderId={task.id}
        leadId={task.onSiteWasherId}
        washers={washers}
      />

      <ConfirmSheet
        visible={confirmJoin}
        onClose={() => setConfirmJoin(false)}
        title={t("tasks.onSite.actions.join")}
        description={t("tasks.onSite.joinHint")}
        loading={join.isPending}
        onConfirm={() =>
          join.mutate(task.id, { onSuccess: () => setConfirmJoin(false) })
        }
      />

      <PaymentSheet
        visible={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        amountDue={due}
        loading={complete.isPending}
        onSubmit={(payment) =>
          complete.mutate(
            { orderId: task.id, payment },
            { onSuccess: () => setPaymentOpen(false) },
          )
        }
      />
    </>
  );
}
