'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { callAdminApi } from '@/lib/admin-api';
import { guestName, num } from './format';
import type { PlanLimits } from './types';
import s from './admin.module.css';

/* ── Icons: 24px grid, 1.75 stroke ─────────────────────────────────────────────────────────── */
const ICONS = {
  overview: 'M4 19V11M10 19V5M16 19v-6M21 19H3',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7M18 14.5a7 7 0 0 1 4 6.5',
  inbox: 'M3 13h5l1.5 3h5L16 13h5M5.5 5h13L21 13v6H3v-6L5.5 5Z',
  licenses: 'M15 15a6 6 0 1 0-5.7-4L3 17.3V21h4v-2.5h2.5V16l1.5-1.5c1.2.4 2.6.5 4 .5ZM16.5 8h.01',
  activity: 'M3 12h4l3 8 4-16 3 8h4',
  plans: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  audit: 'M12 3 4 6v6c0 4.5 3.3 7.8 8 9 4.7-1.2 8-4.5 8-9V6l-8-3ZM9 12l2 2 4-4',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5 10 17 19 7',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  menu: 'M4 7h16M4 12h16M4 17h16',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  download: 'M12 4v11M7.5 11 12 15.5 16.5 11M4 20h16',
  refresh: 'M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z',
  logout: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
  lock: 'M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  reply: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6v1',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  alert: 'M12 9v4M12 17h.01M12 3 2.5 20h19L12 3Z',
} as const;
export type IconName = keyof typeof ICONS;
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

/* ── Small pieces ──────────────────────────────────────────────────────────────────────────── */
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'primary' | 'plain' | 'quiet' | 'danger';
  icon?: IconName;
  /** Icon only: `label` is read out and shown on hover. */
  label?: string;
};
export function Button({ tone = 'plain', icon, label, children, className, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={[s.button, s[tone], !children && s.iconOnly, className].filter(Boolean).join(' ')}
      aria-label={label}
      title={label}
      {...rest}
    >
      {icon && <Icon name={icon} size={children ? 16 : 18} />}
      {children}
    </button>
  );
}

const hue = (id: string) => parseInt(id.replace(/\D/g, '').slice(0, 6) || '0', 10) % 6;
/** Guests are map pins, people who gave an email are initials. The color comes from the id. */
export function Avatar({ id, email, large }: { id: string; email?: string | null; large?: boolean }) {
  return (
    <span className={[s.avatar, email ? '' : s.pin, large && s.avatarLarge].filter(Boolean).join(' ')} data-hue={hue(id)} aria-hidden>
      {email ? email[0].toUpperCase() : <i />}
    </span>
  );
}

const TONES: Record<string, string> = {
  lifetime: 'brand',
  pro: 'brand',
  active: 'good',
  suspended: 'warn',
  revoked: 'bad',
  refunded: 'warn',
  deleted: 'bad',
  bug: 'bad',
  feature: 'brand',
};
const CHIP_TEXT: Record<string, string> = {
  deleted: 'Closed',
  feature: 'Feature request',
  bug: 'Bug report',
  general: 'Feedback',
  contact: 'Website message',
};
export function Chip({ value }: { value: string }) {
  return (
    <span className={s.chip} data-tone={TONES[value] ?? 'neutral'}>
      {CHIP_TEXT[value] ?? value[0].toUpperCase() + value.slice(1)}
    </span>
  );
}

export function Meter({ used, limit }: { used: number; limit: number | null | undefined }) {
  if (limit === undefined || limit === null || limit < 0) return <span className={s.tabular}>{num(used)}</span>;
  const share = limit === 0 ? 1 : Math.min(1, used / limit);
  return (
    <span className={s.meter} data-full={share >= 1 || undefined}>
      <span className={s.tabular}>
        {num(used)}
        <em> / {num(limit)}</em>
      </span>
      <span className={s.meterTrack}>
        <span style={{ width: `${share * 100}%` }} />
      </span>
    </span>
  );
}

export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className={s.segmented} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [draft, setDraft] = useState(value);
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => latest.current(draft), 250);
    return () => clearTimeout(timer);
  }, [draft, value]);
  return (
    <label className={s.search}>
      <Icon name="search" size={16} />
      <input type="search" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </label>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={s.empty}>
      <span className={s.emptyPin} aria-hidden />
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Loading({ rows = 6 }: { rows?: number }) {
  return (
    <div className={s.loading} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} />
      ))}
    </div>
  );
}

