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
 * Format a Udhaar payment-received confirmation message for WhatsApp.
 */
export const buildWhatsAppPaymentReceiptText = ({
  customerName,
  amountPaid,
  remainingAmount,
  invoiceNumber,
  settings = {},
}) => {
  const storeName = settings.businessName || 'VyaparDesk Store';
  const lines = [
    `*${storeName} — Payment Receipt*`,
    ``,
    `Namaste *${customerName || 'Customer'}* ji! 🙏`,
    ``,
    `Aapka *${formatCurrency(Math.round(amountPaid || 0))}* ka payment receive ho gaya hai${
      invoiceNumber ? ` (Invoice #${invoiceNumber})` : ''
    }.`,
    Number(remainingAmount) > 0
      ? `*Remaining Balance:* ${formatCurrency(Math.round(remainingAmount))}`
      : `*Status:* Full Payment Clear ✅`,
    ``,
    `Dhanyavaad! 😊`,
    `– ${storeName}`,
  ];
  return lines.join('\n');
};

/**
 * Open WhatsApp with a pre-filled payment-received receipt.
 */
export const openWhatsAppPaymentReceipt = ({
  phone,
  customerName,
  amountPaid,
  remainingAmount,
  invoiceNumber,
  settings = {},
}) => {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) {
    return {
      ok: false,
      reason: `${customerName || 'Customer'} ka valid 10-digit mobile number nahi hai.`,
    };
  }

  const text = buildWhatsAppPaymentReceiptText({
    customerName,
    amountPaid,
    remainingAmount,
    invoiceNumber,
    settings,
  });
  const url = `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (!win) {
    return { ok: false, reason: 'Popup blocked. Browser mein popup allow karo.' };
  }
  return { ok: true, url };
};

/**
 * Open WhatsApp Click-to-Chat (wa.me) with the pre-filled invoice message.
 * Returns { ok, reason } so UI can surface clear feedback if phone is invalid or popup blocked.
 */
export const openWhatsAppBill = ({ phone, sale, settings = {} }) => {
  const url = buildWhatsAppBillUrl({ phone, sale, settings });
  if (!url) {
    return {
      ok: false,
      reason: 'Enter a valid 10-digit Indian mobile number to send on WhatsApp.',
    };
  }

  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (!win) {
    return {
      ok: false,
      blocked: true,
      url,
      reason: 'Popup blocked by browser. Click "Send on WhatsApp" button to open chat.',
    };
  }

  return { ok: true, url };
};
