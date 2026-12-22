import { useState } from 'react';
import { ScanLine } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { HintTooltip } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { canAccessRoute } from '@/lib/role-access';
import { useCompanyBranding } from '@/modules/companies';
import { useLabelLookup } from '@/modules/item-labels';
import { useAuthStore } from '@/stores/auth-store';
import { CameraScanDialog } from './CameraScanDialog';
import { ItemFoundDialog } from './ItemFoundDialog';

/**
 * Sarlavhada: yorliqni skanerlab buyum HOZIR qayerda ekanini ko'rish
 * (`ItemFoundDialog`), keyin buyum yoki buyurtma sahifasiga o'tish.
 */
export function ItemScanButton() {
  const { t } = useTranslation();
  const { data: branding } = useCompanyBranding();
  const lookup = useLabelLookup();
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.user?.role);
  const toWorkshopPage = canAccessRoute(role, '/workshop/items') && !canAccessRoute(role, '/orders/:orderId/items/:itemId');
  const [open, setOpen] = useState(false);
  const [foundId, setFoundId] = useState<string | null>(null);
  if (branding?.itemLabelsEnabled !== true) return null;
  return (
    <>
      <HintTooltip label={t('itemLabels.find')} side="bottom">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('itemLabels.find')}
          onClick={() => setOpen(true)}
        >
          <ScanLine />
        </Button>
      </HintTooltip>
      <CameraScanDialog
        open={open}
        single
        title={t('itemLabels.find')}
        onClose={() => setOpen(false)}
        onSubmit={async (code, method) => {
          const found = await lookup.mutateAsync({ code, method });
          setOpen(false);
          // Tsex xodimi va operatorga to'liq ma'lumot yopiq: oyna «topilmadi» deb qolardi.
          if (toWorkshopPage) navigate(`/workshop/items/${found.itemId}`);
          else setFoundId(found.itemId);
          return found;
        }}
      />
      <ItemFoundDialog
        itemId={foundId}
        onClose={() => setFoundId(null)}
        onScanAgain={() => {
          setFoundId(null);
          setOpen(true);
        }}
      />
    </>
  );
}
