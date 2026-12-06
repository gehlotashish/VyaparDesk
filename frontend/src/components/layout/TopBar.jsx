import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  Bell,
  ChevronDown,
  Plus,
  Package,
  FileText,
  Users,
  Truck,
  AlertTriangle,
  Settings,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getCustomers,
  getProducts,
  getPurchases,
  getSales,
  getSuppliers,
} from '../../utils/storage';
import { formatCurrency } from '../../utils/calculations';

const TopBar = ({ onToggleMobileMenu }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const displayName = user?.fullName || 'Ashish Gehlot';
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'AG';
  const searchInputRef = useRef(null);
  const searchContainerRef = useRef(null);
  const alertsRef = useRef(null);
  const userMenuRef = useRef(null);

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [storeSnapshot, setStoreSnapshot] = useState({
    products: [],
    sales: [],
    customers: [],
    suppliers: [],
    purchases: [],
  });

  useEffect(() => {
    const refreshSnapshot = () => {
      setStoreSnapshot({
        products: Array.isArray(getProducts()) ? getProducts().filter(Boolean) : [],
        sales: Array.isArray(getSales()) ? getSales().filter(Boolean) : [],
        customers: Array.isArray(getCustomers()) ? getCustomers().filter(Boolean) : [],
        suppliers: Array.isArray(getSuppliers()) ? getSuppliers().filter(Boolean) : [],
        purchases: Array.isArray(getPurchases()) ? getPurchases().filter(Boolean) : [],
      });
    };

    refreshSnapshot();
    window.addEventListener('storage', refreshSnapshot);
    window.addEventListener('vyapardesk-data-updated', refreshSnapshot);
    return () => {
      window.removeEventListener('storage', refreshSnapshot);
      window.removeEventListener('vyapardesk-data-updated', refreshSnapshot);
    };
  }, [location.pathname]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      } else if (event.key === 'Escape') {
        setSearchFocused(false);
        setShowAlerts(false);
        setShowUserMenu(false);
      }
    };

    const handleClickOutside = (event) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setSearchFocused(false);
      }
      if (alertsRef.current && !alertsRef.current.contains(event.target)) {
        setShowAlerts(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setShowUserMenu(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const searchResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];

    const results = [];

    storeSnapshot.products.forEach((product) => {
      if (
        product.productName?.toLowerCase().includes(trimmed) ||
        product.sku?.toLowerCase().includes(trimmed) ||
        product.category?.toLowerCase().includes(trimmed)
      ) {
        results.push({
          id: `prod-${product.productId}`,
          label: product.productName,
          meta: `Product • Stock: ${product.currentStock ?? 0} • ${formatCurrency(product.sellingPrice || 0)}`,
          route: '/products',
          Icon: Package,
        });
      }
    });

    storeSnapshot.sales.forEach((sale, idx) => {
      const inv = sale.invoiceNumber || '';
      const cust = sale.customer?.name || 'Walk-in Customer';
      if (inv.toLowerCase().includes(trimmed) || cust.toLowerCase().includes(trimmed)) {
        results.push({
          id: `sale-${inv}-${idx}`,
          label: `${inv} — ${cust}`,
          meta: `Sale Bill • ${formatCurrency(sale.total || 0)}`,
          route: '/sales',
          Icon: FileText,
        });
      }
    });

    storeSnapshot.customers.forEach((customer) => {
      if (
        customer.name?.toLowerCase().includes(trimmed) ||
        customer.phone?.toLowerCase().includes(trimmed)
      ) {
        results.push({
          id: `cust-${customer.id}`,
          label: customer.name,
          meta: `Customer${customer.phone ? ` • ${customer.phone}` : ''}`,
          route: '/customers',
          Icon: Users,
        });
      }
    });

    storeSnapshot.suppliers.forEach((supplier) => {
      if (
        supplier.name?.toLowerCase().includes(trimmed) ||
        supplier.contact?.toLowerCase().includes(trimmed)
      ) {
        results.push({
          id: `sup-${supplier.id}`,
          label: supplier.name,
          meta: `Supplier${supplier.contact ? ` • ${supplier.contact}` : ''}`,
          route: '/suppliers',
          Icon: Truck,
        });
      }
    });

    return results.slice(0, 8);
  }, [query, storeSnapshot]);

  const notifications = useMemo(() => {
    const list = [];

    storeSnapshot.products
      .filter((p) => (Number(p.currentStock) || 0) <= (Number(p.minimumStock) || 0))
      .slice(0, 4)
      .forEach((p) => {
        const stock = Number(p.currentStock) || 0;
        list.push({
          id: `stock-${p.productId}`,
          title: stock === 0 ? `Out of Stock: ${p.productName}` : `Low Stock: ${p.productName}`,
          subtitle: stock === 0 ? '0 left — reorder needed' : `Only ${stock} ${p.unit || 'pcs'} left`,
          route: '/inventory',
          tone: 'danger',
        });
      });

    storeSnapshot.sales
      .filter((s) => (Number(s.remainingAmount) || 0) > 0)
      .slice(0, 3)
      .forEach((s, idx) => {
        list.push({
          id: `due-sale-${s.invoiceNumber || idx}`,
          title: `Due Payment: ${s.customer?.name || 'Customer'}`,
          subtitle: `${formatCurrency(s.remainingAmount)} pending`,
          route: '/payments',
          tone: 'warning',
        });
      });

    storeSnapshot.purchases
      .filter((p) => (Number(p.remainingAmount) || 0) > 0)
      .slice(0, 3)
      .forEach((p, idx) => {
        list.push({
          id: `due-pur-${p.purchaseNumber || idx}`,
          title: `Supplier Due: ${p.supplierName || 'Supplier'}`,
          subtitle: `${formatCurrency(p.remainingAmount)} payable`,
          route: '/payments',
          tone: 'info',
        });
      });

    return list;
  }, [storeSnapshot]);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onToggleMobileMenu}
          aria-label="Toggle navigation menu"
        >
          <Menu size={20} />
        </button>

        <div className="search-bar-wrapper" ref={searchContainerRef}>
          <div className="search-bar">
            <Search className="search-icon" size={17} aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search products, bills, customers..."
              aria-label="Global search"
            />
            {!query && <kbd className="search-kbd">Ctrl K</kbd>}
            {query && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {searchFocused && query.trim() && (
            <div className="topbar-dropdown search-results-dropdown" role="listbox">
              {searchResults.length === 0 ? (
                <div className="topbar-dropdown-empty">No matching products, bills, or parties</div>
              ) : (
                searchResults.map((item) => {
                  const ItemIcon = item.Icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="search-result-item"
                      onClick={() => {
                        setSearchFocused(false);
                        setQuery('');
                        navigate(item.route);
                      }}
                    >
                      <span className="search-result-icon">
                        <ItemIcon size={15} />
                      </span>
                      <span className="search-result-copy">
                        <strong>{item.label}</strong>
                        <small>{item.meta}</small>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="topbar-new-sale-btn"
          onClick={() => navigate('/sales')}
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>New Sale (POS)</span>
        </button>

        <div className="topbar-popover-wrap" ref={alertsRef}>
          <button
            type="button"
            className="notification-btn"
            onClick={() => {
              setShowAlerts((prev) => !prev);
              setShowUserMenu(false);
            }}
            aria-label={`Notifications (${notifications.length})`}
          >
            <Bell size={19} />
            {notifications.length > 0 && (
              <span className="notification-badge">{notifications.length}</span>
            )}
          </button>

          {showAlerts && (
            <div className="topbar-dropdown notifications-dropdown">
              <div className="topbar-dropdown-header">
                <strong>Business Notifications</strong>
                <span>{notifications.length} active</span>
              </div>
              {notifications.length === 0 ? (
                <div className="topbar-dropdown-empty">No pending alerts right now.</div>
              ) : (
                <div className="notifications-list">
                  {notifications.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      className="notification-item"
                      onClick={() => {
                        setShowAlerts(false);
                        navigate(note.route);
                      }}
                    >
                      <span className={`notification-dot dot-${note.tone}`}>
                        <AlertTriangle size={13} />
                      </span>
                      <span className="notification-copy">
                        <strong>{note.title}</strong>
                        <small>{note.subtitle}</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="topbar-popover-wrap" ref={userMenuRef}>
          <button
            type="button"
            className="user-area-btn"
            onClick={() => {
              setShowUserMenu((prev) => !prev);
              setShowAlerts(false);
            }}
            aria-expanded={showUserMenu}
          >
            <span className="user-avatar-circle">{initials}</span>
            <span className="user-name-label">{displayName}</span>
            <ChevronDown
              size={15}
              className={`user-chevron ${showUserMenu ? 'is-open' : ''}`}
            />
          </button>

          {showUserMenu && (
            <div className="topbar-dropdown user-dropdown">
              <div className="user-dropdown-meta">
                <strong>{displayName}</strong>
                <span>{user?.businessName || 'VyaparDesk Owner'}</span>
              </div>
              <button
                type="button"
                className="user-dropdown-action"
                onClick={() => {
                  setShowUserMenu(false);
                  navigate('/settings');
                }}
              >
                <Settings size={15} />
                <span>Business Settings</span>
              </button>
              <button
                type="button"
                className="user-dropdown-action"
                style={{ color: '#dc2626', borderTop: '1px solid #f1f5f9' }}
                onClick={() => {
                  setShowUserMenu(false);
                  logout();
                  navigate('/login');
                }}
              >
                <LogOut size={15} />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default TopBar;
