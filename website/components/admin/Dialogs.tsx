'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { callAdminApi } from '@/lib/admin-api';
import { getSupabaseClient } from '@/lib/supabase/client';
import { userName } from './format';
import type { UserRow } from './types';
import { Avatar, Button, Icon, Modal, useAdmin, type Confirmation, type IconName, type View } from './ui';
import s from './admin.module.css';

export function ConfirmDialog({ title, body, action, danger, input, typeToConfirm, run, done, onClose }: Confirmation & { onClose: () => void }) {
  const { toast, reload } = useAdmin();
  const [text, setText] = useState(input?.value ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = typeToConfirm !== undefined && text.trim().toLowerCase() !== typeToConfirm;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (locked || busy) return;
    setBusy(true);
    setError('');
    try {
      await run(text.trim());
      toast(done);
      reload();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That didn’t work');
      setBusy(false);
    }
  }

  return (
    <Modal label={title} className={s.dialog} onClose={() => !busy && onClose()}>
      <form onSubmit={submit}>
        <h2>{title}</h2>
        <div className={s.dialogText}>{body}</div>
        {(input || typeToConfirm) && (
          <label className={s.field}>
            <span>{input?.label ?? <>Type <strong>{typeToConfirm}</strong> to confirm</>}</span>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} autoComplete="off" autoFocus />
          </label>
        )}
        {error && <p className={s.fieldError} role="alert">{error}</p>}
        <div className={s.dialogActions}>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" tone={danger ? 'danger' : 'primary'} disabled={busy || locked}>{busy ? 'Working…' : action}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useAdmin();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: failed } = await getSupabaseClient().auth.updateUser({ password });
    setBusy(false);
    if (failed) return setError(failed.message);
    toast('Password changed');
    onClose();
  }

  return (
    <Modal label="Change password" className={s.dialog} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>Change password</h2>
        <p className={s.dialogText}>If you also use this account in the extension with a license key, entering that key there stops working after this.</p>
        <label className={s.field}>
          New password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={12} required autoComplete="new-password" autoFocus />
          <small>At least 12 characters</small>
        </label>
        {error && <p className={s.fieldError} role="alert">{error}</p>}
        <div className={s.dialogActions}>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" tone="primary" disabled={busy}>Change password</Button>
        </div>
      </form>
    </Modal>
  );
}

export function Toast({ message, bad, onDone }: { message: string; bad?: boolean; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const finish = useRef(onDone);
  finish.current = onDone;
  useEffect(() => {
    // A popover is drawn above open dialogs. Older browsers show it behind them.
    ref.current?.setAttribute('popover', 'manual');
    ref.current?.showPopover?.();
    const timer = setTimeout(() => finish.current(), bad ? 7000 : 3000);
    return () => clearTimeout(timer);
  }, [bad]);
  return (
    <div ref={ref} className={s.toast} role={bad ? 'alert' : 'status'} data-bad={bad || undefined}>
      <Icon name={bad ? 'alert' : 'check'} size={16} />
      {message}
    </div>
  );
}

interface Choice {
  key: string;
  group: string;
  label: string;
  icon: React.ReactNode;
  run: () => void;
}
export function Palette({ pages, actions, onClose }: {
  pages: { id: View; label: string }[];
  actions: { label: string; icon: IconName; run: () => void }[];
  onClose: () => void;
}) {
  const { go, openUser } = useAdmin();
  const [text, setText] = useState('');
  const [users, setUsers] = useState<UserRow[]>([]);
  const [active, setActive] = useState(0);
  const id = useId();
  const term = text.trim();

  useEffect(() => {
    if (term.length < 2) {
      setUsers([]);
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      callAdminApi<{ users: UserRow[] }>('list_users', { search: term, limit: 5 }).then(
        (data) => current && setUsers(data.users),
        () => current && setUsers([])
      );
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term]);

  const matches = (label: string) => label.toLowerCase().includes(term.toLowerCase());
  const choices: Choice[] = [
    ...pages.filter((p) => matches(p.label)).map((p) => ({ key: p.id, group: 'Go to', label: p.label, icon: <Icon name={p.id} />, run: () => go(p.id) })),
    ...users.map((u) => ({ key: u.id, group: 'Users', label: userName(u), icon: <Avatar id={u.id} email={u.email} />, run: () => openUser(u.id) })),
    ...actions.filter((a) => matches(a.label)).map((a) => ({ key: a.label, group: 'Actions', label: a.label, icon: <Icon name={a.icon} />, run: a.run })),
  ];
  const at = Math.min(active, choices.length - 1);
  const pick = (choice?: Choice) => {
    if (!choice) return;
    onClose();
    choice.run();
  };

  return (
    <Modal label="Search" className={s.palette} onClose={onClose}>
      <label className={s.search}>
        <Icon name="search" />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls={id}
          aria-activedescendant={choices[at] ? `${id}-${at}` : undefined}
          aria-label="Search users and pages"
          placeholder="Find a user or jump to a page"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const step = e.key === 'ArrowDown' ? 1 : -1;
              setActive((at + step + choices.length) % Math.max(1, choices.length));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              pick(choices[at]);
            }
          }}
        />
      </label>
      <ul id={id} role="listbox" aria-label="Results">
        {choices.map((c, i) => (
          <li key={c.key} id={`${id}-${i}`} role="option" aria-selected={i === at} data-group={i === 0 || choices[i - 1].group !== c.group ? c.group : undefined} ref={(el) => { if (i === at) el?.scrollIntoView({ block: 'nearest' }); }} onPointerMove={() => setActive(i)} onClick={() => pick(c)}>
            {c.icon}
            {c.label}
          </li>
        ))}
        {!choices.length && <li className={s.noResults} role="presentation">Nothing found for “{term}”</li>}
      </ul>
    </Modal>
  );
}
