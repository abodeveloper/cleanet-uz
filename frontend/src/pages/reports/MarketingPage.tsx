import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Archive,
  ArchiveRestore,
  Copy,
  Link2,
  Megaphone,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { InfoCallout, LoadingState, PageHeader } from '@/components/common';
import {
  DateRangeFilter,
  type DateRangeValue,
} from '@/components/common/DateRangeFilter';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { PhoneInput } from '@/components/ui/phone-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { formatPhoneOrDash } from '@/lib/phone';
import { useAuthStore } from '@/stores/auth-store';
import {
  MARKETING_CHANNELS,
  campaignsTotals,
  useAddSpend,
  useCampaignSpends,
  useCampaigns,
  useLinkAd,
  useRemoveSpend,
  useUnlinkedAds,
  useSaveCampaign,
  type CampaignRow,
  type MarketingChannel,
} from '@/modules/marketing';

/**
 * «Reklama» — har reklamaga bot havolasi (QR bilan) va ixtiyoriy alohida
 * telefon raqam; natija: bosganlar → murojaat → buyurtma → tushum, sarf va
 * bitta buyurtma narxi. Avval XULOSA so'z bilan, keyin jadval.
 */
export function MarketingPage() {
  const { t } = useTranslation();
  const isOwner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const [range, setRange] = useState<DateRangeValue>({
    period: 'last30',
    dateFrom: '',
    dateTo: '',
  });
  const { data, isLoading } = useCampaigns(range);
  const [editing, setEditing] = useState<CampaignRow | 'new' | null>(null);
  const [linkOf, setLinkOf] = useState<CampaignRow | null>(null);
  const [spendOf, setSpendOf] = useState<CampaignRow | null>(null);
  const save = useSaveCampaign();

  const totals = data ? campaignsTotals(data.campaigns) : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('marketing.title')}
        description={t('marketing.description')}
        icon={Megaphone}
        action={
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            <DateRangeFilter value={range} onChange={setRange} variant="solid" />
            {isOwner ? (
              <Button onClick={() => setEditing('new')}>
                <Plus size={16} />
                {t('marketing.actions.add')}
              </Button>
            ) : null}
          </div>
        }
      />

      {isLoading || !data || !totals ? (
        <LoadingState kind="data" />
      ) : (
        <>
          {!data.botUsername ? (
            <InfoCallout tone="warning" title={t('marketing.noBot.title')}>
              {t('marketing.noBot.description')}
            </InfoCallout>
          ) : null}

          <UnlinkedAdsCard campaigns={data.campaigns} canLink={isOwner} />

          <Card>
            <CardContent className="space-y-1 p-4">
              {data.campaigns.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('marketing.empty')}</p>
              ) : (
                <>
                  <p className="text-base font-semibold">
                    {t('marketing.verdict', {
                      requests: totals.requests,
                      orders: totals.converted,
                      revenue: formatMoney(totals.revenue),
                    })}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {totals.spend > 0
                      ? totals.converted > 0
                        ? t('marketing.verdictSpend', {
                            spend: formatMoney(totals.spend),
                            perOrder: formatMoney(Math.round(totals.spend / totals.converted)),
                          })
                        : t('marketing.verdictSpendNoOrders', {
                            spend: formatMoney(totals.spend),
                          })
                      : t('marketing.verdictNoSpend')}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t('marketing.organic', {
                      requests: data.organic.requests,
                      orders: data.organic.converted,
                    })}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          {data.campaigns.length ? (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('marketing.cols.name')}</TableHead>
                      <TableHead className="text-right">{t('marketing.cols.visits')}</TableHead>
                      <TableHead className="text-right">{t('marketing.cols.requests')}</TableHead>
                      <TableHead className="text-right">{t('marketing.cols.orders')}</TableHead>
                      <TableHead className="text-right">{t('marketing.cols.revenue')}</TableHead>
                      <TableHead className="text-right">{t('marketing.cols.spend')}</TableHead>
                      <TableHead className="text-right">{t('marketing.cols.perOrder')}</TableHead>
                      <TableHead className="w-10" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.campaigns.map((c) => (
                      <TableRow key={c.id} className={c.archived ? 'opacity-60' : undefined}>
                        <TableCell className="min-w-[200px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{c.name}</span>
                            <Badge variant="muted">{t(`marketing.channels.${c.channel}`)}</Badge>
                            {c.archived ? (
                              <Badge variant="muted">{t('marketing.archived')}</Badge>
                            ) : null}
                          </div>
                          {c.phoneNumber ? (
                            <p className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
                              <Phone className="size-3" />
                              {formatPhoneOrDash(c.phoneNumber)}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{c.visits}</TableCell>
                        <TableCell className="text-right tabular-nums">{c.requests}</TableCell>
                        <TableCell className="text-right tabular-nums">{c.converted}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatMoney(c.revenue)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {c.spend ? formatMoney(c.spend) : '—'}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {c.costPerOrder != null ? formatMoney(c.costPerOrder) : '—'}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" aria-label={t('common.fields.actions')}>
                                <MoreHorizontal className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setLinkOf(c)}>
                                <Link2 className="size-4" />
                                {t('marketing.actions.link')}
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setSpendOf(c)}>
                                <Wallet className="size-4" />
                                {t('marketing.actions.spend')}
                              </DropdownMenuItem>
                              {isOwner ? (
                                <>
                                  <DropdownMenuItem onClick={() => setEditing(c)}>
                                    <Pencil className="size-4" />
                                    {t('common.actions.edit')}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() =>
                                      save.mutate({ id: c.id, archived: !c.archived })
                                    }
                                  >
                                    {c.archived ? (
                                      <ArchiveRestore className="size-4" />
                                    ) : (
                                      <Archive className="size-4" />
                                    )}
                                    {c.archived
                                      ? t('marketing.actions.unarchive')
                                      : t('marketing.actions.archive')}
                                  </DropdownMenuItem>
                                </>
                              ) : null}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}
          <p className="text-xs text-muted-foreground">{t('marketing.howItWorks')}</p>
        </>
      )}

      {editing ? (
        <CampaignDialog
          campaign={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {linkOf ? <LinkDialog campaign={linkOf} onClose={() => setLinkOf(null)} /> : null}
      {spendOf ? (
        <SpendDialog campaign={spendOf} canEdit={isOwner} onClose={() => setSpendOf(null)} />
      ) : null}
    </div>
  );
}

function CampaignDialog({
  campaign,
  onClose,
}: {
  campaign: CampaignRow | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveCampaign();
  const [name, setName] = useState(campaign?.name ?? '');
  const [channel, setChannel] = useState<MarketingChannel>(campaign?.channel ?? 'instagram');
  const [phone, setPhone] = useState(campaign?.phoneNumber ?? '');

  const submit = async () => {
    await save.mutateAsync({
      id: campaign?.id,
      name: name.trim(),
      channel,
      phoneNumber: phone.replace(/\D/g, '').length > 3 ? phone : null,
    });
    toast.success(t('marketing.toast.saved'));
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {campaign ? t('marketing.form.editTitle') : t('marketing.form.newTitle')}
          </DialogTitle>
          <DialogDescription>{t('marketing.form.description')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {t('marketing.form.name')}
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              placeholder={t('marketing.form.namePlaceholder')}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {t('marketing.form.channel')}
            </label>
            <Select value={channel} onValueChange={(v) => setChannel(v as MarketingChannel)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MARKETING_CHANNELS.map((c) => (
                  <SelectItem key={c} value={c}>
                    {t(`marketing.channels.${c}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {t('marketing.form.phone')}
            </label>
            <PhoneInput value={phone} onChange={setPhone} />
            <p className="mt-1 text-xs text-muted-foreground">{t('marketing.form.phoneHint')}</p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            disabled={name.trim().length < 2 || save.isPending}
            onClick={() => void submit()}
          >
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinkDialog({ campaign, onClose }: { campaign: CampaignRow; onClose: () => void }) {
  const { t } = useTranslation();
  const copy = async () => {
    if (!campaign.link) return;
    await navigator.clipboard.writeText(campaign.link);
    toast.success(t('marketing.toast.copied'));
  };
  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{campaign.name}</DialogTitle>
          <DialogDescription>{t('marketing.link.description')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          {campaign.link ? (
            <>
              <div className="flex justify-center rounded-lg bg-white p-4">
                <QRCodeSVG value={campaign.link} size={180} />
              </div>
              <div className="flex items-center gap-2">
                <Input readOnly value={campaign.link} className="font-mono text-xs" />
                <Button variant="outline" onClick={() => void copy()}>
                  <Copy className="size-4" />
                  {t('marketing.link.copy')}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t('marketing.link.hint')}</p>
            </>
          ) : (
            <InfoCallout tone="warning">{t('marketing.noBot.description')}</InfoCallout>
          )}
          {campaign.phoneNumber ? (
            <p className="text-sm">
              {t('marketing.link.phone', { phone: formatPhoneOrDash(campaign.phoneNumber) })}
            </p>
          ) : null}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function SpendDialog({
  campaign,
  canEdit,
  onClose,
}: {
  campaign: CampaignRow;
  canEdit: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { data: spends } = useCampaignSpends(campaign.id);
  const add = useAddSpend();
  const remove = useRemoveSpend();
  // Toshkent bugungi sanasi — bir marta, render paytida emas.
  const [today] = useState(() =>
    new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10),
  );
  const [day, setDay] = useState(today);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const value = Number(amount.replace(/\D/g, ''));

  const submit = async () => {
    await add.mutateAsync({ id: campaign.id, spentOn: day, amount: value, note: note.trim() || undefined });
    setAmount('');
    setNote('');
    toast.success(t('marketing.toast.spendAdded'));
  };

  return (
    <Dialog open onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('marketing.spend.title', { name: campaign.name })}</DialogTitle>
          <DialogDescription>{t('marketing.spend.description')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          {canEdit ? (
            <div className="grid gap-2 sm:grid-cols-[auto_1fr]">
              <Input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} />
              <MoneyInput value={amount} onChange={setAmount} placeholder={t('marketing.spend.amount')} />
              <Input
                className="sm:col-span-2"
                value={note}
                maxLength={255}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('marketing.spend.note')}
              />
              <Button
                className="sm:col-span-2"
                disabled={!value || !day || add.isPending}
                onClick={() => void submit()}
              >
                <Plus className="size-4" />
                {t('marketing.spend.add')}
              </Button>
            </div>
          ) : null}
          {spends?.length ? (
            <ul className="divide-y divide-border/60 text-sm">
              {spends.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="font-medium tabular-nums">{formatMoney(s.amount)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateAbsolute(s.spentOn)}
                      {s.note ? ` · ${s.note}` : ''}
                    </p>
                  </div>
                  {canEdit ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('common.actions.delete')}
                      onClick={() => remove.mutate({ id: campaign.id, spendId: s.id })}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t('marketing.spend.empty')}</p>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Instagram «Xabar yozish» reklamasidan kelgan Direct'lar, reklamasi hali
 * tanilmagan (2026-11-20). Meta har reklamaga ID beradi — rahbar uni bir
 * marta reklamaga bog'laydi, avvalgi va keyingi murojaatlar shu reklamaga
 * yoziladi. Tizim taxmin qilmaydi.
 */
function UnlinkedAdsCard({
  campaigns,
  canLink,
}: {
  campaigns: CampaignRow[];
  canLink: boolean;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { data } = useUnlinkedAds();
  const link = useLinkAd();
  const [choice, setChoice] = useState<Record<string, string>>({});
  if (!data?.length) return null;
  const active = campaigns.filter((c) => !c.archived);
  return (
    <InfoCallout tone="info" title={t('marketing.unlinkedAds.title')}>
      <p className="mb-2">{t('marketing.unlinkedAds.hint')}</p>
      <ul className="grid gap-2">
        {data.map((ad) => (
          <li key={ad.adId} className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs">ID {ad.adId}</span>
            <span className="text-muted-foreground">
              · {t('marketing.unlinkedAds.requests', { count: ad.requests })} ·{' '}
              {formatDate(ad.lastAt)}
            </span>
            {canLink && active.length ? (
              <span className="flex items-center gap-1.5">
                <select
                  className="h-8 rounded-md border border-border bg-background px-2 text-sm"
                  value={choice[ad.adId] ?? ''}
                  onChange={(e) => setChoice((c) => ({ ...c, [ad.adId]: e.target.value }))}
                  aria-label={t('marketing.unlinkedAds.pick')}
                >
                  <option value="">{t('marketing.unlinkedAds.pick')}</option>
                  {active.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  disabled={!choice[ad.adId] || link.isPending}
                  onClick={() => link.mutate({ campaignId: choice[ad.adId], adId: ad.adId })}
                >
                  {t('marketing.unlinkedAds.link')}
                </Button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </InfoCallout>
  );
}

