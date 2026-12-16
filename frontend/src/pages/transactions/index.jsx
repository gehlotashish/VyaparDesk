import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  Clock,
  Download,
  Eye,
  MessageCircle,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import PrintableInvoice from '../../components/common/PrintableInvoice';
import SortableHeader from '../../components/common/SortableHeader';
import StatCard from '../../components/common/StatCard';
import TablePagination from '../../components/common/TablePagination';
import { sortRows, toggleSortConfig } from '../../utils/tableSort';
import { getPurchases, getSales } from '../../utils/storage';
import { filterByDateRange, formatCurrency, formatDate } from '../../utils/calculations';
import { getAppSettings } from '../../data/demoData';
import { openWhatsAppBill } from '../../utils/whatsapp';
import { useUpiQrDataUrl } from '../../utils/upiQr';
import { downloadCsv } from '../../utils/csvExport';
import { useToast } from '../../context/ToastContext';

const Transactions = () => {
  const { error } = useToast();
  const [sales, setSalesState] = useState([]);
  const [purchases, setPurchasesState] = useState([]);
  const [activeTab, setActiveTab] = useState('all'); // all, sales, purchases
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateRange, setDateRange] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortConfig, setSortConfig] = useState(null);
  const [selectedTx, setSelectedTx] = useState(null);
  const [printFormat, setPrintFormat] = useState('a4');
  const [waPhone, setWaPhone] = useState('');

  const appSettings = getAppSettings();
  const printableSale =
    selectedTx?.type === 'Sale'
      ? {
          ...selectedTx,
          invoiceNumber: selectedTx.invoiceNo,
          customer: { name: selectedTx.party, phone: selectedTx.partyPhone },
        }
      : null;

  const { qrDataUrl, payableAmount } = useUpiQrDataUrl({
    sale: printableSale,
    settings: appSettings,
  });

  useEffect(() => {
    const load = () => {
      setSalesState(getSales().filter(Boolean));
      setPurchasesState(getPurchases().filter(Boolean));
    };
    load();
    window.addEventListener('vyapardesk-data-updated', load);
    return () => window.removeEventListener('vyapardesk-data-updated', load);
  }, []);

  const allTransactions = useMemo(() => {
    const rangedSales = filterByDateRange(sales, dateRange);
    const rangedPurchases = filterByDateRange(purchases, dateRange);

    const saleRows = rangedSales.map((s, idx) => ({
      id: `sale-${s.invoiceNumber || idx}`,
      type: 'Sale',
      invoiceNo: s.invoiceNumber || `INV-${idx + 1}`,
      date: s.date,
      party: s.customer?.name || 'Walk-in Customer',
      partyPhone: s.customer?.phone || s.customerPhone || '',
      paymentMethod: s.paymentMethod || 'Cash',
      subtotal: Number(s.subtotal) || 0,
      discount: Number(s.discount) || 0,
      tax: Number(s.tax) || 0,
      total: Number(s.total) || 0,
      paidAmount: Number(s.paidAmount ?? s.total) || 0,
      remainingAmount: Number(s.remainingAmount) || 0,
      status: s.status === 'Completed' ? 'Paid' : s.status || 'Paid',
      items: s.items || [],
    }));

    const purchaseRows = rangedPurchases.map((p, idx) => ({
      id: `pur-${p.purchaseNumber || idx}`,
      type: 'Purchase',
      invoiceNo: p.purchaseNumber || `PUR-${idx + 1}`,
      date: p.date,
      party: p.supplierName || 'Supplier',
      paymentMethod: 'Supplier Bill',
      subtotal: Number(p.subtotal) || 0,
      discount: Number(p.discount) || 0,
      tax: Number(p.tax) || 0,
      total: Number(p.total) || 0,
      paidAmount: Number(p.paidAmount) || 0,
      remainingAmount: Number(p.remainingAmount) || 0,
      status: p.status || 'Pending',
      items: p.items || [],
    }));

    return [...saleRows, ...purchaseRows].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  }, [sales, purchases, dateRange]);

  const summary = useMemo(() => {
    const salesTotal = allTransactions
      .filter((t) => t.type === 'Sale')
      .reduce((s, t) => s + t.total, 0);
    const purchaseTotal = allTransactions
      .filter((t) => t.type === 'Purchase')
      .reduce((s, t) => s + t.total, 0);
    const pendingTotal = allTransactions.reduce((s, t) => s + t.remainingAmount, 0);

    return {
      count: allTransactions.length,
      salesTotal,
      purchaseTotal,
      pendingTotal,
    };
  }, [allTransactions]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allTransactions.filter((t) => {
      const matchesTab =
        activeTab === 'all' ||
        (activeTab === 'sales' && t.type === 'Sale') ||
        (activeTab === 'purchases' && t.type === 'Purchase');
      const matchesStatus = statusFilter === 'All' || t.status === statusFilter;
      const matchesQ =
        !q ||
        t.invoiceNo.toLowerCase().includes(q) ||
        t.party.toLowerCase().includes(q) ||
        t.paymentMethod.toLowerCase().includes(q);
      return matchesTab && matchesStatus && matchesQ;
    });
    return sortRows(list, sortConfig, {
      date: (t) => new Date(t.date || 0).getTime(),
      invoiceNo: (t) => t.invoiceNo || '',
      party: (t) => t.party || '',
      total: (t) => Number(t.total) || 0,
      due: (t) => Number(t.remainingAmount) || 0,
    });
  }, [allTransactions, activeTab, statusFilter, searchQuery, sortConfig]);

  const statusBadgeClass = (status) => {
    if (status === 'Paid' || status === 'Done') return 'vd-badge-success';
    if (status === 'Partial') return 'vd-badge-warning';
    return 'vd-badge-danger';
  };

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Transactions Ledger</h1>
          <p>Unified log of all sales invoices, purchase bills, and payment statuses</p>
        </div>
        <div className="vd-page-actions">
          <button
            type="button"
            className="vd-btn vd-btn-outline"
            disabled={filtered.length === 0}
            onClick={() => {
              downloadCsv(
                `VyaparDesk-Transactions-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Date', 'Invoice/Bill No', 'Party', 'Type', 'Payment', 'Total', 'Paid', 'Due', 'Status'],
                filtered.map((t) => [
                  formatDate(t.date),
                  t.invoiceNo,
                  t.party,
                  t.type,
                  t.paymentMethod,
                  Math.round(t.total || 0),
                  Math.round(t.paidAmount || 0),
                  Math.round(t.remainingAmount || 0),
                  t.status,
                ])
              );
            }}
          >
            <Download size={15} /> Export CSV
          </button>
          <Link to="/purchases" className="vd-btn vd-btn-outline">
            <Truck size={15} /> New Purchase
          </Link>
          <Link to="/sales" className="vd-btn vd-btn-primary">
            <Plus size={15} /> New Sale (POS)
          </Link>
        </div>
      </div>

      <div className="vd-stats-grid">
        <StatCard icon={ArrowLeftRight} label="Total Transactions" value={summary.count} tone="navy" />
        <StatCard
          icon={ShoppingCart}
          label="Sales Volume"
          value={formatCurrency(summary.salesTotal)}
          tone="green"
        />
        <StatCard
          icon={Truck}
          label="Purchase Spend"
          value={formatCurrency(summary.purchaseTotal)}
          tone="blue"
        />
        <StatCard
          icon={Clock}
          label="Pending Balance"
          value={formatCurrency(summary.pendingTotal)}
          tone="orange"
        />
      </div>

      <div className="vd-surface-card">
        <div className="vd-toolbar">
          <div className="vd-tabs">
            <button
              type="button"
              className={`vd-tab ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              All ({allTransactions.length})
            </button>
            <button
              type="button"
              className={`vd-tab ${activeTab === 'sales' ? 'active-orange' : ''}`}
              onClick={() => setActiveTab('sales')}
            >
              Sales ({allTransactions.filter((t) => t.type === 'Sale').length})
            </button>
            <button
              type="button"
              className={`vd-tab ${activeTab === 'purchases' ? 'active' : ''}`}
              onClick={() => setActiveTab('purchases')}
            >
              Purchases ({allTransactions.filter((t) => t.type === 'Purchase').length})
            </button>
          </div>

          <div className="vd-toolbar-left" style={{ justifyContent: 'flex-end' }}>
            <div className="vd-search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search invoice no. or party..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="vd-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Pending">Pending</option>
            </select>

            <select
              className="vd-select"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
            >
              <option value="all">All Time</option>
              <option value="week">Last 7 Days</option>
              <option value="month">Last 30 Days</option>
              <option value="quarter">Last 90 Days</option>
              <option value="year">Last 1 Year</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="vd-empty">
            <div className="vd-empty-icon">
              <Receipt size={22} />
            </div>
            <h3>No transactions match your filters</h3>
            <p>Try switching tabs or resetting the date and status filters.</p>
          </div>
        ) : (
          <>
          <div className="vd-table-wrap">
            <table className="vd-table">
              <thead>
                <tr>
                  <th>
                    <SortableHeader
                      label="Date"
                      sortKey="date"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                    />
                  </th>
                  <th>
                    <SortableHeader
                      label="Invoice / Bill No."
                      sortKey="invoiceNo"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                    />
                  </th>
                  <th>
                    <SortableHeader
                      label="Party Name"
                      sortKey="party"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                    />
                  </th>
                  <th>Type</th>
                  <th>Payment</th>
                  <th className="num">
                    <SortableHeader
                      label="Amount"
                      sortKey="total"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                      align="right"
                    />
                  </th>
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
                  <th className="actions-col">Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered
                  .slice(
                    (Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize))) - 1) *
                      pageSize,
                    Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize))) * pageSize
                  )
                  .map((tx) => (
                  <tr key={tx.id}>
                    <td>{formatDate(tx.date)}</td>
                    <td className="vd-cell-title">#{tx.invoiceNo}</td>
                    <td>{tx.party}</td>
                    <td>
                      <span
                        className={`vd-badge ${
                          tx.type === 'Sale' ? 'vd-badge-info' : 'vd-badge-orange'
                        }`}
                      >
                        {tx.type}
                      </span>
                    </td>
                    <td>{tx.paymentMethod}</td>
                    <td className="num">
                      <strong>{formatCurrency(tx.total)}</strong>
                    </td>
                    <td className="num">{formatCurrency(tx.remainingAmount)}</td>
                    <td>
                      <span className={`vd-badge ${statusBadgeClass(tx.status)}`}>
                        {tx.status}
                      </span>
                    </td>
                    <td className="actions-col">
                      <button
                        type="button"
                        className="vd-icon-btn"
                        onClick={() => {
                          setSelectedTx(tx);
                          setWaPhone(tx.partyPhone || '');
                        }}
                        aria-label={`View ${tx.invoiceNo}`}
                      >
                        <Eye size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={filtered.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
          </>
        )}
      </div>

      {/* Invoice / Bill Detail Modal */}
      <Modal
        open={Boolean(selectedTx)}
        onClose={() => setSelectedTx(null)}
        title={`${selectedTx?.type || ''} Details — #${selectedTx?.invoiceNo || ''}`}
        size="lg"
        footer={
          <>
            {selectedTx?.type === 'Sale' && (
              <>
                <select
                  className="vd-select"
                  style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
                  value={printFormat}
                  onChange={(e) => setPrintFormat(e.target.value)}
                  aria-label="Print layout format"
                >
                  <option value="a4">A4 Invoice</option>
                  <option value="thermal">80mm Thermal</option>
                </select>
                <button
                  type="button"
                  className="vd-btn vd-btn-outline"
                  onClick={() => window.print()}
                >
                  <Printer size={15} /> Print Bill
                </button>
              </>
            )}
            <button
              type="button"
              className="vd-btn vd-btn-primary"
              onClick={() => setSelectedTx(null)}
            >
              Close
            </button>
          </>
        }
      >
        {selectedTx && (
          <>
            <div className="vd-grid-2">
              <div className="vd-switch-row">
                <div className="vd-switch-copy">
                  <strong>{selectedTx.party}</strong>
                  <span>
                    {formatDate(selectedTx.date)} • {selectedTx.paymentMethod}
                  </span>
                </div>
                <span className={`vd-badge ${statusBadgeClass(selectedTx.status)}`}>
                  {selectedTx.status}
                </span>
              </div>
              <div className="vd-switch-row">
                <div className="vd-switch-copy">
                  <strong>Paid: {formatCurrency(selectedTx.paidAmount)}</strong>
                  <span>Due: {formatCurrency(selectedTx.remainingAmount)}</span>
                </div>
                <strong style={{ color: '#102447', fontSize: 17 }}>
                  {formatCurrency(selectedTx.total)}
                </strong>
              </div>
            </div>

            <div className="vd-table-wrap">
              <table className="vd-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Qty</th>
                    <th className="num">Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedTx.items.map((item, idx) => (
                    <tr key={idx}>
                      <td>{item.product?.productName || item.productName || 'Item'}</td>
                      <td className="num">{item.quantity}</td>
                      <td className="num">
                        {formatCurrency(Math.round(item.lineTotal || item.total || 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedTx.type === 'Sale' && (
              <div
                style={{
                  border: '1px solid #bbf7d0',
                  background: '#f0fdf4',
                  borderRadius: 12,
                  padding: 12,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'flex-end',
                  gap: 10,
                }}
              >
                <div className="vd-field" style={{ flex: 1, minWidth: 190 }}>
                  <label htmlFor="tx-wa-phone" style={{ color: '#166534' }}>
                    Customer WhatsApp Number
                  </label>
                  <input
                    id="tx-wa-phone"
                    type="tel"
                    maxLength={10}
                    className="vd-input"
                    placeholder="Enter 10-digit mobile number"
                    value={waPhone}
                    onChange={(e) =>
                      setWaPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                  />
                </div>
                <button
                  type="button"
                  className="vd-btn"
                  style={{ backgroundColor: '#16a34a', color: '#ffffff', height: 38 }}
                  onClick={() => {
                    const res = openWhatsAppBill({
                      phone: waPhone,
                      sale: selectedTx,
                      settings: getAppSettings(),
                    });
                    if (!res.ok) {
                      error(res.reason);
                    }
                  }}
                >
                  <MessageCircle size={16} /> Send Bill on WhatsApp
                </button>
              </div>
            )}

            {selectedTx.type === 'Sale' && qrDataUrl && payableAmount > 0 && (
              <div className="vd-upi-qr-box">
                <img src={qrDataUrl} alt="Dynamic UPI QR Code" className="vd-upi-qr-img" />
                <div className="vd-upi-qr-info">
                  <strong>Scan &amp; Pay {formatCurrency(Math.round(payableAmount))}</strong>
                  <span>UPI ID: {appSettings.upiId}</span>
                  <span>Works with GPay, PhonePe, Paytm &amp; BHIM</span>
                </div>
              </div>
            )}
          </>
        )}
      </Modal>

      <PrintableInvoice
        sale={printableSale}
        settings={appSettings}
        format={printFormat}
        qrDataUrl={qrDataUrl}
      />
    </div>
  );
};

export default Transactions;
