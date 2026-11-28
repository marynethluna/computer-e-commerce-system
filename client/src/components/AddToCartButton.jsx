import { useState } from 'react';
import { useSession } from '../context/SessionContext';

/**
 * Project A button states ("🛒 Add to Cart" → "🛒 Adding..." → "✓ Added!" for 1.2 s) driven by React state.
 * The toast itself is fired by SessionContext.addToCart (Project B message).
 */
export default function AddToCartButton({ productId, qty = 1, disabled = false, size = 'sm', className = '', children }) {
  const { addToCart } = useSession();
  const [state, setState] = useState('idle'); // idle | adding | added

  const onClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (state !== 'idle' || disabled) return;
    setState('adding');
    const d = await addToCart(productId, qty);
    if (d.success) {
      setState('added');
      setTimeout(() => setState('idle'), 1200);
    } else setState('idle');
  };

  const sizes = {
    sm: 'mt-2 py-1.5 text-xs rounded-lg',
    md: 'py-2.5 text-sm rounded-xl',
    lg: 'h-12 text-sm rounded-xl font-black',
  };

  if (disabled) {
    return (
      <button disabled className={`block w-full cursor-not-allowed bg-gray-200 text-center font-bold text-gray-500 ${sizes[size]} ${className}`}>
        Out of Stock
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state === 'adding'}
      className={[
        'flex w-full items-center justify-center gap-2 text-center font-bold text-white shadow-sm transition-all duration-200 active:scale-[0.98]',
        sizes[size],
        state === 'added' ? 'bg-green-600' : state === 'adding' ? 'scale-[0.96] bg-brand-dark' : 'bg-brand hover:bg-brand-dark',
        className,
      ].join(' ')}
    >
      {state === 'adding' ? '🛒 Adding...' : state === 'added' ? '✓ Added!' : children || '🛒 Add to Cart'}
    </button>
  );
}
