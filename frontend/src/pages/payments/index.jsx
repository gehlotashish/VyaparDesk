import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  DollarSign,
  MessageCircle,
  Send,
  Wallet,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import SortableHeader from '../../components/common/SortableHeader';
import StatCard from '../../components/common/StatCard';
import TablePagination from '../../components/common/TablePagination';
import { sortRows, toggleSortConfig } from '../../utils/tableSort';
import { useToast } from '../../context/ToastContext';
import { getPurchases, getSales, getSettings } from '../../utils/storage';
import { formatCurrency, formatDate } from '../../utils/calculations';
import { extractApiError } from '../../services/api';
import { purchasesApi, salesApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';
import { normalizeWhatsAppPhone, openWhatsAppPaymentReceipt, openWhatsAppReminder } from '../../utils/whatsapp';

const Payments = () => {
  const { success, error, info } = useToast();
  const [sales, setSalesState] = useState([]);
  const [purchases, setPurchasesState] = useState([]);
  const [activeTab, setActiveTab] = useState('receivables');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortConfig, setSortConfig] = useState(null);
  const [settings, setSettings] = useState({});

  const [paymentModal, setPaymentModal] = useState(null); // { kind: 'sale'|'purchase', record }
  const [amountInput, setAmountInput] = useState('');
  const [sendingBulk, setSendingBulk] = useState(false);
  const [receiptInfo, setReceiptInfo] = useState(null);
  const [receiptPhone, setReceiptPhone] = useState('');

  useEffect(() => {
    const load = () => {
      setSalesState(getSales().filter(Boolean));
      setPurchasesState(getPurchases().filter(Boolean));
      setSettings(getSettings() || {});
    };
    load();
    window.addEventListener('vyapardesk-data-updated', load);
    return () => window.removeEventListener('vyapardesk-data-updated', load);
  }, []);

  const receivables = useMemo(() => {
    const list = sales.filter(
      (s) =>
        (Number(s.remainingAmount) || 0) > 0 &&
        (statusFilter === 'all' || s.status?.toLowerCase() === statusFilter)
    );
    return sortRows(list, sortConfig, {
      invoice: (s) => s.invoiceNumber || '',
      party: (s) => s.customer?.name || '',
      date: (s) => new Date(s.date || 0).getTime(),
      total: (s) => Number(s.total) || 0,
      due: (s) => Number(s.remainingAmount) || 0,
    });
  }, [sales, statusFilter, sortConfig]);

  const payables = useMemo(() => {
    const list = purchases.filter(
      (p) =>
        (Number(p.remainingAmount) || 0) > 0 &&
        (statusFilter === 'all' || p.status?.toLowerCase() === statusFilter)
    );
    return sortRows(list, sortConfig, {
      invoice: (p) => p.purchaseNumber || '',
      party: (p) => p.supplierName || '',
      date: (p) => new Date(p.date || 0).getTime(),
      total: (p) => Number(p.total) || 0,
      due: (p) => Number(p.remainingAmount) || 0,
    });
  }, [purchases, statusFilter, sortConfig]);

  const stats = useMemo(() => {
    const totalRec = sales.reduce((s, x) => s + (Number(x.remainingAmount) || 0), 0);
    const totalPay = purchases.reduce((s, x) => s + (Number(x.remainingAmount) || 0), 0);
    const recCount = sales.filter((s) => (Number(s.remainingAmount) || 0) > 0).length;
    const payCount = purchases.filter((p) => (Number(p.remainingAmount) || 0) > 0).length;
    return {
      totalRec,
      totalPay,
      net: totalRec - totalPay,
      openAccounts: recCount + payCount,
    };
  }, [sales, purchases]);

  const handleConfirmPayment = async (e) => {
    e.preventDefault();
    if (!paymentModal) return;
    const amt = Number(amountInput);
    if (Number.isNaN(amt) || amt <= 0) {
      error('Enter a valid amount');
      return;
    }

    try {
      if (paymentModal.kind === 'sale') {
        const updatedSale = await salesApi.recordPayment(paymentModal.record.id, amt);
        await syncWorkspaceFromBackend();
        success('Payment recorded successfully');
        const phone =
          paymentModal.record.customer?.phone ||
          paymentModal.record.customer?.mobile ||
          '';
        setReceiptPhone(phone);
        setReceiptInfo({
          customerName: paymentModal.record.customer?.name || 'Customer',
          amountPaid: amt,
          remainingAmount:
            updatedSale?.remainingAmount ??
            Math.max(0, (Number(paymentModal.record.remainingAmount) || 0) - amt),
          invoiceNumber: paymentModal.record.invoiceNumber,
        });
      } else {
        await purchasesApi.recordPayment(paymentModal.record.id, amt);
        await syncWorkspaceFromBackend();
        success('Payment recorded successfully');
      }
      setPaymentModal(null);
      setAmountInput('');
    } catch (err) {
      error(extractApiError(err, 'Failed to record payment'));
    }
  };

  // --- WhatsApp Reminder Handlers ---

  /** Send reminder to a single customer */
  const handleSingleReminder = (sale) => {
    const phone = sale.customer?.mobile || sale.customer?.phone || '';
    const result = openWhatsAppReminder({
      phone,
      customerName: sale.customer?.name || 'Customer',
      dueAmount: sale.remainingAmount,
      invoiceNumber: sale.invoiceNumber,
      settings,
    });
    if (!result.ok) {
      error(result.reason);
    }
  };

  /** Send bulk reminders to all due customers — opens one tab per customer with a 1.2s delay */
  const handleBulkReminders = async () => {
    const withPhone = receivables.filter((s) =>
      normalizeWhatsAppPhone(s.customer?.mobile || s.customer?.phone || '')
    );
    const withoutPhone = receivables.filter(
      (s) => !normalizeWhatsAppPhone(s.customer?.mobile || s.customer?.phone || '')
    );

    if (receivables.length === 0) {
      info('Koi pending payment nahi hai!');
      return;
    }
    if (withPhone.length === 0) {
      error('Kisi bhi customer ka valid mobile number save nahi hai.');
      return;
    }

    setSendingBulk(true);
    let sent = 0;
    for (const sale of withPhone) {
      const phone = sale.customer?.mobile || sale.customer?.phone || '';
      const result = openWhatsAppReminder({
        phone,
        customerName: sale.customer?.name || 'Customer',
        dueAmount: sale.remainingAmount,
        invoiceNumber: sale.invoiceNumber,
        settings,
      });
      if (result.ok) sent++;
      // Small delay so browser doesn't block multiple tabs
      await new Promise((r) => setTimeout(r, 1200));
    }
    setSendingBulk(false);

    if (withoutPhone.length > 0) {
      success(
        `${sent} customer ko reminder bheja. ${withoutPhone.length} customer ka number nahi tha (skip kiya).`
      );
    } else {
      success(`Sabko reminder bhej diya! (${sent} customers)`);
    }
  };

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Udhaar &amp; Payments</h1>
          <p>Track pending customer receivables and supplier payables in one place</p>
        </div>
        <div className="vd-page-actions" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="vd-btn vd-btn-sm"
            disabled={sendingBulk || receivables.length === 0}
            onClick={handleBulkReminders}
            style={{
              background: '#25D366',
              color: '#fff',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              opacity: sendingBulk || receivables.length === 0 ? 0.6 : 1,
            }}
            title="Sabhi due customers ko WhatsApp reminder bhejo"
          >
            <Send size={15} />
            {sendingBulk ? 'Sending...' : `Send All Reminders (${receivables.length})`}
          </button>
          <Link to="/transactions" className="vd-btn vd-btn-outline vd-btn-sm">
            All Transactions
          </Link>
        </div>
      </div>

      <div className="vd-stats-grid">
        <StatCard
          icon={ArrowDownLeft}
          label="To Collect (Receivables)"
          value={formatCurrency(stats.totalRec)}
          tone="green"
        />
        <StatCard
          icon={ArrowUpRight}
          label="To Pay (Payables)"
          value={formatCurrency(stats.totalPay)}
          tone="orange"
        />
        <StatCard
          icon={DollarSign}
          label="Net Udhaar Position"
          value={formatCurrency(stats.net)}
          tone="navy"
        />
        <StatCard
          icon={Wallet}
          label="Open Credit Bills"
          value={stats.openAccounts}
          tone="blue"
        />
      </div>

      <div className="vd-surface-card">
        <div className="vd-toolbar">
          <div className="vd-tabs">
            <button
              type="button"
              className={`vd-tab ${activeTab === 'receivables' ? 'active-orange' : ''}`}
              onClick={() => setActiveTab('receivables')}
            >
              Customer Receivables ({receivables.length})
            </button>
            <button
              type="button"
              className={`vd-tab ${activeTab === 'payables' ? 'active' : ''}`}
              onClick={() => setActiveTab('payables')}
            >
              Supplier Payables ({payables.length})
            </button>
          </div>

          <select
            className="vd-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Pending</option>
            <option value="pending">Unpaid Only</option>
            <option value="partial">Partial Only</option>
          </select>
        </div>

        {activeTab === 'receivables' ? (
          receivables.length === 0 ? (
            <div className="vd-empty">
              <div className="vd-empty-icon">
                <CheckCircle2 size={22} />
              </div>
              <h3>All customer payments collected!</h3>
              <p>There are no pending Udhaar receivables matching your filter.</p>
            </div>
          ) : (
            <>
            <div className="vd-table-wrap">
              <table className="vd-table">
                <thead>
                  <tr>
                    <th>
                      <SortableHeader
                        label="Invoice"
                        sortKey="invoice"
                        sortConfig={sortConfig}
                        onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                      />
                    </th>
                    <th>
                      <SortableHeader
                        label="Customer"
                        sortKey="party"
                        sortConfig={sortConfig}
                        onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                      />
                    </th>
                    <th>
                      <SortableHeader
                        label="Date"
                        sortKey="date"
                        sortConfig={sortConfig}
                        onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                      />
                    </th>
                    <th className="num">
                      <SortableHeader
                        label="Total"
                        sortKey="total"
                        sortConfig={sortConfig}
                        onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                        align="right"
                      />
                    </th>
                    <th className="num">Paid</th>
                    <th className="num">
                      <SortableHeader
                        label="Due"
                        sortKey="due"
                        sortConfig={sortConfig}
                        onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                        align="right"
                      />
                    </th>
                    <th>Status</th>
                    <th className="actions-col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {receivables
                    .slice(
                      (Math.min(page, Math.max(1, Math.ceil(receivables.length / pageSize))) - 1) *
                        pageSize,
                      Math.min(page, Math.max(1, Math.ceil(receivables.length / pageSize))) *
                        pageSize
                    )
                    .map((s) => (
                    <tr key={s.invoiceNumber}>
                      <td className="vd-cell-title">#{s.invoiceNumber}</td>
                      <td>
                        <div>{s.customer?.name || 'Customer'}</div>
                        {(s.customer?.phone || s.customer?.mobile) && (
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {s.customer?.phone || s.customer?.mobile}
                          </div>
                        )}
                      </td>
                      <td>{formatDate(s.date)}</td>
                      <td className="num">{formatCurrency(s.total)}</td>
                      <td className="num">{formatCurrency(s.paidAmount || 0)}</td>
                      <td className="num">
                        <strong style={{ color: '#dc2626' }}>
                          {formatCurrency(s.remainingAmount)}
                        </strong>
                      </td>
                      <td>
                        <span
                          className={`vd-badge ${
                            s.status === 'Partial' ? 'vd-badge-warning' : 'vd-badge-danger'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="actions-col" style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="vd-btn vd-btn-primary vd-btn-sm"
                          onClick={() => {
                            setPaymentModal({ kind: 'sale', record: s });
                            setAmountInput(String(s.remainingAmount));
                          }}
                        >
                          Receive Payment
                        </button>
                        <button
                          type="button"
                          className="vd-btn vd-btn-sm"
                          onClick={() => handleSingleReminder(s)}
                          title="WhatsApp reminder bhejo"
                          style={{
                            background: '#25D366',
                            color: '#fff',
                            border: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            padding: '0.35rem 0.6rem',
                          }}
                        >
                          <MessageCircle size={14} />
                          Remind
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={receivables.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
            </>
          )
        ) : payables.length === 0 ? (
          <div className="vd-empty">
            <div className="vd-empty-icon">
              <CheckCircle2 size={22} />
            </div>
            <h3>No supplier dues pending!</h3>
            <p>All supplier purchase bills are settled.</p>
          </div>
        ) : (
          <>
          <div className="vd-table-wrap">
            <table className="vd-table">
              <thead>
                <tr>
                  <th>
                    <SortableHeader
                      label="Bill No."
                      sortKey="invoice"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                    />
                  </th>
                  <th>
                    <SortableHeader
                      label="Supplier"
                      sortKey="party"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                    />
                  </th>
                  <th>
                    <SortableHeader
                      label="Date"
                      sortKey="date"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                    />
                  </th>
                  <th className="num">
                    <SortableHeader
                      label="Total"
                      sortKey="total"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                      align="right"
                    />
                  </th>
                  <th className="num">Paid</th>
                  <th className="num">
                    <SortableHeader
                      label="Payable"
                      sortKey="due"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                      align="right"
                    />
                  </th>
                  <th>Status</th>
                  <th className="actions-col">Action</th>
                </tr>
              </thead>
              <tbody>
                {payables
                  .slice(
                    (Math.min(page, Math.max(1, Math.ceil(payables.length / pageSize))) - 1) *
                      pageSize,
                    Math.min(page, Math.max(1, Math.ceil(payables.length / pageSize))) * pageSize
                  )
                  .map((p) => (
                  <tr key={p.purchaseNumber}>
                    <td className="vd-cell-title">#{p.purchaseNumber}</td>
                    <td>{p.supplierName}</td>
                    <td>{formatDate(p.date)}</td>
                    <td className="num">{formatCurrency(p.total)}</td>
                    <td className="num">{formatCurrency(p.paidAmount || 0)}</td>
                    <td className="num">
                      <strong style={{ color: '#ea580c' }}>
                        {formatCurrency(p.remainingAmount)}
                      </strong>
                    </td>
                    <td>
                      <span
                        className={`vd-badge ${
                          p.status === 'Partial' ? 'vd-badge-warning' : 'vd-badge-danger'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="actions-col">
                      <button
                        type="button"
                        className="vd-btn vd-btn-navy vd-btn-sm"
                        onClick={() => {
                          setPaymentModal({ kind: 'purchase', record: p });
                          setAmountInput(String(p.remainingAmount));
                        }}
                      >
                        Pay Supplier
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={payables.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
          </>
        )}
      </div>

      <Modal
        open={Boolean(paymentModal)}
        onClose={() => setPaymentModal(null)}
        title="Record Payment"
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setPaymentModal(null)}
            >
              Cancel
            </button>
            <button type="submit" form="udhaar-pay-form" className="vd-btn vd-btn-primary">
              Save Payment
            </button>
          </>
        }
      >
        <form id="udhaar-pay-form" className="vd-form-grid" onSubmit={handleConfirmPayment}>
          <div className="vd-field full">
            <label>
              Amount (Remaining:{' '}
              {formatCurrency(paymentModal?.record?.remainingAmount || 0)})
            </label>
            <input
              type="number"
              min="1"
              max={paymentModal?.record?.remainingAmount || 0}
              required
              className="vd-input"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
            />
          </div>
        </form>
      </Modal>

      {/* WhatsApp Payment Receipt Modal */}
      <Modal
        open={Boolean(receiptInfo)}
        onClose={() => setReceiptInfo(null)}
        title={`Payment Received — #${receiptInfo?.invoiceNumber || ''}`}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setReceiptInfo(null)}
            >
              Done
            </button>
            <button
              type="button"
              className="vd-btn"
              style={{ backgroundColor: '#16a34a', color: '#ffffff' }}
              onClick={() => {
                const res = openWhatsAppPaymentReceipt({
                  phone: receiptPhone,
                  customerName: receiptInfo.customerName,
                  amountPaid: receiptInfo.amountPaid,
                  remainingAmount: receiptInfo.remainingAmount,
                  invoiceNumber: receiptInfo.invoiceNumber,
                  settings,
                });
                if (!res.ok) error(res.reason);
              }}
            >
              <MessageCircle size={15} /> Send Receipt on WhatsApp
            </button>
          </>
        }
      >
        {receiptInfo && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="vd-switch-row">
              <div className="vd-switch-copy">
                <strong>{receiptInfo.customerName}</strong>
                <span>
                  Paid: {formatCurrency(receiptInfo.amountPaid)} • Remaining:{' '}
                  {formatCurrency(receiptInfo.remainingAmount)}
                </span>
              </div>
              <span
                className={`vd-badge ${
                  receiptInfo.remainingAmount > 0 ? 'vd-badge-warning' : 'vd-badge-success'
                }`}
              >
                {receiptInfo.remainingAmount > 0 ? 'Partial' : 'Cleared'}
              </span>
            </div>
            <div className="vd-field">
              <label htmlFor="udhaar-receipt-phone">Customer WhatsApp Number</label>
              <input
                id="udhaar-receipt-phone"
                type="tel"
                maxLength={10}
                className="vd-input"
                placeholder="10-digit mobile number"
                value={receiptPhone}
                onChange={(e) =>
                  setReceiptPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Payments;
