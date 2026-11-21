import { ChevronDown, UserRound } from "lucide-react";
import { useState } from "react";
import { appToast } from "@/lib/app-toast";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslation } from "@/i18n";
import { useAuthStore } from "@/stores/auth-store";
import {
  useAssignOrderRequest,
  useOrderRequestAssignees,
  useReleaseOrderRequest,
  type OrderRequest,
} from "@/modules/order-requests";

/**
 * Murojaatning MAS'ULI — bitta qator va bitta menyu (2026-11-20): ilgari
 * «Mas'ul: siz · Bo'shatish» chipi va alohida «Boshqa xodimga berish» tugmasi
 * yonma-yon turardi. Menyuda: bo'shatish (o'ziniki bo'lsa) va boshqa xodimga
 * berish. «Olish» — asosiy tugma («Keyingi qadam»), bu yerda takrorlanmaydi.
 * Operator faqat o'z yoki mas'ulsiz murojaatini beradi (serverda ham),
 * rahbar va menejer — istalganini. Oluvchiga xabar boradi.
 */
export function RequestOwnerMenu({
  request,
  canWork,
}: {
  request: OrderRequest;
  canWork: boolean;
}) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user);
  const [open, setOpen] = useState(false);
  const { data: people } = useOrderRequestAssignees(open);
  const assign = useAssignOrderRequest();
  const release = useReleaseOrderRequest();
  const ownerId = request.owner?.id ?? null;
  const mine = !!ownerId && ownerId === me?.id;
  const name = request.owner
    ? mine
      ? t("orderRequests.inbox.owner.me", {
          name: request.owner.fullName ?? "—",
        })
      : (request.owner.fullName ?? "—")
    : t("orderRequests.inbox.unassigned");
  const canAssign =
    canWork &&
    request.status === "pending" &&
    !(me?.role === "operator" && ownerId && ownerId !== me.id);
  const run = async (p: Promise<unknown>, done?: string) => {
    try {
      await p;
      if (done) appToast.success(done);
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : String(err));
    }
  };
  const label = (
    <span className="text-xs text-muted-foreground">
      {t("orderRequests.inbox.owner.label")}
    </span>
  );
  if (!canAssign) {
    return (
      <div className="flex items-center justify-between gap-2 text-sm">
        {label}
        <span className="inline-flex items-center gap-1.5 font-medium">
          <UserRound className="size-3.5 text-muted-foreground" />
          {name}
        </span>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      {label}
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1.5 px-2 font-medium"
          >
            <UserRound className="size-3.5 text-muted-foreground" />
            <span className="max-w-[10rem] truncate">{name}</span>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="max-h-80 w-56 overflow-y-auto"
        >
          {mine ? (
            <>
              <DropdownMenuItem
                disabled={release.isPending}
                onSelect={() => void run(release.mutateAsync(request.id))}
              >
                {t("orderRequests.inbox.owner.release")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : null}
          <DropdownMenuLabel>
            {t("orderRequests.assign.title")}
          </DropdownMenuLabel>
          {(people ?? [])
            .filter((p) => p.id !== ownerId)
            .map((p) => (
              <DropdownMenuItem
                key={p.id}
                disabled={assign.isPending}
                onSelect={() =>
                  void run(
                    assign.mutateAsync({ id: request.id, userId: p.id }),
                    t("orderRequests.assign.done"),
                  )
                }
              >
                <span className="flex-1">{p.fullName}</span>
                <span className="text-xs text-muted-foreground">
                  {t(`roles.${p.role}`)}
                </span>
              </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/**
 * Bir nechta murojaatni birdan boshqa xodimga berish (rahbar, menejer;
 * smena tugadi, operator kasal). Har biri oddiy «berish» yo'lidan —
 * qoida va xabar bir xil; biri yiqilsa qolgani to'xtamaydi, natija aytiladi.
 */
export function BulkAssignBar({
  ids,
  onDone,
  onCancel,
}: {
  ids: string[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data: people } = useOrderRequestAssignees(open);
  const assign = useAssignOrderRequest();
  const [busy, setBusy] = useState(false);
  const run = async (userId: string) => {
    setBusy(true);
    let ok = 0;
    let lastError = "";
    for (const id of ids) {
      try {
        await assign.mutateAsync({ id, userId });
        ok += 1;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }
    setBusy(false);
    if (ok) appToast.success(t("orderRequests.inbox.bulk.done", { count: ok }));
    if (ok < ids.length) {
      appToast.error(
        t("orderRequests.inbox.bulk.failed", {
          count: ids.length - ok,
          reason: lastError,
        }),
      );
    }
    onDone();
  };
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1 text-xs font-medium">
        {t("orderRequests.inbox.bulk.picked", { count: ids.length })}
      </span>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button size="sm" className="h-7" disabled={!ids.length || busy}>
            {t("orderRequests.inbox.bulk.assign")}
            <ChevronDown className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="max-h-80 w-56 overflow-y-auto"
        >
          <DropdownMenuLabel>
            {t("orderRequests.assign.title")}
          </DropdownMenuLabel>
          {(people ?? []).map((p) => (
            <DropdownMenuItem
              key={p.id}
              disabled={busy}
              onSelect={() => void run(p.id)}
            >
              <span className="flex-1">{p.fullName}</span>
              <span className="text-xs text-muted-foreground">
                {t(`roles.${p.role}`)}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        size="sm"
        variant="ghost"
        className="h-7"
        onClick={onCancel}
        disabled={busy}
      >
        {t("orderRequests.inbox.bulk.cancel")}
      </Button>
    </div>
  );
}
