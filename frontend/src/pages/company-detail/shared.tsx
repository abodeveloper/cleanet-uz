import { formatPhoneOrDash, normalizePhone } from "@/lib/phone";

export function PhoneLink({ value }: { value: string | null | undefined }) {
  const formatted = formatPhoneOrDash(value);
  if (formatted === "—") {
    return <span className="text-muted-foreground">—</span>;
  }
  const tel = normalizePhone(value ?? "");

  return (
    <a
      href={tel ? `tel:${tel}` : undefined}
      className="font-medium transition-colors hover:text-primary"
    >
      {formatted}
    </a>
  );
}
