'use client';

import { useState } from 'react';
import Chart from './Chart';
import { ago, describeEvent, money, num, plural } from './format';
import type { ActivityEvent, DayRow, Insights, Ranked } from './types';
import { Avatar, Button, Empty, Icon, Result, Segmented, UserLink, useAdmin, useQuery, type Filters, type View } from './ui';
import s from './admin.module.css';

type Metric = 'installs' | 'active' | 'scans' | 'revenue';
const sum = (rows: DayRow[], key: Metric) => rows.reduce((total, r) => total + Number(r[key]), 0);

function headline(data: Insights, installs: number, sales: number) {
  const period = data.days === 7 ? 'this week' : `in the last ${data.days} days`;
  if (!installs && !data.active_users.now) return `It has been quiet ${period}.`;
  return `${plural(installs, 'new install')} ${period}, and ${sales ? `${money(sales, data.currency)} in sales` : 'no sales yet'}.`;
}

export default function Overview() {
  const { version } = useAdmin();
  const [days, setDays] = useState('30');
  const query = useQuery<Insights>('insights', { days: Number(days) }, version);
  return (
    <>
      <header className={s.pageHead}>
        <div>
          <h1>Overview</h1>
          {query.data && (
            <p>{headline(query.data, sum(query.data.series.slice(query.data.days), 'installs'), sum(query.data.series.slice(query.data.days), 'revenue'))}</p>
          )}
        </div>
        <Segmented label="Period" value={days} onChange={setDays} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
      </header>
      <Result query={query} rows={8}>{(data) => <Dashboard data={data} />}</Result>
    </>
  );
}

function Dashboard({ data }: { data: Insights }) {
  const [metric, setMetric] = useState<Metric>('installs');
  const before = data.series.slice(0, data.days);
  const now = data.series.slice(data.days);
  const cash = (n: number) => money(n, data.currency);
  const metrics: { id: Metric; label: string; now: number; before: number; format: (n: number) => string }[] = [
    { id: 'installs', label: 'New installs', now: sum(now, 'installs'), before: sum(before, 'installs'), format: num },
    // People, not a sum of days: someone active twice counts once.
    { id: 'active', label: 'Active users', now: data.active_users.now, before: data.active_users.before, format: num },
    { id: 'scans', label: 'Scans run', now: sum(now, 'scans'), before: sum(before, 'scans'), format: num },
    { id: 'revenue', label: 'Sales', now: sum(now, 'revenue'), before: sum(before, 'revenue'), format: cash },
  ];
  const chosen = metrics.find((m) => m.id === metric)!;

  return (
    <div className={s.overview}>
      <section className={s.card} aria-label="Trends">
        <div className={s.metrics} role="group" aria-label="Choose what the chart shows">
          {metrics.map((m) => {
            const change = m.now - m.before;
            return (
              <button key={m.id} type="button" aria-pressed={m.id === metric} onClick={() => setMetric(m.id)}>
                <span>{m.label}</span>
                <strong>{m.format(m.now)}</strong>
                <em data-trend={change > 0 ? 'up' : change < 0 ? 'down' : undefined}>
                  {change === 0 ? 'Same as before' : `${change > 0 ? '↑' : '↓'} ${m.format(Math.abs(change))} vs before`}
                </em>
              </button>
            );
          })}
        </div>
        <Chart rows={data.series} metric={metric} name={chosen.label} format={chosen.format} unit={metric === 'revenue' ? 100 : 1} />
      </section>

      <Attention data={data} />
      <Funnel data={data} />
      <Demand data={data} />
      <Latest />

      <section className={`${s.card} ${s.totals}`} aria-label="Totals">
        <dl>
          <Fact label="Users">{num(data.totals.users)}</Fact>
          <Fact label="Free">{num(data.totals.free)}</Fact>
          <Fact label="Lifetime">{num(data.totals.lifetime)}</Fact>
          <Fact label="Active licenses">{num(data.totals.active_licenses)}</Fact>
          <Fact label="All-time sales">{cash(data.revenue_all_time)}</Fact>
        </dl>
        <dl>
          <Fact label="Lead scans this month">{num(data.usage.scans)}</Fact>
          <Fact label="Quick rank checks">{num(data.usage.quick_scans)}</Fact>
          <Fact label="Businesses deep-scanned">{num(data.usage.deep_scans)}</Fact>
          <Fact label="Audits">{num(data.usage.audits)}</Fact>
        </dl>
      </section>
    </div>
  );
}

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);

