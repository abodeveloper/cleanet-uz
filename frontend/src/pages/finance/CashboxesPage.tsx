import { useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BriefcaseBusiness,
  CreditCard,
  Pencil,
  Plus,
  Banknote,
  Check,
  Clock,
  History,
  Inbox,
  Landmark,
  Loader2,
  Lock,
  Wallet,
  Send,
  Smartphone,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  InfoCallout,
  LoadingState,
  PageHeader,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { CashboxDebts } from '@/components/finance/CashboxDebts';
import { ClickSettlementDialog } from '@/components/finance/ClickSettlementDialog';
import { LedgerHealth } from '@/components/finance/LedgerHealth';
import { MoneyCardDialog } from '@/components/finance/MoneyCardDialog';
import { MoneyOpeningDialog } from '@/components/finance/MoneyOpeningDialog';
import { MoneyTransferDialog } from '@/components/finance/MoneyTransferDialog';
import { SectionHeading } from '@/pages/dashboard/_components';
import { useAuthStore } from '@/stores/auth-store';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import {
  moneyPlaceLabel,
  sortMoneyPlaces,
  useCancelMoneyTransfer,
  useConfirmMoneyTransfer,
  useMoneyPlaces,
  useMoneyTransfers,
  useRejectMoneyTransfer,
  type MoneyPlace,
  type MoneyPlaceKind,
  type MoneyPlaceRef,
  type MoneyTransfer,
} from '@/modules/money';

const TABS = ['pending', 'history'] as const;
type Tab = (typeof TABS)[number];

const KIND_ICON: Record<MoneyPlaceKind, LucideIcon> = {
  cash_drawer: Banknote,
  owner_cash: BriefcaseBusiness,
  bank: Landmark,
  card: CreditCard,
  click: Smartphone,
};
const KIND_TONE: Record<MoneyPlaceKind, string> = {
  cash_drawer: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
  owner_cash: 'bg-primary/10 text-primary',
  bank: 'bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400',
  card: 'bg-violet-100 text-violet-600 dark:bg-violet-950/40 dark:text-violet-400',
  click: 'bg-sky-100 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400',
};

/**
 * «Kassalar» (`/finance/cashboxes`) — pul JISMONAN kimda turgani.
 *
 * Ilgari daftardagi naqd korxona bo'yicha bitta edi: kassirdan rahbarga
 * topshirilgan pul «Inkassatsiya» bo'lib bankka yozilardi, rahbar
 * kassirga mayda pul bergani esa umuman yozilmasdi. Endi har naqd
 * harakati bajargan odamning kassasiga tushadi, kassalar orasidagi
 * o'tkazma esa ikki tomonlama tasdiqlanadi (haydovchi topshirishi bilan
 * bir xil): tepada — SIZGA kelgan, qabul qilinishi kerak bo'lgan pul.
 */
export function CashboxesPage() {
  const { t } = useTranslation();
  const { data: places, isLoading } = useMoneyPlaces();
  const { data: pending = [] } = useMoneyTransfers('pending');
  const [tab, setTab] = useUrlTabs<Tab>('tab', TABS, 'pending');
  const { data: history = [] } = useMoneyTransfers('history', tab === 'history');
  const [dialog, setDialog] = useState<{ fromId: string | null; toId?: string } | null>(null);
  const [opening, setOpening] = useState<MoneyPlace | null>(null);
  const [rejecting, setRejecting] = useState<MoneyTransfer | null>(null);
  // Karta oynasi: `null` — yopiq, `{card: null}` — yangi karta.
  const [cardDialog, setCardDialog] = useState<{ card: MoneyPlace | null } | null>(null);
  const isAdmin = useAuthStore((s) => s.user?.role) === 'company_admin';
  const [clickOpen, setClickOpen] = useState(false);

  const sorted = sortMoneyPlaces(places ?? []);
  // Balansi ko'rinmaydigan Click hisobi — kassirga hech narsa aytmaydi:
  // unga pul topshirib ham bo'lmaydi, ichini ko'rib ham. Karta chizilmaydi.
  const visible = sorted.filter((p) => !(p.kind === 'click' && p.balance == null));
  const groups = (['cash', 'nonCash'] as const)
    .map((key) => ({
      key,
      places: visible.filter((p) => isCashPlace(p.kind) === (key === 'cash')),
    }))
    .filter((g) => g.places.length);
  const sum = (list: MoneyPlace[]) => list.reduce((s, p) => s + Number(p.balance ?? 0), 0);
  // Jami faqat HAMMA balans ko'ringanda (rahbar) — aks holda yig'indi
  // yarim bo'lib, «korxonada shuncha pul bor» degan yolg'on raqam chiqardi.
  const showTotal = visible.length > 1 && visible.every((p) => p.balance != null);
  const inTransit = visible.reduce((s, p) => s + Number(p.pendingOut ?? 0), 0);
  const incoming = pending.filter((tr) => tr.canConfirm);
  const canSendAny = sorted.some((p) => p.canSend && p.kind !== 'click');

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('cashboxes.title')}
        description={t('cashboxes.description')}
        icon={ArrowLeftRight}
        action={
          canSendAny || isAdmin ? (
            <div className="flex flex-wrap gap-2">
              {isAdmin ? (
                <Button type="button" variant="outline" onClick={() => setCardDialog({ card: null })}>
                  <Plus className="size-4" />
                  {t('cashboxes.card.add')}
                </Button>
              ) : null}
              {canSendAny ? (
                <Button type="button" onClick={() => setDialog({ fromId: null })}>
                  <Send className="size-4" />
                  {t('cashboxes.send')}
                </Button>
              ) : null}
            </div>
          ) : undefined
        }
      />

      {incoming.length ? (
        <Card className="border-amber-300/70 dark:border-amber-500/40">
          <CardContent className="space-y-3 p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Inbox className="size-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-sm font-semibold">
                {t('cashboxes.incoming.title', { count: incoming.length })}
              </h2>
            </div>
            <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
              {incoming.map((tr) => (
                <IncomingRow key={tr.id} transfer={tr} onReject={() => setRejecting(tr)} />
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {isLoading ? (
        <LoadingState />
      ) : (
        <>
          {showTotal ? (
            <Card className="overflow-hidden border-primary/25 bg-gradient-to-br from-primary/10 to-primary/5 dark:border-primary/30 dark:from-primary/15 dark:to-primary/5">
              <CardContent className="flex flex-wrap items-center gap-x-10 gap-y-4 p-5 sm:p-6">
                <div className="flex items-center gap-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#002a30] text-white shadow-sm dark:bg-primary dark:text-primary-foreground">
                    <Wallet className="size-6" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-foreground/70">{t('cashboxes.total.title')}</p>
                    <p className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight sm:text-3xl">
                      {formatMoney(sum(visible))}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-8 gap-y-2">
                  {groups.map((g) => (
                    <div key={g.key}>
                      <p className="text-xs text-muted-foreground">{t(`cashboxes.total.${g.key}`)}</p>
                      <p className="text-base font-semibold tabular-nums">{formatMoney(sum(g.places))}</p>
                    </div>
                  ))}
                </div>
                {inTransit > 0 ? (
                  <p className="w-full text-xs text-muted-foreground">
                    {t('cashboxes.total.inTransit', { amount: formatMoney(inTransit) })}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {groups.map((g) => (
            <section key={g.key} className="space-y-3">
              <SectionHeading>{t(`cashboxes.group.${g.key}`)}</SectionHeading>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {g.places.map((p) => (
                  <PlaceCard
                    key={p.id}
                    place={p}
                    isAdmin={isAdmin}
                    onSend={() => setDialog({ fromId: p.id })}
                    onSendTo={
                      !p.canSend && canSendAny && p.kind !== 'click'
                        ? () => setDialog({ fromId: null, toId: p.id })
                        : undefined
                    }
                    onEdit={isAdmin && p.kind === 'card' ? () => setCardDialog({ card: p }) : undefined}
                    onSettle={isAdmin && p.kind === 'click' ? () => setClickOpen(true) : undefined}
                    onOpening={p.openingBalance != null ? () => setOpening(p) : undefined}
                  />
                ))}
              </div>
            </section>
          ))}
          {isAdmin ? <CashboxDebts /> : null}
        </>
      )}

      <SectionHeading>{t('cashboxes.transfersTitle')}</SectionHeading>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="pending" className={segmentTabsTrigger}>
              <Clock className="size-4 shrink-0 opacity-70" />
              {t('cashboxes.tabs.pending')}
              {pending.length ? (
                <span className={segmentTabsCountBadge}>{pending.length}</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="history" className={segmentTabsTrigger}>
              <History className="size-4 shrink-0 opacity-70" />
              {t('cashboxes.tabs.history')}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      <TransfersTable rows={tab === 'pending' ? pending : history} pending={tab === 'pending'} />

      {isAdmin ? <LedgerHealth /> : null}

      <MoneyTransferDialog
        open={!!dialog}
        onOpenChange={(o) => !o && setDialog(null)}
        places={sorted}
        fromId={dialog?.fromId ?? null}
        toId={dialog?.toId ?? null}
      />
      <MoneyOpeningDialog place={opening} onClose={() => setOpening(null)} />
      <RejectDialog transfer={rejecting} onClose={() => setRejecting(null)} />
      <ClickSettlementDialog
        open={clickOpen}
        onOpenChange={setClickOpen}
        balance={(() => {
          const b = sorted.find((p) => p.kind === 'click')?.balance;
          return b != null ? Number(b) : null;
        })()}
      />
      <MoneyCardDialog
        open={!!cardDialog}
        onOpenChange={(o) => !o && setCardDialog(null)}
        card={cardDialog?.card ?? null}
      />
    </div>
  );
}

/** Naqd (kassalar) ↔ naqdsiz (bank, karta, Click) — sahifa shu ikki guruhga bo'linadi. */
function isCashPlace(kind: MoneyPlaceKind) {
  return kind === 'cash_drawer' || kind === 'owner_cash';
}

function usePlaceName() {
  const { t } = useTranslation();
  return (p: { kind: MoneyPlaceKind; userName: string | null }) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
}

function PlaceCard({
  place: p,
  isAdmin,
  onSend,
  onSendTo,
  onEdit,
  onSettle,
  onOpening,
}: {
  place: MoneyPlace;
  isAdmin: boolean;
  onSend: () => void;
  /** Balansi yopiq kassa: yagona ma'noli amal — unga pul topshirish. */
  onSendTo?: () => void;
  /** Faqat rahbarda va faqat Click hisobida — «Bankka tushdi». */
  onSettle?: () => void;
  /** Faqat rahbarda va faqat kartada. */
  onEdit?: () => void;
  /** Faqat rahbarda (Click'dan tashqari) — boshlang'ich qoldiq. */
  onOpening?: () => void;
}) {
  const { t } = useTranslation();
  const name = usePlaceName();
  const Icon = p.kind === 'cash_drawer' && p.userId && !p.mine ? UserRound : KIND_ICON[p.kind];
  const balance = p.balance != null ? Number(p.balance) : null;
  const pendingOut = Number(p.pendingOut ?? 0);
  const pendingIn = Number(p.pendingIn ?? 0);
  const openingAmount = Number(p.openingBalance ?? 0);
  // Naqd kassa manfiy bo'lolmaydi — bu har doim hisobdagi bo'shliq belgisi.
  const negative = balance != null && balance < -0.005 && isCashPlace(p.kind);
  const action = onSettle ? (
    // Click'dan pul faqat bankka tushadi (komissiyasi bilan) — oddiy
    // «Topshirish» emas, tushum oynasi.
    <Button type="button" variant="outline" size="sm" onClick={onSettle}>
      <Landmark className="size-3.5" />
      {t('cashboxes.click.action')}
    </Button>
  ) : p.canSend ? (
    <Button type="button" variant="outline" size="sm" onClick={onSend}>
      <Send className="size-3.5" />
      {t('cashboxes.sendFrom')}
    </Button>
  ) : onSendTo ? (
    <Button type="button" variant="outline" size="sm" onClick={onSendTo}>
      <Send className="size-3.5" />
      {t('cashboxes.sendTo')}
    </Button>
  ) : null;
  return (
    <Card className={cn(p.mine && 'border-primary/40')}>
      <CardContent className="flex h-full flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', KIND_TONE[p.kind])}>
            <Icon className="size-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={name(p)}>{name(p)}</p>
            <p className="truncate text-xs text-muted-foreground">
              {p.kind === 'card' && p.userName
                ? t('cashboxes.card.heldBy', { name: p.userName })
                : t(`cashboxes.kindHint.${p.kind}`)}
            </p>
          </div>
          {p.mine ? <Badge variant="info">{t('cashboxes.mine')}</Badge> : null}
          {onEdit ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-mr-1 -mt-1 size-8"
              onClick={onEdit}
              aria-label={t('cashboxes.card.editTitle')}
            >
              <Pencil className="size-3.5" />
            </Button>
          ) : null}
        </div>

        {balance != null ? (
          <p
            className={cn(
              'text-2xl font-bold tabular-nums tracking-tight',
              negative && 'text-destructive',
            )}
          >
            {formatMoney(balance)}
          </p>
        ) : (
          <p className="flex items-center gap-1.5 py-1.5 text-sm text-muted-foreground">
            <Lock className="size-3.5" />
            {t('cashboxes.hiddenBalance')}
          </p>
        )}

        {pendingOut > 0 || pendingIn > 0 || (onOpening && openingAmount > 0) ? (
          <div className="space-y-0.5 text-xs text-muted-foreground">
            {pendingOut > 0 ? (
              <p>{t('cashboxes.pendingOut', { amount: formatMoney(pendingOut) })}</p>
            ) : null}
            {pendingIn > 0 ? (
              <p>{t('cashboxes.pendingIn', { amount: formatMoney(pendingIn) })}</p>
            ) : null}
            {/* Kiritilgan bo'lsa — qatorning o'zi tahrir tugmasi: alohida
                qator va alohida tugma bir narsani ikki marta aytardi. */}
            {onOpening && openingAmount > 0 ? (
              <button
                type="button"
                onClick={onOpening}
                className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline"
              >
                {t('cashboxes.opening.line', { amount: formatMoney(openingAmount) })}
                <Pencil className="size-3" />
              </button>
            ) : null}
          </div>
        ) : null}

        {negative ? (
          <InfoCallout tone="warning" size="sm">
            {isAdmin
              ? `${t('cashboxes.negative')} ${t('cashboxes.negativeAdmin')}`
              : t('cashboxes.negative')}
          </InfoCallout>
        ) : null}

        {action || (onOpening && openingAmount <= 0) ? (
          // Amallar har doim kartaning tagida, bir chiziqda — kartalar
          // qatorida tugmalar har xil balandlikda «sakrab» turmasin.
          <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/60 pt-3">
            {action ?? <span />}
            {onOpening && openingAmount <= 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-mr-2 text-xs text-muted-foreground"
                onClick={onOpening}
              >
                {t('cashboxes.opening.action')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Route({ from, to }: { from: MoneyPlaceRef; to: MoneyPlaceRef }) {
  const name = usePlaceName();
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span>{name(from)}</span>
      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
      <span>{name(to)}</span>
    </span>
  );
}

function IncomingRow({ transfer: tr, onReject }: { transfer: MoneyTransfer; onReject: () => void }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const confirm = useConfirmMoneyTransfer();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-base font-semibold tabular-nums">{formatMoney(Number(tr.amount))}</p>
        <p className="text-sm"><Route from={tr.from} to={tr.to} /></p>
        <p className="text-xs text-muted-foreground">
          {[tr.createdByName, formatDateTime(tr.createdAt), tr.note].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onReject} disabled={confirm.isPending}>
          <X className="size-3.5" />
          {t('cashboxes.reject')}
        </Button>
        <Button type="button" size="sm" onClick={() => confirm.mutate(tr.id)} disabled={confirm.isPending}>
          {confirm.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          {t('cashboxes.confirm')}
        </Button>
      </div>
    </li>
  );
}

const STATUS_VARIANT = {
  pending: 'warning',
  confirmed: 'success',
  rejected: 'danger',
  cancelled: 'muted',
} as const;

function TransfersTable({ rows, pending }: { rows: MoneyTransfer[]; pending: boolean }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const cancel = useCancelMoneyTransfer();
  if (!rows.length) {
    return (
      <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        {pending ? t('cashboxes.emptyPending') : t('cashboxes.emptyHistory')}
      </p>
    );
  }
  return (
    <>
    {/* Telefonda besh ustunli jadval sig'maydi — o'rniga ro'yxat. */}
    <ul className="space-y-2 sm:hidden">
      {rows.map((tr) => (
        <li key={tr.id}>
          <Card>
            <CardContent className="space-y-1.5 p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-base font-semibold tabular-nums">{formatMoney(Number(tr.amount))}</p>
                <Badge variant={STATUS_VARIANT[tr.status]}>{t(`cashboxes.status.${tr.status}`)}</Badge>
              </div>
              <p className="text-sm"><Route from={tr.from} to={tr.to} /></p>
              <p className="text-xs text-muted-foreground">
                {[tr.createdByName, formatDateTime(tr.createdAt), tr.note].filter(Boolean).join(' · ')}
              </p>
              {tr.resolvedByName && tr.status !== 'pending' ? (
                <p className="text-xs text-muted-foreground">
                  {[t(`cashboxes.resolvedBy.${tr.status}`, { name: tr.resolvedByName }), tr.resolveNote]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              ) : null}
              {pending && tr.canCancel ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate(tr.id)}
                >
                  {t('cashboxes.cancel')}
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
    <Card className="hidden sm:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('cashboxes.col.date')}</TableHead>
            <TableHead>{t('cashboxes.col.route')}</TableHead>
            <TableHead className="text-right">{t('cashboxes.col.amount')}</TableHead>
            <TableHead>{t('cashboxes.col.by')}</TableHead>
            <TableHead>{t('cashboxes.col.status')}</TableHead>
            {pending ? <TableHead /> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((tr) => (
            <TableRow key={tr.id}>
              <TableCell className="whitespace-nowrap text-sm">{formatDateTime(tr.createdAt)}</TableCell>
              <TableCell className="text-sm">
                <Route from={tr.from} to={tr.to} />
                {tr.note ? <p className="text-xs text-muted-foreground">{tr.note}</p> : null}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                {formatMoney(Number(tr.amount))}
              </TableCell>
              <TableCell className="text-sm">
                <p>{tr.createdByName ?? '—'}</p>
                {tr.resolvedByName && tr.status !== 'pending' ? (
                  <p className="text-xs text-muted-foreground">
                    {t(`cashboxes.resolvedBy.${tr.status}`, { name: tr.resolvedByName })}
                  </p>
                ) : null}
              </TableCell>
              <TableCell>
                <Badge variant={STATUS_VARIANT[tr.status]}>{t(`cashboxes.status.${tr.status}`)}</Badge>
                {tr.resolveNote ? (
                  <p className="mt-1 text-xs text-muted-foreground">{tr.resolveNote}</p>
                ) : null}
              </TableCell>
              {pending ? (
                <TableCell className="text-right">
                  {tr.canCancel ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={cancel.isPending}
                      onClick={() => cancel.mutate(tr.id)}
                    >
                      {t('cashboxes.cancel')}
                    </Button>
                  ) : null}
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
    </>
  );
}

function RejectDialog({ transfer, onClose }: { transfer: MoneyTransfer | null; onClose: () => void }) {
  const { t } = useTranslation();
  const reject = useRejectMoneyTransfer();
  const [note, setNote] = useState('');
  return (
    <Dialog open={!!transfer} onOpenChange={(o) => { if (!o) { setNote(''); onClose(); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cashboxes.rejectTitle')}</DialogTitle>
          <DialogDescription>
            {transfer ? t('cashboxes.rejectDesc', { amount: formatMoney(Number(transfer.amount)) }) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('cashboxes.rejectPlaceholder')}
            autoFocus
          />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={reject.isPending}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={reject.isPending}
            onClick={() =>
              transfer &&
              reject.mutate(
                { id: transfer.id, note: note.trim() || undefined },
                { onSuccess: () => { setNote(''); onClose(); } },
              )
            }
          >
            {reject.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('cashboxes.reject')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
