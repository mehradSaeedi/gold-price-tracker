import React, { useEffect, useState } from 'react';
import './styles/auth.css';

async function postJSON(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const messages = {
      invalid_phone: 'شماره موبایل معتبر نیست.',
      invalid_or_expired_code: 'کد نادرست است یا اعتبار آن تمام شده است.',
      try_again_later: 'کمی صبر کنید و دوباره تلاش کنید.',
      sms_send_failed: 'ارسال پیامک انجام نشد. کمی بعد دوباره تلاش کنید.',
    };
    throw new Error(messages[result.error] || 'درخواست انجام نشد. دوباره تلاش کنید.');
  }
  return result;
}

export function AuthGate({ Dashboard }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeRequested, setCodeRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      try {
        const response = await fetch('/auth/session', { cache: 'no-store' });
        if (active) setAuthenticated(response.ok);
      } catch {
        if (active) setMessage('اتصال به سرور برقرار نشد.');
      } finally {
        if (active) setChecking(false);
      }
    };
    checkSession();
    const timer = window.setInterval(checkSession, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  async function requestCode(event) {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      await postJSON('/auth/request-code', { phone });
      setCodeRequested(true);
      setMessage('اگر این شماره مجاز باشد، کد ورود برای آن ارسال می‌شود.');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  async function verifyCode(event) {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      await postJSON('/auth/verify-code', { phone, code });
      setAuthenticated(true);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  async function logout() {
    await fetch('/auth/logout', { method: 'POST' });
    setAuthenticated(false); setCode(''); setCodeRequested(false);
  }

  if (checking) return <main className="auth-screen"><p>در حال بررسی ورود…</p></main>;
  if (authenticated) return <><button className="auth-logout" type="button" onClick={logout}>خروج</button><Dashboard /></>;

  return (
    <main className="auth-screen" dir="rtl">
      <form className="auth-card" onSubmit={codeRequested ? verifyCode : requestCode}>
        <p className="auth-kicker">ورود به</p>
        <h1>طلا لنز</h1>
        <p className="auth-description">برای ورود، شماره موبایل تأییدشده را وارد کنید.</p>
        {!codeRequested ? (
          <label>شماره موبایل
            <input autoComplete="tel" inputMode="tel" dir="ltr" value={phone} onChange={event => setPhone(event.target.value)} placeholder="0912..." required />
          </label>
        ) : (
          <>
            <label>کد پیامک‌شده
              <input autoComplete="one-time-code" inputMode="numeric" dir="ltr" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="------" required />
            </label>
            <button className="auth-back" type="button" onClick={() => { setCodeRequested(false); setMessage(''); }}>تغییر شماره موبایل</button>
          </>
        )}
        {message && <p className="auth-message" role="status">{message}</p>}
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'لطفاً صبر کنید…' : codeRequested ? 'تأیید و ورود' : 'دریافت کد ورود'}</button>
      </form>
    </main>
  );
}
