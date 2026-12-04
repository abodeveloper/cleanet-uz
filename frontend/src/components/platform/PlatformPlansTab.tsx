import { useState } from 'react';
import { Check, Layers, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog, InfoCallout, LoadingState, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import { MoneyInput } from '@/components/ui/money-input';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import {
  FEATURE_GROUPS,
  useCreatePlan,
  useDeletePlan,
  usePlans,
  useUpdatePlan,
  type CompanyFeature,
  type CompanyPlan,
} from '@/modules/entitlements';

const K = 'entitlements';

/**
 * Tariflar: qatorda funksiya, ustunda tarif. Katakcha darhol saqlanadi —
 * shu tarifdagi hamma korxonaga ta'sir qiladi, shuning uchun ustun boshida
 * korxonalar soni. Qaror serverda (`CompanyPlansService`).
 */
export function PlatformPlansTab() {
  const { t } = useTranslation();
  const { data: plans, isLoading } = usePlans();
  const update = useUpdatePlan();
  const remove = useDeletePlan();
  const [editing, setEditing] = useState<CompanyPlan | 'new' | null>(null);
  const [deleting, setDeleting] = useState<CompanyPlan | null>(null);

  if (isLoading || !plans) return <LoadingState kind="data" />;

  const toggle = (p: CompanyPlan, f: CompanyFeature, on: boolean) =>
    update.mutate({
      code: p.code,
      features: on ? [...p.features, f] : p.features.filter((x) => x !== f),
    });

  return (
    <Card>
      <SectionHeader
        icon={Layers}
        title={t(`${K}.plans.title`)}
        description={t(`${K}.plans.hint`)}
        action={
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            {t(`${K}.plans.add`)}
          </Button>
        }
      />
      <CardContent className="space-y-4">
        <InfoCallout tone="info">{t(`${K}.plans.keepsChoice`)}</InfoCallout>
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-border/70">
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">
                  {t(`${K}.plans.feature`)}
                </th>
                {plans.map((p) => (
                  <th key={p.code} className="px-3 py-3 text-center align-top">
                    <button
                      type="button"
                      className="font-semibold hover:underline"
                      onClick={() => setEditing(p)}
                    >
                      {p.name}
                    </button>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {p.monthlyPrice != null ? formatMoney(p.monthlyPrice) : '—'}
                    </span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {t(`${K}.plans.companies`, { count: p.companies })}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FEATURE_GROUPS.map((g) => (
                <FeatureGroupRows
                  key={g.key}
                  group={g.key}
                  features={g.features}
                  plans={plans}
                  busy={update.isPending}
                  onToggle={toggle}
                />
              ))}
              <tr className="border-t border-border/70">
                <td />
                {plans.map((p) => (
                  <td key={p.code} className="px-3 py-2 text-center">
                    {p.companies === 0 && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 text-muted-foreground"
                        aria-label={t(`${K}.plans.delete`)}
                        onClick={() => setDeleting(p)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>

      <PlanDialog
        key={editing === 'new' ? 'new' : (editing?.code ?? 'closed')}
        plan={editing === 'new' ? null : editing}
        open={editing !== null}
        onOpenChange={(v) => !v && setEditing(null)}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={t(`${K}.plans.deleteTitle`)}
        description={t(`${K}.plans.deleteHint`, { name: deleting?.name ?? '' })}
        confirmLabel={t(`${K}.plans.delete`)}
        confirmVariant="destructive"
        isLoading={remove.isPending}
        onConfirm={() =>
          deleting && remove.mutate(deleting.code, { onSuccess: () => setDeleting(null) })
        }
      />
    </Card>
  );
}

function FeatureGroupRows({
  group,
  features,
  plans,
  busy,
  onToggle,
}: {
  group: string;
  features: CompanyFeature[];
  plans: CompanyPlan[];
  busy: boolean;
  onToggle: (p: CompanyPlan, f: CompanyFeature, on: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <tr>
        <td
          colSpan={plans.length + 1}
          className="px-4 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {t(`${K}.groups.${group}`)}
        </td>
      </tr>
      {features.map((f) => (
        <tr key={f} className="border-t border-border/50">
          <td className="px-4 py-2.5">{t(`${K}.features.${f}`)}</td>
          {plans.map((p) => (
            <td key={p.code} className="px-3 py-2.5 text-center">
              <Checkbox
                checked={p.features.includes(f)}
                disabled={busy}
                onCheckedChange={(v) => onToggle(p, f, v === true)}
                aria-label={`${p.name}: ${t(`${K}.features.${f}`)}`}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function PlanDialog({
  plan,
  open,
  onOpenChange,
}: {
  plan: CompanyPlan | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { t } = useTranslation();
  const create = useCreatePlan();
  const update = useUpdatePlan();
  // Har ochilishda yangi (kalit bilan qayta yaratiladi) — boshlang'ich qiymat props'dan.
  const [name, setName] = useState(plan?.name ?? '');
  const [code, setCode] = useState(plan?.code ?? '');
  const [price, setPrice] = useState(
    plan?.monthlyPrice != null ? String(plan.monthlyPrice) : '',
  );
  const isNew = plan === null;
  const busy = create.isPending || update.isPending;
  const codeOk = /^[a-z][a-z0-9_]{1,31}$/.test(code);

  const submit = () => {
    const monthlyPrice = price.trim() ? Number(price) : null;
    const done = { onSuccess: () => onOpenChange(false) };
    if (isNew) {
      // Yangi tarif bo'sh boshlanadi — imkoniyatlar jadvalda belgilanadi.
      create.mutate({ code, name: name.trim(), monthlyPrice, features: [] }, done);
    } else {
      update.mutate({ code: plan.code, name: name.trim(), monthlyPrice }, done);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t(isNew ? `${K}.plans.newTitle` : `${K}.plans.editTitle`)}</DialogTitle>
          <DialogDescription>{t(`${K}.plans.dialogHint`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t(`${K}.plans.name`)}</p>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </div>
          {isNew && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t(`${K}.plans.code`)}</p>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toLowerCase())}
                placeholder="standart"
                maxLength={32}
              />
              <p className="text-xs text-muted-foreground">{t(`${K}.plans.codeHint`)}</p>
            </div>
          )}
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t(`${K}.plans.price`)}</p>
            <MoneyInput value={price} onChange={setPrice} placeholder="0" />
            <p className="text-xs text-muted-foreground">{t(`${K}.plans.priceHint`)}</p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button disabled={busy || name.trim().length < 2 || (isNew && !codeOk)} onClick={submit}>
            <Check className="size-4" />
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

