import { cn } from "@/lib/utils";

/**
 * Rasmiy brend logolari (`public/payment-brands/`).
 * Click — click.uz (yorug‘ fonda matn qora).
 * Payme — cdn.payme.uz rasmiy horizontal logo.
 */
export function ClickLogo({ className }: { className?: string }) {
  return (
    <img
      src="/payment-brands/click-light.svg"
      alt=""
      width={118}
      height={30}
      className={cn("h-7 w-auto select-none", className)}
      draggable={false}
    />
  );
}

export function PaymeLogo({ className }: { className?: string }) {
  return (
    <img
      src="/payment-brands/payme.svg"
      alt=""
      width={87}
      height={30}
      className={cn("h-7 w-auto select-none", className)}
      draggable={false}
    />
  );
}
