import { useState } from 'react';
import { Clock, Eye, Printer, Ruler } from 'lucide-react';
import {
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { usePrintLocale } from './use-print-locale';
import {
  itemLabelsDocument,
  orderSummaryDocument,
  printItemLabels,
  printOrderSummary,
} from '@/lib/print-item-labels';
import { useCompanyBranding } from '@/modules/companies';
import type { ItemLabel, OrderSummaryLabel } from '@/modules/item-labels';

/** Yorliq 58×60 mm; oynada shuncha marta kattaroq ko'rinadi. */
const PREVIEW_SCALE = 1.5;
const LABEL_W_MM = 58;
const LABEL_H_MM = 60;

/**
 * Namuna: haqiqiy korxona nomi va logosi bilan ikkala yorliq (qabul va qadoq).
 * Ma'lumot to'qima, kod ham namunaviy — skanerlansa hech narsa topilmaydi.
 */
function sampleLabels(name: string, logoUrl: string | null): ItemLabel[] {
  const base = {
    itemId: 'sample',
    code: 'K7SS6W',
    shortId: '12-1',
    orderNumber: 12,
    companyName: name,
    companyLogoUrl: logoUrl,
    customerName: 'Abbos Ibragimov',
    customerPhone: '+998935221776',
    pickedUpAt: new Date().toISOString(),
    serviceName: 'Gilam yuvish',
    width: '2.00',
    length: '3.00',
    area: '6.00',
    unitType: 'sq_meter' as const,
    quantity: 1,
  };
  return [
    {
      ...base,
      final: false,
      itemNumber: null,
      itemCount: null,
      unitPrice: null,
      lineTotal: null,
    },
    {
      ...base,
      final: true,
      itemNumber: 1,
      itemCount: 3,
      unitPrice: '15000.00',
      lineTotal: 90000,
    },
  ];
}

function sampleSummary(name: string, logoUrl: string | null): OrderSummaryLabel {
  return {
    companyName: name,
    companyLogoUrl: logoUrl,
    orderNumber: 12,
    customerName: 'Abbos Ibragimov',
    itemCount: 5,
    lines: [
      {
        name: 'Gilam yuvish',
        unitType: 'sq_meter',
        count: 3,
        total: 300000,
        rows: [
          { count: 2, measure: 12, unitPrice: 15000, total: 180000 },
          { count: 1, measure: 6, unitPrice: 20000, total: 120000 },
        ],
      },
      {
        name: "Ko'rpa yuvish",
        unitType: 'piece',
        count: 2,
        total: 100000,
        rows: [{ count: 2, measure: 2, unitPrice: 50000, total: 100000 }],
      },
    ],
    subtotal: 400000,
    discounts: [
      { kind: 'percent', percent: 10, amount: 40000 },
      { kind: 'extra', amount: 10000 },
    ],
    total: 350000,
    paid: 100000,
    paidMethods: ['cash'],
    remaining: 250000,
  };
}

type PreviewKind = 'first' | 'final' | 'order';

const PREVIEW_KINDS: PreviewKind[] = ['first', 'final', 'order'];

function LabelFrame({ html, title }: { html: string; title: string }) {
  // Chop etishdagi aynan o'sha hujjat: ko'rinish bilan qog'oz farq qilmasin.
  const doc = html.replace('</style>', `body{zoom:${PREVIEW_SCALE}}</style>`);
  return (
    <iframe
      title={title}
      srcDoc={doc}
      className="block max-w-full rounded-[10px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06),0_12px_32px_-12px_rgba(0,0,0,0.28)] ring-1 ring-black/5"
      style={{
        width: `${LABEL_W_MM * PREVIEW_SCALE}mm`,
        height: `${LABEL_H_MM * PREVIEW_SCALE}mm`,
      }}
    />
  );
}

/**
 * Sozlamalarda: yorliq qanday chiqishini printersiz ko'rish va sinab chop etish.
 * Bir vaqtda BITTA yorliq, katta: uchtasi yonma-yon turganda oyna siqilib,
 * uchinchisi pastga tushib qirqilardi. Har biri ostida QACHON chiqishi.
 */
export function LabelPreviewButton() {
  const { t } = useTranslation();
  const printLocale = usePrintLocale();
  const { data: branding } = useCompanyBranding();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<PreviewKind>('first');
  const labels = sampleLabels(branding?.name ?? '', branding?.logoUrl ?? null);
  const summary = sampleSummary(branding?.name ?? '', branding?.logoUrl ?? null);
  const html =
    kind === 'order'
      ? orderSummaryDocument(summary, printLocale)
      : itemLabelsDocument([kind === 'first' ? labels[0] : labels[1]], printLocale);
  const tabLabel: Record<PreviewKind, string> = {
    first: t('itemLabels.preview.tabFirst'),
    final: t('itemLabels.preview.tabFinal'),
    order: t('itemLabels.preview.tabOrder'),
  };
  const whenText: Record<PreviewKind, string> = {
    first: t('itemLabels.preview.whenFirst'),
    final: t('itemLabels.preview.whenFinal'),
    order: t('itemLabels.preview.whenOrder'),
  };
  const printSelected = () => {
    if (kind === 'order') void printOrderSummary(summary, printLocale);
    else void printItemLabels([kind === 'first' ? labels[0] : labels[1]], printLocale);
  };

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Eye />
        {t('itemLabels.preview.open')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('itemLabels.preview.title')}</DialogTitle>
            <DialogDescription>{t('itemLabels.preview.hint')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Tabs value={kind} onValueChange={(v) => setKind(v as PreviewKind)}>
              <div className={`${segmentTabsShell} sm:w-full`}>
                <TabsList className={segmentTabsList}>
                  {PREVIEW_KINDS.map((k) => (
                    <TabsTrigger key={k} value={k} className={segmentTabsTrigger}>
                      {tabLabel[k]}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
            </Tabs>
            <div className="flex flex-col items-center gap-4 rounded-2xl bg-muted/50 px-4 py-8 dark:bg-white/5">
              <LabelFrame html={html} title={tabLabel[kind]} />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-background px-2.5 py-1 text-xs font-medium tabular-nums text-muted-foreground ring-1 ring-border">
                <Ruler className="size-3.5" />
                {t('itemLabels.preview.size')}
              </span>
            </div>
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <Clock className="mt-0.5 size-4 shrink-0" />
              <span>{whenText[kind]}</span>
            </p>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={printSelected}>
              <Printer />
              {t('itemLabels.preview.print')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
