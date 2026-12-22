import { joinLabels } from '@/modules/text/join-text';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Users, X } from 'lucide-react';
import { api } from '@/api';
import { ConfirmDialog, HintTooltip } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast, getErrorMessage } from '@/lib/app-toast';
import { formatPhoneOrDash } from '@/lib/phone';

type FamilyRow = {
  id: string;
  phone: string;
  note: string | null;
  muted: boolean;
  addedAt: string;
  addedByName: string | null;
  member: { id: string; name: string | null; joined: boolean } | null;
};

const key = (customerId: string) => ['customers', customerId, 'family'] as const;

/**
 * «Kabinetdan kuzatadiganlar» — mijozning buyurtmalarini o'z Telegrami
 * orqali kuzatadigan oila a'zolari (onasining buyurtmasini o'g'li ko'radi).
 * Raqam bilan qo'shiladi: odam botga raqamini ulashgach karta uning
 * Kabinetida o'zi paydo bo'ladi.
 */
export function CustomerFamilyCard({
  customerId,
  canEdit,
}: {
  customerId: string;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [removing, setRemoving] = useState<FamilyRow | null>(null);

  const { data } = useQuery({
    queryKey: key(customerId),
    queryFn: () =>
      api.get<FamilyRow[]>(`/customers/${customerId}/family`).then((r) => r.data),
  });
  const add = useMutation({
    mutationFn: () =>
      api.post(`/customers/${customerId}/family`, { phone, note: note.trim() || undefined }),
    onSuccess: () => {
      appToast.success(t('customers.family.added'));
      setAdding(false);
      setPhone('');
      setNote('');
      void qc.invalidateQueries({ queryKey: key(customerId) });
    },
    onError: (err) => appToast.error(getErrorMessage(err) ?? t("toast.error.generic")),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/customers/${customerId}/family/${id}`),
    onSuccess: () => {
      setRemoving(null);
      void qc.invalidateQueries({ queryKey: key(customerId) });
    },
    onError: (err) => appToast.error(getErrorMessage(err) ?? t("toast.error.generic")),
  });

  const rows = data ?? [];
  if (!canEdit && rows.length === 0) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="size-4 text-primary" />
          {t('customers.family.title')}
        </CardTitle>
        {canEdit && !adding && rows.length < 5 ? (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            <Plus className="size-4" />
            {t('customers.family.add')}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        <p className="text-xs text-muted-foreground">{t('customers.family.hint')}</p>
        {rows.length === 0 && !adding ? (
          <p className="text-sm text-muted-foreground">{t('customers.family.empty')}</p>
        ) : null}
        {rows.length > 0 ? (
          <ul className="divide-y divide-border/60 rounded-lg border border-border">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {r.member?.name ?? formatPhoneOrDash(r.phone)}
                    {r.note ? (
                      <span className="font-normal text-muted-foreground">, {r.note}</span>
                    ) : null}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {joinLabels([
                      r.member?.name ? formatPhoneOrDash(r.phone) : null,
                      t(r.member?.joined ? 'customers.family.joined' : 'customers.family.pending'),
                      t('customers.family.addedAt', { date: formatDate(r.addedAt) }),
                    ])}
                  </p>
                </div>
                {canEdit ? (
                  <HintTooltip label={t('customers.family.remove')}>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('customers.family.remove')}
                      onClick={() => setRemoving(r)}
                    >
                      <X className="size-4" />
                    </Button>
                  </HintTooltip>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {adding ? (
          <form
            className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate();
            }}
          >
            <PhoneInput value={phone} onChange={setPhone} autoFocus aria-label={t('customers.family.phone')} />
            <Input
              value={note}
              maxLength={60}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('customers.family.notePlaceholder')}
              aria-label={t('customers.family.note')}
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={add.isPending || phone.replace(/\D/g, '').length < 12}>
                {t('customers.family.save')}
              </Button>
              <Button type="button" variant="outline" onClick={() => setAdding(false)}>
                {t('common.actions.cancel')}
              </Button>
            </div>
          </form>
        ) : null}
      </CardContent>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t('customers.family.removeTitle')}
        description={t('customers.family.removeText', {
          who: removing?.member?.name ?? formatPhoneOrDash(removing?.phone ?? ''),
        })}
        confirmLabel={t('customers.family.remove')}
        onConfirm={() => removing && remove.mutate(removing.id)}
        isLoading={remove.isPending}
      />
    </Card>
  );
}
