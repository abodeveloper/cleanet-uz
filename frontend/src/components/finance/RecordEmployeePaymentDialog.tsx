import { MoneyPlaceOptionLabel } from '@/components/finance/MoneyPlaceOptionLabel';
import { useState, type ComponentType } from 'react';
import { CalendarCheck2, Info, Loader2, LogOut, Receipt, ShieldCheck, Wallet } from 'lucide-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  useRecordPayment,
  useUpdatePayment,
  needsOwnerApproval,
  type PaymentType,
} from '@/modules/payroll';
import { useTranslation, useFormatDate } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import { todayIso } from '@/modules/payroll/open-period';
import { hasAdvance } from '@/modules/payroll/account-statement';
import { allowedPaymentKinds, splitSalaryPayment } from '@/modules/payroll/payment-kinds';
import { InfoCallout } from '@/components/common';
import { useAuthStore } from '@/stores/auth-store';
import {
  defaultMoneySource as defaultSource,
  sortMoneyPlaces,
  useMoneyPlaces,
  type MoneyPlace,
  isMerchantPlace,
} from '@/modules/money';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export interface EditablePayment {
  id: string;
  amount: string;
  type: PaymentType;
  note: string | null;
}

interface RecordEmployeePaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workerId: string;
  workerName: string;
  /** Kassirga kassir bersa — rahbar tasdig'i kerak (`needsOwnerApproval`). */
  workerRole?: string;
  balance: number;
  reimbursable: number;
  /** Berilsa — tahrirlash rejimi. */
  payment?: EditablePayment | null;
  /**
   * Cho'ntak chiqimi qatoridan ochilganda — tayyor tur va summa.
   * Summani chaqiruvchi NAVBAT bo'yicha hisoblaydi (eski xarajat
   * birinchi qoplanadi), shuning uchun bu yerda qayta hisoblanmaydi.
   */
  prefill?: { type: PaymentType; amount: number } | null;
  /**
   * Xodim ishdan ketgan (oxirgi ish kuni) — qoldiq YAKUNIY hisob: avans
   * yo'q, butun qoldiq hozir beriladi, to'lov kunini kutish shart emas.
   */
  leftOn?: string | null;
  /**
   * Xodimning to'lov ritmi (maosh turidan). Oylikchida to'lov kunidan
   * oldingi pul — AVANS, to'lov kunida — oylik; kunlikda — ish haqi.
   * Berilmasa (eski chaqiruv) — kunlikdek.
   */
  payout?: {
    rhythm: string;
    salaried?: boolean;
    nextDay: string | null;
    /** Korxona jadvali: haftalikda kun (1 = dushanba), oylikda sana. */
    weekday?: number;
    dayOfMonth?: number;
    /**
     * Oylikchida «Oylik» deb HOZIR beriladigan summa (o'tgan oy uchun
     * qolgani). Undan ko'pi server tomonidan AVANS bo'lib yoziladi.
     * Berilmasa (eski chaqiruv) — bo'linish oldindan aytilmaydi.
     */
    due?: number | null;
    /**
     * BUGUN beriladigan summa — hali muddati kelmagan qismlar (joriy oy
     * okladi, joriy hafta ish haqi) ayirilgan. Taklif shu; berilmasa qoldiq.
     */
    payable?: number | null;
    /** Pul qismlari — ish haqi bor-yo'qligi tur nomini hal qiladi. */
    components?: { kind: 'base' | 'work' }[];
  } | null;
}

