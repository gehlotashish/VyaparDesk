import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  Camera,
  CheckCircle2,
  CreditCard,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Minus,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import Modal from '../../components/common/Modal';
import PrintableInvoice from '../../components/common/PrintableInvoice';
import { useUpiQrDataUrl } from '../../utils/upiQr';
import { compressImageToBase64 } from '../../utils/imageCompress';
import { isSpeechRecognitionSupported, parseVoiceOrder } from '../../utils/voiceBilling';
import { useToast } from '../../context/ToastContext';
import {
  getCustomers,
  getProducts,
  getSales,
  getSettings,
  setProducts,
  setSales,
  setSettings,
} from '../../utils/storage';
import { formatCurrency, formatDate } from '../../utils/calculations';
import { getAppSettings } from '../../data/demoData';
import { extractApiError } from '../../services/api';
import { aiApi, customersApi, salesApi, syncWorkspaceFromBackend } from '../../services/vyaparApi';
import { openWhatsAppBill } from '../../utils/whatsapp';
import './sales.css';

const PAYMENT_OPTIONS = [
  { id: 'Cash', label: 'Cash', Icon: Banknote },
  { id: 'UPI', label: 'UPI', Icon: Smartphone },
  { id: 'Card', label: 'Card', Icon: CreditCard },
  { id: 'Udhaar / Credit', label: 'Credit', Icon: Wallet },
];