export function Pager({ page, size, total, onPage, noun }: { page: number; size: number; total: number; onPage: (p: number) => void; noun: [string, string] }) {
  const last = Math.max(1, Math.ceil(total / size));
  return (
    <div className={s.pager}>
      <span>
        {num(total)} {total === 1 ? noun[0] : noun[1]}
      </span>
      {last > 1 && (
        <span>
          <Button tone="quiet" icon="left" label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} />
          Page {num(page)} of {num(last)}
          <Button tone="quiet" icon="right" label="Next page" disabled={page >= last} onClick={() => onPage(page + 1)} />
        </span>
      )}
    </div>
  );
}

/** A native modal dialog: the browser keeps focus inside it and closes it on Escape. */
export function Modal({ label, onClose, className, children }: { label: string; onClose: () => void; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`${s.modal} ${className}`}
      aria-label={label}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose(); // the backdrop; content sits in a child
      }}
    >
      <div className={s.modalBody}>{children}</div>
    </dialog>
  );
}

/* ── Shared state ──────────────────────────────────────────────────────────────────────────── */
export type View = 'overview' | 'users' | 'inbox' | 'licenses' | 'activity' | 'plans' | 'audit';
/** What a page starts out filtered by, e.g. `#users?sort=scans`. */
export type Filters = Record<string, string>;
export interface Confirmation {
  title: string;
  body: ReactNode;
  action: string;
  danger?: boolean;
  /** Ask for a line of text and pass it on. */
  input?: { label: string; value?: string };
  /** The action stays locked until this exact text is typed. */
  typeToConfirm?: string;
  run: (input: string) => Promise<unknown>;
  done: string;
}
interface Admin {
  plans: PlanLimits[];
  go: (view: View, filters?: Filters) => void;
  openUser: (id: string) => void;
  toast: (message: string, bad?: boolean) => void;
  confirm: (c: Confirmation) => void;
  /** Goes up whenever data may have changed, which reloads everything on screen. */
  version: number;
  reload: () => void;
}
export const AdminContext = createContext<Admin | null>(null);
export function useAdmin() {
  const admin = useContext(AdminContext);
  if (!admin) throw new Error('useAdmin needs AdminContext');
  return admin;
}

/** Loads from admin-api. Keeps showing the old answer while a new one loads. */
export function useQuery<T>(action: string, payload: Record<string, unknown> = {}, version = 0) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const key = JSON.stringify(payload);
  useEffect(() => {
    // An older, slower answer must not replace a newer one.
    let current = true;
    setState((old) => ({ ...old, loading: true }));
    callAdminApi<T>(action, JSON.parse(key)).then(
      (data) => current && setState({ data, loading: false }),
      (err) =>
        current &&
        setState((old) => ({ data: old.data, loading: false, error: err instanceof Error ? err.message : 'Could not load this' }))
    );
    return () => {
      current = false;
    };
  }, [action, key, version]);
  return state;
}

/** Shows what a query returned, or a placeholder while there is nothing to show yet. */
export function Result<T>({ query, rows, children }: { query: { data?: T; error?: string; loading: boolean }; rows?: number; children: (data: T) => ReactNode }) {
  const { reload } = useAdmin();
  return (
    <>
      {query.error && (
        <div className={s.problem} role="alert">
          <Icon name="alert" />
          <span>{query.error}</span>
          <Button onClick={reload}>Try again</Button>
        </div>
      )}
      {query.data ? (
        <div className={s.result} aria-busy={query.loading}>
          {children(query.data)}
        </div>
      ) : (
        !query.error && <Loading rows={rows} />
      )}
    </>
  );
}

export function useCopy() {
  const { toast } = useAdmin();
  return useCallback(
    (value: string, what: string) =>
      navigator.clipboard.writeText(value).then(
        () => toast(`${what} copied`),
        () => toast(`Could not copy the ${what.toLowerCase()}`, true)
      ),
    [toast]
  );
}

export function UserLink({ id, email }: { id: string; email?: string | null }) {
  const { openUser } = useAdmin();
  return (
    <button type="button" className={s.userLink} onClick={() => openUser(id)}>
      {email || guestName(id)}
    </button>
  );
}
