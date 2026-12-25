import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { toCyrillic } from '../../../common/utils/uz-cyrillic.util';
import { AssistantMemory } from '../../../entities/assistant-memory.entity';
import { askLang, type AskLang } from '../actions/direct-command';
import {
  MEMORY_CHARS,
  MEMORY_MAX,
  memoriesAbout,
  parseMemoryAsk,
  sameMemory,
} from './memory-rules';

export type MemoryItem = { id: string; text: string; createdAt: Date };
export type MemoryAnswer = { text: string; suggestions: string[] };

type Lang = Exclude<AskLang, 'cyrl'>;
const WHERE: Record<Lang, string> = {
  uz: 'Ko‘rish va o‘chirish: suhbatlar ro‘yxatidagi «Xotira».',
  ru: 'Посмотреть и удалить: «Память» в списке чатов.',
  en: 'See or delete it: “Memory” in the chat list.',
};
const COPY = {
  saved: {
    uz: (s: string) => `Eslab qoldim: «${s}». Yangi suhbatlarda ham bilaman.`,
    ru: (s: string) => `Запомнил: «${s}». Буду знать и в новых чатах.`,
    en: (s: string) => `Remembered: “${s}”. I will know it in new chats too.`,
  },
  already: {
    uz: (s: string) => `Buni allaqachon eslab qolganman: «${s}».`,
    ru: (s: string) => `Это я уже помню: «${s}».`,
    en: (s: string) => `I already remember this: “${s}”.`,
  },
  what: {
    uz: () =>
      'Nimani eslab qolay? Masalan: «Eslab qol: javobni qisqa yoz» yoki «Meni Abdulloh deb chaqir».',
    ru: () => 'Что запомнить? Например: «Запомни: отвечай коротко».',
    en: () =>
      'What should I remember? For example: “Remember: keep answers short”.',
  },
  name: {
    uz: (s: string) =>
      `Ismingizni har suhbatda bilaman: ${s}. Boshqacha chaqirishimni istasangiz: «Meni … deb chaqir».`,
    ru: (s: string) => `Ваше имя я знаю в каждом чате: ${s}.`,
    en: (s: string) => `I know your name in every chat: ${s}.`,
  },
  reminder: {
    uz: () =>
      'Bunga vaqt aytilgan, shuning uchun eslatma qo‘ygan ma’qul: vaqtida sizga xabar keladi. Soatini ham qo‘shib yozing.',
    ru: () =>
      'Здесь указано время, поэтому лучше поставить напоминание: сообщение придёт вовремя. Напишите и час.',
    en: () =>
      'This has a time, so a reminder fits better: you will get a message then. Add the hour as well.',
  },
  secret: {
    uz: () =>
      'Parol, kod va karta raqamini xotirada saqlamayman — bu xavfsiz emas.',
    ru: () => 'Пароли, коды и номера карт я не сохраняю — это небезопасно.',
    en: () => 'I do not store passwords, codes or card numbers — it is unsafe.',
  },
  long: {
    uz: () =>
      `Bu juda uzun. ${MEMORY_CHARS} belgidan oshmaydigan qilib, asosiy gapini yozing.`,
    ru: () => `Слишком длинно. Напишите главное, до ${MEMORY_CHARS} знаков.`,
    en: () =>
      `Too long. Write the main point in up to ${MEMORY_CHARS} characters.`,
  },
  full: {
    uz: () =>
      `Xotira to‘ldi: ${MEMORY_MAX} ta gap bor. Avval keraksizini o‘chiring.`,
    ru: () =>
      `Память заполнена: ${MEMORY_MAX} записей. Сначала удалите лишнее.`,
    en: () => `Memory is full: ${MEMORY_MAX} items. Delete one first.`,
  },
  empty: {
    uz: () =>
      'Hozircha hech narsa saqlanmagan. «Eslab qol: …» deb yozsangiz, yangi suhbatlarda ham bilaman.',
    ru: () =>
      'Пока ничего не сохранено. Напишите «Запомни: …», и я буду знать это в новых чатах.',
    en: () =>
      'Nothing is saved yet. Write “Remember: …” and I will know it in new chats.',
  },
  list: {
    uz: () => 'Eslab qolganlarim:',
    ru: () => 'Я помню:',
    en: () => 'I remember:',
  },
  forgot: {
    uz: (s: string) => `Unutdim: «${s}».`,
    ru: (s: string) => `Забыл: «${s}».`,
    en: (s: string) => `Forgotten: “${s}”.`,
  },
  which: {
    uz: () => 'Qaysi birini unutay? Aniqroq yozing:',
    ru: () => 'Что именно забыть? Напишите точнее:',
    en: () => 'Which one should I forget? Be more specific:',
  },
} satisfies Record<string, Record<Lang, (s: string) => string>>;

/**
 * Doimiy xotira: xodim o'zi aytgan gaplar, hamma suhbatda. Har so'rov
 * `user_id` VA `company_id` bilan: hamkasbniki ko'rinmaydi, o'chirilmaydi.
 */
@Injectable()
export class AssistantMemoryService {
  constructor(
    @InjectRepository(AssistantMemory)
    private readonly repo: Repository<AssistantMemory>,
  ) {}