const Sales = () => {
  const { success, error, warning } = useToast();
  const scanInputRef = useRef(null);
  const searchInputRef = useRef(null);
  const cartSectionRef = useRef(null);
  const [products, setProductsState] = useState([]);
  const [customers, setCustomersState] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const [cart, setCart] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [receiptSale, setReceiptSale] = useState(null);
  const [printFormat, setPrintFormat] = useState('a4');
  const [listeningVoice, setListeningVoice] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [completingSale, setCompletingSale] = useState(false);

  // AI Photo List Scanner state
  const [scanningList, setScanningList] = useState(false);
  const [scanReport, setScanReport] = useState(null);
  const [scanPreviewOpen, setScanPreviewOpen] = useState(false);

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

    const customer =
      customers.find((c) => String(c.id) === String(selectedCustomerId)) ||
      customers[0] || { id: '', name: 'Walk-in Customer', phone: '' };

    const total = cartSummary.grandTotal;
    const paidAmount =
      paidAmountInput === ''
        ? paymentMethod === 'Udhaar / Credit'
          ? 0
          : total
        : Math.min(total, Math.max(0, Number(paidAmountInput) || 0));

    const soldQtyByProductId = new Map();
    const items = cart.map((item) => {
      const pid = item.product.productId || item.product._id;
      soldQtyByProductId.set(String(pid), (soldQtyByProductId.get(String(pid)) || 0) + item.quantity);
      const lineSub = item.product.sellingPrice * item.quantity;
      const discounted = lineSub * (1 - cartSummary.discPct / 100);
      return {
        productId: pid,
        quantity: item.quantity,
        discount: cartSummary.discPct,
        tax: 0,
        lineTotal: Number(discounted.toFixed(2)),
      };
    });

    setCompletingSale(true);

    try {
      const createdSale = await salesApi.create({
        invoiceNumber,
        customer,
        items,
        subtotal: cartSummary.subtotal,
        discount: cartSummary.discountAmount,
        tax: 0,
        total,
        paidAmount,
        paymentMethod,
      });

      // Optimistically update local cache so stock, sales, and next invoice update instantly
      const existingSales = getSales().filter(Boolean);
      setSales([createdSale, ...existingSales]);
      const updatedProducts = getProducts().map((p) => {
        const pid = String(p?.productId || p?._id || p?.id || '');
        const soldQty = soldQtyByProductId.get(pid) || 0;
        if (!soldQty) return p;
        return { ...p, currentStock: Math.max(0, (Number(p.currentStock) || 0) - soldQty) };
      });
      setProducts(updatedProducts);
      const storedSettings = getSettings();
      if (storedSettings && Object.keys(storedSettings).length > 0) {
        setSettings({
          ...storedSettings,
          nextInvoiceNumber: (Number(storedSettings.nextInvoiceNumber) || 1026) + 1,
        });
      }

      const customerPhone = customer?.phone || '';
      setCart([]);
      setScanReport(null);
      setDiscountPercent(0);
      setPaidAmountInput('');
      setWhatsappPhone(customerPhone);
      setReceiptSale(createdSale);
      success(`Invoice ${createdSale.invoiceNumber} created (${formatCurrency(total)})`);

      // Sync full snapshot in the background without blocking checkout completion
      syncWorkspaceFromBackend().catch((syncErr) => {
        console.warn('Background workspace sync skipped:', syncErr?.message);
      });
    } catch (err) {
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

  const applyScannedItemsToCart = (matchedItems) => {
    if (!Array.isArray(matchedItems) || matchedItems.length === 0) return;

    const productLookup = new Map(products.map((p) => [String(p.productId), p]));

    setCart((prevCart) => {
      const nextCart = prevCart.map((entry) => ({ ...entry }));
      const indexById = new Map(
        nextCart.map((entry, idx) => [String(entry.product.productId), idx])
      );

      for (const scanned of matchedItems) {
        const pid = String(scanned.productId);
        const catalogProduct = productLookup.get(pid) || {
          productId: pid,
          id: pid,
          productName: scanned.productName,
          sku: scanned.sku || '',
          category: scanned.category || 'General',
          unit: scanned.unit || 'pcs',
          sellingPrice: Number(scanned.sellingPrice) || 0,
          currentStock: Number(scanned.currentStock) || 0,
          minimumStock: Number(scanned.minimumStock) || 0,
        };

        const maxStock = Math.max(0, Number(catalogProduct.currentStock) || 0);
        if (maxStock <= 0) continue;

        const qtyToAdd = Number(scanned.quantity) > 0 ? Number(scanned.quantity) : 1;
        const existingIdx = indexById.get(pid);

        if (existingIdx !== undefined) {
          const currentQty = Number(nextCart[existingIdx].quantity) || 0;
          nextCart[existingIdx] = {
            ...nextCart[existingIdx],
            product: catalogProduct,
            quantity: Math.min(maxStock, Math.round((currentQty + qtyToAdd) * 100) / 100),
          };
        } else {
          indexById.set(pid, nextCart.length);
          nextCart.push({
            product: catalogProduct,
            quantity: Math.min(maxStock, qtyToAdd),
          });
        }
      }

      return nextCart;
    });
  };

  const handleScanListClick = () => {
    if (scanningList) return;
    scanInputRef.current?.click();
  };

  const handleScanFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanningList(true);
    try {
      const { base64, mimeType, previewDataUrl } = await compressImageToBase64(file);
      const parsed = await aiApi.parseBillImage({ imageBase64: base64, mimeType });

      const matchedItems = parsed?.matchedItems || [];
      const unmatchedItems = parsed?.unmatchedItems || [];
      const stockWarnings = matchedItems.filter((item) => item.stockWarning);

      applyScannedItemsToCart(matchedItems);

      setScanReport({
        previewDataUrl,
        customerHint: parsed?.customerHint || '',
        matchedItems,
        unmatchedItems,
        stockWarnings,
      });

      if (matchedItems.length === 0) {
        error('No matching in-stock products found in this photo.');
      } else if (unmatchedItems.length > 0 || stockWarnings.length > 0) {
        warning(
          `Added ${matchedItems.length} item(s) to cart. ${
            unmatchedItems.length + stockWarnings.length
          } item(s) need attention.`
        );
      } else {
        success(`Added ${matchedItems.length} item(s) from scanned list to cart!`);
      }
    } catch (err) {
      error(extractApiError(err, err?.message || 'Failed to scan list photo'));
    } finally {
      setScanningList(false);
    }
  };

  const handleSearchMissingItem = (item) => {
    const baseText = item?.suggestedProductName || item?.rawText || '';
    const cleanTerm = String(baseText)
      .replace(/\b\d+(?:\.\d+)?\s*(?:kg|g|gm|gms|ml|l|ltr|pcs|pkt)?\b/gi, ' ')
      .replace(/[-–—:|,/]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    setSelectedCategory('All');
    setSearchQuery(cleanTerm || String(baseText).trim());
    searchInputRef.current?.focus();
  };

  const cleanedCustomerHint = useMemo(() => {
    const raw = scanReport?.customerHint || '';
    return raw
      .replace(/\b(?:list|bill|customer|name|slip)\b/gi, ' ')
      .replace(/[-–—:|,/]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }, [scanReport?.customerHint]);

  const matchedHintCustomer = useMemo(() => {
    const hint = cleanedCustomerHint.toLowerCase();
    if (!hint) return null;
    const hintTokens = hint.split(/\s+/).filter((t) => t.length >= 2);
    return (
      customers.find((c) => {
        const name = String(c.name || '').toLowerCase();
        if (!name || /walk-in/i.test(name)) return false;
        if (name.includes(hint) || hint.includes(name)) return true;
        return hintTokens.some((token) => name.split(/\s+/).some((w) => w.includes(token)));
      }) || null
    );
  }, [customers, cleanedCustomerHint]);

  const handleVoiceBill = () => {
    if (!isSpeechRecognitionSupported()) {
      error('Voice billing is supported in Chrome or Edge browser.');
      return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListeningVoice(true);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      const matched = parseVoiceOrder(transcript, products);
      if (matched.length === 0) {
        warning(`Heard "${transcript}" — no matching product found.`);
        return;
      }
      applyScannedItemsToCart(
        matched.map((m) => ({ productId: m.product.productId, quantity: m.quantity }))
      );
      success(
        `Voice added: ${matched.map((m) => `${m.quantity}x ${m.product.productName}`).join(', ')}`
      );
    };
    recognition.onerror = () => {
      error('Could not capture voice. Please allow microphone permission.');
      setListeningVoice(false);
    };
    recognition.onend = () => {
      setListeningVoice(false);
    };
    recognition.start();
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
          <input
            ref={scanInputRef}
            type="file"
            accept="image/*"
            className="pos-hidden-file"
            onChange={handleScanFileChange}
            aria-label="Upload customer shopping list photo"
          />
          <span className="vd-badge vd-badge-info">Next Invoice: #{invoiceNumber}</span>
          <button
            type="button"
            className="vd-btn pos-scan-btn"
            onClick={handleScanListClick}
            disabled={scanningList}
          >
            {scanningList ? <Loader2 size={15} className="pos-spin" /> : <Camera size={15} />}
            {scanningList ? 'Scanning List...' : 'Scan List (AI)'}
          </button>
          <Link to="/transactions" className="vd-btn vd-btn-outline">
            <Receipt size={15} /> View Transactions
          </Link>
        </div>
      </div>

      <div className="pos-layout">
        {/* Left: Product Search & Grid */}
        <div className="vd-surface-card pos-catalog-card">
          <div className="vd-toolbar" style={{ marginBottom: 0, gap: 10 }}>
            <div className="vd-search-box" style={{ maxWidth: 'none', flex: 1 }}>
              <Search size={16} />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search products by name, brand, or SKU... (F2)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <button
              type="button"
              className={`vd-btn ${listeningVoice ? 'vd-btn-primary' : 'vd-btn-outline'} vd-btn-sm`}
              onClick={handleVoiceBill}
              disabled={listeningVoice}
              title='Voice Billing: e.g. "2 Tata Salt aur 1 Atta"'
            >
              {listeningVoice ? <MicOff size={15} /> : <Mic size={15} />}
              {listeningVoice ? 'Listening...' : 'Voice Bill'}
            </button>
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
        <div ref={cartSectionRef} className="vd-surface-card pos-cart-card">
          <div className="vd-card-head" style={{ marginBottom: 0 }}>
            <div>
              <h2>
                <ShoppingCart size={18} /> Current Bill
              </h2>
              <p>{cart.reduce((s, i) => s + i.quantity, 0)} item(s) in cart</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="vd-btn pos-scan-btn vd-btn-sm"
                onClick={handleScanListClick}
                disabled={scanningList}
                title="Take photo or upload customer list"
              >
                {scanningList ? <Loader2 size={13} className="pos-spin" /> : <Sparkles size={13} />}
                {scanningList ? 'Scanning...' : 'Scan'}
              </button>
              {cart.length > 0 && (
                <button
                  type="button"
                  className="vd-btn vd-btn-ghost vd-btn-sm"
                  onClick={() => {
                    setCart([]);
                    setScanReport(null);
                  }}
                >
                  Clear Cart
                </button>
              )}
            </div>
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
          </div>

          {scanReport && (
            <div
              className={`pos-scan-banner ${
                scanReport.unmatchedItems.length > 0 || scanReport.stockWarnings.length > 0
                  ? 'has-warnings'
                  : ''
              }`}
            >
              <div className="pos-scan-banner-head">
                <div className="pos-scan-banner-title">
                  {scanReport.previewDataUrl && (
                    <button
                      type="button"
                      className="pos-scan-thumb-btn"
                      onClick={() => setScanPreviewOpen(true)}
                      title="View scanned photo"
                    >
                      <img src={scanReport.previewDataUrl} alt="Scanned customer list" />
                    </button>
                  )}
                  <div className="pos-scan-summary-text">
                    <strong>
                      AI added {scanReport.matchedItems.length} item(s) to cart
                    </strong>
                    <span>
                      {scanReport.unmatchedItems.length === 0 && scanReport.stockWarnings.length === 0
                        ? 'All list items matched & added cleanly'
                        : `${scanReport.unmatchedItems.length} unmatched • ${scanReport.stockWarnings.length} stock capped`}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="vd-icon-btn"
                  onClick={() => setScanReport(null)}
                  aria-label="Dismiss scan summary"
                >
                  <X size={14} />
                </button>
              </div>

              {matchedHintCustomer && String(matchedHintCustomer.id) !== String(selectedCustomerId) ? (
                <button
                  type="button"
                  className="pos-scan-hint-chip"
                  onClick={() => setSelectedCustomerId(String(matchedHintCustomer.id))}
                >
                  <UserCheck size={12} /> Select Customer: {matchedHintCustomer.name}
                </button>
              ) : (
                !matchedHintCustomer &&
                cleanedCustomerHint && (
                  <button
                    type="button"
                    className="pos-scan-hint-chip"
                    onClick={() => {
                      setNewCustForm((prev) => ({ ...prev, name: cleanedCustomerHint }));
                      setNewCustOpen(true);
                    }}
                  >
                    <UserCheck size={12} /> + Add Detected Customer: {cleanedCustomerHint}
                  </button>
                )
              )}

              {(scanReport.stockWarnings.length > 0 || scanReport.unmatchedItems.length > 0) && (
                <div className="pos-scan-issues">
                  {scanReport.stockWarnings.map((item) => (
                    <div key={`warn-${item.productId}`} className="pos-scan-issue-row">
                      <div className="pos-scan-issue-copy">
                        <strong>{item.productName}</strong>
                        <span>{item.stockWarning}</span>
                      </div>
                    </div>
                  ))}
                  {scanReport.unmatchedItems.map((item, idx) => (
                    <div key={`unmatched-${idx}`} className="pos-scan-issue-row">
                      <div className="pos-scan-issue-copy">
                        <strong>
                          {item.rawText} (qty {item.quantity})
                        </strong>
                        <span>{item.reason}</span>
                      </div>
                      <button
                        type="button"
                        className="vd-btn vd-btn-outline vd-btn-sm"
                        onClick={() => handleSearchMissingItem(item)}
                      >
                        <Search size={12} /> Find
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {cart.length === 0 ? (
            <div className="vd-empty" style={{ padding: '24px 12px' }}>
              <div className="vd-empty-icon">
                <ShoppingCart size={20} />
              </div>
              <h3>Cart is empty</h3>
              <p>Select products from the left or scan a handwritten customer list photo.</p>
              <button
                type="button"
                className="vd-btn pos-scan-btn vd-btn-sm"
                style={{ marginTop: 10 }}
                onClick={handleScanListClick}
                disabled={scanningList}
              >
                {scanningList ? <Loader2 size={14} className="pos-spin" /> : <Camera size={14} />}
                {scanningList ? 'Scanning List...' : 'Scan List Photo (AI)'}
              </button>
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
              {cartSummary.grandTotal > 0 && (
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  {[
                    { label: 'Full', val: String(cartSummary.grandTotal) },
                    { label: '50%', val: String(Math.round(cartSummary.grandTotal / 2)) },
                    { label: '₹0', val: '0' },
                  ].map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      className="vd-btn vd-btn-outline vd-btn-sm"
                      style={{ padding: '2px 8px', fontSize: 11 }}
                      onClick={() => setPaidAmountInput(q.val)}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              )}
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

      {cart.length > 0 && (
        <div className="pos-mobile-cart-bar">
          <div>
            <strong>
              {cart.reduce((s, i) => s + i.quantity, 0)} item(s) •{' '}
              {formatCurrency(cartSummary.grandTotal)}
            </strong>
            <span>Tap to review &amp; complete bill</span>
          </div>
          <button
            type="button"
            className="vd-btn vd-btn-primary vd-btn-sm"
            onClick={() =>
              cartSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          >
            <ShoppingCart size={15} /> View Bill
          </button>
        </div>
      )}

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

      <Modal
        open={scanPreviewOpen && Boolean(scanReport?.previewDataUrl)}
        onClose={() => setScanPreviewOpen(false)}
        title="Scanned Customer List"
        size="md"
        footer={
          <button
            type="button"
            className="vd-btn vd-btn-outline"
            onClick={() => setScanPreviewOpen(false)}
          >
            Close
          </button>
        }
      >
        {scanReport?.previewDataUrl && (
          <img
            src={scanReport.previewDataUrl}
            alt="Uploaded customer shopping list"
            className="pos-scan-preview-img"
          />
        )}
      </Modal>
    </div>
  );
};

export default Sales;
