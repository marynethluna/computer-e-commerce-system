import { Fragment, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { imgSrc } from '../../lib/format';
import { STATUS_META, PAY_LABEL } from '../../lib/orderStatus';
import OrderTimeline from '../../components/OrderTimeline';
import { PageTitle, Toolbar, SearchBox, Select, Tabs, Table, td, Badge, Pager, Loading, money, dt } from '../ui';
import { ChevronDown, StoreIcon, TruckIcon } from '../../components/Icons';

const STATUSES = ['active', 'preparing', 'ready', 'delivered', 'completed', 'cancelled'];

/** Orders: status tabs, search by order no. / customer, method filter, inline status dropdown, expandable details. */
export default function Orders() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const method = params.get('method') || '';
  const page = Number(params.get('page')) || 1;
  const [search, setSearch] = useState(params.get('search') || '');
  const [debounced, setDebounced] = useState(search);
  const [open, setOpen] = useState(null);
  const [saving, setSaving] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const { data, setData, error } = useLoad(() => AdminAPI.orders({ status, method, search: debounced, page }), [status, method, debounced, page], { admin: true });
  const setParam = (patch) => {
    const n = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    if (!('page' in patch)) n.delete('page');
    setParams(n, { replace: true });
  };

  const changeStatus = async (o, next) => {
    if (next === o.status) return;
    if (next === 'cancelled' && !(await confirm({ title: `Cancel order ${o.order_number}?`, message: 'Items will be returned to stock and the customer will see the order as cancelled. This cannot be undone.', confirmText: 'Cancel order', danger: true }))) return;
    setSaving(o.id);
    try {
      const d = await AdminAPI.setOrderStatus(o.id, next);
      setData((cur) => ({ ...cur, orders: cur.orders.map((x) => (x.id === o.id ? d.order : x)), counts: { ...cur.counts, [o.status]: cur.counts[o.status] - 1, [next]: (cur.counts[next] || 0) + 1 } }));
      showToast(d.message, true);
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setSaving(null);
    }
  };

  const c = data?.counts || {};
  return (
    <>
      <PageTitle title="Orders" text="Move orders through Preparing → Ready → Delivered. Customers confirm receipt to complete them." />
      <div className="card mb-4 p-2"><Tabs value={status} onChange={(v) => setParam({ status: v })} items={[['', 'All', c.all], ...STATUSES.map((s) => [s, STATUS_META[s].label, c[s]])]} /></div>
      <Toolbar>
        <SearchBox value={search} onChange={(v) => { setSearch(v); if (page !== 1) setParam({ page: '' }); }} placeholder="Order ID, customer name, email or phone" />
        <Select label="Fulfilment" value={method} onChange={(v) => setParam({ method: v })}>
          <option value="">Delivery & pick-up</option><option value="delivery">Delivery</option><option value="pickup">Store pick-up</option>
        </Select>
        {data && <span className="text-sm text-muted md:ml-auto">{data.total} order{data.total !== 1 ? 's' : ''}</span>}
      </Toolbar>
      {error && !data ? <p className="card p-8 text-center text-sm text-danger">{error}</p> : !data ? <Loading /> : (
        <>
          <Table head={['', 'Order', 'Customer', 'Date', 'Fulfilment', 'Payment', { label: 'Total', className: 'text-right' }, 'Status']} empty={data.orders.length === 0 && 'No orders found.'}>
            {data.orders.map((o) => {
              const expanded = open === o.id;
              return (
                <Fragment key={o.id}>
                  <tr className={expanded ? 'bg-subtle/60' : ''}>
                    <td className={`${td} w-10`}>
                      <button type="button" onClick={() => setOpen(expanded ? null : o.id)} aria-expanded={expanded} aria-label={`Details for ${o.order_number}`} className="rounded-md p-1 text-muted hover:bg-raised"><ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} /></button>
                    </td>
                    <td className={`${td} whitespace-nowrap font-mono font-semibold`}>{o.order_number}</td>
                    <td className={td}><p className="whitespace-nowrap font-medium">{o.customer_name}</p><p className="text-xs text-muted">{o.customer_phone || o.customer_email}</p></td>
                    <td className={`${td} whitespace-nowrap text-muted`}>{dt(o.created_at)}</td>
                    <td className={td}><span className="flex items-center gap-1.5 whitespace-nowrap text-muted">{o.delivery_method === 'pickup' ? <StoreIcon className="h-4 w-4" /> : <TruckIcon className="h-4 w-4" />}{o.delivery_method === 'pickup' ? 'Pick-up' : 'Delivery'}</span></td>
                    <td className={`${td} whitespace-nowrap text-muted`}>{PAY_LABEL[o.payment_method]}</td>
                    <td className={`${td} text-right font-medium`}>{money(o.total)}</td>
                    <td className={td}>
                      {o.status === 'cancelled' ? <Badge status="cancelled">Cancelled</Badge> : (
                        <select aria-label={`Status of ${o.order_number}`} disabled={saving === o.id} value={o.status} onChange={(e) => changeStatus(o, e.target.value)} className="field h-9 w-[150px] cursor-pointer py-0 text-sm">
                          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
                        </select>
                      )}
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="bg-subtle/60">
                      <td colSpan={8} className="px-4 pb-5 pt-1">
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
                          <div className="rounded-xl border border-line bg-surface p-4">
                            <OrderTimeline order={o} />
                            <ul className="mt-5 divide-y divide-line border-t border-line">
                              {o.items.map((it) => (
                                <li key={it.product_id} className="flex items-center gap-3 py-2.5">
                                  <span className="media-thumb h-10 w-10 shrink-0 p-1"><img src={imgSrc(it)} alt="" /></span>
                                  <span className="min-w-0 flex-1 truncate">{it.product_name}</span>
                                  <span className="text-muted">{it.quantity} × {money(it.price)}</span>
                                  <span className="w-24 text-right font-medium">{money(it.quantity * it.price)}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div className="space-y-2 rounded-xl border border-line bg-surface p-4 text-sm">
                            <Row k="Subtotal" v={money(o.subtotal)} />
                            <Row k="Delivery fee" v={o.delivery_fee ? money(o.delivery_fee) : 'Free'} />
                            {o.discount > 0 && <Row k={`Discount (${o.promo_code})`} v={`−${money(o.discount)}`} />}
                            <Row k="Total" v={<strong>{money(o.total)}</strong>} />
                            <hr className="border-line" />
                            {o.delivery_method !== 'pickup' && <Row k="Address" v={[o.delivery_address, o.delivery_city, o.delivery_province, o.delivery_zip].filter(Boolean).join(', ')} />}
                            {o.preferred_delivery_time && <Row k="Preferred time" v={o.preferred_delivery_time} />}
                            {o.payment_reference && <Row k="Payment ref." v={<span className="font-mono">{o.payment_reference}</span>} />}
                            {o.delivery_notes && <Row k="Notes" v={o.delivery_notes} />}
                            {o.gift_note && <Row k="Gift note" v={`“${o.gift_note}”`} />}
                            {o.cancellation_reason && <Row k="Cancelled" v={o.cancellation_reason} />}
                            <Row k="Email" v={o.customer_email} />
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </Table>
          <Pager page={data.page} pages={data.pages} onPage={(p) => setParam({ page: String(p) })} />
        </>
      )}
    </>
  );
}

const Row = ({ k, v }) => (
  <div className="flex justify-between gap-4"><span className="shrink-0 text-muted">{k}</span><span className="min-w-0 break-words text-right">{v}</span></div>
);