  private own(user: AuthUser) {
    return { userId: user.userId || user.sub, companyId: user.companyId! };
  }

  async list(user: AuthUser): Promise<MemoryItem[]> {
    if (!user.companyId) return [];
    const rows = await this.repo.find({
      where: this.own(user),
      order: { createdAt: 'ASC' },
      take: MEMORY_MAX,
    });
    return rows.map(({ id, text, createdAt }) => ({ id, text, createdAt }));
  }

  /** Ro'yxat oynasidan qo'shish. */
  async add(raw: string, user: AuthUser): Promise<void> {
    const ask = parseMemoryAsk(`Eslab qol: ${raw}`);
    // Oynada vaqtli gap ham mumkin («bugungi hisobotni…»): qaror odamniki.
    const text =
      ask?.kind === 'save' || ask?.kind === 'reminder' ? ask.text : null;
    if (!text) {
      throw new BadRequestException(
        ask?.kind === 'secret' ? COPY.secret.uz() : COPY.what.uz(),
      );
    }
    const result = await this.save(text, user);
    if (result === 'full' || result === 'long') {
      throw new BadRequestException(COPY[result].uz());
    }
  }

  async remove(id: string, user: AuthUser): Promise<void> {
    const { affected } = await this.repo.delete({ id, ...this.own(user) });
    if (!affected)
      throw new NotFoundException('Bu yozuv allaqachon o‘chirilgan');
  }

  private async save(
    text: string,
    user: AuthUser,
  ): Promise<'saved' | 'already' | 'full' | 'long'> {
    if (text.length > MEMORY_CHARS) return 'long';
    const rows = await this.list(user);
    const old = rows.find((r) => sameMemory(r.text, text));
    if (old) {
      if (old.text === text) return 'already';
      // «Meni … deb chaqir» — yangisi eskisining o'rniga.
      await this.repo.update({ id: old.id, ...this.own(user) }, { text });
      return 'saved';
    }
    if (rows.length >= MEMORY_MAX) return 'full';
    await this.repo.insert({ ...this.own(user), text });
    return 'saved';
  }

  /** Suhbatdagi «eslab qol», «nimalarni eslab qolgansan», «unut»; boshqa gap — `null`. */
  async answer(
    message: string,
    user: AuthUser,
    locale: string,
    before?: { role: string; text: string },
  ): Promise<MemoryAnswer | null> {
    if (!user.companyId) return null;
    const ask = parseMemoryAsk(message);
    if (!ask) return null;
    const said = askLang(locale);
    const lang: Lang = said === 'cyrl' ? 'uz' : said;
    const reply = (
      key: keyof typeof COPY,
      opts: { arg?: string; rows?: MemoryItem[]; where?: boolean } = {},
      suggestions: string[] = [],
    ): MemoryAnswer => {
      const frame = (s: string) => (said === 'cyrl' ? toCyrillic(s) : s);
      // Xodimning gapi o'zi yozganidek qoladi — faqat bizning matn o'giriladi.
      const text = [
        frame(COPY[key][lang]('\u0001')).replace('\u0001', opts.arg ?? ''),
        ...(opts.rows ?? []).map((r) => `- ${r.text}`),
        ...(opts.where ? [`\n${frame(WHERE[lang])}`] : []),
      ].join('\n');
      return { text, suggestions };
    };

    switch (ask.kind) {
      case 'what':
      case 'secret':
        return reply(ask.kind);
      case 'name':
        return reply('name', { arg: user.fullName });
      case 'reminder':
        return reply(
          'reminder',
          {},
          lang === 'uz' ? [`${ask.text} — soat 9 da eslat`.slice(0, 120)] : [],
        );
      case 'save': {
        const result = await this.save(ask.text, user);
        return reply(result, {
          arg: ask.text,
          where: result === 'saved' || result === 'full',
        });
      }
      case 'list': {
        const rows = await this.list(user);
        return rows.length
          ? reply('list', { rows, where: true })
          : reply('empty');
      }
      case 'forget_all': {
        // Hammasini bir gap bilan o'chirmaymiz: noto'g'ri eshitilsa qaytmaydi.
        const rows = await this.list(user);
        return rows.length
          ? reply('which', { rows, where: true })
          : reply('empty');
      }
      case 'forget': {
        const rows = await this.list(user);
        // «Buni unut» — hozirgina saqlangani.
        const vague =
          !ask.text || /^(buni|shuni|oxirgisini|это|this|it)$/.test(ask.text);
        const last = vague
          ? rows.filter((r) => before?.text.includes(`«${r.text}»`))
          : memoriesAbout(ask.text, rows);
        // Xotirada bunday gap yo'q — «kartani unut» boshqa ish haqida.
        if (!last.length) {
          if (!vague) return null;
          // Modelga borsa, o'chirmasdan «unutdim» deb yozardi.
          return rows.length ? reply('which', { rows }) : reply('empty');
        }
        if (last.length > 1) return reply('which', { rows: last });
        await this.remove(last[0].id, user);
        return reply('forgot', { arg: last[0].text });
      }
    }
  }
}
