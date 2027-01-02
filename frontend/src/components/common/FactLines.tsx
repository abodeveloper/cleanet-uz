/** «Yorliq: qiymat» qatorlari; qiymati yo'q fakt chizilmaydi. */
export function FactLines({ facts }: { facts: [string, string | null][] }) {
  return (
    <dl className="space-y-1 text-sm">
      {facts.map(([label, value]) =>
        value ? (
          <div key={label} className="flex flex-wrap gap-x-1.5">
            <dt className="text-muted-foreground">{label}:</dt>
            <dd className="min-w-0 break-words font-medium tabular-nums">{value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}
