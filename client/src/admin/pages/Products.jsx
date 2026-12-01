import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AdminAPI } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { imgSrc } from '../../lib/format';
import { readImage } from '../../lib/validators';
import { Field } from '../../components/form/Fields';
import { PageTitle, StatCard, Toolbar, SearchBox, Select, Table, td, Badge, Modal, Toggle, Loading } from '../ui';
import { BoxIcon, CheckBadgeIcon, AlertIcon, CloseIcon, PowerIcon, PlusIcon, EditIcon, TrashIcon, BellIcon } from '../../components/Icons';
import { StockModal, RestockModal, priceText, ymd, todayYmd } from './ProductStock';
import { CATEGORIES } from '../../config/site';

/** Spec sheet ⇄ textarea: one "Name: Value" row per line. */
const specsToText = (specs = []) => specs.map((s) => `${s.label}: ${s.value}`).join('\n');
const textToSpecs = (text) =>
  text.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const i = line.indexOf(':');
    return i === -1 ? { label: line, value: '' } : { label: line.slice(0, i).trim(), value: line.slice(i + 1).trim() };
  });

/** Active = on sale. Older "discontinued" products count as inactive; Reactivate puts them back on sale. */
const isLive = (p) => p.is_active && !p.is_discontinued;

const EMPTY = { name: '', brand: '', category: '', description: '', specsText: '', price: '', stock: '', image: '', is_best_seller: false, is_new: true, is_featured: false, is_active: true, restock_date: '' };

