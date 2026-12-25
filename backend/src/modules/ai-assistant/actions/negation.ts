import { toCyrillic } from '../../../common/utils/uz-cyrillic.util';
import { foldText } from './action-text.util';

/**
 * «№ 12 ni shoshilinch qilma», «ertaga ko'chirma», «hisobot yuborma» — buyruq
 * emas, uning INKORI. Qoidalar ildizga qarardi («shoshilinch», «ko'chir») va
 * aynan taqiqlangan ishning kartasi chiqardi (chalg'ituvchi gaplar sinovi,
 * 2026-12-25). Javob modelsiz va hech narsa taklif qilinmaydi. Sof.
 *
 * Tor ro'yxat ataylab: «Umidga ayt № 2 ni yuvmasin», «izohiga yoz: qo'ng'iroq
 * qilmang» — bu yerda inkor xabarning ICHIDA, buyruqning o'zi ijobiy.
 */
const NO = '(?:ma|mang|maylik|masin|may tur|may turing|manglar)';
const NEGATED = new RegExp(
  [
    `shoshilinch\\S*\\s+(?:\\S+\\s+)?(?:qil|belgila|qoy)${NO}`,
    `(?:kochir|bekor qil|biriktir|tayinla|shikoyat\\S* (?:yop|och|yoz))${NO}`,
    `(?:hisobot|eslatma|sms|havola)\\S*\\s+(?:\\S+\\s+)?(?:yubor|jonat|qoy|qil)${NO}`,
    `(?:buyurtma|zakaz)\\S*\\s+(?:\\S+\\s+)?(?:och|yarat|qil|yop|qosh)${NO}`,
    `(?:buyurtma|zakaz)\\S*\\s+(?:\\S+\\s+)?(?:ber|qil|och)moqchi\\s+emas`,
  ]
    .map((p) => `(?<![a-z])(?:${p})(?![a-z])`)
    .join('|'),
);
const NEGATED_RU =
  /(?<!\p{L})не\s+(?:надо\s+)?(?:дела|перенос|отправля|присыла|отменя|назнача|закрыва|созда|открыва)\p{L}*/iu;
/** Buyruqning o'zi ijobiy: «ayt», «yoz», «eslat» — inkor uning matnida. */
const CARRIER =
  /(?<![a-z])(?:ayt|aytib qoy|yoz|yozib qoy|eslat|xabar ber|yetkaz)(?:ing|gin)?(?![a-z])|:/;
const CARRIER_RU = /(?<!\p{L})(?:скажи|передай|напиши|напомни)\p{L}*/iu;

const REPORT = /hisobot|eslatma|отч[её]т/;
const PAST_DAY = /(?<![a-z])(?:kecha|otgan kuni)(?![a-z])/;
const OTHER_DAY =
  /(?<![a-z])(?:bugun|ertaga|indin|dushanba|seshanba|chorshanba|payshanba|juma|shanba|yakshanba|keyin)|\d{1,2}\s*-|\d{1,2}[./]\d/;

export function isNegatedCommand(message: string): boolean {
  const said = foldText(message);
  if (/\?\s*$/.test(message)) return false;
  if (CARRIER.test(said) || CARRIER_RU.test(message)) return false;
  return NEGATED.test(said) || NEGATED_RU.test(message);
}

const TEXT = {
  kept: {
    uz: 'Tushundim, hech narsa o‘zgartirmadim.',
    ru: 'Понял, ничего не менял.',
    en: 'Understood, nothing was changed.',
  },
  report: {
    uz: 'Tushundim, hech narsa qo‘shmadim. Avval qo‘yilgan hisobot yoki eslatmani suhbat oynasidagi «Eslatmalar» ro‘yxatidan o‘chirasiz.',
    ru: 'Понял, ничего не добавил. Уже созданный отчёт или напоминание удаляется в списке «Напоминания» в окне чата.',
    en: 'Understood, nothing was added. An existing report or reminder is removed in the «Reminders» list of the chat window.',
  },
  past: {
    uz: 'O‘tib ketgan kunga ko‘chirib bo‘lmaydi. Yangi kunni yozing, masalan «№ 12 ni ertaga soat 15 ga ko‘chir».',
    ru: 'Нельзя перенести на прошедший день. Напишите новый день, например «перенеси № 12 на завтра в 15:00».',
    en: 'An order can’t be moved to a past day. Write the new day, for example «move № 12 to tomorrow 15:00».',
  },
};

/** Inkor yoki o'tgan kunga ko'chirish — karta o'rniga aniq javob. */
export function noActionAnswer(
  message: string,
  lang: 'uz' | 'cyrl' | 'ru' | 'en' = 'uz',
): string | null {
  const say = (t: (typeof TEXT)['kept']) =>
    lang === 'cyrl' ? toCyrillic(t.uz) : t[lang];
  const said = foldText(message);
  if (isNegatedCommand(message)) {
    return say(REPORT.test(said) ? TEXT.report : TEXT.kept);
  }
  if (
    PAST_DAY.test(said) &&
    /(?<![a-z])kochir(?:ing|gin)?(?![a-z])/.test(said) &&
    !OTHER_DAY.test(said)
  ) {
    return say(TEXT.past);
  }
  return null;
}
