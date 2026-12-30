import { useLayoutEffect, useRef } from 'react';
import { FiX } from 'react-icons/fi';

export default function JournalDialog({ title, onClose, children, wide = false, className = '' }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog ref={ref} className={`journal-dialog${wide ? ' journal-dialog-wide' : ''} ${className}`} aria-label={title} onCancel={event => {
      event.preventDefault();
      onClose();
    }}>
      <div className="journal-section-heading">
        <h2>{title}</h2>
        <button type="button" autoFocus className="journal-icon" onClick={onClose} aria-label="Close dialog"><FiX /></button>
      </div>
      {children}
    </dialog>
  );
}
