import { useId, useMemo, useState } from 'react';
import { TableScroll } from '../ui';

/**
 * Single-series column chart (dataviz skill): one validated hue (#2F7A4A), columns ≤ 24px
 * with a 4px rounded data-end and square baseline, 2px surface gaps, hairline grid, rounded
 * y-ticks, hover/focus tooltip on a full-height hit target, and an always-available table view.
 * No legend (single series — the title names it).
 */
export interface Point {
  label: string; // x label (short)
  full: string; // tooltip/table label
  value: number;
}

function niceMax(v: number): { max: number; step: number } {
  if (v <= 0) return { max: 4, step: 1 };
  const rough = v / 4;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= rough) ?? 10 * mag;
  return { max: Math.ceil(v / step) * step, step };
}

export function ColumnChart({
  title,
  points,
  format,
  tickFormat = format,
}: {
  title: string;
  points: Point[];
  format: (v: number) => string;
  tickFormat?: (v: number) => string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const id = useId();
  const W = 720;
  const H = 240;
  const pad = { l: 64, r: 12, t: 12, b: 28 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const { max, step } = useMemo(
    () => niceMax(Math.max(0, ...points.map((p) => p.value))),
    [points],
  );
  const band = innerW / Math.max(points.length, 1);
  const barW = Math.max(2, Math.min(24, band - 2)); // ≤ 24px, 2px surface gap
  const y = (v: number) => pad.t + innerH - (v / max) * innerH;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const labelEvery = Math.ceil(points.length / 8);
  const total = points.reduce((s, p) => s + p.value, 0);

  return (
    <figure className="ad-chart" aria-labelledby={`${id}-t`}>
      <figcaption className="ad-chart-head">
        <span id={`${id}-t`} className="ad-chart-title">
          {title}
        </span>
        <button
          type="button"
          className="ad-link"
          aria-pressed={showTable}
          onClick={() => setShowTable((s) => !s)}
        >
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </figcaption>
      {showTable ? (
        <TableScroll label="Chart data">
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col" className="num">
                  Value
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.full}>
                  <td>{p.full}</td>
                  <td className="num tabular">{format(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      ) : (
        <div className="ad-chart-wrap">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`${title}. ${points.length} days, total ${format(total)}. Use “Show table” for every value.`}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="ad-grid" />
                <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="ad-tick">
                  {tickFormat(t)}
                </text>
              </g>
            ))}
            {points.map((p, i) => {
              const x = pad.l + i * band + (band - barW) / 2;
              const h = Math.max(0, innerH - (y(p.value) - pad.t));
              const r = Math.min(4, barW / 2, h);
              const top = y(p.value);
              const base = pad.t + innerH;
              const d =
                h <= 0
                  ? ''
                  : `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${base} Z`;
              return (
                <g key={p.full}>
                  {d && <path d={d} className={`ad-bar ${active === i ? 'is-active' : ''}`} />}
                  {i % labelEvery === 0 && (
                    <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="ad-tick">
                      {p.label}
                    </text>
                  )}
                  {/* Hit target: the whole band, taller than the mark. Pointer only — the svg is role=img
                      (children are presentational); keyboard and screen readers use the table view. */}
                  <rect
                    x={pad.l + i * band}
                    y={pad.t}
                    width={band}
                    height={innerH}
                    fill="transparent"
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                  />
                </g>
              );
            })}
          </svg>
          {active !== null && points[active] && (
            <div
              className="ad-tooltip"
              role="tooltip"
              style={{
                left: `${((pad.l + active * band + band / 2) / W) * 100}%`,
                top: `${(y(points[active].value) / H) * 100}%`,
              }}
            >
              <strong>{points[active].full}</strong>
              <span className="tabular">{format(points[active].value)}</span>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
