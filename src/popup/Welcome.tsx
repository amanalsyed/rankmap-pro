import { useScanSessions } from '../hooks/useScanSessions';
import Icon from '../components/Icon';

function shortDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, `;
}

interface WelcomeProps {
  leadCount: number;
  onBack: (() => void) | null;
}

export default function Welcome({ leadCount, onBack }: WelcomeProps) {
  const { sessions, loadSession, openHistory } = useScanSessions();

  return (
    <div className="welcome">
      <h2>
        Your next clients are
        <br />
        already on the map.
      </h2>
      <p>
        Run a scan to see which local businesses have no website, how good a prospect each one is, and how
        to reach them.
      </p>
      {onBack ? (
        <button type="button" className="button" onClick={onBack}>
          Back to {leadCount === 1 ? 'your lead' : `your ${leadCount} leads`}
        </button>
      ) : null}
      {sessions.length > 0 ? (
        <section>
          <header>
            <h3>Recent scans</h3>
            <button type="button" className="clear-filters" onClick={() => void openHistory()}>
              All history
            </button>
          </header>
          <ul>
            {sessions.slice(0, 3).map((session) => (
              <li key={session.id}>
                <button type="button" onClick={() => void loadSession(session.id)}>
                  <Icon name="clock" size={17} />
                  <span title={session.name}>{session.name}</span>
                  <small>
                    {shortDate(session.completedAt ?? session.startedAt)}
                    {session.results.length} {session.results.length === 1 ? 'lead' : 'leads'}
                  </small>
                  <Icon name="right" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
