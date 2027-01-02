import { useEffect, useState } from 'react';
import type { ScanState } from '../types';
import { parseCityList } from '../utils/parse-cities';
import Icon from '../components/Icon';

const MAX_COUNT = 500;

interface ScanFormProps {
  state: ScanState;
  hidden: boolean;
  onStarted: () => void;
}

/** Stays mounted while hidden, so what the user typed is still there after a scan. */
export default function ScanForm({ state, hidden, onStarted }: ScanFormProps) {
  const { params, batchScan } = state;
  const [batch, setBatch] = useState(false);
  const [niche, setNiche] = useState('Plumbers');
  const [location, setLocation] = useState('Miami, Florida');
  const [citiesText, setCitiesText] = useState(
    'Miami, Florida\nFort Lauderdale, Florida\nWest Palm Beach, Florida\nTampa, Florida'
  );
  const [count, setCount] = useState('100');
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!params) return;
    setNiche(params.niche);
    setCount(String(params.count));
    setBatch(Boolean(batchScan));
    if (batchScan) setCitiesText(batchScan.cities.join('\n'));
    else setLocation(params.location);
    // By value: `params` is a new object on every update, and would undo what the user is typing.
  }, [params?.niche, params?.location, params?.count]);

  const cityCount = parseCityList(citiesText).length;
  const canStart = !starting && niche.trim() && (batch ? cityCount > 0 : location.trim());

  const start = async () => {
    if (!canStart) return;
    const perCity = Math.max(1, Math.min(MAX_COUNT, Number(count) || 100));
    setStarting(true);
    try {
      const res = await chrome.runtime.sendMessage(
        batch
          ? { type: 'START_BATCH_SCAN', niche: niche.trim(), citiesText, countPerCity: perCity }
          : {
              type: 'START_SCAN',
              params: { niche: niche.trim(), location: location.trim(), count: perCity },
            }
      );
      if (res?.ok === false) window.alert(res.error ?? 'The scan could not start. Try again.');
      else onStarted();
    } catch {
      window.alert('The scan could not start. Try again.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <form
      className="scan-form"
      hidden={hidden}
      onSubmit={(e) => {
        e.preventDefault();
        void start();
      }}
    >
      <div className="mode-switch" role="group" aria-label="Scan mode">
        <button type="button" aria-pressed={!batch} onClick={() => setBatch(false)}>
          One city
        </button>
        <button type="button" aria-pressed={batch} onClick={() => setBatch(true)}>
          Several cities
        </button>
      </div>

      <label>
        <span>Business type</span>
        <input
          type="text"
          value={niche}
          onChange={(e) => setNiche(e.target.value)}
          placeholder="Plumbers"
        />
      </label>

      {batch ? (
        <label>
          <span>Cities, one per line ({cityCount})</span>
          <textarea
            value={citiesText}
            onChange={(e) => setCitiesText(e.target.value)}
            placeholder={'Miami, Florida\nTampa, Florida'}
            rows={4}
          />
          <small>They run one after another and end up in one list.</small>
        </label>
      ) : (
        <label>
          <span>City</span>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Miami, Florida"
          />
        </label>
      )}

      <label>
        <span>{batch ? 'Businesses to check per city' : 'Businesses to check'}</span>
        <input
          type="number"
          min={1}
          max={MAX_COUNT}
          value={count}
          onChange={(e) => setCount(e.target.value)}
        />
      </label>

      <button type="submit" className="find-button" disabled={!canStart}>
        <Icon name="search" size={17} />
        {starting ? 'Starting…' : batch ? `Scan ${cityCount} ${cityCount === 1 ? 'city' : 'cities'}` : 'Find leads'}
      </button>
    </form>
  );
}