function Attention({ data }: { data: Insights }) {
  const { go } = useAdmin();
  const a = data.attention;
  const items: { count: number; title: string; hint: string; view: View; filters?: Filters; urgent?: boolean }[] = [
    { count: a.bugs, title: plural(a.bugs, 'open bug report'), hint: 'Someone is stuck', view: 'inbox', filters: { kind: 'bug' }, urgent: true },
    { count: a.messages, title: plural(a.messages, 'unanswered message'), hint: 'Website messages and feedback', view: 'inbox' },
    { count: a.unconfirmed_licenses, title: `${plural(a.unconfirmed_licenses, 'activation')} to confirm`, hint: 'Creem was unreachable at the time', view: 'licenses', urgent: true },
    { count: a.unused_licenses, title: plural(a.unused_licenses, 'paid license not activated', 'paid licenses not activated'), hint: 'They may need help getting started', view: 'licenses' },
    { count: a.at_limit, title: `${plural(a.at_limit, 'free user')} out of scans`, hint: 'The most likely to upgrade', view: 'users', filters: { plan: 'free', sort: 'scans' } },
    { count: data.totals.suspended, title: plural(data.totals.suspended, 'suspended account'), hint: 'Restore or close them', view: 'users', filters: { status: 'suspended' } },
  ];
  const open = items.filter((i) => i.count > 0);
  return (
    <section className={s.card}>
      <h2>Needs you</h2>
      {open.length ? (
        <ul className={s.attention}>
          {open.map((i) => (
            <li key={i.title}>
              <button type="button" onClick={() => go(i.view, i.filters)}>
                <span data-urgent={i.urgent || undefined}><Icon name={i.urgent ? 'alert' : i.view} /></span>
                <span><strong>{i.title}</strong>{i.hint}</span>
                <Icon name="right" size={16} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="All clear">Nothing is waiting for you.</Empty>
      )}
    </section>
  );
}

function Funnel({ data }: { data: Insights }) {
  const f = data.funnel;
  const steps = [
    { label: 'Installed', value: f.installed },
    { label: 'Ran a scan', value: f.scanned },
    { label: 'Came back another day', value: f.returned },
    { label: 'Have Lifetime', value: f.paid },
  ];
  return (
    <section className={s.card}>
      <h2>From install to paid</h2>
      <p className={s.cardHint}>People who installed in the last {data.days} days</p>
      {f.installed ? (
        <ol className={s.funnel}>
          {steps.map((step) => {
            const share = (step.value / f.installed) * 100;
            return (
              <li key={step.label}>
                <span>{step.label}</span>
                <span><strong>{num(step.value)}</strong> {share > 0 && share < 1 ? '<1' : Math.round(share)}%</span>
                <i style={{ width: `${share}%` }} />
              </li>
            );
          })}
        </ol>
      ) : (
        <Empty title="No installs in this period" />
      )}
    </section>
  );
}

const DEMAND = [
  { value: 'niches', label: 'Niches', empty: 'The niches people scan for appear here.' },
  { value: 'locations', label: 'Places', empty: 'The places people scan appear here.' },
  { value: 'versions', label: 'Versions', empty: 'The extension versions in use appear here.' },
] as const;
function Demand({ data }: { data: Insights }) {
  const [tab, setTab] = useState<(typeof DEMAND)[number]['value']>('niches');
  const rows: Ranked[] = data[tab];
  const top = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className={s.card}>
      <div className={s.cardHead}>
        <h2>{tab === 'versions' ? 'Extension versions' : 'What people scan for'}</h2>
        <Segmented label="Show" value={tab} onChange={setTab} options={[...DEMAND]} />
      </div>
      {rows.length ? (
        <ol className={s.ranked}>
          {rows.map((r) => (
            <li key={r.label}>
              <span>{r.label}</span>
              <span className={s.tabular}>{plural(r.count, tab === 'versions' ? 'user' : 'scan')}</span>
              <i style={{ width: `${(r.count / top) * 100}%` }} />
            </li>
          ))}
        </ol>
      ) : (
        <Empty title="Nothing yet">{DEMAND.find((d) => d.value === tab)!.empty}</Empty>
      )}
    </section>
  );
}

function Latest() {
  const { version, go } = useAdmin();
  const query = useQuery<{ events: ActivityEvent[] }>('list_activity', { limit: 6 }, version);
  return (
    <section className={s.card}>
      <div className={s.cardHead}>
        <h2>Just now</h2>
        <Button tone="quiet" onClick={() => go('activity')}>See all</Button>
      </div>
      <Result query={query} rows={5}>
        {({ events }) =>
          events.length ? (
            <ul className={s.feed}>
              {events.map((e) => (
                <li key={e.id}>
                  <Avatar id={e.user_id ?? ''} email={e.profiles?.email} />
                  <p>{e.user_id ? <UserLink id={e.user_id} email={e.profiles?.email} /> : 'A deleted user'} {describeEvent(e)}</p>
                  <time dateTime={e.created_at}>{ago(e.created_at)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No activity yet">Scans, audits and exports show up here.</Empty>
          )
        }
      </Result>
    </section>
  );
}
