import { useState } from 'react';
import { Archive, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useExpensePayers } from '@/modules/expenses';
import { useSaveCard, type MoneyPlace } from '@/modules/money';

const NO_OWNER = '__none__';

/**
 * Karta qo'shish / tahrirlash (rahbar). Karta — kassadan farqli o'laroq
 * QO'LDA ochiladi: qaysi kartalar ishlatilishini korxona o'zi biladi.
 * Egasi ixtiyoriy — u kartadan pul topshira oladi va oylik bera oladi.
 * O'chirilmaydi, arxivlanadi: daftarda uning tarixi turibdi.
 */
/** Kimni mas'ul qilish mumkin — server qoidasi bilan bir xil (`MONEY_PLACE_HOLDER_ROLES`). */
const HOLDER_ROLES = new Set(['company_admin', 'cashier']);

export function MoneyCardDialog({
  open,
  onOpenChange,
  card,
  kind = 'card',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Tahrirlanayotgan karta; bo'sh — yangi karta. */
  card: MoneyPlace | null;
  /** Karta yoki qo'shimcha naqd kassa — model bir xil, matn boshqa. */
  kind?: 'card' | 'cash_drawer';
}) {
  const g = kind === 'card' ? 'cashboxes.card' : 'cashboxes.drawer';
  const { t } = useTranslation();
  const save = useSaveCard();
  const { data: staff = [] } = useExpensePayers(open);
  // Lavozim nomi: yuvuvchi/qadoqlovchi — «Tsex xodimi».
  const { positions: roles } = useLabels();
  const [name, setName] = useState('');
  const [owner, setOwner] = useState(NO_OWNER);

  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    setName(card?.name ?? '');
    setOwner(card?.userId ?? NO_OWNER);
  });

  const submit = (archived?: boolean) =>
    save.mutate(
      {
        id: card?.id,
        kind,
        input: {
          name: name.trim(),
          userId: owner === NO_OWNER ? null : owner,
          ...(archived ? { archived: true } : {}),
        },
      },
      { onSuccess: () => onOpenChange(false) },
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{card ? t(`${g}.editTitle`) : t(`${g}.addTitle`)}</DialogTitle>
          <DialogDescription>{t(`${g}.description`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t(`${g}.name`)}</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t(`${g}.namePlaceholder`)}
              maxLength={80}
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t(`${g}.owner`)}</Label>
            <Select value={owner} onValueChange={setOwner}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_OWNER}>{t(`${g}.noOwner`)}</SelectItem>
                {/* Faqat rahbar va kassir: egasi shu joydan pul topshiradi va
                    oylik beradi. Eski yozuvdagi boshqa roldagi ega ham
                    ko'rinib tursin (aks holda tanlov bo'sh ko'rinardi). */}
                {staff
                  .filter((u) => HOLDER_ROLES.has(u.role) || u.id === card?.userId)
                  .map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {roles[u.role] ? `${u.fullName} (${roles[u.role]})` : u.fullName}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t(`${g}.ownerHint`)}</p>
          </div>
        </DialogBody>
        <DialogFooter className="sm:justify-between">
          {card ? (
            <Button
              type="button"
              variant="ghost"
              disabled={save.isPending}
              onClick={() => submit(true)}
            >
              <Archive className="size-4" />
              {t(`${g}.archive`)}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={save.isPending}
            >
              {t('common.actions.cancel')}
            </Button>
            <Button type="button" onClick={() => submit()} disabled={!name.trim() || save.isPending}>
              {save.isPending && <Loader2 className="size-4 animate-spin" />}
              {t('common.actions.save')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
