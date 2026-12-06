import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

const ModalPanel = ({ onClose, title, size = 'md', children, footer }) => {
  const [closing, setClosing] = useState(false);
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const timerRef = useRef(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const requestClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setClosing(true);
    timerRef.current = window.setTimeout(() => {
      onCloseRef.current?.();
    }, 160);
  }, []);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [requestClose]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const sizeClass = size === 'lg' ? 'modal-lg' : size === 'sm' ? 'modal-sm' : '';

  return (
    <div
      className={`vd-modal-backdrop ${closing ? 'is-closing' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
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
            onClick={requestClose}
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

const Modal = ({ open, ...props }) => {
  if (!open) return null;
  return <ModalPanel {...props} />;
};

export default Modal;
