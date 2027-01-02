'use client';

import { useEffect, useState } from 'react';
import { callAdminApi } from '@/lib/admin-api';
import { downloadCsvFile } from '@/lib/admin-csv';
import { ago, dateTime, day, describeEvent, maskKey, plural, userName, utcDay } from './format';
import { LIMITS, type ActivityEvent, type License, type LimitKey, type Profile, type UsageRow, type UserRow } from './types';
import { Avatar, Button, Chip, Empty, Meter, Modal, Pager, Result, SearchBox, useAdmin, useCopy, useQuery, type Filters } from './ui';
import s from './admin.module.css';

const SIZE = 25;

export default function Users({ filters }: { filters: Filters }) {
  const { version, plans, openUser, toast } = useAdmin();
  const [search, setSearch] = useState('');
  const [plan, setPlan] = useState(filters.plan ?? '');
  const [status, setStatus] = useState(filters.status ?? '');
  const [sort, setSort] = useState(filters.sort ?? 'new');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const query = useQuery<{ users: UserRow[]; total: number }>('list_users', { page, limit: SIZE, search, plan, status, sort }, version);
  const filter = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(1);
  };
  const scanLimit = (p: string) => plans.find((row) => row.plan === p)?.scans_per_month;

  async function download(action: string) {
    setExporting(true);
    try {
      const { csv, filename } = await callAdminApi<{ csv: string; filename: string }>(action);
      downloadCsvFile(csv, filename);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not export', true);
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <header className={s.pageHead}>
        <div>
          <h1>Users</h1>
          <p>Most people use RankMap Pro without an email. They show up as guests.</p>
        </div>
        <div className={s.row}>
          <Button icon="download" disabled={exporting} onClick={() => download('export_users_csv')}>Export users</Button>
          <Button icon="download" disabled={exporting} onClick={() => download('export_usage_csv')}>Export usage</Button>
        </div>
      </header>
      <div className={s.filters}>
        <SearchBox value={search} onChange={filter(setSearch)} placeholder="Email, guest ID or license key" />
        <select aria-label="Plan" value={plan} onChange={(e) => filter(setPlan)(e.target.value)}>
          <option value="">All plans</option>
          <option value="free">Free</option>
          <option value="pro">Pro</option>
          <option value="lifetime">Lifetime</option>
        </select>
        <select aria-label="Status" value={status} onChange={(e) => filter(setStatus)(e.target.value)}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="deleted">Closed</option>
        </select>
        <select aria-label="Sort by" value={sort} onChange={(e) => filter(setSort)(e.target.value)}>
          <option value="new">Newest first</option>
          <option value="active">Last active first</option>
          <option value="scans">Most scans first</option>
        </select>
      </div>
      <section className={s.card}>
        <Result query={query} rows={8}>
          {({ users, total }) =>
            users.length ? (
              <>
                <table className={`${s.table} ${s.stack}`}>
                  <thead>
                    <tr><th>User</th><th>Plan</th><th>Lead scans this month</th><th>Last active</th><th>Joined</th></tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} className={s.clickable} onClick={() => openUser(u.id)}>
                        <td>
                          <span className={s.person}>
                            <Avatar id={u.id} email={u.email} />
                            {/* The row is clickable for the mouse; this button is for the keyboard. */}
                            <button type="button" className={s.userLink} onClick={(e) => { e.stopPropagation(); openUser(u.id); }}>{userName(u)}</button>
                            {u.is_super_admin && <span className={s.chip} data-tone="neutral">Admin</span>}
                            {u.account_status && u.account_status !== 'active' && <Chip value={u.account_status} />}
                          </span>
                        </td>
                        <td data-label="Plan"><Chip value={u.plan} /></td>
                        <td data-label="Lead scans"><Meter used={u.usage.scans_used} limit={scanLimit(u.plan)} /></td>
                        <td data-label="Last active">{ago(u.last_active_at)}</td>
                        <td data-label="Joined">{day(u.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Pager page={page} size={SIZE} total={total} onPage={setPage} noun={['user', 'users']} />
              </>
            ) : (
              <Empty title="No users match">Try fewer filters or a shorter search.</Empty>
            )
          }
        </Result>
      </section>
    </>
  );
}

interface UserDetail {
  profile: Profile;
  usage: UsageRow[];
  licenses: License[];
}
const USAGE_FIELD: Record<LimitKey, keyof UsageRow> = {
  scans_per_month: 'scans_used',
  quick_scans_per_month: 'quick_scans_used',
  deep_scans_per_month: 'businesses_deep_scanned',
  audits_per_month: 'audits_used',
  enrichment_scans_per_month: 'enrichment_scans_used',
  csv_exports_per_month: 'csv_exports_used',
};

export function UserPanel({ id, adminId, onClose }: { id: string; adminId: string; onClose: () => void }) {
  const { version } = useAdmin();
  const query = useQuery<UserDetail>('get_user', { user_id: id }, version);
  return (
    <Modal label="User details" className={s.panel} onClose={onClose}>
      <div className={s.panelClose}><Button tone="quiet" icon="close" label="Close" onClick={onClose} /></div>
      <Result query={query} rows={9}>{(data) => <Detail data={data} isSelf={id === adminId} onClose={onClose} />}</Result>
    </Modal>
  );
}

function Detail({ data: { profile, usage, licenses }, isSelf, onClose }: { data: UserDetail; isSelf: boolean; onClose: () => void }) {
  const { plans, confirm, toast } = useAdmin();
  const copy = useCopy();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const user = { user_id: profile.id };
  const status = profile.account_status ?? 'active';
  const plan = plans.find((p) => p.plan === profile.plan);
  // The newest row can be from an earlier month. Then nothing was used this month.
  const month = new Date().toISOString().slice(0, 7);
  const current = usage.find((u) => u.period_start.startsWith(month));
  const earlier = usage.filter((u) => u !== current);
  const license = licenses.find((l) => l.status === 'active');

  async function createLink() {
    setBusy(true);
    try {
      setLink((await callAdminApi<{ link: string }>('generate_impersonation_link', user)).link);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not create the link', true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className={s.panelHead}>
        <Avatar id={profile.id} email={profile.email} large />
        <div>
          <h2>{userName(profile)}</h2>
          <p className={s.row}>
            <Chip value={profile.plan} />
            <Chip value={status} />
            {profile.is_super_admin && <span className={s.chip} data-tone="neutral">Admin</span>}
          </p>
        </div>
      </header>

      {status !== 'active' && (
        <div className={s.notice}>
          <p>
            {status === 'suspended' ? 'Suspended' : 'Closed'} {ago(profile.suspended_at ?? profile.deleted_at).toLowerCase()}
            {status === 'suspended' && profile.suspended_reason ? `: ${profile.suspended_reason}` : ''}
          </p>
          <Button
            tone="primary"
            onClick={() =>
              confirm({
                title: 'Restore this account?',
                body: 'They can sign in and use RankMap Pro again right away.',
                action: 'Restore account',
                run: () => callAdminApi('restore_user', user),
                done: 'Account restored',
              })
            }
          >
            Restore
          </Button>
        </div>
      )}

      <section>
        <div className={s.cardHead}>
          <h3>This month</h3>
          <Button
            tone="quiet"
            disabled={!current}
            onClick={() =>
              confirm({
                title: 'Reset this month’s usage?',
                body: 'Everything they used this month goes back to zero, so they get their full allowance again.',
                action: 'Reset usage',
                run: () => callAdminApi('reset_usage', user),
                done: 'Usage reset',
              })
            }
          >
            Reset
          </Button>
        </div>
        <dl className={s.usage}>
          {LIMITS.map(({ key, label }) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd><Meter used={Number(current?.[USAGE_FIELD[key]] ?? 0)} limit={plan?.[key]} /></dd>
            </div>
          ))}
        </dl>
        {earlier.length > 0 && (
          <p className={s.cardHint}>
            Before that: {earlier.map((u) => `${utcDay(u.period_start, { month: 'short' })} ${plural(u.scans_used, 'scan')}`).join(', ')}
          </p>
        )}
      </section>

      <section>
        <h3>Account</h3>
        <dl className={s.facts}>
          <div><dt>Joined</dt><dd>{dateTime(profile.created_at)}</dd></div>
          <div>
            <dt>User ID</dt>
            <dd><code>{profile.id}</code><Button tone="quiet" icon="copy" label="Copy user ID" onClick={() => copy(profile.id, 'User ID')} /></dd>
          </div>
          {licenses.map((l) => (
            <div key={l.id}>
              <dt>License</dt>
              <dd>
                <code>{maskKey(l.license_key)}</code><Chip value={l.status} />
                <Button tone="quiet" icon="copy" label="Copy license key" onClick={() => copy(l.license_key, 'License key')} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h3>Help this user</h3>
        <div className={s.row}>
          {profile.email && <a className={`${s.button} ${s.plain}`} href={`mailto:${encodeURIComponent(profile.email)}`}>Email them</a>}
          {profile.plan === 'lifetime' ? (
            <Button
              onClick={() =>
                confirm({
                  title: 'Move them to the Free plan?',
                  body: license
                    ? 'They lose unlimited use now, but their license stays active. To take the license back too, revoke it on the Licenses page instead.'
                    : 'They lose unlimited use right away and get the Free plan’s monthly limits.',
                  action: 'Move to Free',
                  danger: true,
                  run: () => callAdminApi('change_plan', { ...user, plan: 'free' }),
                  done: 'Moved to Free',
                })
              }
            >
              Move to Free
            </Button>
          ) : (
            <Button
              onClick={() =>
                confirm({
                  title: 'Give them Lifetime for free?',
                  body: 'They get unlimited use right away. This doesn’t create a license key or charge anyone.',
                  action: 'Give Lifetime',
                  run: () => callAdminApi('change_plan', { ...user, plan: 'lifetime' }),
                  done: 'Lifetime added',
                })
              }
            >
              Give Lifetime
            </Button>
          )}
          {!isSelf && profile.email && !link && <Button disabled={busy} onClick={createLink}>Sign in as them</Button>}
        </div>
        {link && (
          <div className={s.notice}>
            <p>Open this link in a private window. In this one, it would sign you out of the dashboard. It works once and expires soon.</p>
            <Button tone="primary" icon="copy" onClick={() => copy(link, 'Sign-in link')}>Copy link</Button>
          </div>
        )}
      </section>

      <Timeline userId={profile.id} />

      {!isSelf && (
        <section className={s.danger}>
          <h3>Restrict or remove</h3>
          <div className={s.row}>
            {status === 'active' && (
              <Button
                onClick={() =>
                  confirm({
                    title: 'Suspend this account?',
                    body: 'Scans and audits stop working until you restore it. Their data is kept.',
                    action: 'Suspend account',
                    danger: true,
                    input: { label: 'Reason (only admins see this)' },
                    run: (reason) => callAdminApi('suspend_user', { ...user, reason: reason || undefined }),
                    done: 'Account suspended',
                  })
                }
              >
                Suspend
              </Button>
            )}
            {status !== 'deleted' && (
              <Button
                onClick={() =>
                  confirm({
                    title: 'Close this account?',
                    body: 'They are blocked from signing in. Their data is kept, and you can restore the account later.',
                    action: 'Close account',
                    danger: true,
                    run: () => callAdminApi('delete_user', user),
                    done: 'Account closed',
                  })
                }
              >
                Close account
              </Button>
            )}
            <Button
              tone="danger"
              onClick={() =>
                confirm({
                  title: 'Delete this user forever?',
                  body: 'This removes their account and usage. It can’t be undone. To only block them, close the account instead.',
                  action: 'Delete forever',
                  danger: true,
                  typeToConfirm: 'delete',
                  run: async () => {
                    await callAdminApi('hard_delete_user', user);
                    onClose();
                  },
                  done: 'User deleted',
                })
              }
            >
              Delete forever
            </Button>
          </div>
        </section>
      )}
    </>
  );
}

function Timeline({ userId }: { userId: string }) {
  const { version } = useAdmin();
  const [limit, setLimit] = useState(8);
  useEffect(() => setLimit(8), [userId]);
  const query = useQuery<{ events: ActivityEvent[]; total: number }>('list_activity', { user_id: userId, limit }, version);
  return (
    <section>
      <h3>Activity</h3>
      <Result query={query} rows={4}>
        {({ events, total }) =>
          events.length ? (
            <>
              <ul className={s.timeline}>
                {events.map((e) => {
                  const text = describeEvent(e);
                  return (
                    <li key={e.id} data-bad={e.event_type === 'quota_denied' || undefined}>
                      <p>{text[0].toUpperCase() + text.slice(1)}</p>
                      <time dateTime={e.created_at} title={dateTime(e.created_at)}>{ago(e.created_at)}</time>
                    </li>
                  );
                })}
              </ul>
              {/* The API returns at most 100 events at once. */}
              {total > limit && limit < 100 && <Button tone="quiet" onClick={() => setLimit(Math.min(100, limit + 30))}>Show more</Button>}
            </>
          ) : (
            <p className={s.cardHint}>Nothing recorded yet.</p>
          )
        }
      </Result>
    </section>
  );
}
