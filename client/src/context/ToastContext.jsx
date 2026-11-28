import { createContext, useCallback, useContext, useRef, useState } from 'react';

/**
 * "Add to Cart" toast.
 *  - Trigger & message from Project B (janshop/cpu.php: legacy toast "Product successfully added to cart!",
 *    top-right, auto-hide after 2500 ms, close button) …
 *  - … re-implemented with React state and styled with Project A's Tailwind toast
 *    (bg-mint / text-brand / border-mint-border, slide-in from the right).
 */
const ToastContext = createContext(null);
const DURATION = 2500;

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null); // { id, message, ok, title }
  const [visible, setVisible] = useState(false);
  const timer = useRef();

  const hide = useCallback(() => {
    setVisible(false);
    clearTimeout(timer.current);
  }, []);

  const showToast = useCallback((message, ok = true, title) => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), message, ok, title: title ?? (ok ? 'Added to Cart' : 'Something went wrong') });
    requestAnimationFrame(() => setVisible(true));
    timer.current = setTimeout(() => setVisible(false), DURATION);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, hideToast: hide }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed top-6 right-6 z-[9999] sm:top-[104px] flex max-w-[calc(100vw-3rem)] flex-col items-end">
        {toast && (
          <div
            key={toast.id}
            role={toast.ok ? 'status' : 'alert'}
            className={[
              'pointer-events-auto relative flex w-[340px] max-w-full items-start gap-3 rounded-xl border px-4 py-3 shadow-lg transition-all duration-300 ease-out',
              toast.ok ? 'border-mint-border bg-mint text-brand' : 'border-red-200 bg-red-50 text-red-700',
              visible ? 'translate-x-0 opacity-100' : 'translate-x-[120%] opacity-0',
            ].join(' ')}
          >
            <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${toast.ok ? 'bg-brand text-white' : 'bg-red-500 text-white'}`}>
              {toast.ok ? (
                <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="3"><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>
              ) : (
                <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="3"><path d="M6 6l8 8M14 6l-8 8" strokeLinecap="round" /></svg>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black">{toast.title}</p>
              <p className={`mt-0.5 text-[13px] font-semibold ${toast.ok ? 'text-ink/80' : 'text-red-700/90'}`}>{toast.message}</p>
            </div>
            <button type="button" onClick={hide} aria-label="Close" className="-mr-1 rounded-md p-1 text-current/60 transition-colors hover:bg-black/5 hover:text-current">
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l8 8M14 6l-8 8" strokeLinecap="round" /></svg>
            </button>
            <span
              className={`absolute bottom-0 left-3 right-3 h-0.5 origin-left rounded-full ${toast.ok ? 'bg-brand/40' : 'bg-red-400/50'} ${visible ? 'animate-[toastbar_2500ms_linear_forwards]' : ''}`}
            />
          </div>
        )}
      </div>
      <style>{'@keyframes toastbar{from{transform:scaleX(1)}to{transform:scaleX(0)}}'}</style>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
