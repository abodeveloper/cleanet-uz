import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  MoreVertical,
  Pencil,
  Send,
  Wallet,
} from 'lucide-react';
import { MetricCard } from '@/pages/dashboard/_components';
import { BackButton, DetailHeader, InfoCallout, LoadingState } from '@/components/common';
import { ClickSettlementDialog } from '@/components/finance/ClickSettlementDialog';
import { MoneyCardDialog } from '@/components/finance/MoneyCardDialog';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { MoneyOpeningDialog } from '@/components/finance/MoneyOpeningDialog';
import { MoneyTransferDialog } from '@/components/finance/MoneyTransferDialog';
import { isCashPlace, PLACE_ICON } from '@/components/finance/place-visual';
import { PlaceMovementsList } from '@/components/finance/PlaceMovementsList';
import { HeroChip, MoneyHero, heroPrimaryButton } from '@/components/finance/MoneyHero';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import {
  moneyPlaceLabel,
  sortMoneyPlaces,
  useMoneyPlaces,
  usePlaceStatement,
  type PlaceStatementPeriod,
  isMerchantPlace,
} from '@/modules/money';
import { useAuthStore } from '@/stores/auth-store';

const PERIODS: PlaceStatementPeriod[] = ['today', 'last7', 'thisMonth', 'thisYear'];

/**
 * Kassa tarixi (`/finance/cashboxes/:id`) — «bu pul bu yerga qanday kelib
 * qoldi?».
 *
 * «Kassalar» faqat qoldiqni ko'rsatardi: kassasida 750 000 so'm turgan
 * kassir uning qaysi to'lovlardan yig'ilganini hech qayerdan bila
 * olmasdi. Bu sahifa qoldiqni HARAKATLARGA yoyadi: har qatorda nima
 * bo'ldi, kim qildi, qancha va shundan keyin qancha qoldi. Eng yuqoridagi
 * qatorning «Qoldiq» ustuni kartadagi balans bilan mos keladi — ikkalasi
 * ham daftardan.
 *
 * Kassaga oid sozlash amallari (boshlang'ich qoldiq, kartani tahrirlash)
 * ham SHU yerda: ro'yxatdagi har qatorga osilganda ular asosiy raqamni
 * ko'mib tashlardi.
 */
