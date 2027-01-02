'use client';

import { useState } from 'react';
import { getSupabaseClient } from '@/lib/supabase/client';
import { Button } from './ui';
import s from './admin.module.css';

/** The centered card used whenever there is no dashboard to show. */
export function Gate({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={s.gate}>
      <div className={s.gateCard}>
        <span className={s.gatePin} aria-hidden />
        <h1>{title}</h1>
        {children}
      </div>
    </div>
  );
}

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  // An email link that is used or too old comes back with the reason in the address.
  const [error, setError] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('error_description') ?? '');
  const [notice, setNotice] = useState('');

  async function attempt(run: () => Promise<{ error: Error | null }>, success = '') {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { error: failed } = await run();
      if (failed) throw failed;
      setNotice(success);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That didn’t work. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function handleForgotPassword() {
    if (!email.trim()) return setError('Enter your email first.');
    void attempt(
      () => getSupabaseClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/admin` }),
      'Check your email for a link to choose a new password.'
    );
  }

  return (
    <Gate title="RankMap Pro admin">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void attempt(() => getSupabaseClient().auth.signInWithPassword({ email: email.trim(), password }));
        }}
      >
        <label className={s.field}>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
        </label>
        <label className={s.field}>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </label>
        {error && <p className={s.fieldError} role="alert">{error}</p>}
        {notice && <p className={s.fieldGood} role="status">{notice}</p>}
        <Button type="submit" tone="primary" disabled={busy}>{busy ? 'One moment…' : 'Sign in'}</Button>
        <Button tone="quiet" disabled={busy} onClick={handleForgotPassword}>Forgot password</Button>
      </form>
    </Gate>
  );
}
