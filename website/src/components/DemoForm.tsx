'use client';

import { useState, type FormEvent } from 'react';

type State = 'idle' | 'sending' | 'sent' | 'error';

type DemoText = {
  name: string;
  namePh: string;
  phone: string;
  phonePh: string;
  size: string;
  sizes: string[];
  submit: string;
  sending: string;
  privacy: string;
  sent: string;
  error: string;
  phoneError: string;
};

/** Demo so'rovi — `/api/demo` orqali Cleanet jamoasining Telegram chatiga tushadi. */
export function DemoForm({ f, locale }: { f: DemoText; locale: string }) {
  const [state, setState] = useState<State>('idle');
  const [phoneError, setPhoneError] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const phone = String(data.get('phone') ?? '');
    if (phone.replace(/\D/g, '').length < 9) {
      setPhoneError(true);
      return;
    }
    setPhoneError(false);
    setState('sending');
    try {
      const res = await fetch('/api/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.get('name'),
          phone,
          size: data.get('size'),
          company: data.get('company'), // tuzoq maydon — botlar to'ldiradi
          locale,
        }),
      });
      setState(res.ok ? 'sent' : 'error');
    } catch {
      setState('error');
    }
  };

  if (state === 'sent') {
    return (
      <div className="sent show" role="status">
        {f.sent}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <label htmlFor="f-name">
        {f.name}
        <input id="f-name" name="name" autoComplete="name" placeholder={f.namePh} maxLength={80} />
      </label>
      <label htmlFor="f-phone">
        {f.phone}
        <input
          id="f-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder={f.phonePh}
          maxLength={20}
          aria-invalid={phoneError}
          aria-describedby={phoneError ? 'f-phone-err' : undefined}
        />
        {phoneError && <span id="f-phone-err" className="form-err">{f.phoneError}</span>}
      </label>
      <label htmlFor="f-size">
        {f.size}
        <select id="f-size" name="size" defaultValue={f.sizes[1]}>
          {f.sizes.map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: -9999 }} />
      <button className="btn btn-primary" type="submit" disabled={state === 'sending'}>
        {state === 'sending' ? f.sending : f.submit}
      </button>
      {state === 'error' ? <span className="form-err" role="alert">{f.error}</span> : <small>{f.privacy}</small>}
    </form>
  );
}
