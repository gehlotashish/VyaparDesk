import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import './Toast.css';

const TOAST_ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const Toast = ({ message, type = 'info', onClose, duration = 4000 }) => {
  const [exiting, setExiting] = useState(false);
  const isExitingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const triggerDismiss = useCallback(() => {
    if (isExitingRef.current) return;
    isExitingRef.current = true;
    setExiting(true);
    closeTimerRef.current = window.setTimeout(() => {
      onCloseRef.current?.();
    }, 180);
  }, []);

  useEffect(() => {
    const autoTimer = window.setTimeout(() => {
      triggerDismiss();
    }, duration);

    return () => window.clearTimeout(autoTimer);
  }, [duration, triggerDismiss]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const Icon = TOAST_ICONS[type] || Info;

  return (
    <div
      className={`toast toast-${type} ${exiting ? 'is-exiting' : ''}`}
      role="alert"
      aria-live="polite"
    >
      <span className="toast-icon" aria-hidden="true">
        <Icon size={16} strokeWidth={2.3} />
      </span>
      <span className="toast-message">{message}</span>
      <button
        type="button"
        className="toast-close"
        onClick={triggerDismiss}
        aria-label="Dismiss"
      >
        <X size={15} />
      </button>
      <span
        className="toast-progress"
        style={{ animationDuration: `${duration}ms` }}
        aria-hidden="true"
      />
    </div>
  );
};

export default Toast;
