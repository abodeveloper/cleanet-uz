import { InfoCallout } from '@/components/common';
import { formatMoney } from '@/lib/utils';
import { MoneyPlaceOptionLabel } from '@/components/finance/MoneyPlaceOptionLabel';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DateTimeField } from '@/components/ui/date-field';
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
import {
  defaultMoneySource,
  moneyPlaceLabel,
  sortMoneyPlaces,
  useMoneyPlaces,
  isMerchantPlace,
} from '@/modules/money';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ImageUpload } from '@/components/common';
import {
  useCreateExpense,
  useExpensePayers,
  useUpdateExpense,
  useUploadReceipt,
  type Expense,
  type ExpensePaidBy,
} from '@/modules/expenses';
import { useAuthStore } from '@/stores/auth-store';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { toDatetimeLocalValue, fromDatetimeLocalValue } from '@/lib/format-date';

const FIELD_ROLES = new Set(['driver', 'on_site_washer', 'washer', 'packager']);

interface AddExpenseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Berilsa — tahrirlash rejimi. */
  expense?: Expense | null;
  /**
   * Oldindan to'ldirilgan qiymatlar — masalan yo'qolgan buyum sahifasidan
   * «Tovon yozish» bosilganda. `orderItemId` MUHIM: aynan shu chiqimni
   * buyumga bog'laydi va yo'qotish hisobotiga tushiradi.
   *
   * `category` berilsa — tanlov YO'Q, qiymat qotadi: «Mijozga tovon»
   * deb ochilganda boshqa kategoriya chiqishi chalkashtirardi.
   */
  prefill?: {
    category?: string;
    amount?: string;
    note?: string;
    orderItemId?: string;
  } | null;
}

