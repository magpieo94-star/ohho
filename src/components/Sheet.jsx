import { useEffect, useRef } from 'react';

// A full-screen page that slides up over the home stage (case studies,
// About, Contact). Closing it — ✕, Esc, or the browser's back button —
// returns to the carousel exactly where it was left.
export default function Sheet({ open, onClose, label, resetKey, locked = false, tone, children }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    ref.current?.focus({ preventScroll: true });
    const onKey = e => {
      if (e.key === 'Escape' && !locked) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, locked]);

  // a new project starts at its top, not wherever the last one was left
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [resetKey, open]);

  return (
    <div
      ref={ref}
      className={`sheet${tone ? ` sheet--${tone}` : ''}${open ? ' is-open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      aria-hidden={!open}
      inert={open ? undefined : ''}
    >
      <div className="sheet-bar">
        <a className="brand brand-small" href="#" aria-label="Oh Hojin — start page">
          OH HO JIN
        </a>
        <span className="sheet-label">{label}</span>
        <button type="button" className="sheet-close" onClick={onClose}>
          Close <span aria-hidden="true">✕</span>
        </button>
      </div>
      <div className="sheet-body">{children}</div>
    </div>
  );
}
