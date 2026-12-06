import { useState } from 'react';
import { Copy, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Brauzerdagi Kabinet havolasi: nusxalash va QR. Ikki joyda bir xil —
 * «SMS → Avtomatik xabarlar» (kirish) va «SMS xabarnoma → Ko'paytirish» (rozilik
 * Kabinetda yig'iladi, 2026-12-06).
 */
export function KabinetLinkRow({ size = 'default' }: { size?: 'default' | 'sm' }) {
  const { t } = useTranslation();
  const companyId = useAuthStore((s) => s.user?.companyId);
  const [qr, setQr] = useState(false);
  if (!companyId) return null;
  const url = `${window.location.origin}/c/${companyId}`;
  const copy = () => {
    navigator.clipboard
      .writeText(url)
      .then(() => appToast.success('notificationSettings.customerSms.copied'))
      .catch(() => undefined);
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {/* Tor oynada (`sm`) havola alohida qatorda — tugmalar uni «http://127.0…» gacha qisardi. */}
        <code
          className={`min-w-0 flex-1 truncate rounded-lg bg-muted/60 px-3 py-2 text-sm ${size === 'sm' ? 'basis-full' : ''}`}
        >
          {url}
        </code>
        <Button type="button" variant="outline" size={size} onClick={copy}>
          <Copy className="size-4" />
          {t('notificationSettings.customerSms.copy')}
        </Button>
        <Button type="button" variant="outline" size={size} onClick={() => setQr((v) => !v)}>
          <QrCode className="size-4" />
          {t('notificationSettings.customerSms.qr')}
        </Button>
      </div>
      {qr && (
        <div className="w-fit rounded-xl bg-white p-3 ring-1 ring-border">
          <QRCodeSVG value={url} size={160} />
        </div>
      )}
    </div>
  );
}
