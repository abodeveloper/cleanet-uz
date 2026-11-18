/**
 * `@openuidev/react-lang` developmentda «OpenUI Inspect» oynasini
 * o‘zi ochadi (CDN + Autofix reklama). Bizga kerak emas — bayroqni
 * oldindan qo‘yamiz, avto-mount ishlamaydi.
 *
 * `openui-lab-library.tsx` shu faylni react-lang DAN OLDIN import qiladi.
 */
const AUTO_MOUNT_FLAG = Symbol.for('openui.devtools.autoMount');
(globalThis as Record<symbol, boolean>)[AUTO_MOUNT_FLAG] = true;
