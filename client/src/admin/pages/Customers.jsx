import { useEffect, useState } from 'react';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { STATUS_META } from '../../lib/orderStatus';
import { PageTitle, Toolbar, SearchBox, Select, Table, td, Badge, Modal, Loading, money, dt } from '../ui';
import { MailIcon, PhoneIcon, PinIcon } from '../../components/Icons';

const Avatar = ({ c, size = 'h-9 w-9' }) =>
  c.profile_picture ? <img src={c.profile_picture} alt="" className={`${size} shrink-0 rounded-full object-cover`} /> : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary-ink`}>{`${c.first_name?.[0] || ''}${c.last_name?.[0] || ''}`.toUpperCase()}</span>
  );

/** Customers: searchable directory + profile drawer (order stats, contact, shipping address, account status). */
export default function Customers() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('');
  const [viewing, setViewing] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const { data, error, reload } = useLoad(() => AdminAPI.customers({ search: debounced, status }), [debounced, status], { admin: true, live: ['users', 'orders'] });

  return (
    <>
      <PageTitle title="Customers" text="Everyone with a HEXORA TECH account." />
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search name, email or mobile" />
        <Select label="Account status" value={status} onChange={setStatus}>
          <option value="">All accounts</option><option value="active">Active</option><option value="inactive">Deactivated</option>
        </Select>
        {data && <span className="text-sm text-muted md:ml-auto">{data.length} customer{data.length !== 1 ? 's' : ''}</span>}
      </Toolbar>
      {error && !data ? <p className="card p-8 text-center text-sm text-danger">{error}</p> : !data ? <Loading /> : (
        <Table head={['Customer', 'Mobile', 'Joined', { label: 'Orders', className: 'text-right' }, { label: 'Total spent', className: 'text-right' }, 'Last order', 'Status', '']} empty={data.length === 0 && 'No customers found.'}>
          {data.map((c) => (
            <tr key={c.id} className="cursor-pointer hover:bg-raised" onClick={() => setViewing(c.id)}>
              <td className={td}>
                <div className="flex items-center gap-3"><Avatar c={c} /><div className="min-w-0"><p className="truncate font-medium">{c.first_name} {c.last_name}</p><p className="truncate text-xs text-muted">{c.email}</p></div></div>
              </td>
              <td className={`${td} font-mono text-muted`}>{c.phone}</td>
              <td className={`${td} whitespace-nowrap text-muted`}>{dt(c.created_at, false)}</td>
              <td className={`${td} text-right`}>{c.orders}</td>
              <td className={`${td} text-right font-medium`}>{money(c.spent)}</td>
              <td className={`${td} whitespace-nowrap text-muted`}>{c.last_order ? dt(c.last_order, false) : '—'}</td>
              <td className={td}><Badge status={c.is_active ? 'yes' : 'inactive'}>{c.is_active ? 'Active' : 'Deactivated'}</Badge></td>
              <td className={`${td} text-right`}><button type="button" className="text-sm font-medium text-primary-ink">View</button></td>
            </tr>
          ))}
        </Table>
      )}
      {viewing && <CustomerProfile id={viewing} onClose={() => setViewing(null)} onChanged={reload} />}
    </>
  );
}

function CustomerProfile({ id, onClose, onChanged }) {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const { data, setData } = useLoad(() => AdminAPI.customer(id), [id], { admin: true, live: ['users', 'orders', 'customer_addresses', 'return_requests'] });
  const c = data?.customer;
  const active = c && c.is_active !== false;

  const toggle = async () => {
    if (active && !(await confirm({ title: `Deactivate ${c.first_name}'s account?`, message: 'They will not be able to log in or place orders until reactivated.', confirmText: 'Deactivate', danger: true }))) return;
    try {
      const d = await AdminAPI.toggleCustomer(id);
      setData((cur) => ({ ...cur, customer: d.customer }));
      showToast(d.message, true);
      onChanged();
    } catch (e) {
      showToast(e.message, false);
    }
  };

  return (
    <Modal open onClose={onClose} size="max-w-2xl" title="Customer profile"
      footer={c && <><button type="button" onClick={onClose} className="btn btn-secondary h-10 px-4 text-sm">Close</button><button type="button" onClick={toggle} className={`btn h-10 px-4 text-sm ${active ? 'btn-danger-outline' : 'btn-primary'}`}>{active ? 'Deactivate account' : 'Reactivate account'}</button></>}>
      {!data ? <Loading /> : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar c={c} size="h-16 w-16" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold">{c.first_name} {c.last_name}</p>
              <p className="text-sm text-muted">Customer since {dt(c.created_at, false)}</p>
            </div>
            <Badge status={active ? 'yes' : 'inactive'}>{active ? 'Active' : 'Deactivated'}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['Orders', data.stats.orders], ['Total spent', money(data.stats.spent)], ['Avg. order', money(data.stats.avgOrder)], ['Last order', data.stats.lastOrder ? dt(data.stats.lastOrder, false) : '—']].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-subtle p-3"><p className="text-xs text-muted">{k}</p><p className="truncate font-display text-lg font-semibold">{v}</p></div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(data.stats.byStatus).filter(([, n]) => n > 0).map(([s, n]) => <Badge key={s} status={s}>{STATUS_META[s]?.label}: {n}</Badge>)}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-line p-4 text-sm">
              <p className="mb-2 font-semibold">Contact</p>
              <p className="flex items-center gap-2 text-muted"><MailIcon className="h-4 w-4" /><a href={`mailto:${c.email}`} className="truncate hover:text-primary-ink">{c.email}</a></p>
              <p className="mt-1.5 flex items-center gap-2 text-muted"><PhoneIcon className="h-4 w-4" /><a href={`tel:${c.phone}`} className="hover:text-primary-ink">{c.phone}</a></p>
            </div>
            <div className="rounded-xl border border-line p-4 text-sm">
              <p className="mb-2 font-semibold">Shipping addresses</p>
              {data.addresses.length === 0 ? <p className="text-muted">No saved addresses.</p> : data.addresses.slice(0, 3).map((a) => (
                <p key={a.id} className="mb-1.5 flex gap-2 text-muted"><PinIcon className="mt-0.5 h-4 w-4 shrink-0" /><span>{a.address}, {a.city}, {a.province} {a.zip}{a.is_default && <span className="ml-1 text-xs font-semibold text-primary-ink">(default)</span>}</span></p>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 font-semibold">Recent orders</p>
            {data.recentOrders.length === 0 ? <p className="text-sm text-muted">No orders yet.</p> : (
              <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                {data.recentOrders.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="font-mono font-semibold">{o.order_number}</span>
                    <span className="flex-1 text-muted">{dt(o.created_at, false)} · {o.items} {o.items === 1 ? 'item' : 'items'}</span>
                    <span className="font-medium">{money(o.total)}</span>
                    <Badge status={o.status}>{STATUS_META[o.status]?.label}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
