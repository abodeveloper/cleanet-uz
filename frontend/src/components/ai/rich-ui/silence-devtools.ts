/**
 * `@openuidev/react-lang` developmentda «OpenUI Inspect» oynasini o'zi
 * ochadi (CDN + reklama). Bizga kerak emas — bayroq kutubxonadan OLDIN
 * qo'yiladi, avto-mount ishlamaydi. Shu fayl birinchi import bo'lsin.
 */
const AUTO_MOUNT_FLAG = Symbol.for('openui.devtools.autoMount');
(globalThis as Record<symbol, boolean>)[AUTO_MOUNT_FLAG] = true;
