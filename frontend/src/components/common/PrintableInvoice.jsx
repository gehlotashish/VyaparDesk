import { formatCurrency, formatDate } from '../../utils/calculations';
import './PrintableInvoice.css';

/**
 * Clean printable invoice (A4 or 80mm Thermal) rendered only during window.print().
 */
const PrintableInvoice = ({ sale, settings = {}, format = 'a4', qrDataUrl = '' }) => {
  if (!sale) return null;

  const payableAmount =
    (Number(sale.remainingAmount) || 0) > 0
      ? Number(sale.remainingAmount)
      : Number(sale.total) || 0;

  return (
    <div id="vd-print-invoice" className={`vd-print-only ${format === 'thermal' ? 'thermal' : ''}`}>
      <div className="vd-print-header">
        <h1>{settings.businessName || 'VyaparDesk Store'}</h1>
        {settings.address && <p>{settings.address}</p>}
        {settings.phone && <p>Ph: {settings.phone}</p>}
      </div>

      <div className="vd-print-meta">
        <div>
          <div>
            <strong>Bill To:</strong> {sale.customer?.name || 'Walk-in Customer'}
          </div>
          {sale.customer?.phone && <div>Ph: {sale.customer.phone}</div>}
        </div>
        <div style={{ textAlign: 'right' }}>
          <div>
            <strong>Invoice:</strong> #{sale.invoiceNumber}
          </div>
          <div>
            <strong>Date:</strong> {formatDate(sale.date)}
          </div>
          <div>
            <strong>Pay:</strong> {sale.paymentMethod} ({sale.status})
          </div>
        </div>
      </div>

      <table className="vd-print-table">
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">Qty</th>
            <th className="num">Rate</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {(sale.items || []).map((item, idx) => (
            <tr key={idx}>
              <td>{item.product?.productName || item.productName || 'Item'}</td>
              <td className="num">{item.quantity}</td>
              <td className="num">
                {formatCurrency(Math.round(item.product?.sellingPrice || item.sellingPrice || 0))}
              </td>
              <td className="num">{formatCurrency(Math.round(item.lineTotal || 0))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="vd-print-totals">
        <div className="vd-print-total-row">
          <span>Subtotal</span>
          <span>{formatCurrency(Math.round(sale.subtotal || 0))}</span>
        </div>
        {Number(sale.discount) > 0 && (
          <div className="vd-print-total-row">
            <span>Discount</span>
            <span>-{formatCurrency(Math.round(sale.discount))}</span>
          </div>
        )}
        <div className="vd-print-total-row grand">
          <span>Grand Total</span>
          <span>{formatCurrency(Math.round(sale.total || 0))}</span>
        </div>
        <div className="vd-print-total-row">
          <span>Paid</span>
          <span>{formatCurrency(Math.round(sale.paidAmount ?? sale.total ?? 0))}</span>
        </div>
        {Number(sale.remainingAmount) > 0 && (
          <div className="vd-print-total-row" style={{ fontWeight: 700 }}>
            <span>Balance Due</span>
            <span>{formatCurrency(Math.round(sale.remainingAmount))}</span>
          </div>
        )}
      </div>

      {qrDataUrl && payableAmount > 0 && (
        <div className="vd-print-qr">
          <img src={qrDataUrl} alt="UPI Payment QR" />
          <div style={{ fontWeight: 700, fontSize: 12 }}>
            Scan &amp; Pay {formatCurrency(Math.round(payableAmount))}
          </div>
          <div style={{ fontSize: 10.5, color: '#475569' }}>
            UPI ID: {settings.upiId} (GPay / PhonePe / Paytm)
          </div>
        </div>
      )}

      <div className="vd-print-footer">
        {settings.invoiceFooter || 'Thank you for your business!'}
      </div>
    </div>
  );
};

export default PrintableInvoice;
