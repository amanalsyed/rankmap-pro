'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import AdminLogin, { Gate } from './AdminLogin';
import { ConfirmDialog, Palette, PasswordDialog, Toast } from './Dialogs';
import Inbox from './Inbox';
import Licenses from './Licenses';
import { Activity, AuditLog } from './Logs';
import Overview from './Overview';
import Plans from './Plans';
import type { PlanLimits } from './types';
import { AdminContext, Button, Icon, useQuery, type Confirmation, type Filters, type View } from './ui';
import Users, { UserPanel } from './Users';
import s from './admin.module.css';

export const PAGES: { id: View; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'inbox', label: 'Inbox' },
  { id: 'licenses', label: 'Licenses' },
  { id: 'activity', label: 'Activity' },
  { id: 'plans', label: 'Plans' },
  { id: 'audit', label: 'Admin log' },
];
/** On a phone the bar at the bottom has room for these; the rest are in the menu. */
const MOBILE: View[] = ['overview', 'users', 'inbox', 'licenses'];

/** The address is `#page?filter=value&user=id`, so Back, reload and bookmarks work. */
function readRoute() {
  const [page, query] = window.location.hash.slice(1).split('?');
  const { user = null, ...filters } = Object.fromEntries(new URLSearchParams(query)) as Filters;
  // After a sign-in link the hash holds tokens, which is no page: show the overview.
  return { view: PAGES.find((p) => p.id === page)?.id ?? 'overview', filters, user };
}
function href(view: View, filters: Filters = {}, user: string | null = null) {
  const query = new URLSearchParams({ ...filters, ...(user ? { user } : {}) }).toString();
  return `#${view}${query ? `?${query}` : ''}`;
}

export type Theme = 'light' | 'dark';
function useTheme() {
  const [theme, setTheme] = useState<Theme>('light');
  useEffect(() => {
    const saved = localStorage.getItem('admin-theme');
    setTheme(saved === 'dark' || saved === 'light' ? saved : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }, []);
  const toggle = useCallback(() => {
    setTheme((old) => {
      const next = old === 'dark' ? 'light' : 'dark';
      localStorage.setItem('admin-theme', next);
      return next;
    });
  }, []);
  return [theme, toggle] as const;
}

export default function AdminDashboard() {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [recovering, setRecovering] = useState(false);
  const [theme, toggleTheme] = useTheme();

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setChecking(false);
      return;
    }
    const supabase = getSupabaseClient();
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setSession(null))
      .finally(() => setChecking(false));
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <div className={s.root} data-theme={theme}>
      {!isSupabaseConfigured() ? (
        <Gate title="Not set up yet">
          <p>Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY for this website.</p>
        </Gate>
      ) : checking ? null : session ? (
        <Shell
          key={session.user.id}
          adminId={session.user.id}
          email={session.user.email ?? ''}
          theme={theme}
          toggleTheme={toggleTheme}
          recovering={recovering}
        />
      ) : (
        <AdminLogin />
      )}
    </div>
  );
}

