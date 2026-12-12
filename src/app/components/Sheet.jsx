import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

/** A bottom sheet. It is the only modal pattern in the app. */
export default function Sheet({ children, onClose, labelledBy, className = '', locked = false }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return createPortal(
    <div className={`sheet-layer${locked ? ' is-locked' : ''}`} role="presentation">
      <div className="sheet-backdrop" onClick={locked ? undefined : onClose} />
      <div className={`sheet ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <div className="sheet__grab" aria-hidden="true" />
        {children}
      </div>
    </div>,
    document.body
  );
}
