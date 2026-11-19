import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { BrandMark } from '@/components/common/PlatformLogo';
import { useLocaleStore } from '@/stores/locale-store';
import { cn } from '@/lib/utils';
import {
  LEGAL_CONTACT_LABELS,
  LEGAL_LANG_NAMES,
  LEGAL_PATH,
  legalDoc,
  resolveLegalLang,
  type LegalKind,
  type LegalLang,
} from './legal-content';

interface PublicContacts {
  contactEmail: string | null;
  contactTelegram: string | null;
  supportPhone: string | null;
}

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';
const LANGS: LegalLang[] = ['uz', 'ru', 'en'];

/**
 * Ochiq huquqiy sahifa (`/privacy`, `/data-deletion`) — tizimga kirmasdan
 * ochiladi: uni Meta tekshiruvchisi va Instagram'da yozgan mijoz o'qiydi.
 * Umumiy `api` mijozi ATAYLAB ishlatilmaydi (u xodim tokenini qo'shadi).
 */
export function LegalPage({ kind }: { kind: LegalKind }) {
  const [params, setParams] = useSearchParams();
  const storedLocale = useLocaleStore((s) => s.locale);
  const lang = resolveLegalLang(
    params.get('lang'),
    hasStoredLocale() ? storedLocale : null,
    typeof navigator !== 'undefined' ? navigator.language : null,
  );
  const doc = legalDoc(kind, lang);
  const other: LegalKind = kind === 'privacy' ? 'data-deletion' : 'privacy';
  const contacts = usePublicContacts();

  useEffect(() => {
    document.title = `${doc.title} — Cleanet`;
    document.documentElement.lang = lang;
  }, [doc.title, lang]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <a href="https://app.cleanet.uz" className="flex items-center gap-2">
            <BrandMark className="size-7" />
            <span className="font-brand text-lg font-bold">Cleanet</span>
          </a>
          <nav className="flex w-full rounded-lg border p-0.5 text-sm sm:w-auto" aria-label="Language">
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setParams({ lang: l }, { replace: true })}
                className={cn(
                  'flex-1 rounded-md px-3 py-1.5 transition-colors sm:flex-none',
                  l === lang
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {LEGAL_LANG_NAMES[l]}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{doc.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{doc.updated}</p>
        <p className="mt-6 leading-relaxed">{doc.intro}</p>

        <div className="mt-8 space-y-8">
          {doc.sections.map((s) => (
            <section key={s.heading}>
              <h2 className="text-lg font-semibold">{s.heading}</h2>
              {s.paragraphs?.map((p) => (
                <p key={p} className="mt-3 leading-relaxed text-foreground/90">
                  {p}
                </p>
              ))}
              {s.list ? (
                <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-foreground/90">
                  {s.list.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
              {s.note ? (
                <p className="mt-3 leading-relaxed text-foreground/90">{s.note}</p>
              ) : null}
            </section>
          ))}

          <section className="rounded-xl border bg-card p-5">
            <h2 className="text-lg font-semibold">{doc.contactHeading}</h2>
            <ContactList contacts={contacts} lang={lang} />
          </section>
        </div>

        <footer className="mt-10 border-t pt-6 text-sm">
          <Link
            to={`${LEGAL_PATH[other]}?lang=${lang}`}
            className="text-primary underline-offset-4 hover:underline"
          >
            {legalDoc(other, lang).title}
          </Link>
          <p className="mt-3 text-muted-foreground">© Cleanet · app.cleanet.uz</p>
        </footer>
      </main>
    </div>
  );
}

function ContactList({
  contacts,
  lang,
}: {
  contacts: PublicContacts | null;
  lang: LegalLang;
}) {
  const labels = LEGAL_CONTACT_LABELS[lang];
  const rows: { label: string; value: string; href: string }[] = [];
  if (contacts?.contactEmail) {
    rows.push({
      label: labels.email,
      value: contacts.contactEmail,
      href: `mailto:${contacts.contactEmail}`,
    });
  }
  if (contacts?.contactTelegram) {
    const handle = contacts.contactTelegram.replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '');
    rows.push({ label: labels.telegram, value: `@${handle}`, href: `https://t.me/${handle}` });
  }
  if (contacts?.supportPhone) {
    rows.push({
      label: labels.phone,
      value: contacts.supportPhone,
      href: `tel:${contacts.supportPhone.replace(/\s/g, '')}`,
    });
  }
  if (!contacts) return null;
  if (!rows.length) {
    return <p className="mt-3 text-sm text-muted-foreground">{labels.none}</p>;
  }
  return (
    <dl className="mt-3 space-y-2 text-sm">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{r.label}:</dt>
          <dd>
            <a href={r.href} className="font-medium text-primary hover:underline">
              {r.value}
            </a>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function usePublicContacts(): PublicContacts | null {
  const [data, setData] = useState<PublicContacts | null>(null);
  useEffect(() => {
    let alive = true;
    axios
      .get<PublicContacts>(`${API_BASE}/platform/contacts/public`)
      .then((r) => alive && setData(r.data))
      .catch(() => alive && setData({ contactEmail: null, contactTelegram: null, supportPhone: null }));
    return () => {
      alive = false;
    };
  }, []);
  return data;
}

function hasStoredLocale(): boolean {
  try {
    return localStorage.getItem('cleanet-locale') !== null;
  } catch {
    return false;
  }
}
