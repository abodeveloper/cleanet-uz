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
type Step = { is: RegExp; href: string; button: string | null };

const DRIVER: Step[] = [
  {
    is: /yolga chiq(dim|dik)$|yolga tushdim$/,
    href: '/tasks',
    button: 'Yo‘lga chiqishni tasdiqlash',
  },
  {
    is: /yetib (keldim|bordim|keldik)$/,
    href: '/tasks',
    button: 'Yetib keldim',
  },
  {
    is: /mashinaga (oldim|ortdim|yukladim|soldim)$|gilam\S* (olib ketdim|oldim)$/,
    href: '/tasks',
    button: 'Mashinaga oldim',
  },
  {
    is: /(tsex|sex)ga (topshirdim|olib keldim|berdim|tashladim)$/,
    href: '/tasks',
    button: 'Tsexga topshirish',
  },
  {
    is: /(yetkazdim|yetkazib berdim|mijozga (berdim|topshirdim)|topshirdim)$/,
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
): { text: string; links: AssistantNavLink[] } | null {
  const said = foldText(message).replace(/[\s.!]+$/, '');
  if (said.split(' ').length > 8 || isQuestionLike(message)) return null;
  const step = STEPS[role]?.find((s) => s.is.test(said));
  if (!step) return null;
  const page = pagesForRole(role).find((p) => p.href === step.href);
  if (!page) return null;
  const ref = extractOrderRef(message);
  const no = ref && /^\d+$/.test(ref) ? `№ ${ref}` : null;
  const text = locale.startsWith('ru')
    ? [
        'Я не могу отметить это за вас, пока ничего не записано.',
        `Откройте страницу **${page.label}**${no ? `, заказ ${no},` : ''} и ${step.button ? `нажмите «${step.button}».` : 'отметьте работу там.'}`,
      ]
    : [
        'Buni o‘rningizga belgilay olmayman, hozircha hech narsa yozilmadi.',
        `**${page.label}** sahifasini oching${no ? `, ${no} buyurtmada` : ' va'} ${step.button ? `«${step.button}» tugmasini bosing.` : 'ishni o‘sha yerda belgilang.'}`,
      ];
  const answer = text.join(' ');
  return {
    text: locale.includes('cyrl') ? toCyrillic(answer) : answer,
    links: [page],
  };
}