export function RecordEmployeePaymentDialog({
  open,
  onOpenChange,
  workerId,
  workerName,
  workerRole,
  balance,
  reimbursable,
  payment,
  prefill,
  payout,
  leftOn = null,
}: RecordEmployeePaymentDialogProps) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  // Avans FAQAT oklad (oylik) xodimda: to'lov kunidan oldingi pul hali
  // ishlab topilmagan. «Faqat ish» xodimning ham to'lov kuni bor (masalan
  // har dushanba), lekin qoldig'i ISHLAB TOPILGAN pul — uni erta berish
  // avans emas; ilgari unga ham «Avans | Oylik» chiqib, kassir oyliksiz
  // xodimga «Oylik» tanlashga majbur bo'lardi.
  const final = !!leftOn;
  const salaried = hasAdvance(payout) && !final;
  const scheduled = !!payout && payout.rhythm !== 'daily';
  const isPayday = scheduled && payout?.nextDay === todayIso();
  // Oylikchida «Oylik» chegarasi — server ham shu bilan bo'ladi.
  const due = salaried && payout?.due != null ? Math.max(0, payout.due) : null;
  // Bugun jadval bo'yicha beriladigan summa (qismlar bo'yicha).
  const payable =
    payout?.payable != null ? Math.max(0, payout.payable) : null;
  // Oylik + ish xodim dushanba ISH HAQI oladi — «Oylik» deyish yolg'on.
  const withWork = !!payout?.components?.some((c) => c.kind === 'work');
  const record = useRecordPayment();
  const update = useUpdatePayment();
  const isEdit = !!payment;
  // O'ziga pul — rahbar tasdig'idan keyin chiqadi (server `SelfPayoutService`).
  const me = useAuthStore((s) => s.user);
  const needsApproval = isEdit ? null : needsOwnerApproval(me, { id: workerId, role: workerRole });
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<PaymentType>('advance');
  const [note, setNote] = useState('');
  /** Tanlangan manba; `null` — odatiysi (`defaultSource`). */
  const [sourcePick, setSourcePick] = useState<string | null>(null);

  // Ochilganda: tahrir bo'lsa — mavjud qiymatlar, aks holda — taklif qilingan
  // summa (avval qaytariladigan xarajat, keyin qoldiq).
  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    setSourcePick(null);
    if (payment) {
      setAmount(String(Number(payment.amount)));
      setType(payment.type);
      setNote(payment.note ?? '');
      return;
    }
    setNote('');
    if (prefill) {
      setType(prefill.type);
      setAmount(String(Math.round(prefill.amount)));
      return;
    }
    if (reimbursable > 0) {
      setType('reimbursement');
      setAmount(String(Math.round(reimbursable)));
    } else if (final) {
      // Yakuniy hisob — butun qoldiq.
      setType('settlement');
      setAmount(balance > 0 ? String(Math.round(balance)) : '');
    } else if (salaried && due !== null) {
      // Oylikchida taklif — faqat O'TGAN oy uchun qolgani. Butun qoldiq
      // taklif qilinsa joriy oyning kunlari ham «Oylik» bo'lib ketardi.
      if (due > 0) {
        setType('settlement');
        // Taklif — bugun jadval bo'yicha beriladigani; avans chegarasidan
        // oshmaydi (joriy hafta ish haqi chegarada bor, lekin muddati yo'q).
        const offer = payable != null ? Math.min(payable, due) : due;
        setAmount(offer > 0 ? String(Math.round(offer)) : '');
      } else {
        setType('advance');
        setAmount('');
      }
    } else if (salaried && !isPayday) {
      // To'lov kuni emas — avans: summa kassir bilan xodim kelishadi.
      setType('advance');
      setAmount('');
    } else if (balance > 0) {
      setType('settlement');
      const offer = payable ?? balance;
      setAmount(offer > 0 ? String(Math.round(offer)) : '');
    } else {
      setType(salaried ? 'advance' : 'settlement');
      setAmount('');
    }
  });

  // Tanlov xodimga qarab: oklad xodimda «Avans | Oylik», kunlik va «faqat
  // ish» xodimda «Ish haqi»;
  // xarajat qaytarish faqat qaytariladigan xarajat bo'lsa (yoki tahrirda).
  // Har variant o'z oqibatini ostida aytadi — alohida ogohlantirish bloki
  // (ilgari sariq quti) kerak emas.
  // Ro'yxat YAGONA qoidadan (`allowedPaymentKinds`) — mobil va server ham
  // shu qoidaga bo'ysunadi. Nomlar shu yerda: oklad xodimda «Oylik»,
  // oyliksizda «Ish haqi» — bir xil `settlement` turining ikki nomi.
  const kinds = allowedPaymentKinds({
    payout,
    reimbursable,
    current: type,
    leftOn,
  }).map((value) => ({
    value,
    label:
      value === 'advance'
        ? t('payroll.accounts.kindAdvance')
        : value === 'reimbursement'
          ? t('payroll.accounts.kindReimbursement')
          : final
            ? t('payroll.accounts.kindFinal')
            : salaried
              ? withWork
                ? t('payroll.accounts.kindSalaryWork')
                : t('payroll.accounts.kindSalary')
              : t('payroll.accounts.kindWage'),
    sub:
      value === 'advance'
        ? t('payroll.accounts.payDialog.advanceSub')
        : value === 'reimbursement'
          ? t('payroll.accounts.payDialog.reimbursementSub')
          : final
            ? t('payroll.accounts.payDialog.finalSub')
            : salaried
              ? withWork
                ? t('payroll.accounts.payDialog.salaryWorkSub')
                : t('payroll.accounts.payDialog.salarySub')
              : t('payroll.accounts.payDialog.wageSub'),
  }));

  const amountNum = Number(amount);
  // Pul QAYERDAN berilyapti: o'z kassasi, karta yoki bank. Ilgari har
  // doim naqd deb yozilardi — kartaga o'tkazilgan oylik kechqurun kassada
  // yolg'on kamomad chiqarardi. Tanlov faqat o'zi boshqaradigan joylardan.
  const { data: places } = useMoneyPlaces(open && !isEdit);
  const sources = sortMoneyPlaces((places ?? []).filter((p) => p.canSend && !isMerchantPlace(p.kind)));
  const source: MoneyPlace | null =
    sources.find((p) => p.id === sourcePick) ?? defaultSource(sources);
  // Naqd kassadan berilsa — bo'sh puli yetadimi. Kassada yetmasa saqlanmaydi (egasi, 2027-01-02);
  // rahbar o'z kassasidan bersa — faqat ogohlantirish.
  const isCashSource = source?.kind === 'cash_drawer' || source?.kind === 'owner_cash';
  const cashAvailable = source?.available != null ? Number(source.available) : null;
  const cashShort =
    !isEdit && isCashSource && cashAvailable != null && amountNum > 0 && amountNum > cashAvailable + 0.01;
  // Oylikchida «Oylik» tanlanganda tez to'ldirish — o'tgan oy uchun
  // qolgani, butun qoldiq emas (ortig'i avans bo'lib ketardi).
  const salaryFill = !isEdit && type === 'settlement' && due !== null && due > 0;
  const fillTarget = isEdit
    ? 0
    : type === 'reimbursement'
      ? reimbursable
      : salaryFill
        ? payable != null
          ? Math.min(payable, due!)
          : due!
        : (payable ?? balance);
  // Server qanday yozishini OLDINDAN aytish (tahrirda bo'linmaydi).
  const split =
    !isEdit && type === 'settlement' && due !== null && amountNum > 0
      ? splitSalaryPayment(amountNum, due)
      : null;
  const after = balance - amountNum;
  const isPending = record.isPending || update.isPending;
  // Yo'q pul berilmaydi (server ham rad etadi); so'rovda pul tasdiq paytida tekshiriladi.
  const canSubmit = amountNum > 0 && !isPending && !(cashShort && source?.kind === 'cash_drawer' && !needsApproval);

  const submit = async () => {
    if (!canSubmit) return;
    if (isEdit && payment) {
      await update.mutateAsync({
        id: payment.id,
        amount: amountNum,
        type,
        note: note.trim(),
      });
    } else {
      await record.mutateAsync({
        workerId,
        amount: amountNum,
        type,
        note: note.trim() || undefined,
        sourcePlaceId: source?.id,
      });
    }
    onOpenChange(false);
  };

  // Sarlavha NIMA qilinayotganini aytadi («Avans berish»), umumiy «To'lov
  // berish» emas: tur bitta bo'lganda tanlov ko'rinmaydi va kassir nima
  // yozilayotganini faqat sarlavhadan biladi.
  const titleKey = isEdit
    ? 'payroll.accounts.editPayment'
    : type === 'advance'
      ? 'payroll.accounts.payDialog.titles.advance'
      : type === 'reimbursement'
        ? 'payroll.accounts.payDialog.titles.reimbursement'
        : final
          ? 'payroll.accounts.payDialog.titles.final'
          : salaried
            ? withWork
              ? 'payroll.accounts.payDialog.titles.salaryWork'
              : 'payroll.accounts.payDialog.titles.salary'
            : 'payroll.accounts.payDialog.titles.wage';

  // Holat kartasining pastki qatori — BITTA izoh (ilgari alohida kulrang
  // blok bo'lib, holat kartasi ostida ikkinchi quti yasardi).
  const contextHint = isEdit
    ? null
    : final
      ? t('payroll.accounts.payDialog.finalNote')
      : salaried && type === 'advance' && !kinds.some((k) => k.value === 'settlement')
        ? payout?.nextDay
          ? t('payroll.accounts.payDialog.advanceOnlyHint', {
              date: formatDateAbsolute(payout.nextDay),
            })
          : t('payroll.accounts.payDialog.advanceSub')
        : type === 'reimbursement'
          ? t('payroll.accounts.reimburseQueueHint')
          : // Jadvalli, lekin oklad EMAS (kunlik + ish, faqat ish): to'lov
            // kunidan oldin berish — to'siq emas, faqat bilib turish uchun.
            // Pul ishlab topilgan, shuning uchun avans deb yozilmaydi.
            !salaried && scheduled && !isPayday && payout?.nextDay
            ? t('payroll.accounts.payDialog.earlyWorkHint', {
                date: formatDateAbsolute(payout.nextDay),
              })
            : null;

  // O'ng ustun: xarajat bo'lsa — qaytariladigan summa, ketgan xodimda —
  // ketgan kun, jadvalda — to'lov kuni.
  const side =
    reimbursable > 0
      ? {
          icon: Receipt,
          label: t('payroll.accounts.reimbursable'),
          value: formatMoney(reimbursable),
          sub: null as string | null,
        }
      : final && leftOn
        ? {
            icon: LogOut,
            label: t('payroll.accounts.payDialog.leftOn'),
            value: formatDateAbsolute(leftOn),
            sub: null,
          }
        : scheduled && payout?.nextDay
          ? {
              icon: CalendarCheck2,
              label: t('payroll.accounts.payDialog.payday'),
              value: isPayday
                ? t('payroll.accounts.payDialog.today')
                : formatDateAbsolute(payout.nextDay),
              sub: t(`compensationPlan.schedule.headline.${payout.rhythm}`, {
                weekday: t(`payrollSettings.weekday.${payout.weekday ?? 1}`),
                day: payout.dayOfMonth ?? 5,
              }).split(' | ')[0]!,
            }
          : null;

  const showResult = !isEdit && amountNum > 0 && type !== 'reimbursement';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(titleKey)}</DialogTitle>
          <DialogDescription>{workerName}</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5">
          {needsApproval ? (
            <InfoCallout icon={ShieldCheck}>{t(needsApproval === 'self' ? 'selfPayout.dialogHint' : 'selfPayout.dialogHintCashier')}</InfoCallout>
          ) : null}
          {!isEdit ? (
            <div className="overflow-hidden rounded-2xl border border-border/60 bg-muted/25">
              <div className={cn('grid', side && 'grid-cols-2 divide-x divide-border/60')}>
                <ContextCell
                  icon={Wallet}
                  label={t('payroll.accounts.payDialog.balance')}
                  value={formatMoney(balance)}
                  negative={balance < 0}
                />
                {side ? (
                  <ContextCell
                    icon={side.icon}
                    label={side.label}
                    value={side.value}
                    sub={side.sub}
                  />
                ) : null}
              </div>
              {contextHint ? (
                <p className="flex items-start gap-2 border-t border-border/60 bg-card/60 px-4 py-2.5 text-xs leading-relaxed text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                  {contextHint}
                </p>
              ) : null}
            </div>
          ) : null}

          {kinds.length > 1 ? (
            // Tur — ixcham segment; tanlanganining oqibati ostida BITTA
            // qatorda (ilgari har variant o'z izohi bilan katta karta edi).
            <div className="space-y-1.5">
              <div
                role="radiogroup"
                aria-label={t('payroll.accounts.kind')}
                className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-muted p-1"
              >
                {kinds.map((k) => {
                  const active = type === k.value;
                  return (
                    <button
                      key={k.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setType(k.value)}
                      className={cn(
                        'truncate rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        active
                          ? 'bg-card text-foreground shadow-sm ring-1 ring-border/60'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {k.label}
                    </button>
                  );
                })}
              </div>
              <p className="px-1 text-xs text-muted-foreground">
                {kinds.find((k) => k.value === type)?.sub}
              </p>
            </div>
          ) : null}

          {!isEdit && sources.length > 1 ? (
            <div className="space-y-1.5">
              <Label>{t('payroll.accounts.payDialog.source')}</Label>
              <Select value={source?.id ?? ''} onValueChange={setSourcePick}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sources.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      <MoneyPlaceOptionLabel place={p} />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <Label>{t('payroll.accounts.amount')}</Label>
              {fillTarget > 0 && Math.round(fillTarget) !== amountNum ? (
                // Tez to'ldirish: qoldiqni (yoki qaytariladigan xarajatni) bir bosishda.
                <button
                  type="button"
                  onClick={() => setAmount(String(Math.round(fillTarget)))}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {salaryFill
                    ? t('payroll.accounts.payDialog.dueFill')
                    : t('payroll.accounts.payDialog.fillAll')}{' '}
                  {formatMoney(fillTarget)}
                </button>
              ) : null}
            </div>
            <MoneyInput value={amount} onChange={setAmount} autoFocus />
            {showResult ? (
              // Oqibat — raqam bilan: berilgach hisobda qancha qoladi.
              <p className="text-xs text-muted-foreground">
                {t('payroll.accounts.payDialog.after')}:{' '}
                <span
                  className={cn(
                    'font-medium tabular-nums text-foreground',
                    after < 0 && 'text-red-600 dark:text-red-400',
                  )}
                >
                  {formatMoney(after)}
                </span>
                {after < 0 ? (
                  <span className="block">
                    {final
                      ? t('payroll.accounts.payDialog.afterFinal')
                      : salaried
                        ? t('payroll.accounts.payDialog.afterAdvance')
                        : t('payroll.accounts.payDialog.afterWork')}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>

          {split && split.advance > 0 ? (
            <InfoCallout tone="warning" icon={Info}>
              {split.salary > 0
                ? t('payroll.accounts.payDialog.splitHint', {
                    salary: formatMoney(split.salary),
                    advance: formatMoney(split.advance),
                  })
                : t('payroll.accounts.payDialog.allAdvanceHint')}
            </InfoCallout>
          ) : null}

          {cashShort ? (
            <InfoCallout tone="warning" icon={Wallet}>
              {t('payroll.accounts.payDialog.cashShort', {
                cash: formatMoney(Math.max(0, cashAvailable ?? 0)),
              })}
            </InfoCallout>
          ) : null}

          <div className="space-y-1.5">
            <Label>{t('payroll.accounts.note')}</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                // Namuna TANLANGAN turga mos bo'lsin.
                type === 'advance'
                  ? t('payroll.accounts.notePlaceholderAdvance')
                  : type === 'settlement'
                    ? t('payroll.accounts.notePlaceholderSettlement')
                    : t('payroll.accounts.notePlaceholderReimbursement')
              }
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit}>
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {t(needsApproval ? 'selfPayout.send' : 'payroll.accounts.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Holat kartasining bitta katagi: belgi + yorliq, ostida katta qiymat. */
function ContextCell({
  icon: Icon,
  label,
  value,
  sub,
  negative = false,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string | null;
  negative?: boolean;
}) {
  return (
    <div className="min-w-0 px-3 py-3 sm:px-4">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </p>
      <p
        className={cn(
          // Summa kesilmaydi: 360px da «1 530 00…» bo'lib qolardi.
          'mt-1 break-words text-sm font-semibold tabular-nums sm:text-lg',
          negative && 'text-red-600 dark:text-red-400',
        )}
      >
        {value}
      </p>
      {sub ? <p className="truncate text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}
