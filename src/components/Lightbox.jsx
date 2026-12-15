import { useEffect, useState } from 'react';

// Any case-study image opens full-screen; a tap anywhere or Esc closes it,
// back to the same scroll position in the case study underneath.
export default function Lightbox({ src, onClose }) {
  const [shown, setShown] = useState(src);
  useEffect(() => {
    if (src) setShown(src);
  }, [src]);

  useEffect(() => {
    if (!src) return undefined;
    const onKey = e => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  return (
    <div
      className={`lightbox${src ? ' is-open' : ''}`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Enlarged image"
      aria-hidden={!src}
    >
      {shown && <img src={shown} alt="" />}
    </div>
  );
}
