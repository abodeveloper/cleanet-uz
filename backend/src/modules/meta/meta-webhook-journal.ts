import { Injectable } from '@nestjs/common';

/**
 * Oxirgi Meta webhook chaqiruvlari — super admin «Meta (Instagram)» tabida
 * ko'rsin (server jurnaliga kirmasdan: Meta panelidagi «Test» keldimi, imzo
 * to'g'rimi). XOTIRADA, ATAYLAB bazada emas: bu sozlashdagi yordam, tarix
 * emas; jarayon qayta ishga tushsa tozalanadi. Xabar MATNI yozilmaydi —
 * faqat tuzilishi (`describeWebhook`).
 */
export type MetaWebhookOutcome = 'ok' | 'bad_signature' | 'error';

export interface MetaWebhookJournalEntry {
  at: string;
  outcome: MetaWebhookOutcome;
  /** `instagram 1784…:[message]` — obyekt, hisob va hodisa turlari. */
  summary: string;
  /** Murojaatga yozilgan xabarlar soni (Test namunasi — 0). */
  stored: number;
}

export const META_WEBHOOK_JOURNAL_SIZE = 20;

@Injectable()
export class MetaWebhookJournal {
  private entries: MetaWebhookJournalEntry[] = [];

  record(entry: Omit<MetaWebhookJournalEntry, 'at'>): void {
    this.entries = [
      { at: new Date().toISOString(), ...entry },
      ...this.entries,
    ].slice(0, META_WEBHOOK_JOURNAL_SIZE);
  }

  list(): MetaWebhookJournalEntry[] {
    return this.entries;
  }
}
