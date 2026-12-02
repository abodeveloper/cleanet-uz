import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { customerAppApi } from '@/modules/customer-app';
import { CodeSheet } from './code-login';
import { haptic, useApp } from './shared';
import { CenterSheet, IconBadge, PrimaryButton } from './ui';

/** Bot odamni tanishini so'rash oralig'i. */
const POLL_MS = 2000;

/**
 * Brauzerdagi Kabinetga kirish va ro'yxatdan o'tish — IKKI usul
 * (2026-11-26 kelishilgan): telefon raqami + SMS kod (`CodeSheet`) yoki
 * Telegram orqali (korxona botida «Start» va raqamni ulashish, bepul).
 * Ikkalasida ham raqam bazada bo'lmasa hisob ochiladi (server hal qiladi).
 * Qaysi usul ko'rinishi korxonaga bog'liq: SMS — «Kirish kodlari» guruhi,
 * Telegram — korxona boti.
 */
export function WebLoginSheet({
  companyId,
  sms,
  telegram,
  onDone,
  onClose,
}: {
  companyId: string;
  sms: boolean;
  telegram: boolean;
  onDone: (token: string, isNew: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const [tg, setTg] = useState(!sms && telegram);
  // SMS hozir yo'q bo'lib chiqdi (sahifa eskirgan) — Telegram'ga o'tamiz, orqaga yo'l yo'q.
  const [smsDown, setSmsDown] = useState(false);

  if (tg) {
    return (
      <TelegramLoginSheet
        companyId={companyId}
        onDone={onDone}
        onBack={sms && !smsDown ? () => setTg(false) : null}
        onClose={onClose}
      />
    );
  }
  return (
    <CodeSheet
      contactHint
      title={t('customerApp.code.loginTitle')}
      text={t('customerApp.code.loginTextNew')}
      codeText={(phone) => t('customerApp.code.loginSentNew', { phone })}
      requestCode={(phone) => customerAppApi.requestLoginCode(companyId, phone)}
      verify={async (phone, code) => {
        const res = await customerAppApi.verifyLogin(companyId, phone, code);
        onDone(res.token, res.isNew === true);
      }}
      onDone={() => undefined}
      onClose={onClose}
      onSmsUnavailable={
        telegram
          ? () => {
              setSmsDown(true);
              setTg(true);
            }
          : undefined
      }
      footer={
        telegram ? (
          <>
            <div className="flex items-center gap-3 py-1 text-[12.5px] font-semibold text-(--muted)">
              <span className="h-px flex-1 bg-(--line)" />
              {t('customerApp.code.or')}
              <span className="h-px flex-1 bg-(--line)" />
            </div>
            <TelegramButton onClick={() => setTg(true)} />
          </>
        ) : null
      }
    />
  );
}

function TelegramButton({ onClick }: { onClick: () => void }) {
  const { t } = useApp();
  return (
    <button
      type="button"
      onClick={onClick}
      className="ca-press flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-(--card-2) text-[15px] font-bold"
    >
      <Send className="size-5 text-[#229ED9]" />
      {t('customerApp.code.tgButton')}
    </button>
  );
}

type TgState =
  | { kind: 'starting' }
  | { kind: 'waiting'; url: string; nonce: string }
  | { kind: 'expired' }
  | { kind: 'error' };

/**
 * Telegram orqali kirish: chipta olinadi, «Telegram'ni ochish» — bot
 * havolasi (oddiy `<a>`: server javobidan keyin `window.open` brauzerda
 * «popup» deb to'silardi), sahifa bot odamni tanishini kutadi (so'rab turadi).
 */
function TelegramLoginSheet({
  companyId,
  onDone,
  onBack,
  onClose,
}: {
  companyId: string;
  onDone: (token: string, isNew: boolean) => void;
  onBack: (() => void) | null;
  onClose: () => void;
}) {
  const { t, webApp } = useApp();
  const [state, setState] = useState<TgState>({ kind: 'starting' });
  const done = useRef(false);

  // Chipta — ochilganda va «Qayta urinish» da (`attempt`).
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    customerAppApi.telegramLoginStart(companyId).then(
      (res) => alive && setState({ kind: 'waiting', url: res.url, nonce: res.nonce }),
      () => alive && setState({ kind: 'error' }),
    );
    return () => {
      alive = false;
    };
  }, [companyId, attempt]);

  useEffect(() => {
    if (state.kind !== 'waiting') return;
    let alive = true;
    const tick = async () => {
      if (!alive || done.current) return;
      try {
        const res = await customerAppApi.telegramLoginPoll(companyId, state.nonce);
        if (!alive) return;
        if (res.status === 'ready') {
          done.current = true;
          haptic(webApp, 'success');
          onDone(res.token, res.isNew);
          return;
        }
        if (res.status === 'expired') {
          setState({ kind: 'expired' });
          return;
        }
      } catch {
        // tarmoq uzilishi — keyingi urinishda
      }
      if (alive) window.setTimeout(() => void tick(), POLL_MS);
    };
    const id = window.setTimeout(() => void tick(), POLL_MS);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [state, companyId, onDone, webApp]);

  return (
    <CenterSheet onClose={onClose}>
      <div className="space-y-4 px-1 pb-2">
        <div className="flex items-start gap-3 pr-9">
          <IconBadge icon={Send} tone="brand" size={44} />
          <div className="min-w-0">
            <p className="text-[18px] font-extrabold leading-snug">{t('customerApp.code.tgTitle')}</p>
            <p className="mt-0.5 text-[13.5px] leading-snug text-(--muted)">
              {state.kind === 'expired'
                ? t('customerApp.code.tgExpired')
                : state.kind === 'error'
                  ? t('customerApp.code.tgBusy')
                  : t('customerApp.code.tgText')}
            </p>
          </div>
        </div>
        {state.kind === 'waiting' ? (
          <a
            href={state.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ca-press flex h-12 w-full items-center justify-center gap-2 rounded-[14px] text-[15.5px] font-extrabold text-white"
            style={{ background: '#229ED9' }}
          >
            <Send className="size-5" />
            {t('customerApp.code.tgOpen')}
          </a>
        ) : state.kind === 'starting' ? (
          <PrimaryButton className="h-12" busy disabled>
            {t('customerApp.code.tgOpen')}
          </PrimaryButton>
        ) : (
          <PrimaryButton
            className="h-12"
            onClick={() => {
              setState({ kind: 'starting' });
              setAttempt((n) => n + 1);
            }}
          >
            {t('customerApp.code.tgRetry')}
          </PrimaryButton>
        )}
        {onBack ? (
          <button
            type="button"
            className="ca-press flex items-center gap-1 text-[13.5px] font-bold text-(--muted)"
            onClick={onBack}
          >
            <ArrowLeft className="size-4" />
            {t('customerApp.code.back')}
          </button>
        ) : null}
      </div>
    </CenterSheet>
  );
}
