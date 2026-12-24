/**
 * Tayyor namunalar — korxona noldan yozmasin («Olish» formani to'ldiradi, rahbar
 * tuzatib chiqaradi). Bu MAZMUN, tarjima kaliti emas: maqola bir tilda yoziladi,
 * kirill va yangi alifboga Kabinet o'zi o'giradi. Maslahatlar umumiy va ehtiyotkor:
 * narx, muddat, kafolat va kuchli kimyo tavsiyasi yo'q.
 */
export type ArticleSample = {
  key: string;
  /** Xizmatni oldindan tanlash uchun buyum turi (`serviceKindOf`). */
  kind: 'carpet' | 'quilt' | 'curtain' | 'sofa';
  title: string;
  summary: string;
  sections: { title: string; text: string }[];
};

const UZ: ArticleSample[] = [
  {
    key: 'carpet-care',
    kind: 'carpet',
    title: 'Gilam uzoq xizmat qilishi uchun 5 ta qoida',
    summary: 'Yaxshi gilamni yillar emas, kundalik mayda xatolar eskirtiradi. Shu besh odat uni ancha uzoq asraydi.',
    sections: [
      { title: 'Haftada ikki marta changini oling', text: 'Qum va chang tolalar orasiga tushib, ularni ichidan yeydi. Changyutgichni tuk yo‘nalishi bo‘yicha sekin yurgizing.' },
      { title: 'Dog‘ni ishqalamang', text: 'Ishqalasangiz, dog‘ tolaning ichiga kiradi. Quruq oq mato bilan ustidan bosib, namini oling.' },
      { title: 'Har olti oyda aylantiring', text: 'Ko‘p yuriladigan joy tezroq yeyiladi. Gilamni 180 gradusga burib qo‘ysangiz, bir tekis xizmat qiladi.' },
      { title: 'Quyoshdan asrang', text: 'Tik tushadigan nur bo‘yoqni oqartiradi. Kunduzi pardani tortib qo‘ying.' },
      { title: 'Yiliga bir marta chuqur yuvdiring', text: 'Tolaning tubidagi qum changyutgichga chiqmaydi. Uni faqat chuqur yuvish olib tashlaydi.' },
    ],
  },
  {
    key: 'tea-stain',
    kind: 'carpet',
    title: 'Gilamga choy to‘kilsa, birinchi 10 daqiqada nima qilasiz',
    summary: 'Tez va to‘g‘ri harakat qilsangiz, dog‘ qolmasligi mumkin. Eng muhimi ishqalamang.',
    sections: [
      { title: 'Namini darrov oling', text: 'Ustiga quruq oq sochiq qo‘yib, kaft bilan bosing. Sochiq nam tortmay qo‘yguncha quruq joyi bilan takrorlang.' },
      { title: 'Iliq suv bilan yumshating', text: 'Toza matoni iliq suvga botirib, yaxshilab siqing va dog‘ni chetidan o‘rtasiga qarab bosib chiqing.' },
      { title: 'Vositani avval chetda sinang', text: 'Tozalash vositasini gilamning ko‘rinmaydigan burchagida sinab ko‘ring. Rang ketsa, ishlatmang.' },
      { title: 'Quriting', text: 'Joyini shamollating. Nam gilam ustidan yurmang va mebel qo‘ymang.' },
      { title: 'Dog‘ qolsa', text: 'Kuchli vosita sepmang, u bo‘yoqni buzishi mumkin. Qachon va nima to‘kilganini eslab qoling, bu tozalashni osonlashtiradi.' },
    ],
  },
  {
    key: 'quilt-when',
    kind: 'quilt',
    title: 'Ko‘rpa va yostiqni qachon yuvish kerak?',
    summary: 'Ko‘rpa ko‘zga toza ko‘rinsa ham, ichida ter va chang yig‘iladi. Qachon yuvishni shu belgilardan biling.',
    sections: [
      { title: 'Mavsum almashganda', text: 'Qishki ko‘rpani javonga qo‘yishdan oldin yuvdiring. Yuvilmagan ko‘rpada hid qoladi va kuya tushishi oson.' },
      { title: 'Og‘irlashib, qotib qolsa', text: 'Ichi bir joyga to‘planib qolgan bo‘lsa, ko‘rpa issiqni yaxshi ushlamaydi.' },
      { title: 'Allergiya bezovta qilsa', text: 'Ertalab aksirish yoki burun bitishi yostiqdagi changdan bo‘lishi mumkin.' },
      { title: 'Nega uyda qiyin', text: 'Katta ko‘rpa kir mashinasida yaxshi chayilmaydi, ichi to‘liq qurimasa hidlanib qoladi.' },
    ],
  },
  {
    key: 'curtain-home',
    kind: 'curtain',
    title: 'Pardani uyda yuvsa bo‘ladimi?',
    summary: 'Ba’zi pardani bo‘ladi, ba’zisini yo‘q. Avval yorlig‘iga va matosiga qarang.',
    sections: [
      { title: 'Yorliqdagi belgini o‘qing', text: 'Tog‘oradagi suv belgisi ustiga chizilgan bo‘lsa, parda suvda yuvilmaydi.' },
      { title: 'Yupqa tulni bo‘ladi', text: 'Yengil sun’iy tulni nozik rejimda, sovuqroq suvda yuving va siqmang.' },
      { title: 'Qalin va astarli pardani yo‘q', text: 'Baxmal, jakkard va astarli parda uyda kirishib, shaklini yo‘qotishi mumkin.' },
      { title: 'Osishdan oldin', text: 'Biroz nam holda osing, og‘irligi bilan o‘zi tekislanadi.' },
    ],
  },
  {
    key: 'new-carpet-smell',
    kind: 'carpet',
    title: 'Yangi gilamdan hid kelsa nima qilish kerak',
    summary: 'Yangi gilamning hidi odatda bir necha kunda ketadi. Uni tezlashtirish mumkin.',
    sections: [
      { title: 'Shamollating', text: 'Gilamni yoyib, xonani kuniga bir necha marta shamollating. Iloji bo‘lsa, soyada osib qo‘ying.' },
      { title: 'Changyutgich yurgizing', text: 'Yangi gilamda ortiqcha tuk va ishlab chiqarish changi bo‘ladi, birinchi haftalarda bu odatiy hol.' },
      { title: 'Atir sepmang', text: 'Hidni yopadi, lekin olib tashlamaydi, ustiga dog‘ qoldirishi mumkin.' },
      { title: 'Hid ketmasa', text: 'Bir necha haftadan keyin ham o‘tkir hid bo‘lsa, sotuvchiga murojaat qiling yoki gilamni yuvdiring.' },
    ],
  },
  {
    key: 'carpet-storage',
    kind: 'carpet',
    title: 'Gilamni yig‘ib qo‘yishdan oldin 4 ta ish',
    summary: 'Noto‘g‘ri saqlangan gilamga kuya tushadi va g‘ijim izi qoladi. To‘rtta oddiy ish buning oldini oladi.',
    sections: [
      { title: 'Avval tozalang', text: 'Kuya iflos junni yaxshi ko‘radi. Yuvilmagan gilamni uzoq saqlamang.' },
      { title: 'To‘liq quriting', text: 'Ozgina nam ham yopiq joyda hid va mog‘or beradi.' },
      { title: 'Buklamang, o‘rang', text: 'Buklangan joyda iz qoladi va tola sinadi. Gilamni tekis qilib rulon qiling.' },
      { title: 'Nafas oladigan matoga soling', text: 'Yopiq polietilen ichida nam yig‘iladi. Rulonni quruq joyda yotqizib saqlang, ustiga og‘ir narsa qo‘ymang.' },
    ],
  },
];