export function AddExpenseDialog({
  open,
  onOpenChange,
  expense,
  prefill,
}: AddExpenseDialogProps) {
  const { t } = useTranslation();
  // Lavozim nomi: yuvuvchi/qadoqlovchi — «Tsex xodimi».
  const { expenseCategories, positions: roles } = useLabels();
  const role = useAuthStore((s) => s.user?.role);
  const isField = !!role && FIELD_ROLES.has(role);
  const createExpense = useCreateExpense();
  const updateExpense = useUpdateExpense();
  const uploadReceipt = useUploadReceipt();
  const isEdit = !!expense;
  const lockedCategory = prefill?.category || null;

  // Ish haqi — faqat xodim hisobi / oylik orqali; qo'lda chiqim sifatida emas.
  const selectableCategories = expenseCategories.filter(
    (c) => c.value !== 'salary' || (isEdit && expense?.category === 'salary'),
  );
  const lockedCategoryLabel =
    lockedCategory &&
    (expenseCategories.find((c) => c.value === lockedCategory)?.label ??
      lockedCategory);

  const [amount, setAmount] = useState(prefill?.amount ?? '');
  const [category, setCategory] = useState(
    lockedCategory ?? prefill?.category ?? '',
  );
  const [paidBy, setPaidBy] = useState<ExpensePaidBy>(
    isField ? 'employee' : 'company_cash',
  );
  const [payerId, setPayerId] = useState('');
  /** Korxona puli qayerdan; `null` — odatiysi (o'z kassasi). */
  const [sourcePick, setSourcePick] = useState<string | null>(null);
  const [note, setNote] = useState(prefill?.note ?? '');
  const [spentAt, setSpentAt] = useState(toDatetimeLocalValue(new Date().toISOString()));
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);

  const needsPayerPicker = !isField;
  const payerRequired = needsPayerPicker && paidBy === 'employee';
  const payersQuery = useExpensePayers(open && payerRequired);
  const payers = payersQuery.data ?? [];
  // Korxona puli QAYERDAN to'landi — kassa, karta yoki bank. Faqat kassalarni
  // boshqaradiganlar (rahbar, kassir) tanlaydi; boshqalarda tasdiqlovchining
  // kassasidan yoziladi. Ilgari har chiqim naqd deb yozilardi — kartadan
  // to'langan ijara kechqurun kassada yolg'on kamomad chiqarardi.
  const canPickSource = role === 'company_admin' || role === 'cashier';
  const { data: places } = useMoneyPlaces(open && canPickSource && paidBy === 'company_cash');
  const sources = sortMoneyPlaces((places ?? []).filter((p) => p.canSend && !isMerchantPlace(p.kind)));
  const source =
    sources.find((p) => p.id === sourcePick) ?? defaultMoneySource(sources);

  // Ochilganda: tahrirlash bo'lsa — to'ldirish, aks holda — tozalash
  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    if (expense) {
      setAmount(expense.amount);
      setCategory(lockedCategory ?? expense.category);
      setPaidBy(expense.paidBy ?? (isField ? 'employee' : 'company_cash'));
      setPayerId(expense.payerId ?? '');
      setSourcePick(expense.sourcePlaceId ?? null);
      setNote(expense.note ?? '');
      setSpentAt(toDatetimeLocalValue(expense.spentAt));
      setReceiptUrl(expense.receiptUrl);
    } else {
      // Prefill — yo'qotish ishidan «tovon» ochilganda summa/kategoriya
      // bo'sh qolib ketmasin (ilgari tozalash prefillni yutib yuborardi).
      setAmount(prefill?.amount ?? '');
      setCategory(lockedCategory ?? prefill?.category ?? '');
      setPaidBy(isField ? 'employee' : 'company_cash');
      setPayerId('');
      setSourcePick(null);
      setNote(prefill?.note ?? '');
      setSpentAt(toDatetimeLocalValue(new Date().toISOString()));
      setReceiptUrl(null);
    }
  });

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    uploadReceipt.mutate(file, { onSuccess: (url) => setReceiptUrl(url) });
  };

  const effectiveCategory = lockedCategory ?? category;
  const amountNum = Number(amount);
  const cashShort =
    !isEdit &&
    paidBy === 'company_cash' &&
    canPickSource &&
    !!source &&
    (source.kind === 'cash_drawer' || source.kind === 'owner_cash') &&
    source.available != null &&
    amountNum > Number(source.available) + 0.01;
  const isPending = createExpense.isPending || updateExpense.isPending;
  const canSubmit =
    amountNum > 0 &&
    !!effectiveCategory &&
    // Pulni o'zi beradigan odam yo'q pulni yozolmaydi (server ham rad etadi);
    // kassir beradigan chiqimda qoldiq «Pul berildi» paytida tekshiriladi.
    !(cashShort && source?.kind === 'cash_drawer' && source.instantIn !== false) &&
    (!payerRequired || !!payerId) &&
    !isPending &&
    !uploadReceipt.isPending;

  const submit = () => {
    if (amountNum <= 0 || !effectiveCategory) return;
    if (payerRequired && !payerId) return;
    const input = {
      amount: amountNum,
      category: effectiveCategory,
      paidBy,
      ...(paidBy === 'employee' && payerId ? { payerId } : {}),
      // Tahrirda faqat ATAYLAB tanlangan bo'lsa: aks holda eski (manbasiz)
      // chiqim jimgina tahrirlovchining kassasiga ko'chib ketardi.
      ...(paidBy === 'company_cash' && canPickSource && source && (!isEdit || sourcePick !== null)
        ? { sourcePlaceId: source.id }
        : {}),
      note: note.trim() || undefined,
      receiptUrl: receiptUrl ?? undefined,
      spentAt: fromDatetimeLocalValue(spentAt),
      // Buyumga bog'lanish — yo'qotish hisoboti aynan shunga tayanadi.
      ...(prefill?.orderItemId ? { orderItemId: prefill.orderItemId } : {}),
    };
    const onSuccess = () => onOpenChange(false);
    if (isEdit && expense) {
      updateExpense.mutate({ id: expense.id, input }, { onSuccess });
    } else {
      createExpense.mutate(input, { onSuccess });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t('expenses.form.editTitle')
              : lockedCategory === 'compensation'
                ? t('expenses.form.compensationTitle')
                : t('expenses.form.title')}
          </DialogTitle>
          <DialogDescription>
            {lockedCategory === 'compensation'
              ? t('expenses.form.compensationDescription')
              : t('expenses.form.description')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t('expenses.form.amount')}</Label>
            <MoneyInput
              value={amount}
              onChange={setAmount}
            />
          </div>

          <div className="space-y-1.5">
            <Label>{t('expenses.form.category')}</Label>
            {lockedCategory ? (
              <p className="rounded-md border border-border/70 bg-muted/40 px-3 py-2 text-sm font-medium">
                {lockedCategoryLabel}
              </p>
            ) : (
              <>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue
                      placeholder={t('expenses.form.categoryPlaceholder')}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableCategories.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {t('expenses.form.salaryHint')}
                </p>
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>{t('expenses.form.paidBy')}</Label>
            <Select
              value={paidBy}
              onValueChange={(v) => {
                const next = v as ExpensePaidBy;
                setPaidBy(next);
                if (next !== 'employee') setPayerId('');
              }}
              disabled={isField}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="company_cash">
                  {t('expenses.paidBy.company_cash')}
                </SelectItem>
                <SelectItem value="employee">
                  {t('expenses.paidBy.employee')}
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {paidBy === 'employee'
                ? t('expenses.form.paidByEmployeeHint')
                : t('expenses.form.paidByCashHint')}
            </p>
          </div>

          {paidBy === 'company_cash' && canPickSource && sources.length > 1 ? (
            <div className="space-y-1.5">
              <Label>{t('expenses.form.source')}</Label>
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

          {/* Kassir ishlaydigan umumiy kassa: rahbar yozgan chiqim kassir «Pul
              berildi» deguncha kutadi (server shunday saqlaydi). */}
          {/* Pulni o'zi ushlab turmaydigan odam (operator; kassir ishlaydigan
              kassada rahbar) yozsa — beruvchi «Pul berildi» deguncha kutadi. */}
          {paidBy === 'company_cash' &&
          !isEdit &&
          (!canPickSource || (source?.kind === 'cash_drawer' && source.instantIn === false)) ? (
            <InfoCallout tone="info">{t('cashAck.dialogHint')}</InfoCallout>
          ) : null}

          {cashShort && source ? (
            <InfoCallout tone="warning">
              {t('expenses.form.cashShort', {
                place: t(moneyPlaceLabel(source).key, moneyPlaceLabel(source).params),
                cash: formatMoney(Math.max(0, Number(source.available ?? 0))),
              })}
            </InfoCallout>
          ) : null}

          {payerRequired ? (
            <div className="space-y-1.5">
              <Label>{t('expenses.form.payer')}</Label>
              <Select value={payerId} onValueChange={setPayerId}>
                <SelectTrigger>
                  <SelectValue
                    placeholder={t('expenses.form.payerPlaceholder')}
                  />
                </SelectTrigger>
                <SelectContent>
                  {payers.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.fullName}
                      {p.role
                        ? ` (${roles[p.role as keyof typeof roles] ?? p.role})`
                        : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {payersQuery.isLoading ? (
                <p className="text-xs text-muted-foreground">
                  {t('common.loading')}
                </p>
              ) : payers.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {t('expenses.form.payerEmpty')}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label>{t('expenses.form.spentAt')}</Label>
            <DateTimeField
              value={spentAt}
              max={toDatetimeLocalValue(new Date().toISOString()).slice(0, 10)}
              onChange={(next) => setSpentAt(next)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>{t('expenses.form.note')}</Label>
            <Textarea
              placeholder={t('expenses.form.notePlaceholder')}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>{t('expenses.form.receipt')}</Label>
            <ImageUpload
              value={receiptUrl}
              isUploading={uploadReceipt.isPending}
              onFileSelected={handleFile}
              onRemove={() => setReceiptUrl(null)}
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={submit} disabled={!canSubmit}>
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {t('expenses.form.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
