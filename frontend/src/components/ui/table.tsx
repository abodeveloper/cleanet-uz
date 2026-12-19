import { useRef } from "react";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import { useCardCells } from "./use-card-cells";

export function Table({
  className,
  inset,
  phone = "scroll",
  ...props
}: React.HTMLAttributes<HTMLTableElement> & {
  /** Kartaning ichida: tashqi chiziq o‘rniga yumshoq fon. */
  inset?: boolean;
  /**
   * `cards` — telefonda har qator karta: nomi tepada, qolgan ustunlar ostida
   * ikki ustunda, amallar pastda (`index.css` `.table-cards`). Ro'yxatlar shu
   * bilan; ustunlari solishtiriladigan hisobot jadvali `scroll` da qoladi.
   */
  phone?: "scroll" | "cards";
}) {
  const ref = useRef<HTMLTableElement>(null);
  useCardCells(ref, phone === "cards");
  return (
    <div
      className={cn(
        "table-scroll relative w-full overflow-auto",
        phone === "cards" && "table-cards",
        /*
          `overflow-hidden` QO'YILMAYDI: `cn` (tailwind-merge) qarama-qarshi
          utilitalardan OXIRGISINI qoldiradi, ya'ni u yuqoridagi
          `overflow-auto` ni o'chirib, jadvalni kesib qo'yardi — tor
          ekranda o'ng ustunlarga umuman yetib bo'lmasdi. Burchaklarni
          `rounded-xl` o'zi ham qirqadi, chunki scroll konteyner ham
          border-radius bo'yicha klip qiladi.
        */
        inset &&
          "rounded-xl border-x border-foreground/10 [&_thead]:bg-muted/70 [&_thead_tr]:border-b [&_thead_tr]:border-foreground/12 [&_tbody_tr]:border-b [&_tbody_tr]:border-foreground/10 [&_tbody_tr:last-child]:border-b",
      )}
    >
      <table
        ref={ref}
        className={cn("w-full caption-bottom text-sm", className)}
        {...props}
      />
    </div>
  );
}

export function TableHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn(
        "bg-muted/40 [&_tr]:border-b [&_tr]:border-divider",
        className,
      )}
      {...props}
    />
  );
}

export function TableBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody
      className={cn(
        "[&_tr:last-child]:border-0 [&_tr]:border-b [&_tr]:border-divider/80",
        className,
      )}
      {...props}
    />
  );
}

export function TableRow({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        "transition-colors hover:bg-muted/40 data-[state=selected]:bg-muted/60",
        className,
      )}
      {...props}
    />
  );
}

export function TableHead({
  className,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        "h-10 whitespace-nowrap px-4 text-left align-middle text-xs font-medium text-muted-foreground first:pl-5 last:pr-5 sm:px-5",
        className,
      )}
      {...props}
    />
  );
}

/** Ustun nomi + ikonka — sarlavha o‘rtada, tepaga yopishmaydi. */
export function TableHeadLabel({
  icon: Icon,
  children,
  align = "start",
}: {
  icon: LucideIcon;
  children: React.ReactNode;
  align?: "start" | "end";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5",
        align === "end" && "w-full justify-end",
      )}
    >
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      {children}
    </span>
  );
}

export function TableCell({
  className,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        "px-4 py-2.5 align-middle text-sm first:pl-5 last:pr-5 sm:px-5",
        className,
      )}
      {...props}
    />
  );
}
