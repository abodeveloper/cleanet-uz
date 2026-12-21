import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { User } from '../../../entities/user.entity';
import { OperationsService } from '../../operations/operations.service';
import {
  formatLineAnalysis,
  type LineAnalysis,
} from '../../operations/workshop-analysis';
import type { WorkshopAnalysis } from '../../operations/workshop-analysis.query';
import { languageHint } from '../llm/language-hint';
import { SystemTextService } from '../llm/system-text.service';
import { sanitizePromptText } from '../tools/assistant-message.util';
import {
  acceptWorkshopBrief,
  WORKSHOP_BRIEF_PROMPT,
} from './workshop-brief-rules';

/** Sahifa modelni shuncha kutadi; kechiksa — qoida matni, AI matni keyingi ochishda. */
const WAIT_MS = 12_000;
/** Model rad etilgan yoki yiqilgan: shu vaqt qayta urinilmaydi. */
const RETRY_MS = 60 * 60_000;
const MAX_ENTRIES = 500;

/**
 * «AI xulosasi» kartasi: sababni qoidalar topadi (`loadWorkshopAnalysis`), model
 * faqat tushuntiradi. Muammo topilmasa model chaqirilmaydi.
 *
 * Matn xotirada, bazada emas: faktlar kun davomida o'zgarmaydi, shuning uchun
 * bo'lim, til va kunga bitta chaqiruv. Server qayta ishga tushsa yana bittadan —
 * jadval va migratsiya bundan qimmatroq.
 */
@Injectable()
export class WorkshopBriefService {
  private readonly texts = new Map<
    string,
    { text: Promise<string | null>; retryAt: number }
  >();

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly operations: OperationsService,
    private readonly systemText: SystemTextService,
  ) {}

  /** Bo'limlar tahlili — shu lavozim ko'rishi mumkin bo'lgan qismi. */
  async analysis(user: AuthUser): Promise<WorkshopAnalysis[]> {
    const lines = await this.operations.getWorkshopAnalysis();
    // Kim qachon ishda bo'lmagani — davomat, u rahbar va menejerda ochiq.
    // Ruxsat berish ham operatorning ishi emas.
    if ([UserRole.COMPANY_ADMIN, UserRole.MANAGER].includes(user.role)) {
      return lines;
    }
    return lines.map((l) => ({ ...l, analysis: withoutPeople(l.analysis) }));
  }

  /** Chat uchun: hamma bo'lim bitta matnda — kartadagi sonlar bilan bir xil. */
  async facts(user: AuthUser): Promise<string> {
    return (await this.analysis(user)).map(factsOf).join('\n\n');
  }

  async brief(
    user: AuthUser,
    washLine: string,
    locale: string,
  ): Promise<{ analysis: LineAnalysis; text: string | null }> {
    const line = (await this.analysis(user)).find((l) => l.id === washLine);
    if (!line) return { analysis: { status: 'thin' }, text: null };
    const { analysis } = line;
    if (analysis.status !== 'queue' || !user.companyId) {
      return { analysis, text: null };
    }
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), WAIT_MS);
    });
    const text = await Promise.race([
      this.textFor(user.companyId, factsOf(line), locale.toLowerCase()),
      late,
    ]);
    clearTimeout(timer);
    return { analysis, text };
  }

  /** Bir vaqtda ikki kishi ochsa ham bitta chaqiruv: `Promise` saqlanadi. */
  private textFor(
    companyId: string,
    facts: string,
    locale: string,
  ): Promise<string | null> {
    const hint = languageHint(locale);
    const key = createHash('sha1')
      .update([companyId, businessDateKey(new Date()), hint, facts].join('|'))
      .digest('hex');
    const known = this.texts.get(key);
    if (known && known.retryAt > Date.now()) return known.text;
    const entry = {
      text: this.write(companyId, facts, hint).catch(() => null),
      retryAt: Infinity,
    };
    void entry.text.then((text) => {
      if (text === null) entry.retryAt = Date.now() + RETRY_MS;
    });
    this.texts.set(key, entry);
    if (this.texts.size > MAX_ENTRIES) {
      this.texts.delete(this.texts.keys().next().value!);
    }
    return entry.text;
  }

  private async write(companyId: string, facts: string, hint: string) {
    const staff = await this.db.getRepository(User).find({
      where: { companyId },
      select: ['id', 'fullName'],
    });
    const names = staff.map((u) => u.fullName);
    return this.systemText.write(companyId, {
      label: 'Tsex xulosasi',
      systemInstruction: `${WORKSHOP_BRIEF_PROMPT}\n9) ${hint}`,
      userText: `MA'LUMOT:\n<<<\n${facts}\n>>>\n\nShu ma'lumotdan xulosa yozing.`,
      accept: (text) => acceptWorkshopBrief(text, facts, names),
    });
  }
}

const factsOf = (line: WorkshopAnalysis) =>
  formatLineAnalysis(
    line.name ?? (line.id === 'none' ? 'Bo‘limsiz buyumlar' : 'Tsex'),
    line.analysis,
    (s) => sanitizePromptText(s, 60),
  );

const withoutPeople = (analysis: LineAnalysis): LineAnalysis =>
  analysis.status === 'thin'
    ? analysis
    : { ...analysis, absence: null, advice: null };
