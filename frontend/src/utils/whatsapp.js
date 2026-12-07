import { formatCurrency, formatDate } from './calculations.js';

/**
 * Normalize an Indian mobile number to international format without '+' (91XXXXXXXXXX).
 */
export const normalizeWhatsAppPhone = (raw = '') => {
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^0[6-9]/.test(digits)) {
    return `91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^91[6-9]/.test(digits)) {
    return digits;
  }
  return null;
};

/**
 * Format a sale invoice into a clean, readable WhatsApp bill summary.
 */
export const buildWhatsAppBillText = (sale, settings = {}) => {
  const storeName = settings.businessName || 'VyaparDesk Store';
  const invoiceNo = sale.invoiceNumber || sale.invoiceNo || '';
  const customerName = sale.customer?.name || sale.party || 'Valued Customer';
  const dateLabel = sale.date ? formatDate(sale.date) : formatDate(new Date());
  const upiId = String(settings.upiId || '').trim();
  const remaining = Number(sale.remainingAmount) || 0;

  const lines = [
    `*${storeName}*`,
    `--------------------------------`,
    `*Invoice:* #${invoiceNo}`,
    `*Date:* ${dateLabel}`,
    `*Customer:* ${customerName}`,
    `--------------------------------`,
    `*Items:*`,
    ...(sale.items || []).map((item, idx) => {
      const name = item.product?.productName || item.productName || 'Item';
      const qty = item.quantity || 1;
      const lineTotal = formatCurrency(Math.round(item.lineTotal || item.total || 0));
      return `${idx + 1}. ${name} x ${qty} = ${lineTotal}`;
    }),
    `--------------------------------`,
    `Subtotal: ${formatCurrency(Math.round(sale.subtotal || 0))}`,
    Number(sale.discount) > 0
      ? `Discount: -${formatCurrency(Math.round(sale.discount))}`
      : null,
    `*Total Bill:* ${formatCurrency(Math.round(sale.total || 0))}`,
    `Paid: ${formatCurrency(Math.round(sale.paidAmount ?? sale.total ?? 0))} (${
      sale.paymentMethod || 'Cash'
    })`,
    remaining > 0
      ? `*Balance Due:* ${formatCurrency(Math.round(remaining))}`
      : `Status: ${sale.status || 'Paid'}`,
    upiId && (remaining > 0 || sale.paymentMethod === 'UPI')
      ? `*Pay via UPI:* ${upiId}`
      : null,
    `--------------------------------`,
    settings.invoiceFooter || 'Thank you for shopping with us!',
  ].filter(Boolean);

  return lines.join('\n');
};

/**
 * Build a WhatsApp Click-to-Chat URL for a sale invoice.
 */
export const buildWhatsAppBillUrl = ({ phone, sale, settings = {} }) => {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) return null;
  const text = buildWhatsAppBillText(sale, settings);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
};

/**
 * Pre-open a blank browser tab synchronously inside a click handler so async checkout
 * can redirect it to wa.me without being blocked by the browser's popup blocker.
 */
export const preopenWhatsAppTab = () => {
  try {
    const win = window.open('', '_blank');
    if (!win) return null;
    win.opener = null;
    try {
      win.document.title = 'Opening WhatsApp Bill...';
      win.document.body.innerHTML =
        '<div style="font-family:system-ui,sans-serif;padding:32px;text-align:center;color:#102447;">' +
        '<h3 style="margin:0 0 8px;">Preparing your WhatsApp bill...</h3>' +
        '<p style="margin:0;color:#64748b;font-size:14px;">Redirecting to WhatsApp automatically.</p>' +
        '</div>';
    } catch {
      // Ignore cross-context DOM write restrictions
    }
    return win;
  } catch {
    return null;
  }
};

/**
 * Build a due-payment reminder message for a customer.
 */
export const buildWhatsAppReminderText = ({ customerName, dueAmount, invoiceNumber, settings = {} }) => {
  const storeName = settings.businessName || 'VyaparDesk Store';
  const lines = [
    `*${storeName}*`,
    ``,
    `Namaste *${customerName}* ji! 🙏`,
    ``,
    `Aapka ${invoiceNumber ? `Invoice #${invoiceNumber} ka ` : ''}*₹${Number(dueAmount).toLocaleString('en-IN')}* ka payment abhi bhi pending hai.`,
    ``,
    `Kripya jald se jald payment kar dein. Dhanyavaad! 😊`,
    ``,
    `– ${storeName}`,
  ];
  return lines.join('\n');
};

/**
 * Open WhatsApp for a single due-payment reminder.
 * Returns { ok, reason }
 */
export const openWhatsAppReminder = ({ phone, customerName, dueAmount, invoiceNumber, settings = {} }) => {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) {
    return {
      ok: false,
      reason: `${customerName || 'Customer'} ka valid mobile number nahi hai.`,
    };
  }
  const text = buildWhatsAppReminderText({ customerName, dueAmount, invoiceNumber, settings });
  const url = `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (!win) {
    return { ok: false, reason: 'Popup blocked. Browser mein popup allow karo.' };
  }
  return { ok: true, url };
};

/**
 * Open WhatsApp Click-to-Chat (wa.me) with the pre-filled invoice message.
 * Reuses a pre-opened window if supplied so async checkouts bypass popup blockers.
 */
export const openWhatsAppBill = ({ phone, sale, settings = {}, targetWindow = null }) => {
  const url = buildWhatsAppBillUrl({ phone, sale, settings });
  if (!url) {
    if (targetWindow && !targetWindow.closed) {
      targetWindow.close();
    }
    return {
      ok: false,
      reason: 'Enter a valid 10-digit Indian mobile number to send on WhatsApp.',
    };
  }

  if (targetWindow && !targetWindow.closed) {
    try {
      targetWindow.opener = null;
      targetWindow.location.replace(url);
      targetWindow.focus?.();
      return { ok: true, url };
    } catch {
      // Fall back to fresh window.open below
    }
  }

  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (!win) {
    return {
      ok: false,
      blocked: true,
      url,
      reason: 'Popup blocked by browser. Click "Send on WhatsApp" in the bill modal.',
    };
  }

  return { ok: true, url };
};
