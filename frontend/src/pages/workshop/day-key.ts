/** Kun kaliti — Toshkent kuni; brauzer mintaqasida boshqa kunga o'tib ketmasin. */
export const noonOf = (day: string) => `${day}T12:00:00+05:00`;
export const weekdayOf = (day: string) => String(new Date(noonOf(day)).getUTCDay() || 7);
