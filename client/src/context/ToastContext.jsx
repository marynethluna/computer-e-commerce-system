import { createContext, useCallback, useContext, useRef, useState } from 'react';

/**
 * "Add to Cart" toast – top-right, auto-hides after 2.5 s, close button, progress bar.
 * Implemented with React state; colours come from the theme tokens so it reads well in light and dark mode.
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
      <div aria-live="polite" className="pointer-events-none fixed right-4 top-4 z-[9999] flex max-w-[calc(100vw-2rem)] flex-col items-end sm:right-6 sm:top-[124px]">
        {toast && (
          <div
            key={toast.id}
            role={toast.ok ? 'status' : 'alert'}
            className={[
              'pointer-events-auto relative flex w-[360px] max-w-full items-start gap-3 overflow-hidden rounded-xl border border-line bg-surface py-3.5 pl-4 pr-3 shadow-float transition-all duration-300 ease-out',
              visible ? 'translate-x-0 opacity-100' : 'translate-x-[120%] opacity-0',
            ].join(' ')}
          >
            <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${toast.ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}>
              {toast.ok ? (
                <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>
              ) : (
                <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path d="M6 6l8 8M14 6l-8 8" strokeLinecap="round" /></svg>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-fg">{toast.title}</p>
              <p className="mt-0.5 text-[13px] text-muted">{toast.message}</p>
            </div>
            <button type="button" onClick={hide} aria-label="Close notification" className="rounded-md p-1 text-faint transition-colors hover:bg-raised hover:text-fg">
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l8 8M14 6l-8 8" strokeLinecap="round" /></svg>
            </button>
            <span
              className={`absolute bottom-0 left-0 right-0 h-0.5 origin-left ${toast.ok ? 'bg-primary' : 'bg-danger'} ${visible ? 'animate-[toastbar_2500ms_linear_forwards]' : ''}`}
            />
          </div>
        )}
      </div>
      <style>{'@keyframes toastbar{from{transform:scaleX(1)}to{transform:scaleX(0)}}'}</style>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
