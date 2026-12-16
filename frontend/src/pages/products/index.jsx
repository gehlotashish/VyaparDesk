import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Edit3,
  IndianRupee,
  Layers,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import SortableHeader from '../../components/common/SortableHeader';
import StatCard from '../../components/common/StatCard';
import TablePagination from '../../components/common/TablePagination';
import { sortRows, toggleSortConfig } from '../../utils/tableSort';
import { useToast } from '../../context/ToastContext';
import { getProducts } from '../../utils/storage';
import { calculateInventoryValue, formatCurrency } from '../../utils/calculations';
import { extractApiError } from '../../services/api';
import { productsApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';

const EMPTY_PRODUCT = {
  productName: '',
  sku: '',
  barcode: '',
  category: 'Grocery',
  brand: '',
  unit: 'pcs',
  purchasePrice: '',
  sellingPrice: '',
  taxRate: '0',
  currentStock: '',
  minimumStock: '10',
  status: 'Active',
};

const Products = () => {
  const { success, error } = useToast();
  const [products, setProductsState] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stockFilter, setStockFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortConfig, setSortConfig] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_PRODUCT);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const load = () => {
      const list = getProducts();
      setProductsState(Array.isArray(list) ? list.filter(Boolean) : []);
    };
    load();
    window.addEventListener('vyapardesk-data-updated', load);
    return () => window.removeEventListener('vyapardesk-data-updated', load);
  }, []);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [products]);

  const stats = useMemo(() => {
    const lowOrOut = products.filter(
      (p) => (Number(p.currentStock) || 0) <= (Number(p.minimumStock) || 0)
    ).length;
    return {
      total: products.length,
      categoryCount: Math.max(0, categories.length - 1),
      lowOrOut,
      stockValue: calculateInventoryValue(products),
    };
  }, [products, categories]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesQ =
        !q ||
        p.productName?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.brand?.toLowerCase().includes(q) ||
        p.barcode?.toLowerCase().includes(q);
      const matchesCat = categoryFilter === 'All' || p.category === categoryFilter;
      const stock = Number(p.currentStock) || 0;
      const min = Number(p.minimumStock) || 0;
      const matchesStock =
        stockFilter === 'All' ||
        (stockFilter === 'Low' && stock > 0 && stock <= min) ||
        (stockFilter === 'Out' && stock <= 0) ||
        (stockFilter === 'Healthy' && stock > min);
      return matchesQ && matchesCat && matchesStock;
    });
    return sortRows(list, sortConfig, {
      name: (p) => p.productName || '',
      purchase: (p) => Number(p.purchasePrice) || 0,
      selling: (p) => Number(p.sellingPrice) || 0,
      stock: (p) => Number(p.currentStock) || 0,
    });
  }, [products, searchQuery, categoryFilter, stockFilter, sortConfig]);

  const openAddModal = () => {
    setEditingId(null);
    setFormData(EMPTY_PRODUCT);
    setFormOpen(true);
  };

  const openEditModal = (product) => {
    setEditingId(product.productId);
    setFormData({
      productName: product.productName || '',
      sku: product.sku || '',
      barcode: product.barcode || '',
      category: product.category || 'Grocery',
      brand: product.brand || '',
      unit: product.unit || 'pcs',
      purchasePrice: String(product.purchasePrice ?? ''),
      sellingPrice: String(product.sellingPrice ?? ''),
      taxRate: String(product.taxRate ?? 18),
      currentStock: String(product.currentStock ?? 0),
      minimumStock: String(product.minimumStock ?? 10),
      status: product.status || 'Active',
    });
    setFormOpen(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!formData.productName.trim() || !formData.sku.trim()) {
      error('Product name and SKU are required');
      return;
    }

    const sellingPrice = Number(formData.sellingPrice);
    const purchasePrice = Number(formData.purchasePrice) || 0;
    const currentStock = Math.max(0, Number(formData.currentStock) || 0);
    const minimumStock = Math.max(0, Number(formData.minimumStock) || 0);
    const taxRate = Math.max(0, Number(formData.taxRate) || 0);

    if (Number.isNaN(sellingPrice) || sellingPrice <= 0) {
      error('Enter a valid selling price');
      return;
    }

    const payload = {
      ...formData,
      purchasePrice,
      sellingPrice,
      taxRate,
      currentStock,
      minimumStock,
    };

    try {
      if (editingId !== null) {
        await productsApi.update(editingId, payload);
        success(`${formData.productName} updated`);
      } else {
        await productsApi.create(payload);
        success(`${formData.productName} added to catalog`);
      }
      await syncWorkspaceFromBackend();
      setFormOpen(false);
    } catch (err) {
      error(extractApiError(err, 'Failed to save product'));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await productsApi.remove(deleteTarget.productId);
      await syncWorkspaceFromBackend();
      success(`${deleteTarget.productName} removed`);
      setDeleteTarget(null);
    } catch (err) {
      error(extractApiError(err, 'Failed to delete product'));
    }
  };

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Products Catalog</h1>
          <p>Manage SKUs, pricing, categories, and stock thresholds</p>
        </div>
        <div className="vd-page-actions">
          <button type="button" className="vd-btn vd-btn-primary" onClick={openAddModal}>
            <Plus size={16} /> Add Product
          </button>
        </div>
      </div>

      <div className="vd-stats-grid">
        <StatCard icon={Box} label="Total Products" value={stats.total} tone="navy" />
        <StatCard icon={Layers} label="Categories" value={stats.categoryCount} tone="blue" />
        <StatCard
          icon={AlertTriangle}
          label="Low / Out of Stock"
          value={stats.lowOrOut}
          subtext="Requires restocking"
          tone="orange"
        />
        <StatCard
          icon={IndianRupee}
          label="Retail Stock Value"
          value={formatCurrency(stats.stockValue)}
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
                placeholder="Search by product name, SKU, brand, barcode..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="vd-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>

            <select
              className="vd-select"
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              aria-label="Filter by stock status"
            >
              <option value="All">All Stock Levels</option>
              <option value="Healthy">Healthy Stock</option>
              <option value="Low">Low Stock</option>
              <option value="Out">Out of Stock</option>
            </select>
          </div>
          <span className="vd-badge vd-badge-neutral">{filteredProducts.length} items</span>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="vd-empty">
            <div className="vd-empty-icon">
              <Box size={22} />
            </div>
            <h3>No products found</h3>
            <p>Adjust your search/filters or add a new product to your catalog.</p>
          </div>
        ) : (
          <>
          <div className="vd-table-wrap">
            <table className="vd-table">
              <thead>
                <tr>
                  <th>
                    <SortableHeader
                      label="Product"
                      sortKey="name"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                    />
                  </th>
                  <th>Category</th>
                  <th>SKU</th>
                  <th className="num">
                    <SortableHeader
                      label="Purchase"
                      sortKey="purchase"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                      align="right"
                    />
                  </th>
                  <th className="num">
                    <SortableHeader
                      label="Selling"
                      sortKey="selling"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                      align="right"
                    />
                  </th>
                  <th className="num">
                    <SortableHeader
                      label="Stock"
                      sortKey="stock"
                      sortConfig={sortConfig}
                      onSort={(k) => setSortConfig((prev) => toggleSortConfig(prev, k))}
                      align="right"
                    />
                  </th>
                  <th>Status</th>
                  <th className="actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts
                  .slice(
                    (Math.min(page, Math.max(1, Math.ceil(filteredProducts.length / pageSize))) - 1) *
                      pageSize,
                    Math.min(page, Math.max(1, Math.ceil(filteredProducts.length / pageSize))) *
                      pageSize
                  )
                  .map((product) => {
                  const stock = Number(product.currentStock) || 0;
                  const min = Number(product.minimumStock) || 0;
                  const stockBadge =
                    stock <= 0
                      ? { label: 'Out of Stock', cls: 'vd-badge-danger' }
                      : stock <= min
                      ? { label: 'Low Stock', cls: 'vd-badge-warning' }
                      : { label: 'In Stock', cls: 'vd-badge-success' };

                  return (
                    <tr key={product.productId}>
                      <td>
                        <span className="vd-cell-title">{product.productName}</span>
                        <span className="vd-cell-sub">
                          {product.brand || 'Generic'} • Unit: {product.unit || 'pcs'}
                        </span>
                      </td>
                      <td>
                        <span className="vd-badge vd-badge-info">{product.category}</span>
                      </td>
                      <td>{product.sku}</td>
                      <td className="num">{formatCurrency(product.purchasePrice || 0)}</td>
                      <td className="num">
                        <strong>{formatCurrency(product.sellingPrice || 0)}</strong>
                      </td>
                      <td className="num">
                        <strong>{stock}</strong>{' '}
                        <span style={{ color: '#64748b', fontSize: 11.5 }}>
                          (Min {min})
                        </span>
                      </td>
                      <td>
                        <span className={`vd-badge ${stockBadge.cls}`}>{stockBadge.label}</span>
                      </td>
                      <td className="actions-col">
                        <div className="vd-row-actions">
                          <button
                            type="button"
                            className="vd-icon-btn"
                            onClick={() => openEditModal(product)}
                            aria-label={`Edit ${product.productName}`}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="vd-icon-btn danger"
                            onClick={() => setDeleteTarget(product)}
                            aria-label={`Delete ${product.productName}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={filteredProducts.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
          </>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId !== null ? 'Edit Product' : 'Add New Product'}
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" form="product-form" className="vd-btn vd-btn-primary">
              {editingId !== null ? 'Save Changes' : 'Add Product'}
            </button>
          </>
        }
      >
        <form id="product-form" className="vd-form-grid" onSubmit={handleSaveProduct}>
          <div className="vd-field">
            <label htmlFor="p-name">Product Name *</label>
            <input
              id="p-name"
              className="vd-input"
              required
              value={formData.productName}
              onChange={(e) => setFormData({ ...formData, productName: e.target.value })}
              placeholder="e.g., Aashirvaad Atta 5kg"
            />
          </div>
          <div className="vd-field">
            <label htmlFor="p-sku">SKU Code *</label>
            <input
              id="p-sku"
              className="vd-input"
              required
              value={formData.sku}
              onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
              placeholder="e.g., GR-AT-001"
            />
          </div>
          <div className="vd-field">
            <label htmlFor="p-cat">Category</label>
            <select
              id="p-cat"
              className="vd-select"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            >
              <option value="Grocery">Grocery</option>
              <option value="Electronics">Electronics</option>
              <option value="Fashion">Fashion</option>
              <option value="Home Care">Home Care</option>
              <option value="Hardware">Hardware</option>
              <option value="Others">Others</option>
            </select>
          </div>
          <div className="vd-field">
            <label htmlFor="p-brand">Brand</label>
            <input
              id="p-brand"
              className="vd-input"
              value={formData.brand}
              onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
              placeholder="e.g., Tata"
            />
          </div>
          <div className="vd-field">
            <label htmlFor="p-pp">Purchase Price (₹)</label>
            <input
              id="p-pp"
              type="number"
              min="0"
              step="0.01"
              className="vd-input"
              value={formData.purchasePrice}
              onChange={(e) => setFormData({ ...formData, purchasePrice: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="p-sp">Selling Price (₹) *</label>
            <input
              id="p-sp"
              type="number"
              min="0.01"
              step="0.01"
              required
              className="vd-input"
              value={formData.sellingPrice}
              onChange={(e) => setFormData({ ...formData, sellingPrice: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="p-unit">Unit</label>
            <select
              id="p-unit"
              className="vd-select"
              value={formData.unit}
              onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
            >
              <option value="pcs">pcs</option>
              <option value="kg">kg</option>
              <option value="bag">bag</option>
              <option value="ltr">ltr</option>
              <option value="box">box</option>
              <option value="meter">meter</option>
            </select>
          </div>
          <div className="vd-field">
            <label htmlFor="p-stock">Current Stock</label>
            <input
              id="p-stock"
              type="number"
              min="0"
              className="vd-input"
              value={formData.currentStock}
              onChange={(e) => setFormData({ ...formData, currentStock: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="p-min">Minimum Alert Stock</label>
            <input
              id="p-min"
              type="number"
              min="0"
              className="vd-input"
              value={formData.minimumStock}
              onChange={(e) => setFormData({ ...formData, minimumStock: e.target.value })}
            />
          </div>
          <div className="vd-field full">
            <label htmlFor="p-bar">Barcode (optional)</label>
            <input
              id="p-bar"
              className="vd-input"
              value={formData.barcode}
              onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
              placeholder="EAN-13 / UPC barcode"
            />
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Product"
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
              Delete Product
            </button>
          </>
        }
      >
        <p style={{ color: '#475569' }}>
          Are you sure you want to delete{' '}
          <strong style={{ color: '#102447' }}>{deleteTarget?.productName}</strong>? This removes it
          from your active catalog.
        </p>
      </Modal>
    </div>
  );
};

export default Products;
