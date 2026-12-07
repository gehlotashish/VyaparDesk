import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Trash2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import PrintableInvoice from '../../components/common/PrintableInvoice';
import { useUpiQrDataUrl } from '../../utils/upiQr';
import { useToast } from '../../context/ToastContext';
import { getCustomers, getProducts } from '../../utils/storage';
import { formatCurrency, formatDate } from '../../utils/calculations';
import { getAppSettings } from '../../data/demoData';
import { extractApiError } from '../../services/api';
import { customersApi, salesApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';
import {
  normalizeWhatsAppPhone,
  openWhatsAppBill,
  preopenWhatsAppTab,
} from '../../utils/whatsapp';
import './sales.css';

const AUTO_WA_STORAGE_KEY = 'vyapardesk_pos_auto_whatsapp';

const PAYMENT_OPTIONS = [
  { id: 'Cash', label: 'Cash', Icon: Banknote },
  { id: 'UPI', label: 'UPI', Icon: Smartphone },
  { id: 'Card', label: 'Card', Icon: CreditCard },
  { id: 'Udhaar / Credit', label: 'Credit', Icon: Wallet },
];

const Sales = () => {
  const { success, error, warning, info } = useToast();
  const [products, setProductsState] = useState([]);
  const [customers, setCustomersState] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const [cart, setCart] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customWaPhone, setCustomWaPhone] = useState(null);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [receiptSale, setReceiptSale] = useState(null);
  const [printFormat, setPrintFormat] = useState('a4');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [autoWaBlocked, setAutoWaBlocked] = useState(false);
  const [completingSale, setCompletingSale] = useState(false);
  const [autoSendWhatsApp, setAutoSendWhatsApp] = useState(() => {
    try {
      return window.localStorage.getItem(AUTO_WA_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });

  // Quick Add Customer Modal inside POS
  const [newCustOpen, setNewCustOpen] = useState(false);
  const [newCustForm, setNewCustForm] = useState({
    name: '',
    phone: '',
    address: '',
    state: 'Rajasthan',
  });
  const [savingCustomer, setSavingCustomer] = useState(false);

  useEffect(() => {
    const load = () => {
      const loadedProducts = getProducts().filter(Boolean);
      const loadedCustomers = getCustomers().filter(Boolean);
      const settings = getAppSettings();

      setProductsState(loadedProducts);
      setCustomersState(loadedCustomers);
      setInvoiceNumber(`${settings.invoicePrefix || 'INV-'}${settings.nextInvoiceNumber || 1026}`);

      if (loadedCustomers.length > 0) {
        setSelectedCustomerId((prev) => prev || String(loadedCustomers[0].id));
      }
    };

    load();
    window.addEventListener('vyapardesk-data-updated', load);
    return () => window.removeEventListener('vyapardesk-data-updated', load);
  }, []);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [products]);

  const selectedCustomer = useMemo(
    () =>
      customers.find((c) => String(c.id) === String(selectedCustomerId)) ||
      customers[0] ||
      null,
    [customers, selectedCustomerId]
  );

  const effectivePosPhone = useMemo(() => {
    if (customWaPhone !== null) return customWaPhone;
    const digits = String(selectedCustomer?.phone || '').replace(/\D/g, '');
    return digits.length > 10 ? digits.slice(-10) : digits;
  }, [customWaPhone, selectedCustomer]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
      const matchesQuery =
        !q ||
        p.productName?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.brand?.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, selectedCategory, searchQuery]);

  const cartSummary = useMemo(() => {
    const discPct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
    let subtotal = 0;

    cart.forEach((item) => {
      const lineSub = item.product.sellingPrice * item.quantity;
      subtotal += lineSub;
    });

    const discountAmount = subtotal * (discPct / 100);
    const grandTotal = Math.round(subtotal - discountAmount);

    return {
      subtotal: Math.round(subtotal),
      discountAmount: Math.round(discountAmount),
      grandTotal,
      discPct,
    };
  }, [cart, discountPercent]);

  const addToCart = (product) => {
    if ((Number(product.currentStock) || 0) <= 0) {
      error(`${product.productName} is out of stock`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((i) => i.product.productId === product.productId);
      if (existing) {
        if (existing.quantity >= product.currentStock) {
          error(`Only ${product.currentStock} ${product.unit || 'units'} available`);
          return prev;
        }
        return prev.map((i) =>
          i.product.productId === product.productId
            ? { ...i, quantity: i.quantity + 1 }
            : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.productId !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > (item.product.currentStock || 0)) {
            error(`Only ${item.product.currentStock} in stock`);
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter(Boolean)
    );
  };

  const removeCartItem = (productId) => {
    setCart((prev) => prev.filter((item) => item.product.productId !== productId));
  };

  const handleCheckout = async () => {
    if (completingSale) return;
    if (cart.length === 0) {
      error('Add at least one product to the cart');
      return;
    }

    const baseCustomer = selectedCustomer || {
      id: '',
      name: 'Walk-in Customer',
      phone: '',
    };
    const trimmedPhone = effectivePosPhone.trim();
    const customerPayload = {
      ...baseCustomer,
      phone: trimmedPhone || baseCustomer.phone || '',
    };
    const hasValidWaPhone = Boolean(normalizeWhatsAppPhone(customerPayload.phone));

    const total = cartSummary.grandTotal;
    const paidAmount =
      paidAmountInput === ''
        ? paymentMethod === 'Udhaar / Credit'
          ? 0
          : total
        : Math.min(total, Math.max(0, Number(paidAmountInput) || 0));

    const items = cart.map((item) => {
      const lineSub = item.product.sellingPrice * item.quantity;
      const discounted = lineSub * (1 - cartSummary.discPct / 100);
      return {
        productId: item.product.productId || item.product._id,
        quantity: item.quantity,
        discount: cartSummary.discPct,
        tax: 0,
        lineTotal: Number(discounted.toFixed(2)),
      };
    });

    // Open blank tab synchronously inside the click event so browser popup blocker allows it
    const waWindow =
      autoSendWhatsApp && hasValidWaPhone ? preopenWhatsAppTab() : null;

    setCompletingSale(true);
    setAutoWaBlocked(false);

    try {
      const createdSale = await salesApi.create({
        invoiceNumber,
        customer: customerPayload,
        items,
        subtotal: cartSummary.subtotal,
        discount: cartSummary.discountAmount,
        tax: 0,
        total,
        paidAmount,
        paymentMethod,
      });

      const resolvedPhone = customerPayload.phone;
      const latestSettings = getAppSettings();

      setCart([]);
      setDiscountPercent(0);
      setPaidAmountInput('');
      setCustomWaPhone(null);
      setWhatsappPhone(resolvedPhone);
      setReceiptSale(createdSale);
      success(`Invoice ${createdSale.invoiceNumber} created (${formatCurrency(total)})`);

      if (autoSendWhatsApp) {
        if (hasValidWaPhone) {
          const res = openWhatsAppBill({
            phone: resolvedPhone,
            sale: createdSale,
            settings: latestSettings,
            targetWindow: waWindow,
          });
          if (!res.ok) {
            setAutoWaBlocked(true);
            warning(res.reason);
          }
        } else {
          info('Bill saved! Enter a 10-digit WhatsApp number below to send.');
        }
      }

      await syncWorkspaceFromBackend();
    } catch (err) {
      if (waWindow && !waWindow.closed) {
        waWindow.close();
      }
      error(extractApiError(err, 'Failed to complete sale'));
    } finally {
      setCompletingSale(false);
    }
  };

  const handleQuickAddCustomer = async (e) => {
    e.preventDefault();
    if (!newCustForm.name.trim()) {
      error('Customer name is required');
      return;
    }
    setSavingCustomer(true);
    try {
      const created = await customersApi.create({
        name: newCustForm.name.trim(),
        phone: newCustForm.phone.trim(),
        address: newCustForm.address.trim(),
        state: newCustForm.state.trim() || 'Rajasthan',
      });
      await syncWorkspaceFromBackend();
      if (created?.id) {
        setSelectedCustomerId(String(created.id));
        setCustomWaPhone(null);
      }
      success(`${created.name} added & selected`);
      setNewCustForm({ name: '', phone: '', address: '', state: 'Rajasthan' });
      setNewCustOpen(false);
    } catch (err) {
      error(extractApiError(err, 'Failed to add customer'));
    } finally {
      setSavingCustomer(false);
    }
  };

  const resolvedPaidNow =
    paidAmountInput === ''
      ? paymentMethod === 'Udhaar / Credit'
        ? 0
        : cartSummary.grandTotal
      : Math.min(cartSummary.grandTotal, Math.max(0, Number(paidAmountInput) || 0));
  const resolvedBalanceDue = Math.max(0, cartSummary.grandTotal - resolvedPaidNow);
  const appSettings = getAppSettings();
  const { qrDataUrl, payableAmount, hasUpiId } = useUpiQrDataUrl({
    sale: receiptSale,
    settings: appSettings,
  });

  return (
    <div className="vd-page">
      <div className="vd-page-header">
        <div className="vd-page-title-block">
          <h1>Sales / POS Billing</h1>
          <p>Fast point-of-sale counter with automatic discount &amp; inventory sync</p>
        </div>
        <div className="vd-page-actions">
          <span className="vd-badge vd-badge-info">Next Invoice: #{invoiceNumber}</span>
          <Link to="/transactions" className="vd-btn vd-btn-outline">
            <Receipt size={15} /> View Transactions
          </Link>
        </div>
      </div>

      <div className="pos-layout">
        {/* Left: Product Search & Grid */}
        <div className="vd-surface-card pos-catalog-card">
          <div className="vd-toolbar" style={{ marginBottom: 0 }}>
            <div className="vd-search-box" style={{ maxWidth: 'none' }}>
              <Search size={16} />
              <input
                type="text"
                placeholder="Search products by name, brand, or SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="pos-category-pills">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`pos-cat-pill ${selectedCategory === cat ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="vd-empty">
              <div className="vd-empty-icon">
                <ShoppingBag size={22} />
              </div>
              <h3>No matching products</h3>
              <p>Try clearing your search filter or add new products in the Products module.</p>
            </div>
          ) : (
            <div className="pos-products-grid">
              {filteredProducts.map((product) => {
                const stock = Number(product.currentStock) || 0;
                const isOut = stock <= 0;
                const isLow = !isOut && stock <= (Number(product.minimumStock) || 0);

                return (
                  <div
                    key={product.productId}
                    className={`pos-product-tile ${isOut ? 'out-of-stock' : ''}`}
                  >
                    <div>
                      <div className="pos-tile-top">
                        <strong className="pos-tile-name">{product.productName}</strong>
                        <span
                          className={`vd-badge ${
                            isOut
                              ? 'vd-badge-danger'
                              : isLow
                              ? 'vd-badge-warning'
                              : 'vd-badge-success'
                          }`}
                        >
                          {isOut ? 'Out' : `${stock} ${product.unit || 'pcs'}`}
                        </span>
                      </div>
                      <p className="pos-tile-meta">
                        {product.category} • SKU: {product.sku}
                      </p>
                    </div>

                    <div className="pos-tile-footer">
                      <div className="pos-tile-price">
                        <strong>{formatCurrency(product.sellingPrice)}</strong>
                        <span>{product.unit || 'pcs'}</span>
                      </div>
                      <button
                        type="button"
                        className="vd-btn vd-btn-primary vd-btn-sm"
                        disabled={isOut}
                        onClick={() => addToCart(product)}
                      >
                        <Plus size={14} /> Add
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Shopping Cart & Checkout */}
        <div className="vd-surface-card pos-cart-card">
          <div className="vd-card-head" style={{ marginBottom: 0 }}>
            <div>
              <h2>
                <ShoppingCart size={18} /> Current Bill
              </h2>
              <p>{cart.reduce((s, i) => s + i.quantity, 0)} item(s) in cart</p>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                className="vd-btn vd-btn-ghost vd-btn-sm"
                onClick={() => setCart([])}
              >
                Clear Cart
              </button>
            )}
          </div>

          <div className="vd-form-grid">
            <div className="vd-field full">
              <label htmlFor="pos-customer">
                <UserCheck size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                Customer
              </label>
              <select
                id="pos-customer"
                className="vd-select"
                value={selectedCustomerId}
                onChange={(e) => {
                  if (e.target.value === '__new__') {
                    setNewCustOpen(true);
                  } else {
                    setSelectedCustomerId(e.target.value);
                    setCustomWaPhone(null);
                  }
                }}
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
                <option value="__new__">+ Add New Customer</option>
              </select>
            </div>

            <div className="vd-field full">
              <label htmlFor="pos-wa-mobile">
                <MessageCircle
                  size={12}
                  style={{ marginRight: 4, verticalAlign: 'middle', color: '#16a34a' }}
                />
                Customer WhatsApp Number
              </label>
              <input
                id="pos-wa-mobile"
                type="tel"
                maxLength={10}
                className="vd-input"
                placeholder="10-digit mobile for auto WhatsApp bill"
                value={effectivePosPhone}
                onChange={(e) =>
                  setCustomWaPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
              />
            </div>
          </div>

          {cart.length === 0 ? (
            <div className="vd-empty" style={{ padding: '24px 12px' }}>
              <div className="vd-empty-icon">
                <ShoppingCart size={20} />
              </div>
              <h3>Cart is empty</h3>
              <p>Select products from the grid on the left to start billing.</p>
            </div>
          ) : (
            <div className="pos-cart-items">
              {cart.map((item) => {
                const lineSub = item.product.sellingPrice * item.quantity;
                const lineTotal = lineSub * (1 - cartSummary.discPct / 100);

                return (
                  <div key={item.product.productId} className="pos-cart-row">
                    <div className="pos-cart-row-top">
                      <div>
                        <strong>{item.product.productName}</strong>
                        <span>
                          {formatCurrency(item.product.sellingPrice)} × {item.quantity}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="vd-icon-btn danger"
                        onClick={() => removeCartItem(item.product.productId)}
                        aria-label="Remove item"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div className="pos-cart-row-bottom">
                      <div className="pos-qty-control">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.product.productId, -1)}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={13} />
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.product.productId, 1)}
                          aria-label="Increase quantity"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      <strong className="pos-cart-line-total">
                        {formatCurrency(Math.round(lineTotal))}
                      </strong>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="vd-form-grid">
            <div className="vd-field">
              <label htmlFor="pos-discount">Bill Discount (%)</label>
              <input
                id="pos-discount"
                type="number"
                min="0"
                max="100"
                className="vd-input"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
              />
            </div>

            <div className="vd-field">
              <label htmlFor="pos-paid">Paid Now (₹)</label>
              <input
                id="pos-paid"
                type="number"
                min="0"
                max={cartSummary.grandTotal}
                className="vd-input"
                placeholder={
                  paymentMethod === 'Udhaar / Credit'
                    ? '0 (Full Udhaar) or partial'
                    : `Full (${cartSummary.grandTotal}) or partial`
                }
                value={paidAmountInput}
                onChange={(e) => setPaidAmountInput(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: 12.5,
                fontWeight: 600,
                color: '#102447',
                marginBottom: 7,
              }}
            >
              Payment Method
            </label>
            <div className="pos-payment-methods">
              {PAYMENT_OPTIONS.map((opt) => {
                const PayIcon = opt.Icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`pos-pay-chip ${paymentMethod === opt.id ? 'active' : ''}`}
                    onClick={() => {
                      setPaymentMethod(opt.id);
                      if (opt.id === 'Udhaar / Credit') {
                        setPaidAmountInput('0');
                      } else {
                        setPaidAmountInput('');
                      }
                    }}
                  >
                    <PayIcon size={16} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pos-totals-box">
            <div className="pos-total-row">
              <span>Subtotal</span>
              <span>{formatCurrency(cartSummary.subtotal)}</span>
            </div>
            <div className="pos-total-row">
              <span>Discount ({cartSummary.discPct}%)</span>
              <span>-{formatCurrency(cartSummary.discountAmount)}</span>
            </div>
            <div className="pos-total-row grand">
              <span>Grand Total</span>
              <span>{formatCurrency(cartSummary.grandTotal)}</span>
            </div>
            {cart.length > 0 && resolvedBalanceDue > 0 && (
              <>
                <div className="pos-total-row" style={{ marginTop: 4 }}>
                  <span>Paid Now ({paymentMethod})</span>
                  <span>{formatCurrency(resolvedPaidNow)}</span>
                </div>
                <div className="pos-total-row" style={{ color: '#dc2626', fontWeight: 700 }}>
                  <span>Balance Due (Udhaar)</span>
                  <span>{formatCurrency(resolvedBalanceDue)}</span>
                </div>
              </>
            )}
          </div>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              fontWeight: 600,
              color: '#334155',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={autoSendWhatsApp}
              onChange={(e) => {
                const checked = e.target.checked;
                setAutoSendWhatsApp(checked);
                try {
                  window.localStorage.setItem(AUTO_WA_STORAGE_KEY, String(checked));
                } catch {
                  // Ignore storage errors
                }
              }}
              style={{ accentColor: '#16a34a', width: 15, height: 15 }}
            />
            <span>Auto-open WhatsApp bill after sale completes</span>
          </label>

          <button
            type="button"
            className="vd-btn vd-btn-primary"
            style={{ width: '100%', padding: '12px 16px', fontSize: 14.5 }}
            disabled={cart.length === 0 || completingSale}
            onClick={handleCheckout}
          >
            <CheckCircle2 size={17} />{' '}
            {completingSale ? 'Completing Sale...' : 'Complete Sale & Generate Bill'}
          </button>
        </div>
      </div>

      {/* Invoice Confirmation Modal */}
      <Modal
        open={Boolean(receiptSale)}
        onClose={() => setReceiptSale(null)}
        title={`Invoice Generated — #${receiptSale?.invoiceNumber || ''}`}
        footer={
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
            <button
              type="button"
              className="vd-btn vd-btn-primary"
              onClick={() => setReceiptSale(null)}
            >
              Done
            </button>
          </>
        }
      >
        {receiptSale && (
          <>
            <div className="vd-grid-2">
              <div>
                <span className="vd-stat-label">Customer</span>
                <strong style={{ color: '#102447' }}>{receiptSale.customer?.name}</strong>
                {receiptSale.customer?.phone && (
                  <span className="vd-cell-sub">{receiptSale.customer.phone}</span>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="vd-stat-label">Date &amp; Payment</span>
                <strong style={{ color: '#102447' }}>
                  {formatDate(receiptSale.date)} • {receiptSale.paymentMethod}
                </strong>
                <span className="vd-cell-sub">Status: {receiptSale.status}</span>
              </div>
            </div>

            <div className="vd-table-wrap">
              <table className="vd-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Qty</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {receiptSale.items.map((item, idx) => (
                    <tr key={idx}>
                      <td>{item.product?.productName}</td>
                      <td className="num">{item.quantity}</td>
                      <td className="num">{formatCurrency(Math.round(item.lineTotal))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pos-totals-box">
              <div className="pos-total-row">
                <span>Paid Amount</span>
                <span>{formatCurrency(receiptSale.paidAmount)}</span>
              </div>
              <div className="pos-total-row">
                <span>Balance Due</span>
                <span>{formatCurrency(receiptSale.remainingAmount)}</span>
              </div>
              <div className="pos-total-row grand">
                <span>Invoice Total</span>
                <span>{formatCurrency(receiptSale.total)}</span>
              </div>
            </div>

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
              {autoWaBlocked && (
                <div
                  style={{
                    width: '100%',
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#b45309',
                    background: '#fef3c7',
                    borderRadius: 8,
                    padding: '6px 10px',
                  }}
                >
                  Browser blocked the automatic tab. Click &ldquo;Send on WhatsApp&rdquo; below to send immediately.
                </div>
              )}
              <div className="vd-field" style={{ flex: 1, minWidth: 190 }}>
                <label htmlFor="wa-bill-phone" style={{ color: '#166534' }}>
                  Customer WhatsApp Number (Free Click-to-Chat)
                </label>
                <input
                  id="wa-bill-phone"
                  type="tel"
                  maxLength={10}
                  className="vd-input"
                  placeholder="Enter 10-digit mobile number"
                  value={whatsappPhone}
                  onChange={(e) =>
                    setWhatsappPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                  }
                />
              </div>
              <button
                type="button"
                className="vd-btn"
                style={{
                  backgroundColor: '#16a34a',
                  color: '#ffffff',
                  height: 38,
                }}
                onClick={() => {
                  const res = openWhatsAppBill({
                    phone: whatsappPhone,
                    sale: receiptSale,
                    settings: getAppSettings(),
                  });
                  if (!res.ok) {
                    error(res.reason);
                  } else {
                    setAutoWaBlocked(false);
                  }
                }}
              >
                <MessageCircle size={16} /> Send on WhatsApp
              </button>
            </div>

            {qrDataUrl && payableAmount > 0 ? (
              <div className="vd-upi-qr-box">
                <img src={qrDataUrl} alt="Dynamic UPI QR Code" className="vd-upi-qr-img" />
                <div className="vd-upi-qr-info">
                  <strong>Scan &amp; Pay {formatCurrency(Math.round(payableAmount))}</strong>
                  <span>UPI ID: {appSettings.upiId}</span>
                  <span>Works with GPay, PhonePe, Paytm &amp; BHIM</span>
                </div>
              </div>
            ) : (
              !hasUpiId && (
                <div style={{ marginTop: 10, fontSize: 12, color: '#64748b' }}>
                  Tip: Add your <strong>Merchant UPI ID</strong> in{' '}
                  <Link to="/settings" style={{ color: '#ff8500', fontWeight: 600 }}>
                    Settings → Invoice Preferences
                  </Link>{' '}
                  to show a dynamic scan-to-pay QR code on every bill.
                </div>
              )
            )}
          </>
        )}
      </Modal>

      <PrintableInvoice
        sale={receiptSale}
        settings={appSettings}
        format={printFormat}
        qrDataUrl={qrDataUrl}
      />

      {/* Quick Add New Customer Modal */}
      <Modal
        open={newCustOpen}
        onClose={() => setNewCustOpen(false)}
        title="Add New Customer"
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="vd-btn vd-btn-outline"
              onClick={() => setNewCustOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="pos-quick-customer-form"
              className="vd-btn vd-btn-primary"
              disabled={savingCustomer}
            >
              {savingCustomer ? 'Saving...' : 'Save & Select'}
            </button>
          </>
        }
      >
        <form id="pos-quick-customer-form" className="vd-form-grid" onSubmit={handleQuickAddCustomer}>
          <div className="vd-field full">
            <label htmlFor="pos-nc-name">Customer Name *</label>
            <input
              id="pos-nc-name"
              required
              className="vd-input"
              placeholder="e.g. Ramesh Kumar"
              value={newCustForm.name}
              onChange={(e) => setNewCustForm({ ...newCustForm, name: e.target.value })}
            />
          </div>
          <div className="vd-field">
            <label htmlFor="pos-nc-phone">Mobile Number</label>
            <input
              id="pos-nc-phone"
              type="tel"
              maxLength={10}
              className="vd-input"
              placeholder="10-digit mobile"
              value={newCustForm.phone}
              onChange={(e) =>
                setNewCustForm({ ...newCustForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })
              }
            />
          </div>
          <div className="vd-field">
            <label htmlFor="pos-nc-state">State</label>
            <input
              id="pos-nc-state"
              className="vd-input"
              value={newCustForm.state}
              onChange={(e) => setNewCustForm({ ...newCustForm, state: e.target.value })}
            />
          </div>
          <div className="vd-field full">
            <label htmlFor="pos-nc-addr">Address (optional)</label>
            <input
              id="pos-nc-addr"
              className="vd-input"
              placeholder="Shop / area address"
              value={newCustForm.address}
              onChange={(e) => setNewCustForm({ ...newCustForm, address: e.target.value })}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Sales;
