import { useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  Edit3,
  Eye,
  IndianRupee,
  Plus,
  Search,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import SortableHeader from '../../components/common/SortableHeader';
import StatCard from '../../components/common/StatCard';
import TablePagination from '../../components/common/TablePagination';
import { sortRows, toggleSortConfig } from '../../utils/tableSort';
import { useToast } from '../../context/ToastContext';
import { getCustomers, getSales } from '../../utils/storage';
import { formatCurrency, formatDate } from '../../utils/calculations';
import { extractApiError } from '../../services/api';
import { customersApi, salesApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';

const EMPTY_CUSTOMER = {
  name: '',
  phone: '',
  email: '',
  gstin: '',
  address: '',
  state: 'Rajasthan',
};

const Customers = () => {
  const { success, error } = useToast();
  const [customers, setCustomersState] = useState([]);
  const [sales, setSalesState] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [balanceFilter, setBalanceFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortConfig, setSortConfig] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_CUSTOMER);
  const [viewCustomer, setViewCustomer] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const load = () => {
      setCustomersState(getCustomers().filter(Boolean));
      setSalesState(getSales().filter(Boolean));
    };
    load();
    window.addEventListener('vyapardesk-data-updated', load);
    return () => window.removeEventListener('vyapardesk-data-updated', load);
  }, []);

  const enrichedCustomers = useMemo(() => {
    return customers.map((customer) => {
      const custSales = sales.filter(
        (s) =>
          s.customer &&
          (String(s.customer.id) === String(customer.id) ||
            s.customer.name === customer.name)
      );
      const totalBilled = custSales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
      const outstanding = custSales.reduce(
        (sum, s) => sum + (Number(s.remainingAmount) || 0),
        0
      );
      return {
        ...customer,
        ordersCount: custSales.length,
        totalBilled,
        outstanding,
        history: custSales,
      };
    });
  }, [customers, sales]);

  const stats = useMemo(() => {
    const withDue = enrichedCustomers.filter((c) => c.outstanding > 0).length;
    const totalDue = enrichedCustomers.reduce((s, c) => s + c.outstanding, 0);
    const totalVolume = enrichedCustomers.reduce((s, c) => s + c.totalBilled, 0);
    return {
      total: enrichedCustomers.length,
      withDue,
      totalDue,
      totalVolume,
    };
  }, [enrichedCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedCustomers.filter((c) => {
      const matchesQ =
        !q ||
        c.name?.toLowerCase().includes(q) ||
        c.phone?.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q) ||
        c.gstin?.toLowerCase().includes(q);
      const matchesBal = balanceFilter === 'All' || c.outstanding > 0;
      return matchesQ && matchesBal;
    });
    return sortRows(list, sortConfig, {
      name: (c) => c.name || '',
      bills: (c) => Number(c.ordersCount) || 0,
      billed: (c) => Number(c.totalBilled) || 0,
      outstanding: (c) => Number(c.outstanding) || 0,
    });
  }, [enrichedCustomers, searchQuery, balanceFilter, sortConfig]);

  const openAdd = () => {
    setEditingId(null);
    setFormData(EMPTY_CUSTOMER);
    setFormOpen(true);
  };

  const openEdit = (c) => {
    setEditingId(c.id);
    setFormData({
      name: c.name || '',
      phone: c.phone || '',
      email: c.email || '',
      gstin: c.gstin || '',
      address: c.address || '',
      state: c.state || 'Rajasthan',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      error('Customer name is required');
      return;
    }

    try {
      if (editingId !== null) {
        await customersApi.update(editingId, formData);
        success(`${formData.name} updated`);
      } else {
        await customersApi.create(formData);
        success(`${formData.name} added`);
      }
      await syncWorkspaceFromBackend();
      setFormOpen(false);
    } catch (err) {
      error(extractApiError(err, 'Failed to save customer'));
    }
  };

  const handleSettleInvoice = async (sale) => {
    try {
      await salesApi.recordPayment(sale.id);
      const snap = await syncWorkspaceFromBackend();
      success(`Payment recorded for #${sale.invoiceNumber}`);
      if (viewCustomer) {
        const refreshed = (snap.sales || []).filter(
          (s) =>
            s.customer &&
            (String(s.customer.id) === String(viewCustomer.id) ||
              s.customer.name === viewCustomer.name)
        );
        setViewCustomer({
          ...viewCustomer,
          history: refreshed,
          outstanding: refreshed.reduce((sum, s) => sum + (Number(s.remainingAmount) || 0), 0),
        });
      }
    } catch (err) {
      error(extractApiError(err, 'Failed to record payment'));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await customersApi.remove(deleteTarget.id);
      await syncWorkspaceFromBackend();
      success(`${deleteTarget.name} removed`);
      setDeleteTarget(null);
    } catch (err) {
      error(extractApiError(err, 'Failed to delete customer'));
    }
  };

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Customers &amp; Receivables</h1>
          <p>Manage customer contacts, outstanding Udhaar, and billing history</p>
        </div>
        <div className="vd-page-actions">
          <button type="button" className="vd-btn vd-btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Customer
          </button>
        </div>
      </div>

      <div className="vd-stats-grid">
        <StatCard icon={Users} label="Total Customers" value={stats.total} tone="navy" />
        <StatCard
          icon={CreditCard}
          label="Credit Accounts"
          value={stats.withDue}
          subtext="With due balance"
          tone="orange"
        />
        <StatCard
          icon={Wallet}
          label="Outstanding Balance"
          value={formatCurrency(stats.totalDue)}
          tone="red"
        />
        <StatCard
          icon={IndianRupee}
          label="Total Billed Volume"
          value={formatCurrency(stats.totalVolume)}
          tone="green"
        />
      </div>

      <div className="vd-surface-card">
        <div className="vd-toolbar">
          <div className="vd-toolbar-left">
            <div className="vd-search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search customer by name, phone, email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="vd-select"
              value={balanceFilter}
              onChange={(e) => setBalanceFilter(e.target.value)}
            >
              <option value="All">All Customers</option>
              <option value="Due">With Outstanding Balance</option>
            </select>
          </div>
          <span className="vd-badge vd-badge-neutral">{filteredCustomers.length} customers</span>
        </div>

        <div className="vd-table-wrap">
          <table className="vd-table">
            <thead>
              <tr>
                <th>
                  <SortableHeader
                    label="Customer"
                    sortKey="name"
                    sortConfig={sortConfig}
                    onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                  />
                </th>
                <th>Contact</th>
                <th>State</th>
                <th className="num">
                  <SortableHeader
                    label="Bills"
                    sortKey="bills"
                    sortConfig={sortConfig}
                    onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                    align="right"
                  />
                </th>
                <th className="num">
                  <SortableHeader
                    label="Total Billed"
                    sortKey="billed"
                    sortConfig={sortConfig}
                    onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                    align="right"
                  />
                </th>
                <th className="num">
                  <SortableHeader
                    label="Outstanding"
                    sortKey="outstanding"
                    sortConfig={sortConfig}
                    onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                    align="right"
                  />
                </th>
                <th className="actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCustomers
                .slice(
                  (Math.min(page, Math.max(1, Math.ceil(filteredCustomers.length / pageSize))) - 1) *
                    pageSize,
                  Math.min(page, Math.max(1, Math.ceil(filteredCustomers.length / pageSize))) *
                    pageSize
                )
                .map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="vd-cell-title">{c.name}</span>
                    <span className="vd-cell-sub">{c.address || 'No address saved'}</span>
                  </td>
                  <td>
                    <span>{c.phone || '—'}</span>
                    {c.email && <span className="vd-cell-sub">{c.email}</span>}
                  </td>
                  <td>
                    <span>{c.state || '—'}</span>
                  </td>
                  <td className="num">{c.ordersCount}</td>
                  <td className="num">{formatCurrency(c.totalBilled)}</td>
                  <td className="num">
                    <span
                      className={`vd-badge ${
                        c.outstanding > 0 ? 'vd-badge-danger' : 'vd-badge-success'
                      }`}
                    >
                      {formatCurrency(c.outstanding)}
                    </span>
                  </td>
                  <td className="actions-col">
                    <div className="vd-row-actions">
                      <button
                        type="button"
                        className="vd-icon-btn"
                        onClick={() => setViewCustomer(c)}
                        aria-label={`View ${c.name} history`}
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        type="button"
                        className="vd-icon-btn"
                        onClick={() => openEdit(c)}
                        aria-label={`Edit ${c.name}`}
                      >
                        <Edit3 size={14} />
                      </button>
                      {!c.isDefaultWalkIn && (
                        <button
                          type="button"
                          className="vd-icon-btn danger"
                          onClick={() => setDeleteTarget(c)}
                          aria-label={`Delete ${c.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination
          totalItems={filteredCustomers.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId !== null ? 'Edit Customer' : 'Add New Customer'}
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" form="customer-form" className="vd-btn vd-btn-primary">
              {editingId !== null ? 'Save Customer' : 'Add Customer'}
            </button>
          </>
        }
      >
        <form id="customer-form" className="vd-form-grid" onSubmit={handleSave}>
          <div className="vd-field">
            <label htmlFor="c-name">Customer / Business Name *</label>
            <input
              id="c-name"
              className="vd-input"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="c-phone">Phone Number</label>
            <input
              id="c-phone"
              className="vd-input"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="c-email">Email</label>
            <input
              id="c-email"
              type="email"
              className="vd-input"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="c-state">State</label>
            <input
              id="c-state"
              className="vd-input"
              value={formData.state}
              onChange={(e) => setFormData({ ...formData, state: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="c-addr">Address</label>
            <input
              id="c-addr"
              className="vd-input"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Customer Purchase History Modal */}
      <Modal
        open={Boolean(viewCustomer)}
        onClose={() => setViewCustomer(null)}
        title={`${viewCustomer?.name || ''} — Purchase History`}
        size="lg"
        footer={
          <button
            type="button"
            className="vd-btn vd-btn-primary"
            onClick={() => setViewCustomer(null)}
          >
            Close
          </button>
        }
      >
        {viewCustomer && (
          <>
            <div className="vd-grid-2">
              <div className="vd-switch-row">
                <div className="vd-switch-copy">
                  <strong>Contact Details</strong>
                  <span>
                    {viewCustomer.phone || 'No phone'} • {viewCustomer.address || 'No address'}
                  </span>
                </div>
              </div>
              <div className="vd-switch-row">
                <div className="vd-switch-copy">
                  <strong>Outstanding Balance</strong>
                  <span>{viewCustomer.history.length} total invoice(s)</span>
                </div>
                <strong style={{ color: viewCustomer.outstanding > 0 ? '#dc2626' : '#16a34a' }}>
                  {formatCurrency(viewCustomer.outstanding)}
                </strong>
              </div>
            </div>

            {viewCustomer.history.length === 0 ? (
              <div className="vd-empty">
                <p>No sales invoices recorded for this customer yet.</p>
              </div>
            ) : (
              <div className="vd-table-wrap">
                <table className="vd-table">
                  <thead>
                    <tr>
                      <th>Invoice</th>
                      <th>Date</th>
                      <th className="num">Total</th>
                      <th className="num">Due</th>
                      <th>Status</th>
                      <th className="actions-col">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewCustomer.history.map((sale) => (
                      <tr key={sale.invoiceNumber}>
                        <td className="vd-cell-title">#{sale.invoiceNumber}</td>
                        <td>{formatDate(sale.date)}</td>
                        <td className="num">{formatCurrency(sale.total)}</td>
                        <td className="num">{formatCurrency(sale.remainingAmount || 0)}</td>
                        <td>
                          <span
                            className={`vd-badge ${
                              sale.status === 'Paid'
                                ? 'vd-badge-success'
                                : sale.status === 'Partial'
                                ? 'vd-badge-warning'
                                : 'vd-badge-danger'
                            }`}
                          >
                            {sale.status}
                          </span>
                        </td>
                        <td className="actions-col">
                          {(sale.remainingAmount || 0) > 0 && (
                            <button
                              type="button"
                              className="vd-btn vd-btn-primary vd-btn-sm"
                              onClick={() => handleSettleInvoice(sale)}
                            >
                              Mark Paid
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Modal>

      {/* Delete Confirmation */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Customer"
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </button>
            <button type="button" className="vd-btn vd-btn-danger" onClick={confirmDelete}>
              Delete
            </button>
          </>
        }
      >
        <p style={{ color: '#475569' }}>
          Delete customer <strong style={{ color: '#102447' }}>{deleteTarget?.name}</strong>?
        </p>
      </Modal>
    </div>
  );
};

export default Customers;
