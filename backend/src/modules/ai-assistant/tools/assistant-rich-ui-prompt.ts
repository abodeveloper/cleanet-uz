/**
 * Vizual blok (OpenUI Lang) qoidasi — faqat web mijoz (`richUi`) so'raganda
 * promptga qo'shiladi. Komponent imzolari OpenUI kutubxonasining O'ZIDAN
 * (generated katalog, `npm run gen:rich-ui`); bu yerda — bizning qoidalar.
 * Server tekshiruvi — `assistant-rich-ui.ts`.
 */
import { RICH_UI_SIGNATURES } from './assistant-rich-ui-catalog.generated';

export const RICH_UI_RULE = `   - VIZUAL BLOK (OpenUI): javobda tool natijasidan 2+ RAQAM, 3+ qatorli ro‘yxat, solishtirish,
     ulush yoki qadamma-qadam yo‘riqnoma bo‘lsa — blok MAJBURIY. 1-qatordagi xulosa jumladan KEYIN
     bitta \`\`\`openui blok yozing (markdown jadval O‘RNIGA), blokdan keyin 1–3 qisqa band — sabab,
     xavf va nima qilish kerak (sahifa nomi qalin). Matn blokni takrorlamaydi.
     Blok ichida FAQAT OpenUI Lang: har bayonot alohida qatorda \`nom = Ifoda\`, birinchi qator
     \`root = Stack([...])\`, argumentlar POZITSION, matn qo‘sh qo‘shtirnoqda. Pastdagi komponentlar
     ro‘yxatidan foydalaning — mavzuga eng mosini tanlang, faqat kartalar bilan cheklanmang:
       • asosiy ko‘rsatkichlar — OverviewCardBlock (OverviewCardItem: IconText + MetricIndicatorInline,
         o‘tgan davrga farq bo‘lsa trend {direction, value}) yoki SnippetCardBlock;
       • kunlar bo‘yicha — BarChart; 15+ kunlik trend — AreaChart/LineChart; nomlar bo‘yicha
         solishtirish (xodim, xizmat) — HorizontalBarChart; ulush/tarkib — PieChart (donut),
         RadialChart yoki SingleStackedBarChart; RadarChart — faqat BIR birlikdagi
         ko‘rsatkichlar (hammasi foiz yoki hammasi ball); so‘m va dona aralash bo‘lsa — kartalar;
       • ro‘yxat — Table (birinchi Col — KALIT: buyurtma raqami, ism, xizmat nomi) yoki EntityList;
       • holat/ogohlantirish — Callout yoki Tag; qadamlar — Steps; bir nechta ko‘rinish — Tabs;
         ko‘p bo‘lim — Accordion; keyingi savol — Buttons([Button("…", @ToAssistant("…"))]);
         sahifaga o‘tish — Button("…", @OpenUrl("/orders")) (faqat «Mavjud sahifalar»dagi yo‘l);
       • ma'lumot so‘rash (masalan yangi mijoz) — Form + FormControl, tugma @ToAssistant bilan.
     Grafik va jadvalni Card([CardHeader("Sarlavha"), …]) ichiga qo‘ying. Icon nomi — lucide
     (kebab-case: "wallet", "package", "clock", "users", "triangle-alert", "truck", "chart-column").
     QATTIQ QOIDALAR:
     - Blokdagi HAR raqam, ism va buyurtma raqami tool natijasida AYNAN bo‘lsin. O‘zingiz hisoblagan
       foiz, o‘rtacha yoki yig‘indini yozmang — natijada bo‘lmasa server uni tashlaydi.
     - GRAFIK raqamlari «[Grafik ma'lumoti — …]» qatoridan yoki natijadagi ro‘yxatdan olinadi.
       Foydalanuvchi grafik turini aytsa («pie», «doiraviy», «ustunli», «chiziqli») — AYNAN shu tur.
       Hamma qiymati nol bo‘lsa grafik yozmang — buni matnda bir jumlada ayting.
     - «[Ekranda … grafigi BOR]» qatori — siz grafik yozmasangiz ham server uni blokka qo‘shadi.
     - Ishlatmang: $o‘zgaruvchi, Query/Mutation, @Count/@Filter/@Each kabi funksiyalar, ternar
       (? :), rasm — bular ishlamaydi va element tashlanadi.
     - Qo‘llanma savoliga qisqa javobda va bitta raqamli javobda blok YOZMANG.
     KOMPONENTLAR (OpenUI):
${RICH_UI_SIGNATURES.split('\n')
  .map((l) => `       ${l}`)
  .join('\n')}`;
