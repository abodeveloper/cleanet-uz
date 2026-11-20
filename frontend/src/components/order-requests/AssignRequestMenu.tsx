import { UserRoundCog } from 'lucide-react';
import { useState } from 'react';
import { appToast } from '@/lib/app-toast';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTranslation } from '@/i18n';
import { useAuthStore } from '@/stores/auth-store';
import {
  useAssignOrderRequest,
  useOrderRequestAssignees,
  type OrderRequest,
} from '@/modules/order-requests';

/**
 * «Boshqa xodimga berish» (2026-11-20, 3-bosqich): smena tugadi, operator
 * ketyapti yoki rahbar ishni qayta taqsimlaydi. Operator faqat o'z yoki
 * mas'ulsiz murojaatini beradi (serverda ham), rahbar va menejer —
 * istalganini. Oluvchiga xabar boradi.
 */
export function AssignRequestMenu({ request }: { request: OrderRequest }) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user);
  const [open, setOpen] = useState(false);
  const { data: people } = useOrderRequestAssignees(open);
  const assign = useAssignOrderRequest();
  const ownerId = request.owner?.id ?? null;
  if (request.status !== 'pending') return null;
  if (me?.role === 'operator' && ownerId && ownerId !== me.id) return null;
  const run = async (userId: string) => {
    try {
      await assign.mutateAsync({ id: request.id, userId });
      appToast.success(t('orderRequests.assign.done'));
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : String(err));
    }
  };
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" className="h-6 rounded-full px-2.5 text-xs">
          <UserRoundCog className="size-3" />
          {t('orderRequests.assign.action')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
        <DropdownMenuLabel>{t('orderRequests.assign.title')}</DropdownMenuLabel>
        {(people ?? [])
          .filter((p) => p.id !== ownerId)
          .map((p) => (
            <DropdownMenuItem key={p.id} disabled={assign.isPending} onSelect={() => void run(p.id)}>
              <span className="flex-1">{p.fullName}</span>
              <span className="text-xs text-muted-foreground">{t(`roles.${p.role}`)}</span>
            </DropdownMenuItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
