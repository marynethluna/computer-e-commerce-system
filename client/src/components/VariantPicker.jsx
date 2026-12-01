/**
 * Variation picker (RAM capacity, switch, colour, model…). Each option group is a row of chips; a chip is
 *   • disabled when no variation exists for it with the other choices made,
 *   • marked "sold out" when the matching variation has no stock (still selectable, so the customer sees why).
 * The chosen variation (all groups picked) is reported through onChange(variant | null).
 */
export function matchVariant(product, picked) {
  if (!product?.options?.length || product.options.some((o) => !picked[o.name])) return null;
  return product.variants.find((v) => v.is_active && v.attributes.every((a) => picked[a.name] === a.value)) || null;
}

export default function VariantPicker({ product, picked, onPick }) {
  const live = product.variants.filter((v) => v.is_active);
  /** Variations compatible with the current choices, ignoring the group being rendered. */
  const compatible = (group, value) =>
    live.filter((v) => v.attributes.every((a) => (a.name === group ? a.value === value : !picked[a.name] || picked[a.name] === a.value)));

  return (
    <div className="space-y-4">
      {product.options.map((opt) => (
        <fieldset key={opt.name}>
          <legend className="mb-2 text-sm font-medium text-fg">
            {opt.name}
            {picked[opt.name] ? <span className="font-normal text-muted">: {picked[opt.name]}</span> : <span className="ml-1.5 text-xs font-normal text-warning">Choose one</span>}
          </legend>
          <div className="flex flex-wrap gap-2">
            {opt.values.map((value) => {
              const matches = compatible(opt.name, value);
              const exists = matches.length > 0;
              const inStock = matches.some((v) => v.stock > 0);
              const active = picked[opt.name] === value;
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!exists}
                  aria-pressed={active}
                  onClick={() => onPick({ ...picked, [opt.name]: active ? undefined : value })}
                  className={[
                    'relative min-h-10 rounded-[10px] border px-3.5 py-2 text-sm font-medium transition-colors duration-200',
                    active ? 'border-primary bg-primary-soft text-primary-ink ring-1 ring-primary' : 'border-line bg-surface text-fg hover:border-primary/60',
                    !exists ? 'cursor-not-allowed opacity-40 line-through' : '',
                    exists && !inStock && !active ? 'text-muted' : '',
                  ].join(' ')}
                >
                  {value}
                  {exists && !inStock && <span className="ml-1.5 text-[11px] font-normal text-danger">sold out</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
