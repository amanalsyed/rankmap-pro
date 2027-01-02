'use client';

import { useState } from 'react';
import { callAdminApi } from '@/lib/admin-api';
import { LIMITS, type LimitKey, type PlanLimits } from './types';
import { Button, Loading, useAdmin } from './ui';
import s from './admin.module.css';

const ORDER = ['free', 'pro', 'lifetime'];
const show = (n: number | null) => (n === null || n < 0 ? 'unlimited' : String(n));

export default function Plans() {
  const { plans } = useAdmin();
  return (
    <>
      <header className={s.pageHead}>
        <div>
          <h1>Plans</h1>
          <p>What each plan can use per month. Changes apply to everyone on the plan right away.</p>
        </div>
      </header>
      {plans.length ? (
        <div className={s.plans}>
          {[...plans].sort((a, b) => ORDER.indexOf(a.plan) - ORDER.indexOf(b.plan)).map((p) => (
            // A new key after saving drops the edits, so the card shows what is stored.
            <PlanCard key={JSON.stringify(p)} plan={p} />
          ))}
        </div>
      ) : (
        <section className={s.card}><Loading /></section>
      )}
      <p className={s.footnote}>The prices and limits written on your website are separate text. If you change the Free plan here, update the website too.</p>
    </>
  );
}

function PlanCard({ plan }: { plan: PlanLimits }) {
  const { confirm } = useAdmin();
  const [draft, setDraft] = useState<Partial<Record<LimitKey, string>>>({});
  const value = (key: LimitKey) => draft[key] ?? String(plan[key] ?? -1);
  const changed = LIMITS.filter(({ key }) => value(key) !== String(plan[key] ?? -1));
  const invalid = changed.some(({ key }) => value(key) !== '-1' && !/^\d{1,6}$/.test(value(key)));
  const set = (key: LimitKey, v: string) => setDraft((d) => ({ ...d, [key]: v }));
  const name = plan.plan[0].toUpperCase() + plan.plan.slice(1);

  return (
    <section className={s.card} aria-label={`${name} plan`}>
      <h2>{name}</h2>
      <ul className={s.limits}>
        {LIMITS.map(({ key, label, hint }) => {
          const unlimited = value(key) === '-1';
          const id = `${plan.plan}-${key}`;
          return (
            <li key={key} data-changed={changed.some((c) => c.key === key) || undefined}>
              <label htmlFor={id}>{label}<small>{hint}</small></label>
              <input id={id} inputMode="numeric" value={unlimited ? '' : value(key)} placeholder={unlimited ? 'No limit' : ''} disabled={unlimited} onChange={(e) => set(key, e.target.value.trim())} />
              <button
                type="button"
                className={s.infinity}
                aria-pressed={unlimited}
                aria-label={`${label}: no limit`}
                title="No limit"
                onClick={() => set(key, unlimited ? String(Math.max(0, plan[key] ?? 0)) : '-1')}
              >
                ∞
              </button>
            </li>
          );
        })}
      </ul>
      {changed.length > 0 && (
        <div className={s.dialogActions}>
          {invalid && <span className={s.fieldError}>Use whole numbers, 0 or more</span>}
          <Button onClick={() => setDraft({})}>Undo</Button>
          <Button
            tone="primary"
            disabled={invalid}
            onClick={() =>
              confirm({
                title: `Change the ${name} plan?`,
                body: (
                  <>
                    This applies to everyone on {name} right away.
                    <ul className={s.changes}>
                      {changed.map(({ key, label }) => <li key={key}>{label}: {show(plan[key])} → <strong>{show(Number(value(key)))}</strong></li>)}
                    </ul>
                  </>
                ),
                action: 'Save limits',
                run: () => callAdminApi('update_plan_limits', { plan: plan.plan, limits: Object.fromEntries(changed.map(({ key }) => [key, Number(value(key))])) }),
                done: `${name} limits saved`,
              })
            }
          >
            Save
          </Button>
        </div>
      )}
    </section>
  );
}
