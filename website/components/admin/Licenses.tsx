'use client';

import { useState } from 'react';
import { callAdminApi } from '@/lib/admin-api';
import { day, maskKey, money, userName } from './format';
import type { License, UserRow } from './types';
import { Avatar, Button, Chip, Empty, Modal, Pager, Result, SearchBox, UserLink, useAdmin, useCopy, useQuery } from './ui';
import s from './admin.module.css';

const SIZE = 25;
function price({ metadata }: License) {
  return typeof metadata?.total === 'number' ? money(metadata.total, String(metadata.currency ?? 'USD')) : '—';
}

export default function Licenses() {
  const { version, confirm } = useAdmin();
  const copy = useCopy();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [moving, setMoving] = useState<License | null>(null);
  const query = useQuery<{ licenses: License[]; total: number }>('list_licenses', { page, limit: SIZE, search, status }, version);

  return (
    <>
      <header className={s.pageHead}>
        <div>
          <h1>Licenses</h1>
          <p>Creem adds a license here after every purchase.</p>
        </div>
      </header>
      <div className={s.filters}>
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Email or license key" />
        <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="refunded">Refunded</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>
      <section className={s.card}>
        <Result query={query}>
          {({ licenses, total }) =>
            licenses.length ? (
              <>
                <table className={`${s.table} ${s.stack}`}>
                  <thead>
                    <tr><th>Customer</th><th>Key</th><th>Status</th><th>Paid</th><th>Bought</th><th>Used by</th><th><span className={s.srOnly}>Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {licenses.map((l) => (
                      <tr key={l.id}>
                        <td><strong>{l.email}</strong></td>
                        <td data-label="Key">
                          <span className={s.key}><code>{maskKey(l.license_key)}</code><Button tone="quiet" icon="copy" label="Copy license key" onClick={() => copy(String(l.metadata?.original_key ?? l.license_key), 'License key')} /></span>
                        </td>
                        <td data-label="Status">
                          <Chip value={l.status} />
                          {l.status === 'active' && l.metadata?.creem_activation_pending === true && <span className={s.chip} data-tone="warn">Confirm in Creem</span>}
                        </td>
                        <td data-label="Paid" className={s.tabular}>{price(l)}</td>
                        <td data-label="Bought">{day(l.created_at)}</td>
                        <td data-label="Used by">{l.user_id ? <UserLink id={l.user_id} /> : 'Not activated'}</td>
                        <td>
                          {l.status === 'active' && (
                            <span className={s.rowActions}>
                              <Button tone="quiet" onClick={() => setMoving(l)}>Move</Button>
                              <Button
                                tone="quiet"
                                onClick={() =>
                                  confirm({
                                    title: 'Revoke this license?',
                                    body: <>The key for <strong>{l.email}</strong> stops working{l.user_id ? ', and its user goes back to the Free plan' : ''}. You can’t turn it back on here. This doesn’t refund the payment in Creem.</>,
                                    action: 'Revoke license',
                                    danger: true,
                                    run: () => callAdminApi('revoke_license', { license_id: l.id }),
                                    done: 'License revoked',
                                  })
                                }
                              >
                                Revoke
                              </Button>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Pager page={page} size={SIZE} total={total} onPage={setPage} noun={['license', 'licenses']} />
              </>
            ) : search || status ? (
              <Empty title="No licenses match">Try fewer filters or a shorter search.</Empty>
            ) : (
              <Empty title="No licenses yet">Your first purchase will show up here.</Empty>
            )
          }
        </Result>
      </section>
      {moving && <MoveLicense license={moving} onClose={() => setMoving(null)} />}
    </>
  );
}

function MoveLicense({ license, onClose }: { license: License; onClose: () => void }) {
  const { confirm } = useAdmin();
  const [search, setSearch] = useState('');
  const query = useQuery<{ users: UserRow[] }>('list_users', { search, limit: 6, status: 'active', sort: 'active' });
  return (
    <Modal label="Move license" className={s.dialog} onClose={onClose}>
      <h2>Move this license to</h2>
      <p className={s.cardHint}>{license.email}, {maskKey(license.license_key)}</p>
      <SearchBox value={search} onChange={setSearch} placeholder="Email or guest ID" />
      <Result query={query} rows={4}>
        {({ users }) => {
          const choices = users.filter((u) => u.id !== license.user_id);
          return choices.length ? (
            <ul className={s.picker}>
              {choices.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      confirm({
                        title: `Move the license to ${userName(u)}?`,
                        body: `${userName(u)} gets Lifetime right away${license.user_id ? ', and the user who has it now goes back to the Free plan' : ''}.`,
                        action: 'Move license',
                        run: () => callAdminApi('reassign_license', { license_id: license.id, user_id: u.id }),
                        done: 'License moved',
                      });
                    }}
                  >
                    <Avatar id={u.id} email={u.email} />{userName(u)}<Chip value={u.plan} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No users match" />
          );
        }}
      </Result>
      <div className={s.dialogActions}><Button onClick={onClose}>Cancel</Button></div>
    </Modal>
  );
}
