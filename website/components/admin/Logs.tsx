'use client';

import { Fragment, useState } from 'react';
import { dayHeading, dateTime, describeAudit, describeEvent, EVENTS, time } from './format';
import type { ActivityEvent, AuditEntry } from './types';
import { Avatar, Empty, Icon, Pager, Result, UserLink, useAdmin, useQuery, type IconName } from './ui';
import s from './admin.module.css';

const SIZE = 50;

/** Rows with a heading above the first one of each day. */
function ByDay<T extends { id: string; created_at: string }>({ rows, children }: { rows: T[]; children: (row: T) => React.ReactNode }) {
  return (
    <ul className={s.feed}>
      {rows.map((row, i) => {
        const heading = dayHeading(row.created_at);
        return (
          <Fragment key={row.id}>
            {(i === 0 || dayHeading(rows[i - 1].created_at) !== heading) && <li className={s.dayHeading}>{heading}</li>}
            <li>
              {children(row)}
              <time dateTime={row.created_at} title={dateTime(row.created_at)}>{time(row.created_at)}</time>
            </li>
          </Fragment>
        );
      })}
    </ul>
  );
}

export function Activity() {
  const { version } = useAdmin();
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const query = useQuery<{ events: ActivityEvent[]; total: number }>(
    'list_activity',
    { page, limit: SIZE, event_type: type, date_from: from, date_to: to },
    version
  );
  return (
    <>
      <header className={s.pageHead}>
        <div>
          <h1>Activity</h1>
          <p>What people are doing in the extension.</p>
        </div>
      </header>
      <div className={s.filters}>
        <select aria-label="Type" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
          <option value="">Everything</option>
          {Object.entries(EVENTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <label>From <input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
        <label>To <input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
      </div>
      <section className={s.card}>
        <Result query={query} rows={9}>
          {({ events, total }) =>
            events.length ? (
              <>
                <ByDay rows={events}>
                  {(e) => (
                    <>
                      <Avatar id={e.user_id ?? ''} email={e.profiles?.email} />
                      <p>{e.user_id ? <UserLink id={e.user_id} email={e.profiles?.email} /> : 'A deleted user'} {describeEvent(e)}</p>
                    </>
                  )}
                </ByDay>
                <Pager page={page} size={SIZE} total={total} onPage={setPage} noun={['event', 'events']} />
              </>
            ) : (
              <Empty title="Nothing here">Scans, audits and exports show up as people use the extension.</Empty>
            )
          }
        </Result>
      </section>
    </>
  );
}

const AUDIT_ICON: Record<string, IconName> = {
  suspend_user: 'lock',
  delete_user: 'lock',
  hard_delete_user: 'trash',
  delete_message: 'trash',
  revoke_license: 'licenses',
  reassign_license: 'licenses',
  update_plan_limits: 'plans',
  change_plan: 'plans',
};
export function AuditLog() {
  const { version } = useAdmin();
  const [page, setPage] = useState(1);
  const query = useQuery<{ logs: AuditEntry[]; total: number }>('list_admin_log', { page, limit: SIZE }, version);
  return (
    <>
      <header className={s.pageHead}>
        <div>
          <h1>Admin log</h1>
          <p>Every change made from this dashboard, and who made it.</p>
        </div>
      </header>
      <section className={s.card}>
        <Result query={query} rows={6}>
          {({ logs, total }) =>
            logs.length ? (
              <>
                <ByDay rows={logs}>
                  {(l) => (
                    <>
                      <span className={s.logIcon}><Icon name={AUDIT_ICON[l.action] ?? 'users'} size={16} /></span>
                      <p>
                        {describeAudit(l)}
                        <small>
                          {l.target_user_id && <><UserLink id={l.target_user_id} email={l.target?.email} /> · </>}
                          by {l.admin?.email ?? 'a former admin'}
                        </small>
                      </p>
                    </>
                  )}
                </ByDay>
                <Pager page={page} size={SIZE} total={total} onPage={setPage} noun={['change', 'changes']} />
              </>
            ) : (
              <Empty title="No changes yet">Plan changes, suspensions and license moves are recorded here.</Empty>
            )
          }
        </Result>
      </section>
    </>
  );
}
