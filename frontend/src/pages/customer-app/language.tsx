import { useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { customerAppApi, type CustomerAppLocale } from '@/modules/customer-app';
import { ensureLocale } from '@/i18n/resources';
import { appLang, haptic, useApp } from './shared';
import { BottomSheet, Divider, Row, SheetHeader } from './ui';

/** Kabinet tillari — bot bilan bitta (server matnlari shu tillarda). Har til o'z yozuvida. */
const LANGS: { code: CustomerAppLocale; name: string; hint: string; mark: string }[] = [
  { code: 'uz', name: 'O‘zbekcha', hint: 'Lotin yozuvi', mark: 'UZ' },
  { code: 'uz-new', name: 'Özbek', hint: 'Yangi alifbo', mark: 'ÖZ' },
  { code: 'uz-cyrl', name: 'Ўзбекча', hint: 'Кирилл ёзуви', mark: 'ЎЗ' },
  { code: 'ru', name: 'Русский', hint: 'Русский язык', mark: 'RU' },
  { code: 'en', name: 'English', hint: 'English language', mark: 'EN' },
];

/** Til tanlash — pastdan chiqadigan ro'yxat, tanlangani belgili. */
function LanguageSheet({
  current,
  onPick,
  onClose,
}: {
  current: string;
  onPick: (l: CustomerAppLocale) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  return (
    <BottomSheet onClose={onClose}>
        {/* Izoh («Kabinet shu tilda…») olib tashlandi — egasi: kerakmas (2026-12-02). */}
        <SheetHeader icon={Globe} title={t('customerApp.me.languagePick')} onClose={onClose} />
        {LANGS.map((l, i) => (
          <div key={l.code}>
            {i > 0 && current !== l.code && current !== LANGS[i - 1].code ? <Divider /> : null}
            {/* Tanlangan til qatori — och fon bilan ajraladi (bayroq EMAS:
                bayroq davlatni bildiradi, uch o'zbekcha yozuvda bir xil 🇺🇿). */}
            <div className={current === l.code ? '-mx-2 my-0.5 rounded-[14px] bg-(--accent-soft) px-2' : undefined}>
            <Row
              onClick={() => onPick(l.code)}
              before={
                <span
                  className="flex size-10 items-center justify-center rounded-[12px] text-[13px] font-extrabold"
                  style={current === l.code ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : { background: 'var(--card-2)', color: 'var(--muted)' }}
                >
                  {l.mark}
                </span>
              }
              title={l.name}
              subtitle={l.hint}
              after={
                current === l.code ? (
                  <span className="flex size-6 items-center justify-center rounded-full text-white" style={{ background: 'var(--accent)' }}>
                    <Check className="size-3.5" strokeWidth={3.5} />
                  </span>
                ) : (
                  <span className="size-6 rounded-full" style={{ boxShadow: 'inset 0 0 0 2px var(--line)' }} />
                )
              }
            />
            </div>
          </div>
        ))}
    </BottomSheet>
  );
}

export function localeName(code: string): string | undefined {
  return LANGS.find((l) => l.code === code)?.name;
}

/**
 * Til tanlash — «Profil»dagi qator ham, bosh ekran sarlavhasidagi 🌐 tugma ham
 * shu bitta oynani ochadi. Sarlavhada ham turadi: ruscha gapiradigan mijoz
 * o'zbekcha ekranni ochsa, tilni «Profil» ichidan qidirib yurmasin (egasi,
 * 2026-12-01).
 */
export function useLanguagePicker() {
  const { locale, webApp, setLocale } = useApp();
  const [isOpen, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const pick = async (next: CustomerAppLocale) => {
    setOpen(false);
    if (next === locale) return;
    setSwitching(true);
    try {
      await ensureLocale(appLang(next));
      await customerAppApi.setLocale(next);
      haptic(webApp, 'success');
      setLocale(next);
    } finally {
      setSwitching(false);
    }
  };
  return {
    open: () => {
      if (!switching) setOpen(true);
    },
    sheet: isOpen ? (
      <LanguageSheet current={locale} onPick={(l) => void pick(l)} onClose={() => setOpen(false)} />
    ) : null,
  };
}
