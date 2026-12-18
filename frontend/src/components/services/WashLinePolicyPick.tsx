import { ChoiceRow } from '@/components/common/ChoiceRow';

/**
 * Ko'p vazifa siyosati — bitta tanlov (`ChoiceRow` radio).
 * Checkbox emas: variantlar bir-birini istisno qiladi.
 */
export function PolicyOption({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <div className={disabled ? 'pointer-events-none opacity-60' : undefined}>
      <ChoiceRow checked={checked} title={label} hint={hint} onSelect={onChange} />
    </div>
  );
}
