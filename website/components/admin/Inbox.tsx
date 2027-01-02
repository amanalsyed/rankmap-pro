'use client';

import { useEffect, useState } from 'react';
import { callAdminApi } from '@/lib/admin-api';
import { ago, dateTime, guestName } from './format';
import type { InboxItem } from './types';
import { Avatar, Button, Chip, Empty, Pager, Result, SearchBox, Segmented, UserLink, useAdmin, useQuery, type Filters } from './ui';
import s from './admin.module.css';

const SIZE = 25;
const sender = (i: InboxItem) => i.name || i.email || (i.user_id ? guestName(i.user_id) : 'Unknown sender');

function replyLink(item: InboxItem) {
  const subject = item.kind === 'contact' ? 'Your message to RankMap Pro' : 'Your RankMap Pro feedback';
  const quote = item.message.slice(0, 800).split('\n').map((line) => `> ${line}`).join('\n');
  return `mailto:${encodeURIComponent(item.email!)}?subject=${encodeURIComponent(`Re: ${subject}`)}&body=${encodeURIComponent(`\n\n${quote}`)}`;
}

export default function Inbox({ filters }: { filters: Filters }) {
  const { version, reload, toast, confirm } = useAdmin();
  const [status, setStatus] = useState('open');
  const [kind, setKind] = useState(filters.kind ?? '');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const query = useQuery<{ items: InboxItem[]; total: number }>('list_inbox', { page, limit: SIZE, status, kind, search }, version);
  const filter = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(1);
    setOpenId(null);
  };
  const items = query.data?.items;
  const item = items?.find((i) => i.id === openId);

  // On a page past the end (its last message was just ticked off), step back.
  useEffect(() => {
    if (items && !items.length && page > 1) setPage(page - 1);
  }, [items, page]);

  async function setHandled(target: InboxItem, handled: boolean) {
    setBusy(true);
    try {
      await callAdminApi('set_inbox_handled', { source: target.source, id: target.id, handled });
      if (status !== 'all' && items) {
        // It leaves this list, so move on to the next one.
        const at = items.indexOf(target);
        setOpenId((items[at + 1] ?? items[at - 1])?.id ?? null);
      }
      toast(handled ? 'Marked as done' : 'Moved back to open');
      reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update the message', true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className={s.pageHead}>
        <div>
          <h1>Inbox</h1>
          <p>Website messages and extension feedback in one place.</p>
        </div>
        <Segmented label="Status" value={status} onChange={filter(setStatus)} options={[{ value: 'open', label: 'Open' }, { value: 'done', label: 'Done' }, { value: 'all', label: 'All' }]} />
      </header>
      <div className={s.filters}>
        <SearchBox value={search} onChange={filter(setSearch)} placeholder="Search name, email or message" />
        <select aria-label="Type" value={kind} onChange={(e) => filter(setKind)(e.target.value)}>
          <option value="">All types</option>
          <option value="contact">Website messages</option>
          <option value="bug">Bug reports</option>
          <option value="feature">Feature requests</option>
          <option value="general">General feedback</option>
        </select>
      </div>
      <section className={`${s.card} ${s.mail}`} data-reading={item ? '' : undefined}>
        <div className={s.mailList}>
          <Result query={query} rows={6}>
            {({ items, total }) =>
              items.length ? (
                <>
                  <ul>
                    {items.map((i) => (
                      <li key={i.id}>
                        <button type="button" aria-current={i.id === openId || undefined} onClick={() => setOpenId(i.id)}>
                          <span><strong data-unread={!i.handled_at || undefined}>{sender(i)}</strong><time dateTime={i.created_at}>{ago(i.created_at)}</time></span>
                          <span>{i.message}</span>
                          <Chip value={i.kind} />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <Pager page={page} size={SIZE} total={total} onPage={setPage} noun={['message', 'messages']} />
                </>
              ) : status === 'open' && !search && !kind ? (
                <Empty title="Inbox zero">You have answered everyone.</Empty>
              ) : (
                <Empty title="No messages match">Try other filters.</Empty>
              )
            }
          </Result>
        </div>
        <article className={s.mailBody}>
          {item ? (
            <>
              <div className={s.mailBack}><Button tone="quiet" icon="left" onClick={() => setOpenId(null)}>All messages</Button></div>
              <header>
                <Avatar id={item.user_id ?? item.id} email={item.email} />
                <div>
                  <h2>{sender(item)}</h2>
                  <p>{[item.name && item.email, item.phone, dateTime(item.created_at)].filter(Boolean).join(' · ')}</p>
                </div>
              </header>
              <p className={s.mailText}>{item.message}</p>
              <div className={s.row}>
                <Chip value={item.kind} />
                {item.plan && <Chip value={item.plan} />}
                {item.extension_version && <span className={s.chip} data-tone="neutral">Version {item.extension_version}</span>}
                {item.user_id && <UserLink id={item.user_id} email="View user" />}
              </div>
              <footer className={s.row}>
                {item.email && <a className={`${s.button} ${s.primary}`} href={replyLink(item)}>Reply by email</a>}
                <Button icon={item.handled_at ? 'reply' : 'check'} disabled={busy} onClick={() => setHandled(item, !item.handled_at)}>
                  {item.handled_at ? 'Move back to open' : 'Mark as done'}
                </Button>
                <Button
                  tone="quiet"
                  icon="trash"
                  label="Delete message"
                  onClick={() =>
                    confirm({
                      title: 'Delete this message?',
                      body: 'It is removed for good. Use this for spam.',
                      action: 'Delete message',
                      danger: true,
                      run: () => callAdminApi('delete_inbox_item', { source: item.source, id: item.id }),
                      done: 'Message deleted',
                    })
                  }
                />
              </footer>
            </>
          ) : (
            <Empty title="Pick a message to read" />
          )}
        </article>
      </section>
    </>
  );
}
