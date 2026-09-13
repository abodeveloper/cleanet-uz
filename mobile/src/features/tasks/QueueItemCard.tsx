import { useRouter } from "expo-router";
import {
  CheckCircle2,
  Droplets,
  MapPin,
  Archive,
  Package,
  Percent,
  Ruler,
  RefreshCw,
  Sun,
  Undo2,
  UserPlus,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import {
  collectItemPhysicalLocations,
  physicalLocationLabelKey,
  type PhysicalLocationCode,
} from "@/modules/orders/utils/physical-locations";
import type { QueueItem } from "@/modules/orders";
import { resolveOrderHighlightTone } from "@/modules/orders/utils/order-highlight";
import {
  suggestExpressSlot,
  useDryingLocations,
  useCancelPackagingJoin,
  useCancelWashJoin,
  useCompletePackaging,
  useCompleteWash,
  useJoinPackaging,
  useJoinWash,
  useMeasureAndWash,
  useOrderFormData,
  useStartPackaging,
  useUndoPackagingComplete,
  useUndoPackagingStart,
  useUndoWashComplete,
  useUndoWashStart,
} from "@/modules/orders";
import { useCompanyFieldRules } from "@/modules/companies/hooks/useCompanyBranding";

const LOCATION_ICONS: Record<PhysicalLocationCode, LucideIcon> = {
  intake_location: MapPin,
  drying_location: Sun,
  packaging_rack: Archive,
  warehouse_location: Warehouse,
};
import {
  DryingLocationPicker,
  RackPicker,
} from "~/features/orders/SlotPicker";
import { isFieldRequired, isFieldVisible } from "~/lib/field-rules";
import { useTranslation, useLabels } from "~/i18n";
import { formatMoney, formatSqMeterLabel } from "~/lib/format";
import { formatShortId } from "~/lib/short-id";
import {
  resolveQueueOrderProgressView,
  resolveQueueLaborSide,
} from "@/modules/orders";
import {
  ActionRow,
  Badge,
  Button,
  Card,
  ConfirmSheet,
  Sheet,
  StatRow,
  StatPanel,
  Text,
  TextField,
} from "~/components/ui";
import { MeasureSheet } from "./MeasureSheet";
import { OrderItemProgress } from "./OrderItemProgress";
import { TaskCardOrderRef, TaskCardSubject } from "./TaskCardMeta";
import { TeamShareList } from "./TeamShareList";
import { OrderHighlightStrip } from "~/features/orders/OrderHighlightStrip";
import { WasherManagerSheet } from "./WasherManagerSheet";
import { useCurrentRole, useCurrentUser } from "~/stores/auth-store";
import { useThemeColors } from "~/theme/ThemeProvider";

type Stage = "queued" | "washing" | "queue" | "packaging" | "done";
type UndoKind =
  | "wash_start"
  | "wash_complete"
  | "wash_join"
  | "pack_start"
  | "pack_complete"
  | "pack_join";

/**
 * Sex navbatidagi buyum. Bosqichga qarab bitta asosiy amal ko'rinadi —
 * mobil ekranda tanlov qancha kam bo'lsa, xato ham shuncha kam.
 */
export function QueueItemCard({
  item,
  stage,
  role,
}: {
  item: QueueItem;
  stage: Stage;
  role: "washer" | "packager";
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const router = useRouter();
  const colors = useThemeColors();
  const fieldRules = useCompanyFieldRules();
  const currentRole = useCurrentRole();
  const user = useCurrentUser();
  const { data: formData } = useOrderFormData();

  const [measureOpen, setMeasureOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [confirmWash, setConfirmWash] = useState(false);
  const [confirmJoin, setConfirmJoin] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState<UndoKind | null>(null);
  const [packSheet, setPackSheet] = useState<null | "start" | "complete">(null);
  /**
   * `null` = odam hali tanlamagan — bunda buyumning o'z joyi, u ham
   * bo'lmasa BUYURTMANING boshqa buyumi turgan javon taklif qilinadi.
   * Taklif holatda saqlanmaydi: boshqa buyum qadoqlanganda u yangilanadi.
   */
  const [rackNumber, setRackNumber] = useState<string | null>(null);
  /** `null` = odam hali tanlamagan (javondagi bilan bir xil qoida). */
  const [dryingLocation, setDryingLocation] = useState<string | null>(null);

  const effectiveRack = rackNumber ?? item.rackNumber ?? item.orderRackNumber ?? "";
  /*
    QURITISH JOYI TAKLIFI: buyumning o'z joyi → buyurtmaning boshqa buyumi
    quriyotgan joy → tezkor/shoshilinch bo'lsa «tezkor uchun» ajratilgan
    joylardan eng bo'shi. Hech biri majburiy emas.
  */
  const { data: dryingMap } = useDryingLocations();
  const needsFastDrying =
    item.orderType === "express" || Boolean(item.orderIsUrgent);
  const dryingSuggestion =
    item.orderDryingLocation ??
    (needsFastDrying ? suggestExpressSlot(dryingMap) : "");
  const effectiveDrying =
    dryingLocation ?? item.dryingLocation ?? dryingSuggestion ?? "";

  const measureAndWash = useMeasureAndWash();
  const completeWash = useCompleteWash();
  const joinWash = useJoinWash();
  const undoWashStart = useUndoWashStart();
  const undoWashComplete = useUndoWashComplete();
  const cancelWashJoin = useCancelWashJoin();
  const startPackaging = useStartPackaging();
  const completePackaging = useCompletePackaging();
  const joinPackaging = useJoinPackaging();
  const undoPackagingStart = useUndoPackagingStart();
  const undoPackagingComplete = useUndoPackagingComplete();
  const cancelPackagingJoin = useCancelPackagingJoin();

  // Jamoani faqat asosiy yuvuvchi/qadoqlovchi yoki rahbar boshqaradi —
  // ulush ish haqiga aylanadi, uni har kim o'zgartira olmaydi.
  const canManageTeam =
    currentRole === "company_admin" ||
    currentRole === "manager" ||
    (role === "washer" ? Boolean(item.isLead) : Boolean(item.isPackLead));
  const teamMembers = [
    ...((role === "washer" ? item.washers : item.packagers) ?? []),
    ...(
      (role === "washer" ? item.pendingWashers : item.pendingPackagers) ?? []
    ).map((member) => ({ ...member, approved: false })),
  ];
  const teamOptions =
    (role === "washer" ? formData?.washers : formData?.packagers) ?? [];

  const rackVisible = isFieldVisible("packaging_rack", fieldRules);
  const rackRequired = isFieldRequired("packaging_rack", fieldRules);
  const dryingVisible = isFieldVisible("drying_location", fieldRules);
  const dryingRequired = isFieldRequired("drying_location", fieldRules);

  const measure = formatSqMeterLabel({
    width: item.width,
    length: item.length,
    area: item.unitType === "sq_meter" ? item.area : null,
  });

  const unitLabel = item.unitType ? serviceUnits[item.unitType] : null;
  const orderProgressView = resolveQueueOrderProgressView(
    item.orderItemProgress,
    resolveQueueLaborSide(item.itemStatus, role),
  );

  const isMine = role === "washer" ? item.isMyWash : item.isMyPackaging;
  const isPending =
    role === "washer" ? item.isMyPending : item.isMyPendingPackaging;
  const isLead = role === "washer" ? item.isLead : item.isPackLead;
  const isAdmin = currentRole === "company_admin";
  const actionItemId = item.orderItemId ?? item.id;
  const isWorkLogEntry = Boolean(item.workLogStatus);
  const showJoinHint =
    !isMine &&
    !isWorkLogEntry &&
    ((role === "washer" && stage === "washing") ||
      (role === "packager" && stage === "packaging"));

  const undoPending =
    undoWashStart.isPending ||
    undoWashComplete.isPending ||
    cancelWashJoin.isPending ||
    undoPackagingStart.isPending ||
    undoPackagingComplete.isPending ||
    cancelPackagingJoin.isPending;

  const locationEntries = collectItemPhysicalLocations(item, {
    itemStatus: item.itemStatus,
  });

  const cardTone = (() => {
    const highlight = resolveOrderHighlightTone({
      orderType: item.orderType,
      isUrgent: item.orderIsUrgent,
      status: item.itemStatus === "cancelled" ? "cancelled" : null,
    });
    if (highlight !== "default") return highlight;
    return item.isRewash ? "warning" : "default";
  })();

  return (
    <>
      <Card
        tone={cardTone}
        onPress={() => router.push(`/orders/${item.orderId}`)}
      >
        <OrderHighlightStrip
          orderType={item.orderType}
          isUrgent={item.orderIsUrgent}
          urgentReason={item.orderUrgentReason}
          status={item.itemStatus === "cancelled" ? "cancelled" : null}
        />
        <View className="flex-row items-start gap-3">
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-2">
              <Text variant="subheading">{formatShortId(item.shortId)}</Text>
              {item.isRewash ? (
                <Badge
                  label={t("tasks.fields.rewash")}
                  tone="warning"
                  icon={RefreshCw}
                />
              ) : null}
            </View>
            <TaskCardSubject
              serviceName={item.serviceName}
              unitLabel={unitLabel}
            />
            <TaskCardOrderRef
              orderNumber={item.orderNumber}
              customerName={item.customerFullName}
            />
            {orderProgressView ? (
              <OrderItemProgress view={orderProgressView} className="mt-1" />
            ) : null}
          </View>
          {locationEntries.length > 0 ? (
            <View className="gap-0.5">
              {locationEntries.map((entry) => {
                const LocIcon = LOCATION_ICONS[entry.code];
                return (
                <View key={entry.code} className="flex-row items-center gap-1">
                  <LocIcon size={13} color={colors.mutedForeground} />
                  <Text variant="caption" tone="muted">
                    {t(physicalLocationLabelKey(entry.code))}: {entry.value}
                  </Text>
                </View>
                );
              })}
            </View>
          ) : null}
        </View>

        <StatPanel className="mt-2">
          <StatRow
            icon={Ruler}
            iconTone="neutral"
            label={t("tasks.fields.dimensions")}
            value={measure || t("tasks.fields.measurePending")}
          />
          {role === "washer" && item.washers?.length ? (
            <>
              <StatRow
                icon={Droplets}
                iconTone="blue"
                label={
                  item.washers.length > 1
                    ? t("tasks.washers.countLabel", {
                        count: item.washers.length,
                      })
                    : t("orderDetail.fields.washer")
                }
                value={
                  <TeamShareList
                    members={item.washers}
                    fallbackName={item.workerName}
                  />
                }
              />
              {(() => {
                const mine = item.washers.find((w) => w.workerId === user?.id);
                const pct = mine ? Math.round(Number(mine.share) * 100) : 0;
                return mine && pct > 0 && pct < 100 ? (
                  <StatRow
                    icon={Percent}
                    iconTone="purple"
                    label={t("tasks.washers.myShare")}
                    value={`${pct}%`}
                  />
                ) : null;
              })()}
            </>
          ) : role === "washer" && item.workerName ? (
            <StatRow
              icon={Droplets}
              iconTone="blue"
              label={t("orderDetail.fields.washer")}
              value={item.workerName}
            />
          ) : null}
          {role === "packager" && item.packagers?.length ? (
            <>
              <StatRow
                icon={Package}
                iconTone="purple"
                label={
                  item.packagers.length > 1
                    ? t("tasks.packagers.countLabel", {
                        count: item.packagers.length,
                      })
                    : t("orderDetail.fields.packager")
                }
                value={
                  <TeamShareList
                    members={item.packagers}
                    fallbackName={item.packagerName}
                  />
                }
              />
              {(() => {
                const mine = item.packagers.find(
                  (p) => p.workerId === user?.id,
                );
                const pct = mine ? Math.round(Number(mine.share) * 100) : 0;
                return mine && pct > 0 && pct < 100 ? (
                  <StatRow
                    icon={Percent}
                    iconTone="purple"
                    label={t("tasks.washers.myShare")}
                    value={`${pct}%`}
                  />
                ) : null;
              })()}
            </>
          ) : role === "packager" && item.packagerName ? (
            <StatRow
              icon={Package}
              iconTone="purple"
              label={t("orderDetail.fields.packager")}
              value={item.packagerName}
            />
          ) : null}
          {item.unitPrice ? (
            <StatRow
              icon={Package}
              iconTone="purple"
              label={t("common.fields.price")}
              value={formatMoney(item.unitPrice)}
            />
          ) : null}
        </StatPanel>

        {showJoinHint ? (
          <Text variant="caption" tone="muted" className="mb-2">
            {role === "washer"
              ? t("tasks.queue.joinWashHint")
              : t("tasks.queue.joinPackagingHint")}
          </Text>
        ) : null}

        <ActionRow>
          {role === "washer" && stage === "queued" ? (
            <Button
              label={t("tasks.actions.startWash")}
              fullWidth
              haptic="medium"
              onPress={() => setMeasureOpen(true)}
            />
          ) : null}

          {role === "washer" && stage === "washing" && isMine ? (
            <>
              <Button
                label={
                  isLead || isAdmin
                    ? t("tasks.actions.undoWashStart")
                    : t("tasks.actions.cancelWashJoin")
                }
                icon={Undo2}
                variant="outline"
                fullWidth
                onPress={() =>
                  setConfirmUndo(isLead || isAdmin ? "wash_start" : "wash_join")
                }
              />
              <Button
                label={t("tasks.actions.completeWash")}
                icon={CheckCircle2}
                fullWidth
                haptic="success"
                disabled={dryingRequired && !effectiveDrying.trim()}
                onPress={() => setConfirmWash(true)}
              />
            </>
          ) : null}

          {role === "washer" && stage === "washing" && isPending ? (
            <Button
              label={t("tasks.actions.cancelWashJoin")}
              icon={Undo2}
              variant="outline"
              fullWidth
              onPress={() => setConfirmUndo("wash_join")}
            />
          ) : null}

          {role === "washer" && stage === "washing" && !isMine && !isPending ? (
            <Button
              label={t("tasks.actions.joinWash")}
              icon={UserPlus}
              variant="outline"
              fullWidth
              onPress={() => setConfirmJoin(true)}
            />
          ) : null}

          {role === "packager" && stage === "queue" ? (
            <Button
              label={t("tasks.actions.startPackaging")}
              icon={Package}
              fullWidth
              haptic="medium"
              onPress={() => setPackSheet("start")}
            />
          ) : null}

          {role === "packager" && stage === "packaging" && isMine ? (
            <>
              <Button
                label={
                  isLead || isAdmin
                    ? t("tasks.actions.undoPackagingStart")
                    : t("tasks.actions.cancelPackagingJoin")
                }
                icon={Undo2}
                variant="outline"
                fullWidth
                onPress={() =>
                  setConfirmUndo(isLead || isAdmin ? "pack_start" : "pack_join")
                }
              />
              <Button
                label={t("tasks.actions.completePackaging")}
                icon={CheckCircle2}
                fullWidth
                haptic="success"
                onPress={() => setPackSheet("complete")}
              />
            </>
          ) : null}

          {role === "packager" && stage === "packaging" && isPending ? (
            <Button
              label={t("tasks.actions.cancelPackagingJoin")}
              icon={Undo2}
              variant="outline"
              fullWidth
              onPress={() => setConfirmUndo("pack_join")}
            />
          ) : null}

          {role === "packager" &&
          stage === "packaging" &&
          !isMine &&
          !isPending ? (
            <Button
              label={t("tasks.actions.joinPackaging")}
              icon={UserPlus}
              variant="outline"
              fullWidth
              onPress={() => joinPackaging.mutate(item.id)}
            />
          ) : null}

          {stage === "done" &&
          item.workLogStatus === "counted" &&
          item.workLogRole === "washer" &&
          item.itemStatus === "washed" ? (
            <Button
              label={t("tasks.actions.undoWashComplete")}
              icon={Undo2}
              variant="outline"
              fullWidth
              onPress={() => setConfirmUndo("wash_complete")}
            />
          ) : null}

          {stage === "done" &&
          item.workLogStatus === "counted" &&
          item.workLogRole === "packager" &&
          item.itemStatus === "packaged" ? (
            <Button
              label={t("tasks.actions.undoPackagingComplete")}
              icon={Undo2}
              variant="outline"
              fullWidth
              onPress={() => setConfirmUndo("pack_complete")}
            />
          ) : null}

          {canManageTeam && teamOptions.length > 0 && !isWorkLogEntry ? (
            <Button
              label={t("tasks.washers.edit")}
              icon={Users}
              variant="outline"
              onPress={() => setTeamOpen(true)}
            />
          ) : null}
        </ActionRow>
      </Card>

      <WasherManagerSheet
        visible={teamOpen}
        onClose={() => setTeamOpen(false)}
        itemId={item.id}
        shortId={item.shortId}
        kind={role}
        members={teamMembers}
        options={teamOptions}
      />

      <MeasureSheet
        item={item}
        visible={measureOpen}
        loading={measureAndWash.isPending}
        onClose={() => setMeasureOpen(false)}
        onSubmit={(payload) => {
          measureAndWash.mutate(
            { itemId: item.id, ...payload },
            { onSuccess: () => setMeasureOpen(false) },
          );
        }}
      />

      {dryingVisible ? (
        <Sheet
          visible={confirmWash}
          onClose={() => setConfirmWash(false)}
          title={t("tasks.confirm.completeWashTitle")}
        >
          <Text variant="body" tone="muted" className="mb-4">
            {t("tasks.confirm.completeWashDesc")}
          </Text>
          <DryingLocationPicker
            label={t(physicalLocationLabelKey("drying_location"))}
            required={dryingRequired}
            value={effectiveDrying}
            onChange={setDryingLocation}
            suggestion={dryingSuggestion}
            suggestionHint={
              !item.orderDryingLocation && needsFastDrying && dryingSuggestion
                ? t("rackPicker.expressSuggested", { code: dryingSuggestion })
                : undefined
            }
            orderSlots={item.orderDryingSlots}
          />
          <Button
            label={t("tasks.actions.completeWash")}
            fullWidth
            haptic="success"
            loading={completeWash.isPending}
            disabled={dryingRequired && !effectiveDrying.trim()}
            className="mt-4"
            onPress={() =>
              completeWash.mutate(
                {
                  itemId: item.id,
                  dryingLocation: effectiveDrying.trim() || undefined,
                },
                { onSuccess: () => setConfirmWash(false) },
              )
            }
          />
        </Sheet>
      ) : (
        <ConfirmSheet
          visible={confirmWash}
          onClose={() => setConfirmWash(false)}
          onConfirm={() =>
            completeWash.mutate(
              { itemId: item.id },
              { onSuccess: () => setConfirmWash(false) },
            )
          }
          loading={completeWash.isPending}
          title={t("tasks.confirm.completeWashTitle")}
          description={t("tasks.confirm.completeWashDesc")}
          confirmLabel={t("tasks.actions.completeWash")}
        />
      )}

      <ConfirmSheet
        visible={confirmJoin}
        onClose={() => setConfirmJoin(false)}
        onConfirm={() =>
          joinWash.mutate(item.id, { onSuccess: () => setConfirmJoin(false) })
        }
        loading={joinWash.isPending}
        title={t("tasks.confirm.joinWashTitle")}
        description={t("tasks.confirm.joinWashDesc")}
        confirmLabel={t("tasks.actions.joinWash")}
      />

      <ConfirmSheet
        visible={confirmUndo != null}
        onClose={() => setConfirmUndo(null)}
        destructive
        loading={undoPending}
        title={
          confirmUndo === "wash_start"
            ? t("tasks.confirm.undoWashStartTitle")
            : confirmUndo === "wash_complete"
              ? t("tasks.confirm.undoWashCompleteTitle")
              : confirmUndo === "wash_join"
                ? t("tasks.confirm.cancelWashJoinTitle")
                : confirmUndo === "pack_start"
                  ? t("tasks.confirm.undoPackagingStartTitle")
                  : confirmUndo === "pack_complete"
                    ? t("tasks.confirm.undoPackagingCompleteTitle")
                    : t("tasks.confirm.cancelPackagingJoinTitle")
        }
        description={
          confirmUndo === "wash_start"
            ? t("tasks.confirm.undoWashStartDesc")
            : confirmUndo === "wash_complete"
              ? t("tasks.confirm.undoWashCompleteDesc")
              : confirmUndo === "wash_join"
                ? t("tasks.confirm.cancelWashJoinDesc")
                : confirmUndo === "pack_start"
                  ? t("tasks.confirm.undoPackagingStartDesc")
                  : confirmUndo === "pack_complete"
                    ? t("tasks.confirm.undoPackagingCompleteDesc")
                    : t("tasks.confirm.cancelPackagingJoinDesc")
        }
        confirmLabel={
          confirmUndo === "wash_start"
            ? t("tasks.actions.undoWashStart")
            : confirmUndo === "wash_complete"
              ? t("tasks.actions.undoWashComplete")
              : confirmUndo === "wash_join"
                ? t("tasks.actions.cancelWashJoin")
                : confirmUndo === "pack_start"
                  ? t("tasks.actions.undoPackagingStart")
                  : confirmUndo === "pack_complete"
                    ? t("tasks.actions.undoPackagingComplete")
                    : t("tasks.actions.cancelPackagingJoin")
        }
        onConfirm={() => {
          const kind = confirmUndo;
          if (!kind) return;
          const done = { onSuccess: () => setConfirmUndo(null) };
          if (kind === "wash_start") undoWashStart.mutate(actionItemId, done);
          else if (kind === "wash_complete")
            undoWashComplete.mutate(actionItemId, done);
          else if (kind === "wash_join")
            cancelWashJoin.mutate(actionItemId, done);
          else if (kind === "pack_start")
            undoPackagingStart.mutate(actionItemId, done);
          else if (kind === "pack_complete")
            undoPackagingComplete.mutate(actionItemId, done);
          else cancelPackagingJoin.mutate(actionItemId, done);
        }}
      />

      <Sheet
        visible={packSheet !== null}
        onClose={() => setPackSheet(null)}
        title={
          packSheet === "start"
            ? t("tasks.actions.startPackaging")
            : t("tasks.actions.completePackaging")
        }
        subtitle={`${item.shortId} · ${item.serviceName}`}
      >
        {rackVisible ? (
          <RackPicker
            label={t(physicalLocationLabelKey("packaging_rack"))}
            value={effectiveRack}
            onChange={setRackNumber}
            required={rackRequired && packSheet === "complete"}
            suggestion={item.orderRackNumber}
            orderSlots={item.orderRacks}
          />
        ) : (
          <Text variant="body" tone="muted">
            {packSheet === "start"
              ? t("tasks.queue.packageHint")
              : t("tasks.queue.packagingHint")}
          </Text>
        )}

        <Button
          label={t("common.actions.confirm")}
          size="lg"
          fullWidth
          haptic="success"
          loading={startPackaging.isPending || completePackaging.isPending}
          disabled={
            packSheet === "complete" && rackRequired && !effectiveRack.trim()
          }
          onPress={() => {
            const done = { onSuccess: () => setPackSheet(null) };
            if (packSheet === "start") {
              startPackaging.mutate(
                { itemId: item.id, rackNumber: effectiveRack.trim() || undefined },
                done,
              );
            } else {
              completePackaging.mutate(
                { itemId: item.id, rackNumber: effectiveRack.trim() || undefined },
                done,
              );
            }
          }}
        />
      </Sheet>
    </>
  );
}
