import { useMemo, useState } from 'react';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import Chart, { ChartToggle } from '../charts';
import { PageTitle, StatCard, Card, Loading, Badge, money, placedHint } from '../ui';
import { CashIcon, OrdersIcon, UsersIcon, BoxIcon, TagIcon } from '../../components/Icons';
import { useAdmin } from '../AdminContext';
import { downloadSalesReport } from '../reportCsv';

const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(d);
const daysAgo = (n) => ymd(new Date(Date.now() - n * 864e5));
const PRESETS = [
  ['7d', 'Last 7 days', () => [daysAgo(6), ymd(new Date())]],
  ['30d', 'Last 30 days', () => [daysAgo(29), ymd(new Date())]],
  ['90d', 'Last 90 days', () => [daysAgo(89), ymd(new Date())]],
  ['month', 'This month', () => [`${ymd(new Date()).slice(0, 8)}01`, ymd(new Date())]],
  ['year', 'This year', () => [`${ymd(new Date()).slice(0, 4)}-01-01`, ymd(new Date())]],
];
const num = (v) => Math.round(v).toLocaleString('en-PH');
const pesoShort = (v) => (v >= 1e6 ? `₱${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `₱${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1)}k` : `₱${Math.round(v)}`);

/**
 * One analytics card with its own chart-type toggle.
 * `bar` = series used for line / bar / pie views; `combo` = [bars, line] pair for the combo view.
 */
function ChartCard({ title, subtitle, data, xKey, series, combo, format, initial = 'line', height = 280, className = '', showZeros = false }) {
  const [type, setType] = useState(initial);
  const S = type === 'combo' ? combo : type === 'pie' ? series.slice(0, 1) : series;
  // Pie / horizontal bars read best with fewer slices – keep the top rows
  const rows = (type === 'pie' || type === 'hbar') && data.length > 12 ? [...data].sort((a, b) => (b[S[0].key] || 0) - (a[S[0].key] || 0)).slice(0, 12) : data;
  return (
    <Card
      className={className}
      title={<span>{title}{subtitle && <span className="ml-2 text-xs font-normal text-muted">{subtitle}</span>}</span>}
      actions={<ChartToggle value={type} onChange={setType} />}
    >
      <Chart type={type} data={rows} xKey={xKey} series={S} format={type === 'combo' ? format : S[0]?.format || format} height={height} showZeros={showZeros} />
    </Card>
  );
}

/** Sales Analytics: date filters + per-chart Line / V-Bar / H-Bar / Pie / Combo toggles. */
export default function Analytics() {
  const { admin } = useAdmin();
  const [preset, setPreset] = useState('30d');
  const [range, setRange] = useState(PRESETS[1][2]());
  const [draft, setDraft] = useState(range);
  const { data, error, loading } = useLoad(() => AdminAPI.reports({ from: range[0], to: range[1] }), [range[0], range[1]], { admin: true, live: ['orders', 'payments', 'refunds', 'users', 'products'] });

  const choose = (k) => {
    setPreset(k);
    const p = PRESETS.find((x) => x[0] === k);
    if (p) {
      const r = p[2]();
      setRange(r);
      setDraft(r);
    }
  };
  const applyCustom = (e) => {
    e.preventDefault();
    if (!draft[0] || !draft[1] || draft[0] > draft[1]) return;
    setPreset('custom');
    setRange([...draft]);
  };

  const category = useMemo(() => data?.salesByCategory || [], [data]);

  return (
    <>
      <PageTitle
        title="Sales analytics"
        text={data ? `${new Date(`${data.from}T00:00:00`).toLocaleDateString('en-PH', { dateStyle: 'medium' })} – ${new Date(`${data.to}T00:00:00`).toLocaleDateString('en-PH', { dateStyle: 'medium' })} · grouped by ${data.unit}` : 'Revenue, orders, customers and product performance.'}
        actions={data && <button type="button" onClick={() => downloadSalesReport(data, { generatedBy: [admin?.first_name, admin?.last_name].filter(Boolean).join(' ') || admin?.email || '' })} disabled={loading} title="Download the full report for this date range: summary, daily totals, best sellers, categories, delivery vs pick-up and low-selling products" className="btn btn-secondary h-10 px-4 text-sm">Export CSV</button>}
      />

      <div className="card mb-6 flex flex-col gap-3 p-3 xl:flex-row xl:items-center">
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Date range">
          {PRESETS.map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={preset === k} onClick={() => choose(k)} className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${preset === k ? 'bg-primary text-on-primary' : 'text-muted hover:bg-raised hover:text-fg'}`}>{l}</button>
          ))}
        </div>
        <form onSubmit={applyCustom} className="flex flex-wrap items-center gap-2 xl:ml-auto">
          <label className="text-xs text-muted" htmlFor="an-from">From</label>
          <input id="an-from" type="date" className="field h-10 w-auto text-sm" value={draft[0]} max={draft[1]} onChange={(e) => setDraft([e.target.value, draft[1]])} />
          <label className="text-xs text-muted" htmlFor="an-to">To</label>
          <input id="an-to" type="date" className="field h-10 w-auto text-sm" value={draft[1]} min={draft[0]} max={ymd(new Date())} onChange={(e) => setDraft([draft[0], e.target.value])} />
          <button className="btn btn-primary h-10 px-4 text-sm" disabled={!draft[0] || !draft[1] || draft[0] > draft[1]}>Apply</button>
        </form>
      </div>

      {error && !data ? (
        <div className="card p-10 text-center text-sm text-danger">{error}</div>
      ) : !data ? (
        <Loading label="Crunching numbers…" />
      ) : (
        <div className={loading ? 'pointer-events-none opacity-60 transition-opacity' : 'transition-opacity'}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Revenue" value={money(data.summary.revenue)} icon={CashIcon} tone="success" hint={`From ${num(data.summary.receivedOrders || 0)} order${data.summary.receivedOrders === 1 ? '' : 's'} received & paid in this period, minus refunds · ${money(data.summary.pendingRevenue || 0)} more from orders still in progress`} hintOnHover />
            <StatCard label="Orders placed" value={num(data.summary.orders)} icon={OrdersIcon} hint={placedHint(data.summary.placed, 'Placed in this period, not counting cancelled')} hintOnHover />
            <StatCard label="Avg. order value" value={money(data.summary.avgOrderValue)} icon={TagIcon} tone="neutral" />
            <StatCard label="Items sold" value={num(data.summary.itemsSold)} icon={BoxIcon} tone="neutral" />
            <StatCard label="New customers" value={num(data.summary.newCustomers)} icon={UsersIcon} tone="warning" />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
            <ChartCard
              className="xl:col-span-2"
              title="Revenue trend"
              subtitle="received and paid orders, by receipt date"
              data={data.series}
              xKey="label"
              series={[{ key: 'revenue', label: 'Revenue', format: pesoShort }]}
              combo={[{ key: 'revenue', label: 'Revenue' }, { key: 'orders', label: 'Orders', color: '#f59e0b' }]}
              format={pesoShort}
              initial="combo"
              height={300}
            />
            <ChartCard title="Orders count" data={data.series} xKey="label" series={[{ key: 'orders', label: 'Orders', format: num, color: '#8b5cf6' }]} combo={[{ key: 'orders', label: 'Orders', color: '#8b5cf6' }, { key: 'revenue', label: 'Revenue', color: '#22c55e' }]} format={num} initial="vbar" />
            <ChartCard title="Customer growth" data={data.series} xKey="label" series={[{ key: 'totalCustomers', label: 'Total customers', format: num, color: '#14b8a6' }, { key: 'newCustomers', label: 'New sign-ups', format: num, color: '#f59e0b' }]} combo={[{ key: 'newCustomers', label: 'New sign-ups', color: '#f59e0b' }, { key: 'totalCustomers', label: 'Total customers', color: '#14b8a6' }]} format={num} initial="line" />
            <ChartCard title="Best sellers" subtitle="top 10 by units" data={data.bestSellers} xKey="name" series={[{ key: 'qty', label: 'Units sold', format: num }]} combo={[{ key: 'qty', label: 'Units sold' }, { key: 'revenue', label: 'Revenue', color: '#22c55e' }]} format={num} initial="hbar" />
            <ChartCard title="Sales by category" data={category} xKey="category" series={[{ key: 'revenue', label: 'Revenue', format: pesoShort }]} combo={[{ key: 'revenue', label: 'Revenue' }, { key: 'qty', label: 'Units', color: '#f59e0b' }]} format={pesoShort} initial="pie" />
            <ChartCard title="Delivery vs pick-up" data={data.deliveryVsPickup} xKey="label" series={[{ key: 'count', label: 'Orders', format: num }]} combo={[{ key: 'count', label: 'Orders' }, { key: 'revenue', label: 'Revenue', color: '#22c55e' }]} format={num} initial="pie" height={240} />
            <ChartCard title="Low-selling products" subtitle="active items, fewest units" data={data.lowSelling} xKey="name" series={[{ key: 'qty', label: 'Units sold', format: num, color: '#ef4444' }]} combo={[{ key: 'qty', label: 'Units sold', color: '#ef4444' }, { key: 'stock', label: 'In stock', color: '#64748b' }]} format={num} initial="hbar" showZeros />
          </div>

          <Card title="Low-selling products: details" className="mt-6" bodyClass="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-line bg-subtle text-left text-xs uppercase tracking-wider text-muted">
                <tr><th className="px-5 py-2.5">Product</th><th className="px-5 py-2.5">Category</th><th className="px-5 py-2.5 text-right">Units sold</th><th className="px-5 py-2.5 text-right">Revenue</th><th className="px-5 py-2.5 text-right">Stock</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.lowSelling.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-2.5 font-medium">{p.name}</td>
                    <td className="px-5 py-2.5 text-muted">{p.category}</td>
                    <td className="px-5 py-2.5 text-right">{p.qty === 0 ? <Badge tone="danger">0</Badge> : p.qty}</td>
                    <td className="px-5 py-2.5 text-right">{money(p.revenue)}</td>
                    <td className="px-5 py-2.5 text-right text-muted">{p.stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}
    </>
  );
}
