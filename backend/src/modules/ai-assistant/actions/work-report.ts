import { UserRole } from '../../../common/enums';
import { toCyrillic } from '../../../common/utils/uz-cyrillic.util';
import { extractOrderRef } from '../tools/assistant-message.util';
import { pagesForRole } from '../tools/assistant-nav-links';
import type { AssistantNavLink } from '../tools/assistant-tool.types';
import { foldText, isQuestionLike } from './action-text.util';

/**
 * Xodim ishini AYTADI: «yo'lga chiqdim», «№ 8 ni tsexga topshirdim», «№ 6 ni
 * yuvib bo'ldim». AI buni belgilay olmaydi (rasm, joy va pul ekranda so'raladi),
 * lekin model «belgilandi» deb yolg'on aytardi (rol sinovi, 2026-12-25). Javob
 * modelsiz: qaysi sahifada qaysi tugma. Sof.
 */
/** Ekrandagi tugma nomi — haydovchi ekrani bilan bir xil (`help-examples.spec`). */
export const WORK_BUTTONS = {
  enRoute: { uz: 'Yo‘lga chiqishni tasdiqlash', ru: 'Подтвердить выезд' },
  markArrived: { uz: 'Yetib keldim', ru: 'Я на месте' },
  loadPickupInVan: { uz: 'Mashinaga oldim', ru: 'Загрузил в машину' },
  completePickup: { uz: 'Tsexga topshirish', ru: 'Сдать в цех' },
} as const;

type Step = {
  is: RegExp;
  href: string;
  button: keyof typeof WORK_BUTTONS | null;
};

const DRIVER: Step[] = [
  {
    is: /yolga chiq(dim|dik)$|yolga tushdim$|^я?\s*(выехал|поехал)а?$/,
    href: '/tasks',
    button: 'enRoute',
  },
  {
    is: /yetib (keldim|bordim|keldik)$|^я?\s*(приехал|доехал)а?$|^я? ?на месте$/,
    href: '/tasks',
    button: 'markArrived',
  },
  {
    is: /mashinaga (oldim|ortdim|yukladim|soldim)$|gilam\S* (olib ketdim|oldim)$/,
    href: '/tasks',
    button: 'loadPickupInVan',
  },
  {
    is: /(tsex|sex)ga (topshirdim|olib keldim|berdim|tashladim)$|(сдал|привез|привёз)а? .{0,25}в цех$/,
    href: '/tasks',
    button: 'completePickup',
  },
  {
    is: /(yetkazdim|yetkazib berdim|mijozga (berdim|topshirdim)|topshirdim)$|^(я )?(доставил|отвез|отвёз)а?( заказ)?( № ?\d+)?$/,
    href: '/tasks',
    button: null,
  },
];
const WASH =
  /(yuvdim|yuvib (boldim|tugatdim|qoydim)|yuvishni (tugatdim|boshladim|yakunladim))$/;
const STEPS: Partial<Record<UserRole, Step[]>> = {
  [UserRole.DRIVER]: DRIVER,
  [UserRole.WASHER]: [{ is: WASH, href: '/workshop/wash', button: null }],
  [UserRole.PACKAGER]: [
    {
      is: /(qadoqladim|qadokladim|qadoqlab (boldim|tugatdim|qoydim)|qadoqlashni (tugatdim|boshladim))$/,
      href: '/workshop/pack',
      button: null,
    },
  ],
  [UserRole.ON_SITE_WASHER]: [
    {
      is: new RegExp(
        `${WASH.source}|yetib (keldim|bordim)$|(ishni )?(tugatdim|boshladim)$`,
      ),
      href: '/tasks',
      button: null,
    },
  ],
};

export function workReportAnswer(
  message: string,
  role: UserRole,
  locale: string,
  /** Xodim menyusi — sahifa nomi uning tilida. */
  pages: AssistantNavLink[] = pagesForRole(role),
): { text: string; links: AssistantNavLink[] } | null {
  const said = foldText(message).replace(/[\s.!]+$/, '');
  if (said.split(' ').length > 8 || isQuestionLike(message)) return null;
  const raw = message
    .toLowerCase()
    .trim()
    .replace(/[\s.!]+$/, '');
  const step = STEPS[role]?.find((s) => s.is.test(said) || s.is.test(raw));
  if (!step) return null;
  const page = pages.find((p) => p.href === step.href);
  if (!page) return null;
  const ref = extractOrderRef(message);
  const no = ref && /^\d+$/.test(ref) ? `№ ${ref}` : null;
  const text = locale.startsWith('ru')
    ? [
        'Я не могу отметить это за вас, пока ничего не записано.',
        `Откройте страницу **${page.label}**${no ? `, заказ ${no},` : ''} и ${step.button ? `нажмите «${WORK_BUTTONS[step.button].ru}».` : 'отметьте работу там.'}`,
      ]
    : [
        'Buni o‘rningizga belgilay olmayman, hozircha hech narsa yozilmadi.',
        `**${page.label}** sahifasini oching${no ? `, ${no} buyurtmada` : ' va'} ${step.button ? `«${WORK_BUTTONS[step.button].uz}» tugmasini bosing.` : 'ishni o‘sha yerda belgilang.'}`,
      ];
  const answer = text.join(' ');
  return {
    text: locale.includes('cyrl') ? toCyrillic(answer) : answer,
    links: [page],
  };
}