const RU: ArticleSample[] = [
  {
    key: 'carpet-care',
    kind: 'carpet',
    title: '5 правил, чтобы ковёр служил долго',
    summary: 'Ковёр старят не годы, а мелкие ежедневные ошибки. Эти пять привычек заметно продлят ему жизнь.',
    sections: [
      { title: 'Пылесосьте дважды в неделю', text: 'Песок попадает между ворсинками и перетирает их изнутри. Ведите щётку медленно, по направлению ворса.' },
      { title: 'Не трите пятно', text: 'От трения пятно уходит глубже. Прижмите сухую белую ткань и соберите влагу.' },
      { title: 'Раз в полгода разворачивайте', text: 'Там, где ходят чаще, ковёр изнашивается быстрее. Поверните его на 180 градусов.' },
      { title: 'Берегите от солнца', text: 'Прямые лучи выжигают краску. Днём задёргивайте шторы.' },
      { title: 'Раз в год отдавайте на глубокую чистку', text: 'Песок у основания ворса пылесос не достаёт, его убирает только глубокая стирка.' },
    ],
  },
  {
    key: 'tea-stain',
    kind: 'carpet',
    title: 'Пролили чай на ковёр: что делать в первые 10 минут',
    summary: 'Если действовать быстро и правильно, следа может не остаться. Главное — не тереть.',
    sections: [
      { title: 'Сразу соберите влагу', text: 'Положите сухое белое полотенце и прижмите ладонью. Меняйте сторону, пока ткань не перестанет намокать.' },
      { title: 'Смягчите тёплой водой', text: 'Смочите чистую ткань, хорошо отожмите и промокните пятно от края к середине.' },
      { title: 'Проверьте средство на углу', text: 'Сначала попробуйте на незаметном месте. Если сходит цвет, не используйте.' },
      { title: 'Просушите', text: 'Проветрите комнату. Не ходите по влажному ковру и не ставьте мебель.' },
      { title: 'Если след остался', text: 'Не заливайте его сильными средствами, они могут испортить краску. Запомните, что и когда пролилось: это поможет при чистке.' },
    ],
  },
  {
    key: 'quilt-when',
    kind: 'quilt',
    title: 'Когда пора стирать одеяло и подушки?',
    summary: 'Даже чистое на вид одеяло копит пот и пыль. Понять, что пора, помогут эти признаки.',
    sections: [
      { title: 'Сменился сезон', text: 'Постирайте зимнее одеяло, прежде чем убрать его в шкаф. В нестираном остаётся запах и легко заводится моль.' },
      { title: 'Стало тяжёлым и сбилось', text: 'Если наполнитель собрался комками, одеяло хуже держит тепло.' },
      { title: 'Беспокоит аллергия', text: 'Утреннее чихание и заложенный нос могут быть от пыли в подушке.' },
      { title: 'Почему дома сложно', text: 'Большое одеяло плохо выполаскивается в машине, а непросохшее внутри начинает пахнуть.' },
    ],
  },
  {
    key: 'curtain-home',
    kind: 'curtain',
    title: 'Можно ли стирать шторы дома?',
    summary: 'Одни можно, другие нет. Сначала посмотрите на ярлык и ткань.',
    sections: [
      { title: 'Прочитайте значок на ярлыке', text: 'Если таз с водой перечёркнут, стирать в воде нельзя.' },
      { title: 'Тонкий тюль можно', text: 'Лёгкий синтетический тюль стирайте в деликатном режиме, в прохладной воде и без отжима.' },
      { title: 'Плотные и с подкладкой нельзя', text: 'Бархат, жаккард и шторы на подкладке дома могут сесть и потерять форму.' },
      { title: 'Перед тем как повесить', text: 'Вешайте чуть влажными, они выпрямятся под своим весом.' },
    ],
  },
  {
    key: 'new-carpet-smell',
    kind: 'carpet',
    title: 'Новый ковёр пахнет: что делать',
    summary: 'Обычно запах уходит за несколько дней. Это можно ускорить.',
    sections: [
      { title: 'Проветривайте', text: 'Расстелите ковёр и проветривайте комнату несколько раз в день. Если можно, повесьте его в тени.' },
      { title: 'Пройдитесь пылесосом', text: 'В новом ковре есть лишний ворс и фабричная пыль, в первые недели это нормально.' },
      { title: 'Не брызгайте духами', text: 'Они перекроют запах, но не уберут его и могут оставить пятно.' },
      { title: 'Если запах не уходит', text: 'Если через несколько недель запах всё ещё резкий, обратитесь к продавцу или отдайте ковёр в стирку.' },
    ],
  },
  {
    key: 'carpet-storage',
    kind: 'carpet',
    title: '4 дела перед тем, как убрать ковёр на хранение',
    summary: 'При неправильном хранении заводится моль и остаются заломы. Четыре простых шага это предотвратят.',
    sections: [
      { title: 'Сначала почистите', text: 'Моль любит грязную шерсть. Не храните нестираный ковёр подолгу.' },
      { title: 'Полностью просушите', text: 'Даже немного влаги в закрытом месте даёт запах и плесень.' },
      { title: 'Сверните, а не складывайте', text: 'На сгибах остаётся след и ломается ворс. Сверните ковёр ровным рулоном.' },
      { title: 'Заверните в дышащую ткань', text: 'В глухом полиэтилене собирается влага. Храните рулон лёжа в сухом месте, ничего тяжёлого сверху не кладите.' },
    ],
  },
];

export function articleSamples(locale: string): ArticleSample[] {
  return locale === 'ru' ? RU : UZ;
}

/** Hali olinmaganlari: shu nomli maqola bo'lsa namuna ro'yxatdan chiqadi. */
export function unusedSamples(locale: string, titles: string[]): ArticleSample[] {
  const used = new Set(titles.map((x) => x.trim().toLowerCase()));
  return articleSamples(locale).filter((s) => !used.has(s.title.toLowerCase()));
}

/** «Gilam yuvish (Oddiy)» → «Gilam yuvish». */
export function serviceBaseName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '').trim() || name;
}