/** Products: stats, filters, table (Restock / Edit / Deactivate / Delete), stock popup and add/edit form. */
export default function Products() {
  const { showToast } = useToast();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(() => params.get('search') || '');
  const [debounced, setDebounced] = useState(() => params.get('search') || '');
  const category = params.get('category') || '';
  const stock = params.get('stock') || '';
  const status = params.get('status') || '';
  const [editing, setEditing] = useState(null); // null | 'new' | product
  const [stockOf, setStockOf] = useState(null); // product whose stock popup is open
  const [restockOf, setRestockOf] = useState(null); // product being restocked

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  const { data, error, reload } = useLoad(() => AdminAPI.products({ search: debounced, category, stock, status }), [debounced, category, stock, status], { admin: true });
  const setParam = (k, v) => {
    const n = new URLSearchParams(params);
    v ? n.set(k, v) : n.delete(k);
    setParams(n, { replace: true });
  };

  const toggle = async (p) => {
    if (p.is_active && !p.is_discontinued && !(await confirm({ title: `Deactivate ${p.name}?`, message: 'It will be hidden from the storefront but kept in past orders. You can reactivate it anytime.', confirmText: 'Deactivate' }))) return;
    try {
      const d = await AdminAPI.toggleProduct(p.id);
      showToast(d.message, true);
      reload();
    } catch (e) {
      showToast(e.message, false);
    }
  };
  const remove = async (p) => {
    if (!(await confirm({ title: `Delete ${p.name}?`, message: 'This permanently removes the product and its photo. Past orders keep their item details. Consider deactivating instead.', confirmText: 'Delete permanently', danger: true }))) return;
    try {
      const d = await AdminAPI.deleteProduct(p.id);
      showToast(d.message, true);
      reload();
    } catch (e) {
      showToast(e.message, false);
    }
  };

  const st = data?.stats;
  const low = data?.lowStockThreshold ?? 5;
  return (
    <>
      <PageTitle title="Products" text="Manage the catalogue, restock items and set storefront badges." actions={<button type="button" onClick={() => setEditing('new')} className="btn btn-primary h-10 px-4 text-sm"><PlusIcon className="h-4 w-4" /> Add product</button>} />
      {st && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Available" value={st.available} icon={CheckBadgeIcon} tone="success" hint={`More than ${low} in stock`} onClick={() => setParam('stock', stock === 'available' ? '' : 'available')} active={stock === 'available'} />
          <StatCard label="Low stock" value={st.lowStock} icon={AlertIcon} tone="warning" hint={`1–${low} left`} onClick={() => setParam('stock', stock === 'low' ? '' : 'low')} active={stock === 'low'} />
          <StatCard label="Out of stock" value={st.outOfStock} icon={CloseIcon} tone="danger" onClick={() => setParam('stock', stock === 'out' ? '' : 'out')} active={stock === 'out'} />
          <StatCard label="Active listings" value={`${st.active} / ${st.total}`} icon={BoxIcon} onClick={() => setParam('status', status === 'active' ? '' : 'active')} active={status === 'active'} />
        </div>
      )}
      <Toolbar>
        <SearchBox value={search} onChange={setSearch} placeholder="Search name or brand" />
        <Select label="Category" value={category} onChange={(v) => setParam('category', v)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c.name} value={c.name}>{c.title}</option>)}
        </Select>
        <Select label="Stock" value={stock} onChange={(v) => setParam('stock', v)}>
          <option value="">Any stock</option><option value="attention">Needs restock</option><option value="available">Available</option><option value="low">Low stock</option><option value="out">Out of stock</option>
        </Select>
        <Select label="Status" value={status} onChange={(v) => setParam('status', v)}>
          <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
        </Select>
        {(category || stock || status || search) && <button type="button" onClick={() => { setSearch(''); setParams({}, { replace: true }); }} className="text-sm font-medium text-primary-ink">Clear</button>}
      </Toolbar>
      {error && !data ? <p className="card p-8 text-center text-sm text-danger">{error}</p> : !data ? <Loading /> : (
        <Table head={['Product', 'Category', { label: 'Price', className: 'text-right' }, { label: 'Available', className: 'text-right' }, 'Badges', 'Status', { label: 'Actions', className: 'text-right' }]} empty={data.products.length === 0 && 'No products match these filters.'}>
          {data.products.map((p) => (
            <tr key={p.id} className={isLive(p) ? '' : 'bg-subtle/60'}>
              <td className={td}>
                <div className="flex items-center gap-3">
                  <span className="media-thumb h-11 w-11 shrink-0 p-1"><img src={imgSrc(p)} alt="" /></span>
                  <div className="min-w-0">
                    <p className="max-w-[230px] truncate font-medium" title={p.name}>{p.name}</p>
                    <p className="text-xs text-muted">#{p.id} · {p.brand}</p>
                  </div>
                </div>
              </td>
              <td className={`${td} text-muted`}>{p.category}</td>
              <td className={`${td} whitespace-nowrap text-right font-medium`}>{priceText(p)}</td>
              <td className={`${td} text-right`}>
                <button type="button" onClick={() => setStockOf(p)} className="inline-flex flex-col items-end gap-0.5 rounded-lg px-1.5 py-1 hover:bg-raised" title="Stock history & write-offs">
                  <Badge tone={p.stock === 0 ? 'danger' : p.stock <= low ? 'warning' : 'success'}>{String(p.stock)}</Badge>
                  {p.reserved > 0 && <span className="text-[11px] text-warning">+{p.reserved} reserved</span>}
                  {p.alerts_waiting > 0 && <span className="inline-flex items-center gap-1 text-[11px] text-primary-ink"><BellIcon className="h-3 w-3" />{p.alerts_waiting} waiting</span>}
                </button>
              </td>
              <td className={td}>
                <div className="flex flex-wrap gap-1">
                  {p.is_best_seller && <Badge tone="warning">Best seller</Badge>}
                  {p.is_new && <Badge tone="primary">New</Badge>}
                  {p.is_featured && <Badge tone="neutral">Featured</Badge>}
                </div>
              </td>
              <td className={td}><Badge status={isLive(p) ? 'yes' : 'inactive'}>{isLive(p) ? 'Active' : 'Inactive'}</Badge></td>
              <td className={`${td} text-right`}>
                <div className="flex items-center justify-end gap-1">
                  {!p.is_discontinued && <button type="button" onClick={() => setRestockOf(p)} className={`btn mr-1 h-8 whitespace-nowrap px-3 text-xs ${p.stock <= low ? 'btn-primary' : 'btn-secondary'}`} aria-label={`Restock ${p.name}`}><PlusIcon className="h-3.5 w-3.5" /> Restock</button>}
                  <button type="button" onClick={() => setEditing(p)} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-fg" title="Edit" aria-label={`Edit ${p.name}`}><EditIcon className="h-4 w-4" /></button>
                  <button type="button" onClick={() => toggle(p)} className={`rounded-lg p-2 hover:bg-raised ${isLive(p) ? 'text-warning' : 'text-success'}`} title={isLive(p) ? 'Deactivate' : 'Reactivate'} aria-label={`${isLive(p) ? 'Deactivate' : 'Reactivate'} ${p.name}`}><PowerIcon className="h-4 w-4" /></button>
                  <button type="button" onClick={() => remove(p)} className="rounded-lg p-2 text-danger hover:bg-danger-soft" title="Delete" aria-label={`Delete ${p.name}`}><TrashIcon className="h-4 w-4" /></button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {stockOf && <StockModal product={stockOf} onClose={() => setStockOf(null)} onChanged={reload} onRestock={stockOf.is_discontinued ? undefined : () => { setRestockOf(stockOf); setStockOf(null); }} />}
      {restockOf && <RestockModal product={restockOf} onClose={() => setRestockOf(null)} onDone={() => { setRestockOf(null); reload(); }} />}
      {editing && <ProductForm product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function ProductForm({ product, onClose, onSaved }) {
  const { showToast } = useToast();
  const [form, setForm] = useState(product ? {
    ...EMPTY, name: product.name, brand: product.brand, category: product.category, description: product.description || '',
    specsText: specsToText(product.specs), price: String(product.price), stock: String(product.stock),
    is_best_seller: product.is_best_seller, is_new: product.is_new, is_featured: product.is_featured, is_active: isLive(product), restock_date: ymd(product.restock_date),
  } : EMPTY);
  const [preview, setPreview] = useState(product ? imgSrc(product) : '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const flag = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const url = await readImage(file);
      setForm((f) => ({ ...f, image: url }));
      setPreview(url);
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const save = async (e) => {
    e?.preventDefault();
    if (form.name.trim().length < 3) return setErr('Product name must be at least 3 characters.');
    if (!form.brand.trim()) return setErr('Please enter the brand.');
    if (!form.category) return setErr('Please choose a category.');
    if (!(Number(form.price) > 0)) return setErr('Price must be a positive amount.');
    if (!product && (!Number.isInteger(Number(form.stock)) || Number(form.stock) < 0 || form.stock === '')) return setErr('Opening stock must be a whole number (0 or more).');
    if (!product && !form.image) return setErr('Please upload a product image.');
    setBusy(true);
    setErr('');
    try {
      const body = {
        name: form.name, brand: form.brand, category: form.category, description: form.description, specs: textToSpecs(form.specsText), price: Number(form.price),
        is_best_seller: form.is_best_seller, is_new: form.is_new, is_featured: form.is_featured, is_active: form.is_active, restock_date: form.restock_date || null,
        ...(form.image ? { image: form.image } : {}),
        ...(product ? {} : { stock: Number(form.stock) }),
        ...(product?.is_discontinued && form.is_active ? { discontinued: false } : {}), // reactivating an older discontinued product
      };
      const d = product ? await AdminAPI.updateProduct(product.id, body) : await AdminAPI.createProduct(body);
      showToast(d.message, true);
      onSaved();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const changed = product && form.is_active !== isLive(product);
  return (
    <Modal
      open
      onClose={onClose}
      size="max-w-3xl"
      title={product ? `Edit product #${product.id}` : 'Add a new product'}
      footer={<><button type="button" onClick={onClose} className="btn btn-secondary h-10 px-4 text-sm">Cancel</button><button type="button" onClick={save} disabled={busy} className="btn btn-primary h-10 px-5 text-sm">{busy ? 'Saving…' : product ? 'Save changes' : 'Add product'}</button></>}
    >
      <form onSubmit={save} noValidate className="space-y-6">
        {err && <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">{err}</p>}

        {/* Image + basics */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-[168px_minmax(0,1fr)]">
          <div>
            <p className="mb-1.5 text-sm font-medium">Image {!product && <span className="text-danger">*</span>}</p>
            <label className="flex aspect-square w-full max-w-[168px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-line bg-subtle text-center text-xs text-muted hover:border-primary">
              {preview ? <img src={preview} alt="Product preview" className="h-full w-full object-contain p-3" /> : <><PlusIcon className="mb-2 h-6 w-6" />Upload image<br />JPG, PNG, WebP<br />max 3 MB</>}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} />
            </label>
            {preview && <p className="mt-1.5 max-w-[168px] text-center text-[11px] text-muted">Click to replace</p>}
          </div>
          <div className="space-y-4">
            <Field label="Product name" htmlFor="pf-name" required>
              <input id="pf-name" className="field" maxLength={100} placeholder="e.g. ASUS Dual GeForce RTX 4060 OC 8GB GDDR6" value={form.name} onChange={set('name')} />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Brand" htmlFor="pf-brand" required>
                <input id="pf-brand" className="field" maxLength={50} placeholder="e.g. ASUS" value={form.brand} onChange={set('brand')} list="pf-brands" />
                <datalist id="pf-brands">{['AMD', 'Intel', 'NVIDIA', 'ASUS', 'MSI', 'Gigabyte', 'Corsair', 'Kingston', 'G.Skill', 'Logitech', 'Razer', 'HyperX', 'Redragon', 'SteelSeries', 'Samsung', 'LG', 'AOC'].map((b) => <option key={b} value={b} />)}</datalist>
              </Field>
              <Field label="Category" htmlFor="pf-cat" required>
                <select id="pf-cat" className="field cursor-pointer" value={form.category} onChange={set('category')}>
                  <option value="">Select category</option>
                  {CATEGORIES.map((c) => <option key={c.name} value={c.name}>{c.title}</option>)}
                </select>
              </Field>
              <Field label="Price (₱)" htmlFor="pf-price" required>
                <input id="pf-price" type="number" min="1" step="0.01" inputMode="decimal" className="field" placeholder="18995" value={form.price} onChange={set('price')} />
              </Field>
              {product ? (
                <div>
                  <p className="mb-1.5 text-sm font-medium">Available stock</p>
                  <p className="flex h-11 items-center gap-2 rounded-lg border border-line bg-subtle px-3 text-sm"><span className="font-semibold tabular-nums">{product.stock}</span>{product.reserved > 0 && <span className="text-xs text-warning">+{product.reserved} reserved</span>}</p>
                </div>
              ) : (
                <Field label="Opening stock" htmlFor="pf-stock" required>
                  <input id="pf-stock" type="number" min="0" step="1" inputMode="numeric" className="field" placeholder="10" value={form.stock} onChange={set('stock')} />
                </Field>
              )}
            </div>
          </div>
        </div>

        <Field label="Description" htmlFor="pf-desc" help={`${form.description.length}/3000 · A short selling summary; the full spec sheet goes below.`}>
          <textarea id="pf-desc" rows={3} maxLength={3000} className="field min-h-[96px] py-2.5" placeholder="8GB GDDR6, DLSS 3, 2.5-slot dual-fan cooler, 3-year ASUS warranty." value={form.description} onChange={set('description')} />
        </Field>
        <Field label="Specifications" htmlFor="pf-specs" help={`${textToSpecs(form.specsText).length} row(s) · One per line as "Name: Value". Shown as the spec table on the product page.`}>
          <textarea id="pf-specs" rows={6} className="field min-h-[140px] py-2.5 font-mono text-[13px]" placeholder={'Memory: 8GB GDDR6\nBoost clock: 2.46 GHz\nTotal graphics power: 115 W\nOutputs: 3× DisplayPort 1.4a, 1× HDMI 2.1'} value={form.specsText} onChange={set('specsText')} />
        </Field>

        <fieldset className="min-w-0 rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-semibold">Storefront badges</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Toggle label="Best seller" hint="Best sellers row" checked={form.is_best_seller} onChange={flag('is_best_seller')} />
            <Toggle label="New arrival" hint="NEW badge" checked={form.is_new} onChange={flag('is_new')} />
            <Toggle label="Featured" hint="Home page row" checked={form.is_featured} onChange={flag('is_featured')} />
          </div>
        </fieldset>

        <fieldset className="min-w-0 rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-semibold">Availability</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Expected restock date" htmlFor="pf-restock" help="Shown to shoppers while it is out of stock. Leave blank if unknown.">
              <div className="flex items-center gap-2">
                <input id="pf-restock" type="date" min={todayYmd()} className="field" value={form.restock_date} onChange={(e) => setForm((f) => ({ ...f, restock_date: e.target.value }))} />
                {form.restock_date && <button type="button" onClick={() => setForm((f) => ({ ...f, restock_date: '' }))} className="text-xs font-medium text-muted hover:text-danger">Clear</button>}
              </div>
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-medium">Status</p>
              <div className="flex h-11 items-center justify-between gap-3 rounded-lg border border-line px-3">
                <Badge status={form.is_active ? 'yes' : 'inactive'}>{form.is_active ? 'Active' : 'Inactive'}</Badge>
                {form.is_active
                  ? <button type="button" onClick={() => flag('is_active')(false)} className="btn btn-secondary h-8 px-3 text-xs text-warning"><PowerIcon className="h-3.5 w-3.5" /> Deactivate</button>
                  : <button type="button" onClick={() => flag('is_active')(true)} className="btn btn-secondary h-8 px-3 text-xs text-success"><PowerIcon className="h-3.5 w-3.5" /> Reactivate</button>}
              </div>
              <p className="mt-1.5 text-xs text-muted">
                {form.is_active ? 'Deactivating hides it from the storefront but keeps it in past orders. You can reactivate it anytime.' : 'Hidden from the storefront but kept in past orders. You can reactivate it anytime.'}
                {changed && <b className="font-medium text-fg"> Applies when you save.</b>}
              </p>
            </div>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
