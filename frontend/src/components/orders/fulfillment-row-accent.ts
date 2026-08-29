type FulfillmentMode = 'workshop' | 'on_site' | string | null | undefined;

/** Joyida qator — chapda nozik indigo chiziq (Holat/yashil bilan aralashmasin). */
export function fulfillmentRowAccentClass(
  mode?: FulfillmentMode,
): string | undefined {
  if (mode !== 'on_site') return undefined;
  return 'border-l-[3px] border-l-indigo-500';
}
