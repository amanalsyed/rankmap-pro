const RADIUS = 76;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface RingProps {
  value: number;
  max: number;
  label: string;
  caption: string;
}

/** The round progress meter in the dark panel. */
export default function Ring({ value, max, label, caption }: RingProps) {
  const share = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div
      className="ring"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuenow={value}
      aria-valuemax={Math.max(max, value)}
    >
      <svg aria-hidden="true" viewBox="0 0 172 172">
        <circle cx="86" cy="86" r={RADIUS} />
        {share > 0 ? (
          <circle
            className="ring-value"
            cx="86"
            cy="86"
            r={RADIUS}
            strokeDasharray={`${share * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          />
        ) : null}
      </svg>
      <div>
        <strong>{value}</strong>
        <span>{caption}</span>
      </div>
    </div>
  );
}
