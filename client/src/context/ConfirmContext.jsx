import { createContext, useCallback, useContext, useRef, useState } from 'react';

/** Themed replacement for window.confirm() (cart: Remove item? / Clear cart?). */
const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
  const [dlg, setDlg] = useState(null);
  const resolver = useRef();

  const confirm = useCallback((opts) => {
    setDlg(typeof opts === 'string' ? { message: opts } : opts);
    return new Promise((res) => (resolver.current = res));
  }, []);

  const close = (val) => {
    resolver.current?.(val);
    setDlg(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {dlg && (
        <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-overlay px-6" onClick={() => close(false)} onKeyDown={(e) => e.key === 'Escape' && close(false)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-float" onClick={(e) => e.stopPropagation()}>
            <p id="confirm-title" className="font-display text-lg font-semibold text-fg">{dlg.title || 'Are you sure?'}</p>
            <p className="mt-1.5 text-sm text-muted">{dlg.message}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => close(false)} className="btn btn-secondary">Cancel</button>
              <button
                type="button"
                autoFocus
                onClick={() => close(true)}
                className={`btn whitespace-nowrap px-3 ${dlg.danger ? 'bg-danger text-white hover:opacity-90 dark:text-midnight' : 'btn-primary'}`}
              >
                {dlg.confirmText || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);
