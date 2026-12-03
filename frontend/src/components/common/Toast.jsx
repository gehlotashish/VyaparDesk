import React from 'react';
import './Toast.css';

/**
 * Toast component for displaying notifications
 * @param {object} props - Toast properties
 * @param {string} props.message - Message to display
 * @param {'success' | 'error' | 'warning' | 'info'} props.type - Toast type
 * @param {function} props.onClose - Callback when toast is dismissed
 * @param {number} props.duration - Auto-dismiss duration in ms (default: 4000)
 */
const Toast = ({ message, type = 'info', onClose, duration = 4000 }) => {
  React.useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [onClose, duration]);

  const icons = {
    success: '✓',
    error: '✕',
    warning: '⚠',
    info: 'ℹ',
  };

  return (
    <div className={`toast toast-${type}`} role="alert" aria-live="polite">
      <span className="toast-icon" aria-hidden="true">{icons[type]}</span>
      <span className="toast-message">{message}</span>
      <button className="toast-close" onClick={onClose} aria-label="Dismiss">
        ×
      </button>
    </div>
  );
};

export default Toast;