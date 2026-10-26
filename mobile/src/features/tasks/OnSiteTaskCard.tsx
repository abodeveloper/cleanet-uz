import { useRouter } from "expo-router";
import {
  Banknote,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Droplets,
  Handshake,
  MapPin,
  Navigation,
  Package,
  Percent,
  Play,
  Plus,
  RefreshCw,
  Smartphone,
  TicketPercent,
  Undo2,
  Users,
  Wallet,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import type { OnSiteTask, OnSiteTaskItem } from "@/modules/orders";
import { resolveOrderHighlightTone } from "@/modules/orders/utils/order-highlight";
import {
  isTerminalItemStatus,
  liveItems,
} from "@/modules/orders/utils/terminal-item";
import {
  useApproveOnSiteWasher,
  useClaimOnSite,
  useCompleteOnSite,
  useConfirmOnSiteEnRoute,
  useJoinOnSite,
  useReleaseOnSiteClaim,
  useUndoOnSiteEnRoute,
  useUndoOnSiteStartWork,
  useRejectOnSiteWasher,
  useAddOnSiteItems,
  useStartOnSiteRewashWork,
  useStartOnSiteWork,
} from "@/modules/orders";
import { useFormatDate, useTranslation } from "~/i18n";
import { formatMoney, formatSqMeterLabel } from "~/lib/format";
import { cn } from "~/lib/utils";
import { formatShortId } from "~/lib/short-id";
import {
  computeItemLineTotal,
  hasCustomUnitPrice,
  isOrderPricingIncomplete,
  isPricePending,
  needsPhysicalMeasure,
  resolveCatalogUnitPrice,
  resolveEffectiveUnitPrice,
} from "@/lib/order-pricing";
import {
  computeOrderDiscountBreakdown,
  resolveOrderDiscountInputs,
} from "@/lib/order-discount";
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
import { PickupLinesSheet } from "./PickupLinesSheet";
import { DefectSheet } from "./DriverTaskCard";
import { TeamShareList } from "./TeamShareList";
import { OrderHighlightStrip } from "~/features/orders/OrderHighlightStrip";
import { DefectGallery } from "~/features/orders/DefectGallery";
import {
  TerminalItemBadge,
  TerminalItemNote,
} from "~/features/orders/TerminalItemNote";
import { useCurrentUser } from "~/stores/auth-store";
import { useThemeColors } from "~/theme/ThemeProvider";

/**
 * Joyida yuvish vazifasi — mijoz manzilida bajariladi.
 * Oqim: navbatdan olish → yo'lga chiqish → yetib keldik →
 * buyum qo‘shish (ish jarayonida) → yakunlash.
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
    | null
    | "claim"
    | "enRoute"
    | "arrived"
    | "rewash"
    | "releaseClaim"
    | "undoEnRoute"
    | "undoStartWork"
  >(null);
  const [addItemsOpen, setAddItemsOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [confirmJoin, setConfirmJoin] = useState(false);
  const [editItem, setEditItem] = useState<CorrectableItem | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);
  const [defectItem, setDefectItem] = useState<OnSiteTaskItem | null>(null);

  const claim = useClaimOnSite();
  const releaseClaim = useReleaseOnSiteClaim();
  const enRoute = useConfirmOnSiteEnRoute();
  const undoEnRoute = useUndoOnSiteEnRoute();
  const undoStartWork = useUndoOnSiteStartWork();
  const addOnSiteItems = useAddOnSiteItems();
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
  const hasItems = (task.items ?? []).length > 0;
  // Yakunlash va buyum tahriri — jamoa a'zosiga; jamoani esa faqat
  // yetakchi o'zgartira oladi (web bilan bir xil qoida).
  const canComplete = stage === "working" && (isLead || isMyWash) && hasItems;
  const hasPendingMeasure = (task.items ?? []).some(
    (item) =>
      item.itemStatus !== "completed" &&
      needsPhysicalMeasure(item.service?.unitType ?? item.unitType, item.area),
  );
  const canManage = stage === "working" && isLead && hasItems;
  const canReleaseClaim = stage === "assigned";
  const canUndoEnRoute = stage === "en_route";
  const canAddItems = stage === "working" && isLead && hasItems;
  const canUndoStartWork = stage === "working" && isLead && !hasItems;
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
  const pricingIncomplete = isOrderPricingIncomplete(
    liveItems(task.items ?? []).map((item) => ({
      area: item.area,
      quantity: item.quantity,
      unitType: item.service?.unitType ?? item.unitType,
      servicePricePerUnit:
        item.service?.pricePerUnit ?? item.servicePricePerUnit,
    })),
  );
  const due = pricingIncomplete ? 0 : Math.max(0, total - paid - waived);
  const isRewashVisit = task.items?.some((item) => item.isRewash);
  const cardTone = (() => {
    // Tur ham, shoshilinch ham yo'q — faqat «bekor qilingan» ohangi qoladi.
    // Ustuvorlikni tashrif vaqti aytadi.
    const highlight = resolveOrderHighlightTone({ status: task.status });
    if (highlight !== "default") return highlight;
    return isRewashVisit ? "warning" : "default";
  })();

  return (
    <>
      <Card tone={cardTone} onPress={() => router.push(`/orders/${task.id}`)}>
        <OrderHighlightStrip status={task.status} />
        <View className="flex-row items-start gap-3">
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-2">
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
            <Text
              variant="subheading"
              tone={pricingIncomplete ? "muted" : "default"}
            >
              {pricingIncomplete
                ? t("orderDetail.pricing.totalPending")
                : formatMoney(total)}
            </Text>
            {!pricingIncomplete && due > 0 ? (
              <Text variant="caption" tone="destructive">
                {formatMoney(due)}
              </Text>
            ) : null}
          </View>
        </View>

        <TaskCardPhoneRow phone={task.customer?.phoneNumber} />

        <CustomerLocationBlock
          address={task.customer?.address}
          addressDetails={task.customer?.addressDetails}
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

        {/* Buyumlar — o'lchov, narx va nuqson ish jarayonida. */}
        {hasItems && stage !== "en_route" ? (
          <View className="mb-3 gap-3 rounded-xl bg-muted p-3">
            <Text variant="label" tone="muted" className="uppercase">
              {/* Son TIRIK buyumlar bo'yicha — chiqib ketgani sanalmaydi. */}
              {t("tasks.fields.items")} ({liveItems(task.items).length})
            </Text>
            {task.items.map((item) => {
              const service = onSitePricedService(item);
              const overrides = task.servicePriceOverrides;
              const pending = service
                ? isPricePending(
                    { area: item.area, quantity: item.quantity },
                    service,
                  )
                : false;
              const effective = resolveEffectiveUnitPrice(
                {
                  serviceId: item.service?.id ?? item.serviceId,
                  unitPrice: item.unitPrice,
                },
                service,
                overrides,
              );
              const catalog = service ? resolveCatalogUnitPrice(service) : null;
              const custom = service
                ? hasCustomUnitPrice(
                    {
                      serviceId: item.service?.id ?? item.serviceId,
                      unitPrice: item.unitPrice,
                    },
                    service,
                    overrides,
                  )
                : false;
              const agreed = Boolean(
                overrides?.some(
                  (row) =>
                    row.serviceId === (item.service?.id ?? item.serviceId) &&
                    row.unitPrice,
                ),
              );
              const lineTotal = computeItemLineTotal(
                {
                  serviceId: item.service?.id ?? item.serviceId,
                  unitPrice: item.unitPrice,
                  area: item.area,
                  quantity: item.quantity,
                },
                service,
                overrides,
              );
              const suffix = unitPriceSuffix(
                item.service?.unitType ?? item.unitType,
                t,
              );

              // Chiqib ketgan buyum qatordan yo'qolmaydi, lekin
              // tirikdan ajralib turadi va sababi yoziladi.
              const removed = isTerminalItemStatus(item.itemStatus);

              return (
                <View key={item.id} className="gap-1.5">
                  <View className="flex-row items-start gap-2">
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text
                        variant="bodyStrong"
                        numberOfLines={2}
                        className={cn(removed && "line-through opacity-60")}
                      >
                        {formatShortId(item.shortId)} ·{" "}
                        {item.service?.name ?? item.serviceName ?? "—"}
                      </Text>
                      {removed ? (
                        <View className="gap-1 py-0.5">
                          <TerminalItemBadge item={item} />
                          <TerminalItemNote item={item} />
                        </View>
                      ) : null}
                      <Text variant="caption" tone="muted">
                        {onSiteItemMeasure(item, t)}
                      </Text>
                      {pending ? (
                        <Text variant="caption" tone="muted">
                          {t("orderDetail.pricing.pendingMeasure")}
                        </Text>
                      ) : null}
                      {effective != null && (!pending || custom) ? (
                        <View className="flex-row flex-wrap items-center gap-1.5">
                          <Text variant="bodyStrong">
                            {formatMoney(effective)}
                            {suffix}
                          </Text>
                          {custom && catalog != null ? (
                            <Badge
                              label={
                                agreed
                                  ? t("orderDetail.pricing.agreedPrice")
                                  : t("orderDetail.pricing.washedPrice")
                              }
                              tone="neutral"
                              icon={agreed ? Handshake : undefined}
                            />
                          ) : null}
                        </View>
                      ) : pending && catalog != null && !custom ? (
                        <Text variant="caption" tone="muted">
                          {t("orderDetail.pricing.catalogHint", {
                            price: formatMoney(catalog),
                            unit: suffix,
                          })}
                        </Text>
                      ) : null}
                      {custom && catalog != null ? (
                        <Text
                          variant="caption"
                          tone="muted"
                          className="line-through"
                        >
                          {t("orderDetail.pricing.catalogPrice", {
                            price: formatMoney(catalog),
                          })}
                          {suffix}
                        </Text>
                      ) : null}
                    </View>
                    <View className="items-end gap-1">
                      <Text
                        variant="bodyStrong"
                        className={cn(removed && "line-through opacity-60")}
                      >
                        {pending || lineTotal == null
                          ? "—"
                          : formatMoney(lineTotal)}
                      </Text>
                      {removed ? (
                        <Text variant="caption" tone="muted">
                          {t("orderDetail.itemRemoval.state.notCounted")}
                        </Text>
                      ) : null}
                      {(item.defectPhotos?.length ?? 0) > 0 ||
                      item.defectNote ? (
                        <DefectGallery
                          photos={item.defectPhotos}
                          note={item.defectNote}
                        />
                      ) : null}
                      {canComplete ? (
                        <View className="items-end gap-1">
                          <Button
                            label={t("tasks.onSite.editItem.action")}
                            variant="ghost"
                            size="sm"
                            onPress={() => setEditItem(item)}
                          />
                          <Button
                            label={
                              (item.defectPhotos?.length ?? 0) > 0 ||
                              item.defectNote
                                ? t("orderDetail.correction.editDefect")
                                : t("tasks.driver.addDefect")
                            }
                            variant="ghost"
                            size="sm"
                            onPress={() => setDefectItem(item)}
                          />
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })}
            <OnSiteItemsTotals task={task} />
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

        {(canReleaseClaim ||
          canUndoEnRoute ||
          canUndoStartWork ||
          canAddItems) && (
          <View className="mb-2 gap-2">
            {canReleaseClaim ? (
              <Button
                label={t("tasks.onSite.actions.releaseClaim")}
                icon={Undo2}
                variant="outline"
                fullWidth
                onPress={() => setConfirm("releaseClaim")}
              />
            ) : null}
            {canUndoEnRoute ? (
              <Button
                label={t("tasks.onSite.actions.undoEnRoute")}
                icon={Undo2}
                variant="outline"
                fullWidth
                onPress={() => setConfirm("undoEnRoute")}
              />
            ) : null}
            {canUndoStartWork ? (
              <Button
                label={t("tasks.onSite.actions.undoStartWork")}
                icon={Undo2}
                variant="outline"
                fullWidth
                onPress={() => setConfirm("undoStartWork")}
              />
            ) : null}
            {canAddItems ? (
              <Button
                label={t("tasks.onSite.actions.addItems")}
                icon={Plus}
                variant="outline"
                fullWidth
                onPress={() => setAddItemsOpen(true)}
              />
            ) : null}
          </View>
        )}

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
                label={t("tasks.onSite.actions.arrived")}
                icon={MapPin}
                fullWidth
                haptic="medium"
                onPress={() => setConfirm("arrived")}
              />
            )
          ) : null}

          {stage === "working" && isLead && !hasItems ? (
            <Button
              label={t("tasks.onSite.actions.addItems")}
              icon={ClipboardList}
              fullWidth
              onPress={() => setAddItemsOpen(true)}
            />
          ) : null}

          {canComplete ? (
            <>
              <Button
                label={t("tasks.onSite.actions.complete")}
                icon={CheckCircle2}
                fullWidth
                haptic="success"
                loading={complete.isPending}
                disabled={hasPendingMeasure}
                onPress={() => setPaymentOpen(true)}
              />
              {hasPendingMeasure ? (
                <Text variant="caption" tone="warning">
                  {t("tasks.onSite.actions.completeNeedsMeasure")}
                </Text>
              ) : null}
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
        destructive={
          confirm === "releaseClaim" ||
          confirm === "undoEnRoute" ||
          confirm === "undoStartWork"
        }
        loading={
          claim.isPending ||
          releaseClaim.isPending ||
          enRoute.isPending ||
          startWork.isPending ||
          undoEnRoute.isPending ||
          undoStartWork.isPending ||
          startRewash.isPending ||
          complete.isPending
        }
        title={
          confirm === "claim"
            ? t("tasks.confirm.claimTitle")
            : confirm === "releaseClaim"
              ? t("tasks.confirm.releaseOnSiteClaimTitle")
              : confirm === "undoEnRoute"
                ? t("tasks.confirm.undoOnSiteEnRouteTitle")
                : confirm === "undoStartWork"
                  ? t("tasks.confirm.undoOnSiteStartWorkTitle")
                  : confirm === "arrived"
                    ? t("tasks.confirm.onSiteArrivedTitle")
                    : confirm === "rewash"
                      ? t("tasks.onSite.actions.startRewashWork")
                      : t("tasks.confirm.enRouteTitle")
        }
        description={
          confirm === "claim"
            ? t("tasks.confirm.claimDesc")
            : confirm === "releaseClaim"
              ? t("tasks.confirm.releaseOnSiteClaimDesc")
              : confirm === "undoEnRoute"
                ? t("tasks.confirm.undoOnSiteEnRouteDesc")
                : confirm === "undoStartWork"
                  ? t("tasks.confirm.undoOnSiteStartWorkDesc")
                  : confirm === "arrived"
                    ? t("tasks.confirm.onSiteArrivedDesc")
                    : confirm === "rewash"
                      ? t("tasks.onSite.rewashBannerBody")
                      : t("tasks.confirm.enRouteDesc")
        }
        confirmLabel={
          confirm === "releaseClaim"
            ? t("tasks.onSite.actions.releaseClaim")
            : confirm === "undoEnRoute"
              ? t("tasks.onSite.actions.undoEnRoute")
              : confirm === "undoStartWork"
                ? t("tasks.onSite.actions.undoStartWork")
                : confirm === "arrived"
                  ? t("tasks.onSite.actions.arrived")
                  : undefined
        }
        onConfirm={() => {
          const done = { onSuccess: () => setConfirm(null) };
          if (confirm === "claim") claim.mutate(task.id, done);
          else if (confirm === "enRoute") enRoute.mutate(task.id, done);
          else if (confirm === "arrived")
            startWork.mutate({ orderId: task.id }, done);
          else if (confirm === "releaseClaim")
            releaseClaim.mutate(task.id, done);
          else if (confirm === "undoEnRoute") undoEnRoute.mutate(task.id, done);
          else if (confirm === "undoStartWork")
            undoStartWork.mutate(task.id, done);
          else if (confirm === "rewash")
            startRewash.mutate({ orderId: task.id }, done);
        }}
      />

      <PickupLinesSheet
        visible={addItemsOpen}
        onClose={() => setAddItemsOpen(false)}
        loading={addOnSiteItems.isPending}
        title={t("tasks.onSite.addItemsDialog.title")}
        subtitle={t("tasks.onSite.addItemsDialog.description")}
        submitLabel={t("orderDetail.addItems.submit")}
        variant="on_site"
        servicePriceOverrides={task.servicePriceOverrides}
        onSubmit={(lines) =>
          addOnSiteItems.mutate(
            { orderId: task.id, lines },
            { onSuccess: () => setAddItemsOpen(false) },
          )
        }
      />

      <DefectSheet item={defectItem} onClose={() => setDefectItem(null)} />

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
          orderId={task.id}
          serviceAddressOverride={Boolean(
            task.customer.serviceAddressOverride,
          )}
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
        orderId={task.id}
        existingOnlinePayment={task.pendingOnlinePayment}
        customerPhone={task.customer?.phoneNumber}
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

type OnSiteItem = OnSiteTask["items"][number];

function onSitePricedService(item: OnSiteItem) {
  const unitType = item.service?.unitType ?? item.unitType;
  const pricePerUnit = item.service?.pricePerUnit;
  if (!unitType || pricePerUnit == null || pricePerUnit === "")
    return undefined;
  return { pricePerUnit, unitType };
}

function onSiteItemMeasure(
  item: OnSiteItem,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  const unitType = item.service?.unitType ?? item.unitType;
  if (unitType === "piece") {
    return t("tasks.fields.pieceCount", { count: item.quantity ?? 1 });
  }
  if (unitType === "kg") {
    return item.area ? `${item.area} kg` : t("tasks.fields.measurePending");
  }
  return (
    formatSqMeterLabel({
      width: item.width,
      length: item.length,
      area: item.area,
    }) || t("tasks.fields.measurePending")
  );
}

function unitPriceSuffix(
  unitType: string | null | undefined,
  t: (key: string) => string,
) {
  if (unitType === "sq_meter") return ` ${t("orderDetail.pricing.perSqm")}`;
  if (unitType === "piece") return ` ${t("orderDetail.pricing.perPiece")}`;
  if (unitType === "kg") return ` ${t("orderDetail.pricing.perKg")}`;
  return "";
}

function OnSiteItemsTotals({ task }: { task: OnSiteTask }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const overrides = task.servicePriceOverrides;
  const live = liveItems(task.items ?? []);
  const pricingIncomplete = isOrderPricingIncomplete(
    live.map((item) => ({
      area: item.area,
      quantity: item.quantity,
      unitType: item.service?.unitType ?? item.unitType,
      servicePricePerUnit:
        item.service?.pricePerUnit ?? item.servicePricePerUnit,
    })),
  );
  const subtotal = live.reduce((sum, item) => {
    const line = computeItemLineTotal(
      {
        serviceId: item.service?.id ?? item.serviceId,
        unitPrice: item.unitPrice,
        area: item.area,
        quantity: item.quantity,
      },
      onSitePricedService(item),
      overrides,
    );
    return sum + (line ?? 0);
  }, 0);
  const { percent, amount } = resolveOrderDiscountInputs({
    discountType: task.discountType,
    discountPercent: task.discountPercent,
    discountValue: task.discountValue,
  });
  const { percentDeduction, amountDeduction } = computeOrderDiscountBreakdown(
    subtotal,
    percent,
    amount,
  );
  const showBreakdown = !pricingIncomplete && (percent > 0 || amount > 0);
  const paid = Number(task.paidAmount ?? 0);
  const waived = Number(task.waivedAmount ?? 0);
  const paidCash = Number(task.paidCashAmount ?? 0);
  const paidClick = Number(task.paidClickAmount ?? 0);
  const displayTotal = Number(task.totalAmount ?? subtotal);
  const remaining =
    !pricingIncomplete && Number.isFinite(displayTotal)
      ? Math.max(0, displayTotal - paid - waived)
      : null;
  const showPaidTotal = paid > 0.009;
  const showPaidCash = paidCash > 0.009;
  const showPaidClick = paidClick > 0.009;
  const showDue =
    remaining != null && (showPaidTotal || waived > 0.009 || remaining > 0.009);

  return (
    <View className="gap-1 border-t border-border/50 pt-2">
      {showBreakdown ? (
        <View className="flex-row items-center justify-between gap-2">
          <Text variant="caption" tone="muted">
            {t("orderDetail.fields.subtotal")}
          </Text>
          <Text variant="caption" tone="muted">
            {formatMoney(subtotal)}
          </Text>
        </View>
      ) : null}
      {showBreakdown && percent > 0 ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
            <Percent size={14} color={colors.success} />
            <Text variant="caption" tone="success">
              {t("orderDetail.discount.percent", { value: String(percent) })}
            </Text>
          </View>
          <Text variant="caption" tone="success">
            {percentDeduction > 0.009
              ? `−${formatMoney(percentDeduction)}`
              : "—"}
          </Text>
        </View>
      ) : null}
      {showBreakdown && amount > 0 ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
            <TicketPercent size={14} color={colors.success} />
            <Text variant="caption" tone="success">
              {t("orderDetail.discount.amount", {
                amount: formatMoney(amount),
              })}
            </Text>
          </View>
          <Text variant="caption" tone="success">
            −{formatMoney(amountDeduction > 0.009 ? amountDeduction : amount)}
          </Text>
        </View>
      ) : null}
      <View className="flex-row items-center justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
          <Wallet size={14} color={colors.mutedForeground} />
          <Text variant="bodyStrong">{t("common.fields.totalAmount")}</Text>
        </View>
        <Text
          variant="bodyStrong"
          tone={pricingIncomplete ? "muted" : "default"}
        >
          {pricingIncomplete
            ? t("orderDetail.pricing.totalPending")
            : formatMoney(task.totalAmount ?? subtotal)}
        </Text>
      </View>
      {showPaidTotal ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
            <CheckCircle2 size={14} color={colors.info} />
            <Text variant="caption" tone="primary">
              {t("tasks.driver.paidTotalLabel")}
            </Text>
          </View>
          <Text variant="caption" tone="primary">
            −{formatMoney(paid)}
          </Text>
        </View>
      ) : null}
      {showPaidCash ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
            <Banknote size={14} color={colors.info} />
            <Text variant="caption" tone="primary">
              {t("tasks.driver.paidCashLabel")}
            </Text>
          </View>
          <Text variant="caption" tone="primary">
            −{formatMoney(paidCash)}
          </Text>
        </View>
      ) : null}
      {showPaidClick ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
            <Smartphone size={14} color={colors.info} />
            <Text variant="caption" tone="primary">
              {t("tasks.driver.paidClickLabel")}
            </Text>
          </View>
          <Text variant="caption" tone="primary">
            −{formatMoney(paidClick)}
          </Text>
        </View>
      ) : null}
      {waived > 0.009 ? (
        <View className="flex-row items-center justify-between gap-2">
          <Text variant="caption" tone="muted">
            {t("common.fields.waived")}
          </Text>
          <Text variant="caption" tone="muted">
            −{formatMoney(waived)}
          </Text>
        </View>
      ) : null}
      {showDue && remaining != null ? (
        <View className="flex-row items-center justify-between gap-2">
          <Text
            variant="bodyStrong"
            className="text-amber-800 dark:text-amber-300"
          >
            {t("tasks.driver.amountDue")}
          </Text>
          <Text
            variant="bodyStrong"
            className="text-amber-800 dark:text-amber-300"
          >
            {formatMoney(remaining)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
