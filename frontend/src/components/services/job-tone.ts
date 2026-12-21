import { Droplets, Package, Shirt, type LucideIcon } from 'lucide-react';

/**
 * Tsex ishining rangi — faqat ish turini bildiradi (maket «Tsex sozlamalari»,
 * egasi 2026-12-21): ko‘k — yuvish, binafsha — qadoqlash, to‘q sariq —
 * qo‘shimcha ish («Dazmol»). Bo‘lim kartasi, xodim tugmasi va jadval bir xil
 * rangda, aks holda bir ish ikki ekranda boshqacha ko‘rinardi.
 */
export type JobTone = 'wash' | 'pack' | 'work';

export const JOB_ICON: Record<JobTone, LucideIcon> = { wash: Droplets, pack: Package, work: Shirt };

/** Belgi (chip) — matn bilan son yoki ish nomi. */
export const JOB_CHIP: Record<JobTone, string> = {
  wash: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  pack: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  work: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
};

/** Yoqilgan tugma; o‘chig‘i — oddiy outline. */
export const JOB_ON: Record<JobTone, string> = {
  wash: 'border-blue-600/70 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  pack: 'border-violet-600/70 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  work: 'border-amber-600/70 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
};
