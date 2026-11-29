import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Dependency-free SVG charts for the admin panel (no native modules, works on Windows Smart App Control).
 * <Chart type="line|vbar|hbar|pie|combo" data={rows} xKey="label" series={[{ key, label, color? }]} format={fn} />
 *   combo → first series as bars (left axis), second series as a line (right axis).
 *   pie   → first series, slices labelled by xKey.
 */
export const PALETTE = ['var(--color-primary)', '#22c55e', '#f59e0b', '#8b5cf6', '#ef4444', '#14b8a6', '#ec4899', '#64748b', '#60c5ff', '#a3e635'];

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const niceMax = (v) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};
/** Smallest "nice" step (1, 2, 2.5, 5 × 10^n) that covers v in `count` intervals. */
const niceStep = (v, count) => {
  if (v <= 0) return 1;
  const raw = v / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};
/** Axis scale with round tick labels, e.g. 213k → 0/50k/…/250k, 3 → 0/1/2/3. */
const niceScale = (v, count = 4) => {
  const step = niceStep(v, count);
  const intervals = v <= 0 ? count : Math.max(2, Math.ceil(v / step - 1e-9));
  return { max: step * intervals, intervals };
};
const compact = (v) => (Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : `${+v.toFixed(v % 1 ? 1 : 0)}`);
const shortLabel = (s) => {
  const str = String(s);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return new Date(`${str}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
  if (/^\d{4}-\d{2}$/.test(str)) return new Date(`${str}-01T00:00:00`).toLocaleDateString('en-PH', { month: 'short', year: '2-digit' });
  return str.length > 14 ? `${str.slice(0, 13)}…` : str;
};

function Legend({ items }) {
  return (
    <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-muted">
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: it.color }} />
          {it.label}{it.extra != null && <span className="font-medium text-fg">{it.extra}</span>}
        </li>
      ))}
    </ul>
  );
}

function Empty({ height }) {
  return <div className="flex items-center justify-center rounded-lg border border-dashed border-line text-sm text-muted" style={{ height }}>No data for this period yet.</div>;
}

export default function Chart({ type = 'line', data = [], xKey = 'label', series = [], format = compact, height = 280, legend = true, showZeros = false }) {
  const [ref, width] = useWidth();
  const S = series.map((s, i) => ({ ...s, color: s.color || PALETTE[i % PALETTE.length] }));
  // showZeros: zero values are meaningful (e.g. low-selling products), so only an empty list counts as "no data" (pie still needs > 0)
  const hasData = data.length > 0 && ((showZeros && type !== 'pie') || S.some((s) => data.some((d) => Number(d[s.key]) > 0)));
  return (
    <div ref={ref} className="w-full min-w-0">
      {!hasData ? (
        <Empty height={height} />
      ) : type === 'pie' ? (
        <Pie data={data} xKey={xKey} s={S[0]} width={width} height={height} format={format} />
      ) : type === 'hbar' ? (
        <HBar data={data} xKey={xKey} S={S} width={width} format={format} />
      ) : (
        <XY type={type} data={data} xKey={xKey} S={S} width={width} height={height} format={format} />
      )}
      {hasData && legend && type !== 'pie' && <Legend items={S.map((s, i) => ({ label: type === 'combo' ? `${s.label} (${i === 0 ? 'bars' : 'line'})` : s.label, color: s.color }))} />}
    </div>
  );
}

/* ── line / vertical bars / combo ── */
function XY({ type, data, xKey, S, width, height, format }) {
  const [hover, setHover] = useState(null);
  const pad = { l: 48, r: type === 'combo' ? 48 : 14, t: 12, b: 30 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const barSeries = type === 'vbar' ? S : type === 'combo' ? S.slice(0, 1) : [];
  const lineSeries = type === 'line' ? S : type === 'combo' ? S.slice(1, 2) : [];
  const scaleL = niceScale(Math.max(...(type === 'combo' ? barSeries : S).flatMap((s) => data.map((d) => Number(d[s.key]) || 0))));
  const maxL = scaleL.max;
  // Right axis (combo) shares the left axis' gridlines, so it uses the same number of intervals
  const rawR = type === 'combo' ? Math.max(...lineSeries.flatMap((s) => data.map((d) => Number(d[s.key]) || 0))) : 0;
  const maxR = type === 'combo' ? niceStep(rawR, scaleL.intervals) * scaleL.intervals : maxL;
  const n = data.length;
  const step = iw / n;
  const xc = (i) => pad.l + step * i + step / 2;
  const yL = (v) => pad.t + ih - (v / maxL) * ih;
  const yR = (v) => pad.t + ih - (v / maxR) * ih;
  const ticks = Array.from({ length: scaleL.intervals + 1 }, (_, i) => i / scaleL.intervals);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));
  const bw = Math.max(2, Math.min(36, (step * 0.72) / Math.max(1, barSeries.length)));

  return (
    <div className="relative">
      <svg width={width} height={height} role="img" aria-label="Chart" className="block overflow-visible">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={pad.t + ih * (1 - t)} y2={pad.t + ih * (1 - t)} stroke="var(--color-line)" strokeDasharray={t ? '3 4' : ''} />
            <text x={pad.l - 8} y={pad.t + ih * (1 - t) + 4} textAnchor="end" className="fill-[var(--color-faint)] text-[10px]">{format(maxL * t)}</text>
            {type === 'combo' && <text x={width - pad.r + 8} y={pad.t + ih * (1 - t) + 4} className="fill-[var(--color-faint)] text-[10px]">{compact(maxR * t)}</text>}
          </g>
        ))}
        {data.map((d, i) => (i % every === 0 ? <text key={i} x={xc(i)} y={height - 10} textAnchor="middle" className="fill-[var(--color-faint)] text-[10px]">{shortLabel(d[xKey])}</text> : null))}
        {hover != null && <rect x={pad.l + step * hover} y={pad.t} width={step} height={ih} fill="var(--color-primary)" opacity="0.06" />}
        {barSeries.map((s, si) =>
          data.map((d, i) => {
            const v = Number(d[s.key]) || 0;
            const x = xc(i) - (bw * barSeries.length) / 2 + si * bw;
            return <rect key={`${s.key}${i}`} x={x} y={yL(v)} width={Math.max(1, bw - 2)} height={Math.max(0, pad.t + ih - yL(v))} rx="3" fill={s.color} opacity={hover == null || hover === i ? 1 : 0.55} />;
          })
        )}
        {lineSeries.map((s) => {
          const y = type === 'combo' ? yR : yL;
          const pts = data.map((d, i) => [xc(i), y(Number(d[s.key]) || 0)]);
          const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
          return (
            <g key={s.key}>
              {type === 'line' && S.length === 1 && <path d={`${path} L${pts[pts.length - 1][0]},${pad.t + ih} L${pts[0][0]},${pad.t + ih} Z`} fill={s.color} opacity="0.08" />}
              <path d={path} fill="none" stroke={s.color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
              {pts.map((p, i) => (n <= 40 || hover === i) && <circle key={i} cx={p[0]} cy={p[1]} r={hover === i ? 4.5 : 2.75} fill="var(--color-surface)" stroke={s.color} strokeWidth="2" />)}
            </g>
          );
        })}
        {data.map((_, i) => (
          <rect key={i} x={pad.l + step * i} y={pad.t} width={step} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
        ))}
      </svg>
      {hover != null && (
        <div className="pointer-events-none absolute top-1 z-10 min-w-[140px] rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-float" style={{ left: Math.min(Math.max(0, xc(hover) - 70), width - 150) }}>
          <p className="mb-1 font-semibold text-fg">{shortLabel(data[hover][xKey])}</p>
          {S.map((s, si) => (
            <p key={s.key} className="flex items-center justify-between gap-3 text-muted">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.label}</span>
              <span className="font-medium text-fg">{type === 'combo' && si === 1 ? compact(Number(data[hover][s.key]) || 0) : format(Number(data[hover][s.key]) || 0)}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── horizontal bars ── */
function HBar({ data, xKey, S, format }) {
  const max = niceMax(Math.max(...S.flatMap((s) => data.map((d) => Number(d[s.key]) || 0))));
  return (
    <ul className="space-y-3">
      {data.map((d, i) => (
        <li key={i} className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)] items-center gap-3 text-xs sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
          <span className="truncate text-muted" title={String(d[xKey])}>{d[xKey]}</span>
          <div className="space-y-1">
            {S.map((s) => {
              const v = Number(d[s.key]) || 0;
              return (
                <div key={s.key} className="flex items-center gap-2" title={`${s.label}: ${format(v)}`}>
                  <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-subtle">
                    <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(v / max) * 100}%`, background: s.color }} />
                  </div>
                  <span className="w-16 shrink-0 text-right font-medium text-fg">{format(v)}</span>
                </div>
              );
            })}
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ── pie / donut ── */
function Pie({ data, xKey, s, width, height, format }) {
  const [hover, setHover] = useState(null);
  const rows = useMemo(() => data.map((d, i) => ({ label: d[xKey], value: Number(d[s.key]) || 0, color: PALETTE[i % PALETTE.length] })).filter((r) => r.value > 0), [data, xKey, s.key]);
  const total = rows.reduce((a, r) => a + r.value, 0);
  const size = Math.min(height, width < 520 ? width : width * 0.5) - 8;
  const r = size / 2;
  const inner = r * 0.58;
  let acc = 0;
  const arcs = rows.map((row) => {
    const a0 = (acc / total) * Math.PI * 2 - Math.PI / 2;
    acc += row.value;
    const a1 = (acc / total) * Math.PI * 2 - Math.PI / 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (a, rr) => [r + rr * Math.cos(a), r + rr * Math.sin(a)];
    const [x0, y0] = p(a0, r), [x1, y1] = p(a1, r), [x2, y2] = p(a1, inner), [x3, y3] = p(a0, inner);
    const d = rows.length === 1
      ? `M${r},0 A${r},${r} 0 1 1 ${r - 0.01},0 Z M${r},${r - inner} A${inner},${inner} 0 1 0 ${r + 0.01},${r - inner} Z`
      : `M${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${inner},${inner} 0 ${large} 0 ${x3},${y3} Z`;
    return { ...row, d };
  });
  const h = hover != null ? arcs[hover] : null;
  return (
    <div className={`flex items-center gap-6 ${width < 520 ? 'flex-col' : ''}`}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label="Pie chart">
          {arcs.map((a, i) => (
            <path key={a.label} d={a.d} fill={a.color} fillRule="evenodd" stroke="var(--color-surface)" strokeWidth="2" opacity={hover == null || hover === i ? 1 : 0.45} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="cursor-pointer transition-opacity" />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="max-w-[60%] truncate text-[11px] text-muted">{h ? h.label : 'Total'}</span>
          <span className="font-display text-lg font-semibold">{format(h ? h.value : total)}</span>
          {h && <span className="text-[11px] text-muted">{((h.value / total) * 100).toFixed(1)}%</span>}
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-2 text-sm">
        {arcs.map((a, i) => (
          <li key={a.label} className="flex items-center gap-2" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: a.color }} />
            <span className="min-w-0 flex-1 truncate text-muted">{a.label}</span>
            <span className="font-medium">{format(a.value)}</span>
            <span className="w-12 text-right text-xs text-faint">{((a.value / total) * 100).toFixed(0)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const CHART_TYPES = [
  ['line', 'Line'],
  ['vbar', 'Vertical bar'],
  ['hbar', 'Horizontal bar'],
  ['pie', 'Pie'],
  ['combo', 'Combo'],
];

/** Segmented control for switching chart types. */
export function ChartToggle({ value, onChange, options = CHART_TYPES }) {
  return (
    <div role="radiogroup" aria-label="Chart type" className="inline-flex flex-wrap rounded-lg border border-line bg-subtle p-0.5">
      {options.map(([k, l]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)} className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${value === k ? 'bg-surface text-primary-ink shadow-sm' : 'text-muted hover:text-fg'}`}>{l}</button>
      ))}
    </div>
  );
}
