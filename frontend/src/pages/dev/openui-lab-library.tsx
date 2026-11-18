import './openui-lab-silence-devtools';
import '@openuidev/react-ui/styles/index.css';
/**
 * Muhim: ThemeProvider va openuiLibrary BIR xil entrydan olinadi.
 * `genui-lib` alohida ThemeContext yig'adi — tema chartlarga yetmasdi (doim ko'k).
 */
import { openuiLibrary } from '@openuidev/react-ui';

export const openUiLabLibrary = openuiLibrary;

/** Namuna versiyasi — HMR/eski state eski UI ni ushlab qolmasin. */
export const OPENUI_LAB_DEMO_VERSION = 5;

/**
 * Namuna: rasmiy KPI (SnippetCardBlock) + ustunli grafik + pie + jadval.
 * Ichma-ich Card ISHLAMAYDI — Card.ref ContentChildUnion da yo'q.
 */
export const OPENUI_LAB_DEMO = `root = Stack([note, title, kpis, chartTitle, chart, pieTitle, pie, listTitle, tbl])
note = Callout("success", "Sinov", "Haqiqiy baza yo'q — raqamlar namunaviy. Cleanet yashil temasi.")
title = TextContent("Bugungi ko'rsatkichlar", "large-heavy")
kpis = SnippetCardBlock([kpi1, kpi2, kpi3])
kpi1 = SnippetCardItem("tushum", k1lhs, k1rhs)
k1icon = Icon("circle-dollar-sign", "finance")
k1lhs = IconText(k1icon, "neutral", "m", "Tushum", "Bugun", false, "horizontal")
k1rhs = BoldText("number", "2 450 000 so'm")
kpi2 = SnippetCardItem("buyurtma", k2lhs, k2rhs)
k2icon = Icon("package", "shopping")
k2lhs = IconText(k2icon, "neutral", "m", "Yangi buyurtma", "Bugun", false, "horizontal")
k2rhs = BoldText("number", "18 ta")
kpi3 = SnippetCardItem("qayta", k3lhs, k3rhs)
k3icon = Icon("refresh-cw", "tools")
k3lhs = IconText(k3icon, "neutral", "m", "Qayta yuvish", "Bugun", false, "horizontal")
k3rhs = BoldText("number", "2 ta")
chartTitle = TextContent("So'nggi 7 kun", "large-heavy")
chart = BarChart(days, [s1, s2], "grouped")
days = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"]
s1 = Series("Tushum", [12, 9.8, 14.5, 11, 16, 8.9, 24.5])
s2 = Series("Buyurtma", [10, 8, 12, 9, 14, 7, 18])
pieTitle = TextContent("Xizmatlar ulushi", "large-heavy")
pie = PieChart(pieLabels, pieValues, "donut")
pieLabels = ["Gilam", "Ko'rpa", "Parda", "Boshqa"]
pieValues = [45, 25, 20, 10]
listTitle = TextContent("Namuna buyurtmalar", "large-heavy")
tbl = Table([Col("Raqam", nums), Col("Mijoz", names), Col("Holat", statuses), Col("Summa", sums)])
nums = ["12", "15", "18"]
names = ["Ali Karimov", "Dilnoza Saidova", "Sardor Toshmatov"]
statuses = ["Sexda", "Omborda", "Yetkazilmoqda"]
sums = ["180 000", "95 000", "240 000"]`;
