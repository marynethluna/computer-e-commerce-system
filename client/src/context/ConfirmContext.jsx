import { createContext, useCallback, useContext, useRef, useState } from 'react';

/** Tailwind replacement for the window.confirm() prompts used in Project A's cart (Remove? / Clear all?). */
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
        <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/40 px-6 backdrop-blur-[2px]" onClick={() => close(false)}>
          <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl border border-line-soft bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-lg font-black">{dlg.title || 'Are you sure?'}</p>
            <p className="mt-1 text-sm text-muted">{dlg.message}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => close(false)} className="rounded-xl border border-line py-2.5 text-sm font-bold hover:bg-mint">
                Cancel
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => close(true)}
                className={`rounded-xl py-2.5 text-sm font-bold text-white ${dlg.danger ? 'bg-red-500 hover:bg-red-600' : 'bg-brand hover:bg-brand-dark'}`}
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