function Shell({ adminId, email, theme, toggleTheme, recovering }: { adminId: string; email: string; theme: Theme; toggleTheme: () => void; recovering: boolean }) {
  const [route, setRoute] = useState(readRoute);
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useState<{ message: string; bad?: boolean; id: number } | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [searching, setSearching] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const main = useRef<HTMLElement>(null);
  const pushed = useRef(false);

  const plans = useQuery<{ plans: PlanLimits[] }>('get_plans', {}, version);
  const inbox = useQuery<{ open: number }>('list_inbox', { limit: 1 }, version);

  useEffect(() => {
    const sync = () => setRoute(readRoute());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // The link from a password email signs in first and reports what it was for a moment later.
  useEffect(() => {
    if (recovering) setChangingPassword(true);
  }, [recovering]);
  // Coming back to the tab after a while shows fresh numbers.
  useEffect(() => {
    let left = Date.now();
    const onChange = () => {
      if (document.hidden) left = Date.now();
      else if (Date.now() - left > 60_000) setVersion((v) => v + 1);
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  const go = useCallback((view: View, filters: Filters = {}) => {
    window.history.pushState(null, '', href(view, filters));
    pushed.current = false;
    setRoute(readRoute());
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, []);
  const openUser = useCallback((id: string) => {
    const { view, filters, user } = readRoute();
    if (user === id) return;
    window.history.pushState(null, '', href(view, filters, id));
    pushed.current = true;
    setRoute(readRoute());
  }, []);
  const closeUser = useCallback(() => {
    // Back, when opening the panel added a history entry, so Back doesn't reopen it later.
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
      return;
    }
    const { view, filters } = readRoute();
    window.history.replaceState(null, '', href(view, filters));
    setRoute(readRoute());
  }, []);
  const showToast = useCallback((message: string, bad?: boolean) => setToast({ message, bad, id: Date.now() }), []);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const planRows = plans.data?.plans;
  const admin = useMemo(
    () => ({ plans: planRows ?? [], go, openUser, toast: showToast, confirm: setConfirmation, version, reload }),
    [planRows, go, openUser, showToast, version, reload]
  );

  const signOut = () => void getSupabaseClient().auth.signOut();

  if (plans.error && /forbidden/i.test(plans.error)) {
    return (
      <Gate title="No access">
        <p><strong>{email || 'This account'}</strong> isn’t an admin.</p>
        <Button tone="primary" onClick={signOut}>Use another account</Button>
      </Gate>
    );
  }

  const open = inbox.data?.open ?? 0;
  const filterKey = JSON.stringify(route.filters);
  const link = (page: (typeof PAGES)[number]) => (
    <a
      key={page.id}
      href={href(page.id)}
      title={page.label}
      aria-current={route.view === page.id ? 'page' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return; // opens in a new tab
        e.preventDefault();
        go(page.id);
      }}
    >
      <Icon name={page.id} />
      <span>{page.label}</span>
      {page.id === 'inbox' && open > 0 && <b aria-label={`${open} open`}>{open > 99 ? '99+' : open}</b>}
    </a>
  );

  return (
    <AdminContext.Provider value={admin}>
      <div className={s.shell}>
        <aside className={s.sidebar}>
          <div className={s.brand}>
            <span aria-hidden />
            RankMap Pro
          </div>
          <button type="button" className={s.searchButton} onClick={() => setSearching(true)}>
            <Icon name="search" size={16} />
            Search
            <kbd>Ctrl K</kbd>
          </button>
          <nav aria-label="Dashboard">{PAGES.map(link)}</nav>
          <div className={s.account}>
            <p title={email}>{email}</p>
            <div>
              <Button tone="quiet" icon="refresh" label="Refresh" onClick={reload} />
              <Button tone="quiet" icon={theme === 'dark' ? 'sun' : 'moon'} label={theme === 'dark' ? 'Use light colors' : 'Use dark colors'} onClick={toggleTheme} />
              <Button tone="quiet" icon="lock" label="Change password" onClick={() => setChangingPassword(true)} />
              <Button tone="quiet" icon="logout" label="Sign out" onClick={signOut} />
            </div>
          </div>
        </aside>

        <main ref={main} tabIndex={-1} className={s.main}>
          {/* The key starts a page afresh when its filters arrive from a link. */}
          <div key={route.view + filterKey} className={s.page}>
            {route.view === 'overview' && <Overview />}
            {route.view === 'users' && <Users filters={route.filters} />}
            {route.view === 'inbox' && <Inbox filters={route.filters} />}
            {route.view === 'licenses' && <Licenses />}
            {route.view === 'activity' && <Activity />}
            {route.view === 'plans' && <Plans />}
            {route.view === 'audit' && <AuditLog />}
          </div>
        </main>

        <nav className={s.tabbar} aria-label="Dashboard">
          {PAGES.filter((p) => MOBILE.includes(p.id)).map(link)}
          <button type="button" onClick={() => setSearching(true)}>
            <Icon name="menu" />
            <span>More</span>
          </button>
        </nav>
      </div>

      {route.user && <UserPanel key={route.user} id={route.user} adminId={adminId} onClose={closeUser} />}
      {searching && (
        <Palette
          pages={PAGES}
          actions={[
            { label: 'Refresh', icon: 'refresh', run: reload },
            { label: theme === 'dark' ? 'Use light colors' : 'Use dark colors', icon: theme === 'dark' ? 'sun' : 'moon', run: toggleTheme },
            { label: 'Change password', icon: 'lock', run: () => setChangingPassword(true) },
            { label: 'Sign out', icon: 'logout', run: signOut },
          ]}
          onClose={() => setSearching(false)}
        />
      )}
      {changingPassword && <PasswordDialog onClose={() => setChangingPassword(false)} />}
      {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
      {toast && <Toast key={toast.id} {...toast} onDone={() => setToast(null)} />}
    </AdminContext.Provider>
  );
}
