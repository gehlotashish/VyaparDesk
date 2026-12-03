import { useEffect } from 'react';
import { X } from 'lucide-react';

const Modal = ({ open, onClose, title, size = 'md', children, footer }) => {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const sizeClass = size === 'lg' ? 'modal-lg' : size === 'sm' ? 'modal-sm' : '';

  return (
    <div
      className="vd-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className={`vd-modal ${sizeClass}`}>
        <div className="vd-modal-header">
          <h3>{title}</h3>
          <button
            type="button"
            className="vd-icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>
        <div className="vd-modal-body">{children}</div>
        {footer && <div className="vd-modal-footer">{footer}</div>}
      </div>
    </div>
  );
};

export default Modal;
