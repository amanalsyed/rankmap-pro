import { useAuditQueue } from '../hooks/useAuditQueue';
import type { AuditQueueItem } from '../gbp-audit/audit-queue-types';

function QueueItemRow({
  item,
  onToggleOpen,
  onOpenReport,
}: {
  item: AuditQueueItem;
  onToggleOpen: (open: boolean) => void;
  onOpenReport: () => void;
}) {
  if (item.status === 'done') {
    return (
      <li className="audit-queue-item">
        <div>
          <strong>{item.name}</strong>
          <small>{typeof item.score === 'number' ? `Audit ${item.score}/100` : 'Done'}</small>
        </div>
        <button type="button" className="btn-link" onClick={onOpenReport}>
          Open report
        </button>
      </li>
    );
  }

  if (item.status === 'error') {
    return (
      <li className="audit-queue-item">
        <div>
          <strong>{item.name}</strong>
          <small>Audit failed</small>
        </div>
      </li>
    );
  }

  return (
    <li className="audit-queue-item">
      <div>
        <strong>{item.name}</strong>
        <small>{item.status === 'running' ? 'Auditing now' : 'Waiting its turn'}</small>
      </div>
      {item.status === 'queued' ? (
        <label title="Open the report automatically when this audit finishes">
          <input
            type="checkbox"
            checked={item.openWhenDone}
            onChange={(e) => onToggleOpen(e.target.checked)}
          />
          Open when done
        </label>
      ) : null}
    </li>
  );
}

export default function AuditQueueBar() {
  const { queue, setOpenWhenDone, openReport } = useAuditQueue();

  if (queue.items.length === 0) return null;

  const headline = queue.running
    ? queue.remainingCount > 0
      ? `Auditing ${queue.running.name}, ${queue.remainingCount} remaining`
      : `Auditing ${queue.running.name}`
    : queue.queuedCount > 0
      ? `${queue.queuedCount} audit${queue.queuedCount === 1 ? '' : 's'} waiting`
      : 'Recent audits';

  return (
    <section className="audit-queue-bar" aria-label="Audits">
      <div className="audit-queue-header">
        <strong>{headline}</strong>
      </div>
      <ul className="audit-queue-list">
        {queue.items.map((item) => (
          <QueueItemRow
            key={`${item.kind}-${item.key}`}
            item={item}
            onToggleOpen={(open) => void setOpenWhenDone(item.key, item.kind, open)}
            onOpenReport={() => void openReport(item.key, item.kind)}
          />
        ))}
      </ul>
    </section>
  );
}
