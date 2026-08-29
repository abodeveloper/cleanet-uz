import { Lock } from 'lucide-react';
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
import { useSubscriptionBlockStore } from '@/stores/subscription-store';
import { useTranslation } from '@/i18n';

/**
 * Yozuv so'rovi 402 bilan rad etilganda chiqadi.
 *
 * Toast yetarli emas: foydalanuvchi amali nega bajarilmaganini va kimga
 * murojaat qilishini bilishi kerak, aks holda «tizim buzildi» deb o'ylaydi.
 */
export function SubscriptionBlockDialog() {
  const { t } = useTranslation();
  const block = useSubscriptionBlockStore((s) => s.block);
  const clearBlock = useSubscriptionBlockStore((s) => s.clearBlock);

  if (!block) return null;

  const contacts = [
    block.contacts.supportPhone,
    block.contacts.salesPhone,
    block.contacts.contactTelegram,
  ].filter(Boolean) as string[];

  return (
    <Dialog open onOpenChange={(open) => !open && clearBlock()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock size={18} className="text-red-500" />
            {t('subscription.blocked.title')}
          </DialogTitle>
          <DialogDescription>{block.message}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">
            {t('subscription.blocked.hint')}
          </p>
          {contacts.length > 0 && (
            <div className="mt-3 rounded-md bg-muted/60 px-3 py-2 text-sm">
              <p className="mb-1 font-medium">
                {t('subscription.blocked.contactTitle')}
              </p>
              <ul className="space-y-0.5 text-muted-foreground">
                {contacts.map((contact) => (
                  <li key={contact}>{contact}</li>
                ))}
              </ul>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button onClick={clearBlock}>{t('common.actions.close')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