export function CashboxDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const isAdmin = useAuthStore((s) => s.user?.role) === 'company_admin';
  const [period, setPeriod] = useState<PlaceStatementPeriod>('thisMonth');
  const { data, isLoading, isFetching } = usePlaceStatement(id, period);
  const { data: places } = useMoneyPlaces();
  const [sendOpen, setSendOpen] = useState(false);
  const [openingOpen, setOpeningOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [clickOpen, setClickOpen] = useState(false);

  const sorted = sortMoneyPlaces(places ?? []);
  const place = sorted.find((p) => p.id === id) ?? null;
  const name = (p: Parameters<typeof moneyPlaceLabel>[0]) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
  if (isLoading || !data) {
    return (
      <div className="space-y-5">
        <BackButton to="/finance/cashboxes" label={t('cashboxes.detail.back')} />
        <LoadingState kind="data" />
      </div>
    );
  }

  const kind = data.place.kind;
  const balance = Number(data.balance);
  const negative = balance < -0.005 && isCashPlace(kind);
  const pendingOut = Number(place?.pendingOut ?? 0);
  const pendingIn = Number(place?.pendingIn ?? 0);
  const openingBalance = Number(place?.openingBalance ?? 0);
  const canOpening = isAdmin && place?.openingBalance != null;
  const canEdit = isAdmin && (kind === 'card' || (kind === 'cash_drawer' && !!data.place.name));

  return (
    <div className="space-y-5">
      <DetailHeader
        back={{ to: '/finance/cashboxes', label: t('cashboxes.detail.back') }}
        title={name(data.place)}
        // Qisqa izoh (bir qator) — uzun tushuntirish «Qanday ishlaydi?» panelida;
        // sarlavha ostidagi ikki qatorli matn sahifani og'irlashtirardi.
        description={t(`cashboxes.short.${shortKindKey(data.place)}`)}
        icon={PLACE_ICON[kind]}
        actions={
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            <span className="sm:hidden"><StaffGuideButton now={{ cashier: null, owner: null }} money compact /></span>
            <span className="max-sm:hidden"><StaffGuideButton now={{ cashier: null, owner: null }} money /></span>
            {/* Sozlash amallari — kamdan-kam kerak bo'ladi, shuning uchun
                «⋯» ichida. Boshlang'ich qoldiq BIR MARTALIK sozlash: u tepada
                doim turganda har kuni ko'rinadigan, ma'nosi noaniq tushuncha
                bo'lib qolardi. Kiritilgach u faqat tarixda — o'z sanasidagi
                bitta qator. */}
            {canEdit || canOpening ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="icon" aria-label={t('cashboxes.detail.settings')}>
                    <MoreVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {canEdit ? (
                    <DropdownMenuItem onClick={() => setCardOpen(true)}>
                      <Pencil className="size-4" />
                      {kind === 'card' ? t('cashboxes.card.editTitle') : t('cashboxes.drawer.editTitle')}
                    </DropdownMenuItem>
                  ) : null}
                  {canOpening ? (
                    <DropdownMenuItem onClick={() => setOpeningOpen(true)}>
                      <Wallet className="size-4" />
                      {openingBalance > 0 ? t('cashboxes.opening.edit') : t('cashboxes.opening.set')}
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        }
      />

      <MoneyHero
        icon={PLACE_ICON[kind]}
        label={t('cashboxes.detail.balance')}
        amount={formatMoney(balance)}
        amountTone={negative ? 'warn' : 'default'}
        meta={
          <>
            {pendingOut > 0 ? <HeroChip label={t('cashboxes.pendingOut', { amount: formatMoney(pendingOut) })} /> : null}
            {pendingIn > 0 ? <HeroChip label={t('cashboxes.pendingIn', { amount: formatMoney(pendingIn) })} /> : null}
          </>
        }
        actions={
          <>
            {isAdmin && isMerchantPlace(kind) ? (
              <Button type="button" className={heroPrimaryButton} onClick={() => setClickOpen(true)}>
                <Landmark className="size-4" />
                {t('cashboxes.click.action')}
              </Button>
            ) : (sorted.find((p) => p.id === data.place.id)?.canTransferFrom ??
                data.place.canSend) && !isMerchantPlace(kind) ? (
              <Button type="button" className={heroPrimaryButton} onClick={() => setSendOpen(true)}>
                <Send className="size-4" />
                {t('cashboxes.send')}
              </Button>
            ) : null}
          </>
        }
      />
      {negative ? (
        <InfoCallout tone="warning">
          {isAdmin ? `${t('cashboxes.negative')} ${t('cashboxes.negativeAdmin')}` : t('cashboxes.negative')}
        </InfoCallout>
      ) : null}

      <Card className={cn('overflow-hidden', isFetching && 'opacity-80')}>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold">{t('cashboxes.detail.title')}</h2>
            </div>
            <div className="flex rounded-lg bg-muted p-0.5 text-xs">
              {PERIODS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium transition-colors',
                    p === period ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground',
                  )}
                >
                  {t(`cashboxes.detail.period.${p}`)}
                </button>
              ))}
            </div>
          </div>

          {/* Davr bir qatorda: boshida → kirdi → chiqdi → oxirida. */}
          {/* Davr: boshida → kirdi → chiqdi → oxirida — umumiy `MetricCard`. */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              icon={Wallet}
              label={t('cashboxes.detail.opening')}
              value={<span className="text-xl font-semibold tabular-nums">{formatMoney(Number(data.opening))}</span>}
            />
            <MetricCard
              icon={ArrowDownLeft}
              tone="green"
              label={t('cashboxes.detail.totalIn')}
              value={
                <span className="text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {signed(Number(data.totalIn), '+')}
                </span>
              }
            />
            <MetricCard
              icon={ArrowUpRight}
              tone="red"
              label={t('cashboxes.detail.totalOut')}
              value={
                <span className="text-xl font-semibold tabular-nums text-destructive">
                  {signed(Number(data.totalOut), '−')}
                </span>
              }
            />
            <MetricCard
              icon={PLACE_ICON[kind]}
              tone="teal"
              label={t('cashboxes.detail.closing')}
              value={<span className="text-xl font-semibold tabular-nums">{formatMoney(Number(data.closing))}</span>}
            />
          </div>
        </CardContent>

        <PlaceMovementsList rows={data.rows} empty={t('cashboxes.detail.empty')} />
        {data.truncated ? (
          <p className="border-t px-6 py-3 text-xs text-muted-foreground">
            {t('cashboxes.detail.truncated')}
          </p>
        ) : null}
      </Card>

      <MoneyTransferDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        places={sorted}
        fromId={data.place.id}
      />
      <MoneyOpeningDialog place={openingOpen ? place : null} onClose={() => setOpeningOpen(false)} />
      <MoneyCardDialog
        open={cardOpen}
        onOpenChange={setCardOpen}
        card={place}
        kind={kind === 'card' ? 'card' : 'cash_drawer'}
      />
      <ClickSettlementDialog
        open={clickOpen}
        onOpenChange={setClickOpen}
        balance={balance}
        kind={kind === 'rahmat' ? 'rahmat' : 'click'}
      />
    </div>
  );
}

/** Nol summaga ishora qo'yilmaydi — «+0 so'm» o'qilmaydi. */
function signed(n: number, sign: '+' | '−') {
  return n > 0.005 ? `${sign}${formatMoney(n)}` : formatMoney(0);
}

/** Kartadagi qisqa izoh kaliti bilan bir xil (`CashboxesPage` → `shortKey`). */
function shortKindKey(p: { kind: string; name?: string | null; userId: string | null }): string {
  if (p.kind === 'cash_drawer') return p.name || p.userId ? 'drawer' : 'main';
  return p.kind === 'owner_cash' ? 'owner' : p.kind;
}
