/**
 * Vizual blok (OpenUI Lang) qoidasi — faqat web mijoz (`richUi`) so'raganda
 * promptga qo'shiladi. Komponentlar ro'yxati frontend kutubxonasi bilan
 * BIR XIL (`frontend/src/components/ai/rich-ui/library.tsx`; guard
 * `assistant-rich-ui-sync.spec.ts`). Server tekshiruvi — `assistant-rich-ui.ts`.
 */
export const RICH_UI_COMPONENTS = [
  'Kpis',
  'Kpi',
  'BarChart',
  'LineChart',
  'Series',
  'PieChart',
  'Table',
  'Col',
] as const;

export const RICH_UI_RULE = `   - VIZUAL BLOK (KPI kartalar, grafik, jadval): javobda tool natijasidan 2 va undan ko‘p RAQAM yoki
     3+ qatorli ro‘yxat bo‘lsa — blok MAJBURIY: 1-qatordagi xulosa jumladan KEYIN bitta \`\`\`openui blok yozing
     (markdown jadval O‘RNIGA). Blok ichida FAQAT OpenUI Lang, har bayonot alohida qatorda:
       root = Stack([k, c, t])                     — 1–4 element, foydaliligi tartibida
       k = Kpis([a, b, c])                          — 2–4 ta asosiy raqam; ichida FAQAT Kpi (grafik/jadval — Stack'da alohida)
       a = Kpi("Yorliq", "Qiymat", "Izoh", "icon", "tone")
           icon: money | orders | clock | users | refresh | alert | check | truck | chart
           tone: good | bad | warning | neutral (yomon holat — bad/warning, oddiy — neutral)
       c = BarChart("Sarlavha", ["12.11", "13.11"], [Series("Buyurtmalar", [3, 0])], "count")
           LineChart — o‘sha argumentlar (uzoq davr trendi); unit: som | count | percent
       p = PieChart("Sarlavha", ["Gilam", "Ko‘rpa"], [12, 4], "count")   — ulush, 2–8 bo‘lak
       t = Table("Sarlavha", [Col("Buyurtma", ["#2", "#9"]), Col("Mijoz", ["Ali Valiyev", "Vali Aliyev"])])
           — birinchi ustun KALIT (buyurtma raqami, ism, xizmat nomi), ko‘pi bilan 6 ustun, 30 qator
     QATTIQ QOIDALAR:
     - Blokdagi HAR raqam, ism va buyurtma raqami tool natijasida AYNAN bo‘lsin. O‘zingiz hisoblagan
       foiz, o‘rtacha yoki yig‘indini yozmang — natijada bo‘lmasa tekshiruvda tashlanadi.
     - GRAFIK raqamlari «[Grafik ma'lumoti — …]» qatoridan yoki natijadagi ro‘yxatdan olinadi. Qaysi turi:
       kunlar bo‘yicha son/summa — BarChart; 15+ kunlik trend — LineChart; ulush/tarkib (toifa, xizmat,
       holat, to‘lov usuli) — PieChart; nomlar bo‘yicha solishtirish (xodim, xizmat) — BarChart.
       Foydalanuvchi grafik turini aytsa («pie», «doiraviy», «ustunli», «chiziqli») — AYNAN shu tur.
       Hamma qiymati nol bo‘lsa grafik yozmang (u tashlanadi) — buni matnda bir jumlada ayting.
     - «[Ekranda … grafigi BOR]» qatori — siz grafik yozmasangiz ham server uni blokka qo‘shadi.
     - Matn blokni TAKRORLAMAYDI va unga tayanmaydi («yuqoridagi karta», «jadvalda ko‘ring» — yo‘q):
       blokdan keyin 1–3 qisqa band — sabab, xavf va nima qilish kerak (sahifa nomi qalin).
     - Qo‘llanma savoli, bitta raqamli javob yoki raqamsiz javobda blok YOZMANG.`;
