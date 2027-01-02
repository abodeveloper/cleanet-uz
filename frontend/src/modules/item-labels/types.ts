export interface LabelChecklistItem {
  id: string;
  shortId: string;
  serviceName: string | null;
  /** Xizmatning buyum nomi («Gilam») — eski serverda yo'q. */
  itemName?: string | null;
  printed: boolean;
  /** Yorliq chiqqandan keyin buyum o'zgardi — yangisi kerak (eski serverda yo'q). */
  stale?: boolean;
  scanned: boolean;
  /** Haydovchi mijoz uyida skanerladi. */
  pickupScanned: boolean;
  /** Printer ishlamadi: yorliq sexda chiqadi. */
  skipped: boolean;
  /** Hozir amalda bo'lgan bosqich isbotlari. */
  proofSteps: LabelProofStep[];
  /** O'lcham — skanerdagi «Qolganlar» ro'yxati gilamni shundan taniydi. */
  width: string | null;
  length: string | null;
  area: string | null;
  unitType: 'sq_meter' | 'piece' | 'kg' | null;
  quantity: number;
}

/** Qabulda o'qilgan kodning buyumi (hali qabul qilinmagan). */
export interface IntakeCheckItem {
  itemId: string;
  shortId: string;
  serviceName: string | null;
  /** Xizmatning buyum nomi («Gilam») — eski serverda yo'q. */
  itemName?: string | null;
  width: string | null;
  length: string | null;
  area: string | null;
  unitType: 'sq_meter' | 'piece' | 'kg' | null;
  quantity: number;
  customerName: string | null;
}

/** `intake-check` / `proof-check`: kod o'qildi, server HECH NARSA yozmagan. */
export type LabelCheck =
  | { status: 'ok'; item: IntakeCheckItem }
  | { status: 'already'; item: IntakeCheckItem; scannedAt: string }
  | { status: 'problem'; item: IntakeCheckItem; problem: string }
  /** Bitta buyum amalida boshqa buyumning yorlig'i (bosqich skaneri). */
  | { status: 'wrong_item'; item: IntakeCheckItem }
  | {
      status: 'other_order';
      item: IntakeCheckItem;
      /** O'sha buyumning hozirgi bosqichi (`orderStatus.*`). */
      itemStatus: string;
      /** O'sha buyurtmada ham qabul kutyapti — aks holda gilam aralashib ketgan. */
      awaitingIntake: boolean;
      otherOrder: { id: string; orderNumber: number | null };
    };

export interface LabelChecklist {
  required: boolean;
  /** Birinchi qabul: skanerlanmagan gilam yorlig'i huquqsiz qayta chiqadi. */
  canReprint: boolean;
  items: LabelChecklistItem[];
}

/** Yorliqqa bosiladigan ma'lumot. `code` faqat chop etishda keladi. */
export interface ItemLabel {
  itemId: string;
  code: string;
  shortId: string;
  orderNumber: number;
  companyName: string | null;
  companyLogoUrl: string | null;
  /** Qadoqdagi yakuniy yorliq: narx, summa va «5/6» shu yerda bor. */
  final: boolean;
  itemNumber: number | null;
  itemCount: number | null;
  unitPrice: string | null;
  lineTotal: string | number | null;
  /** Donasiga narxlangan ishlar puli — birlik narxida yo'q. Eski serverda yo'q. */
  pieceWorks?: number;
  customerName: string | null;
  customerPhone: string | null;
  /** Mijozdan olingan kun (ISO). */
  pickedUpAt: string | null;
  serviceName: string | null;
  /** Xizmatning buyum nomi («Gilam») — eski serverda yo'q. */
  itemName?: string | null;
  width: string | null;
  length: string | null;
  area: string | null;
  unitType: 'sq_meter' | 'piece' | 'kg' | null;
  quantity: number;
}

/** Chegirma manbasi bilan — bot va kabinet bilan bir qoida (`customerDiscountLines`). */
export type CustomerDiscountLine =
  | { kind: 'percent'; percent: number; amount: number; washOnly?: boolean }
  | { kind: 'amount'; amount: number }
  | { kind: 'extra'; amount: number }
  /** Mijoz bonusidan to'langan qism. */
  | { kind: 'bonus'; amount: number };

/** Buyurtma cheki — sexdan berishda bitta, raqamlar mijoz tilida. */
export interface OrderSummaryLabel {
  companyName: string | null;
  companyLogoUrl: string | null;
  orderNumber: number;
  customerName: string | null;
  itemCount: number;
  /** Xizmat bo'yicha: «Gilam yuvish · 18 m² × 15 000 · 270 000». */
  /** Xizmat, ichida narx bo'yicha qatorlar — bir narxdagi buyumlar bitta qator. */
  lines: {
    name: string;
    unitType: 'sq_meter' | 'piece' | 'kg' | null;
    count: number;
    total: number;
    rows: { count: number; measure: number; unitPrice: number; total: number }[];
  }[];
  /** Alohida hisoblangan qo'shimcha ishlar. Eski serverda yo'q. */
  works?: { name: string; unitType: 'sq_meter' | 'piece' | 'kg'; measure: number; price: number; total: number }[];
  subtotal: number;
  discounts: CustomerDiscountLine[];
  total: number;
  paid: number;
  paidMethods: ('cash' | 'click' | 'rahmat')[];
  remaining: number;
}

export type LabelScanMethod = 'scan' | 'manual';

export type LabelProofStep =
  | 'wash_start'
  | 'pack_start'
  | 'storage'
  | 'dispatch'
  | 'load'
  | 'handoff'
  | 'delivery';

/** Yorliq qayerda tekshirilmoqda: mijoz uyida yoki sexga qabulda. */
export type LabelStage = 'pickup' | 'intake';

/** Qabuldagi nom — `LabelCheck` bilan bir. */
export type IntakeCheck = LabelCheck;
