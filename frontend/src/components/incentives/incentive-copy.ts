/**
 * «Qachondan» tanlovining rag'bat matni: kunlik qoidada «Hozirdan» emas,
 * «Bugundan» — kun bir butun hisoblanadi.
 */
export const INCENTIVE_EFFECTIVE_COPY = {
  now: 'incentives.effective.now',
  nowShort: 'incentives.effective.nowShort',
  nowHint: 'incentives.effective.nowHint',
  subtitle: 'incentives.effective.subtitle',
  reductionHint: 'incentives.effective.reductionHint',
  nowBlocked: 'incentives.effective.nowBlocked',
  reductionBlocked: 'incentives.effective.reductionBlocked',
} as const;

/** Yangi qoida — «eski tarif» yo'q: qachondan BOSHLANADI. */
export const INCENTIVE_EFFECTIVE_COPY_NEW = {
  label: 'incentives.effective.labelNew',
  subtitle: 'incentives.effective.subtitleNew',
  nowHint: 'incentives.effective.nowHintNew',
  tomorrowHint: 'incentives.effective.tomorrowHintNew',
  dateHint: 'incentives.effective.dateHintNew',
} as const;

/** Mavjud qoida — yangi SHARTLAR qachondan. */
export const INCENTIVE_EFFECTIVE_COPY_EDIT = {
  label: 'incentives.effective.labelEdit',
  tomorrowHint: 'incentives.effective.tomorrowHintEdit',
  dateHint: 'incentives.effective.dateHintEdit',
} as const;

/**
 * KUNLIK qoidaning «qachondan» matni. Haftalik/oylik qoida bu tanlovni
 * ishlatmaydi — `IncentivePeriodStartPicker` (aniq davr boshlari): kun
 * tilidagi «Bugundan / Ertadan» u yerda yolg'on edi, sana baribir keyingi
 * davr boshiga surilardi.
 */
export function incentiveEffectiveCopy(kind: 'new' | 'edit' | 'toggle') {
  return {
    ...INCENTIVE_EFFECTIVE_COPY,
    ...(kind === 'new'
      ? INCENTIVE_EFFECTIVE_COPY_NEW
      : kind === 'edit'
        ? INCENTIVE_EFFECTIVE_COPY_EDIT
        : {}),
  };
}
