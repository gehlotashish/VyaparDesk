import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Build a standard NPCI UPI Deep-Link URI for dynamic QR payments.
 */
export const buildUpiUri = ({ upiId, businessName, amount, invoiceNumber }) => {
  const pa = String(upiId || '').trim();
  const numAmount = Number(amount) || 0;
  if (!pa || numAmount <= 0) return '';

  const params = new URLSearchParams({
    pa,
    pn: businessName || 'VyaparDesk Store',
    am: String(Math.round(numAmount)),
    cu: 'INR',
    tn: invoiceNumber ? `Bill #${invoiceNumber}` : 'Store Payment',
  });
  return `upi://pay?${params.toString()}`;
};

/**
 * Hook that generates a PNG data URL QR code for a sale's payable amount.
 */
export const useUpiQrDataUrl = ({ sale, settings }) => {
  const [qrState, setQrState] = useState({ uri: '', dataUrl: '' });

  const upiId = settings?.upiId || '';
  const payableAmount =
    (Number(sale?.remainingAmount) || 0) > 0
      ? Number(sale.remainingAmount)
      : Number(sale?.total) || 0;

  const uri = buildUpiUri({
    upiId,
    businessName: settings?.businessName,
    amount: payableAmount,
    invoiceNumber: sale?.invoiceNumber,
  });

  useEffect(() => {
    if (!uri) return undefined;
    let cancelled = false;

    QRCode.toDataURL(uri, { width: 180, margin: 1 })
      .then((dataUrl) => {
        if (!cancelled) setQrState({ uri, dataUrl });
      })
      .catch(() => {
        if (!cancelled) setQrState({ uri, dataUrl: '' });
      });

    return () => {
      cancelled = true;
    };
  }, [uri]);

  const qrDataUrl = uri && qrState.uri === uri ? qrState.dataUrl : '';
  return { qrDataUrl, payableAmount, hasUpiId: Boolean(upiId.trim()) };
};
