'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { utcDay } from './format';
import type { DayRow } from './types';
import s from './admin.module.css';

const HEIGHT = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 44 };

/** A round axis maximum with a whole number at every gridline. */
function axisMax(max: number, unit: number) {
  const steps = 4;
  const raw = Math.max(max / unit, steps) / steps;
  const power = 10 ** Math.floor(Math.log10(raw));
  const nice = [1, 2, 2.5, 3, 4, 5, 10].map((n) => n * power).find((n) => n >= raw && Number.isInteger(n)) ?? Math.ceil(raw);
  return nice * steps * unit;
}

export default function Chart({ rows, metric, name, format, unit = 1 }: {
  /** The previous period followed by the current one. */
  rows: DayRow[];
  metric: 'installs' | 'active' | 'scans' | 'revenue';
  name: string;
  format: (n: number) => string;
  /** The smallest step worth a gridline, e.g. 100 cents. */
  unit?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const gradient = useId();

  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const half = rows.length / 2;
  const before = rows.slice(0, half).map((r) => Number(r[metric]));
  const now = rows.slice(half).map((r) => Number(r[metric]));
  const days = rows.slice(half).map((r) => r.d);
  const top = axisMax(Math.max(...now, ...before), unit);
  const plot = { w: Math.max(0, width - PAD.left - PAD.right), h: HEIGHT - PAD.top - PAD.bottom };
  const x = (i: number) => PAD.left + (half === 1 ? plot.w / 2 : (i / (half - 1)) * plot.w);
  const y = (v: number) => PAD.top + plot.h - (v / top) * plot.h;
  const line = (values: number[]) => values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const every = Math.max(1, Math.ceil(half / Math.max(2, Math.floor(plot.w / 80))));

  return (
    <div>
      <div className={s.legend}>
        <span><i />This period</span>
        <span><i data-before />The {half} days before</span>
      </div>
      <div
        ref={box}
        className={s.chart}
        role="img"
        aria-label={`${name} per day. The same numbers are in the table below the chart.`}
        onPointerMove={(e) => {
          const left = e.clientX - e.currentTarget.getBoundingClientRect().left;
          setHover(Math.max(0, Math.min(half - 1, Math.round(((left - PAD.left) / plot.w) * (half - 1)))));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--a-accent)" stopOpacity="0.16" />
                <stop offset="1" stopColor="var(--a-accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y((top / 4) * i)} y2={y((top / 4) * i)} className={s.gridline} />
                <text x={PAD.left - 10} y={y((top / 4) * i) + 4} textAnchor="end">{format((top / 4) * i)}</text>
              </g>
            ))}
            {days.map((d, i) =>
              // Counted back from the last day, so "today" always has a label.
              (half - 1 - i) % every === 0 ? (
                <text key={d} x={x(i)} y={HEIGHT - 6} textAnchor={i === half - 1 ? 'end' : i === 0 ? 'start' : 'middle'}>{utcDay(d)}</text>
              ) : null
            )}
            <path d={line(before)} className={s.lineBefore} />
            <path d={`${line(now)}L${x(half - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={`url(#${gradient})`} />
            <path d={line(now)} className={s.lineNow} />
            {hover !== null && (
              <>
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plot.h} className={s.crosshair} />
                <circle cx={x(hover)} cy={y(before[hover])} r={4} className={s.dotBefore} />
                <circle cx={x(hover)} cy={y(now[hover])} r={5} className={s.dotNow} />
              </>
            )}
          </svg>
        )}
        {hover !== null && width > 0 && (
          <div className={s.tooltip} style={{ left: Math.min(Math.max(x(hover), 84), width - 84) }}>
            <strong>{format(now[hover])}</strong> {utcDay(days[hover], { weekday: 'short', month: 'short', day: 'numeric' })}
            <span>{format(before[hover])} on {utcDay(rows[hover].d)}</span>
          </div>
        )}
      </div>
      <details className={s.tableView}>
        <summary>Show as a table</summary>
        <div>
          <table className={s.table}>
            <thead><tr><th>Day</th><th>{name}</th><th>{half} days earlier</th></tr></thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d}><td>{utcDay(d)}</td><td>{format(now[i])}</td><td>{format(before[i])}</td></tr>
              )).reverse()}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
