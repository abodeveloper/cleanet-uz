import { useState } from 'react';
import { ScanLine } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { HintTooltip } from '@/components/common';
import { CustomerQrFoundDialog } from '@/components/customers/CustomerQrScanButton';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { canAccessRoute } from '@/lib/role-access';
import { isCustomerQr, useScanCustomerQr, type CustomerQrScan } from '@/modules/bonus';
import { isLabelCode, useLabelLookup } from '@/modules/item-labels';
import { useAuthStore } from '@/stores/auth-store';
import { CameraScanDialog } from './CameraScanDialog';
import { ItemFoundDialog } from './ItemFoundDialog';
import { useHeaderScans } from './use-header-scans';

/**
 * Sarlavhada: yorliqni skanerlab buyum HOZIR qayerda ekanini ko'rish
 * (`ItemFoundDialog`), keyin buyum yoki buyurtma sahifasiga o'tish. Telefonda
 * mijozning «Bonus» QR'ini ham shu tugma o'qiydi (`useHeaderScans`).
 */
export function ItemScanButton() {
  const { t } = useTranslation();
  const { label, merged } = useHeaderScans();
  const customerScan = useScanCustomerQr();
  const lookup = useLabelLookup();
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.user?.role);
  const toWorkshopPage = canAccessRoute(role, '/workshop/items') && !canAccessRoute(role, '/orders/:orderId/items/:itemId');
  const [open, setOpen] = useState(false);
  const [foundId, setFoundId] = useState<string | null>(null);
  const [customer, setCustomer] = useState<CustomerQrScan | null>(null);
  if (!label) return null;
  const title = t(merged ? 'itemLabels.scanAny' : 'itemLabels.find');
  return (
    <>
      <HintTooltip label={title} side="bottom">
        <Button
          variant="ghost"
          size="icon"
          aria-label={title}
          onClick={() => setOpen(true)}
        >
          <ScanLine />
        </Button>
      </HintTooltip>
      <CameraScanDialog
        open={open}
        single
        title={title}
        {...(merged ? { accept: (code: string) => isLabelCode(code) || isCustomerQr(code), notOursKey: 'itemLabels.notOurCode' } : {})}
        onClose={() => setOpen(false)}
        onSubmit={async (code, method) => {
          if (merged && isCustomerQr(code)) {
            const result = await customerScan.mutateAsync(code);
            setOpen(false);
            setCustomer(result);
            return;
          }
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
      <CustomerQrFoundDialog
        data={customer}
        onClose={() => setCustomer(null)}
        onScanAgain={() => {
          setCustomer(null);
          setOpen(true);
        }}
      />
    </>
  );
}
