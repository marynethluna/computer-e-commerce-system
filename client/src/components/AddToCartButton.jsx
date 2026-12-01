import { useState } from 'react';
import { useSession } from '../context/SessionContext';
import { CartIcon, CheckIcon } from './Icons';

/**
 * Add-to-cart button states ("Add to Cart" → "Adding…" → "Added" for 1.2 s) driven by React state.
 * The toast itself is fired by SessionContext.addToCart.
 */
export default function AddToCartButton({ productId, sku = '', qty = 1, disabled = false, size = 'sm', className = '', children }) {
  const { addToCart } = useSession();
  const [state, setState] = useState('idle'); // idle | adding | added

  const onClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (state !== 'idle' || disabled) return;
    setState('adding');
    const d = await addToCart(productId, qty, sku);
    if (d.success) {
      setState('added');
      setTimeout(() => setState('idle'), 1200);
    } else setState('idle');
  };

  const sizes = {
    sm: 'h-9 text-[13px]',
    md: 'h-11 text-sm',
    lg: 'h-12 text-[15px]',
  };

  if (disabled) {
    return (
      <button type="button" disabled className={`btn w-full bg-raised text-faint opacity-100! ${sizes[size]} ${className}`}>
        Out of Stock
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state === 'adding'}
      aria-live="polite"
      className={[
        'btn w-full',
        sizes[size],
        state === 'added' ? 'bg-success text-white dark:text-midnight' : 'btn-primary',
        className,
      ].join(' ')}
    >
      {state === 'adding' ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> Adding…
        </>
      ) : state === 'added' ? (
        <>
          <CheckIcon className="h-4 w-4" /> Added
        </>
      ) : (
        children || (
          <>
            <CartIcon className="h-4 w-4" /> Add to Cart
          </>
        )
      )}
    </button>
  );
}
