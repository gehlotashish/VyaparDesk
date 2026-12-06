import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Layout,
  ShoppingCart,
  Truck,
  Box,
  Users,
  DollarSign,
  RefreshCw,
  BarChart2,
  Settings,
  HelpCircle,
  TrendingUp,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getProducts, getSettings } from '../../utils/storage';

const PRIMARY_NAV_ITEMS = [
  { name: 'Dashboard', icon: Layout, href: '/dashboard' },
  { name: 'AI Insights', icon: Sparkles, href: '/ai-insights' },
  { name: 'Sales / POS', icon: ShoppingCart, href: '/sales' },
  { name: 'Purchases', icon: Truck, href: '/purchases' },
  { name: 'Products', icon: Box, href: '/products' },
  { name: 'Inventory', icon: Box, href: '/inventory', showAlertBadge: true },
  { name: 'Customers', icon: Users, href: '/customers' },
  { name: 'Suppliers', icon: Users, href: '/suppliers' },
  { name: 'Udhaar / Payments', icon: DollarSign, href: '/payments' },
  { name: 'Expenses', icon: RefreshCw, href: '/expenses' },
  { name: 'Reports', icon: BarChart2, href: '/reports' },
];

const Sidebar = ({ mobileOpen = false, onCloseMobile }) => {
  const location = useLocation();
  const { user } = useAuth();
  const [inventoryAlertCount, setInventoryAlertCount] = useState(0);
  const [businessName, setBusinessName] = useState(
    () => user?.businessName || 'Sharma General Store'
  );

  const displayName = user?.fullName || 'Ashish Gehlot';
  const initials =
    displayName
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'AG';

  useEffect(() => {
    const syncSidebarMeta = () => {
      const products = getProducts();
      if (Array.isArray(products)) {
        const alertCount = products.filter(
          (p) => p && (Number(p.currentStock) || 0) <= (Number(p.minimumStock) || 0)
        ).length;
        setInventoryAlertCount(alertCount);
      }
      const settings = getSettings();
      if (settings?.businessName) {
        setBusinessName(settings.businessName);
      } else if (user?.businessName) {
        setBusinessName(user.businessName);
      }
    };

    syncSidebarMeta();
    window.addEventListener('storage', syncSidebarMeta);
    window.addEventListener('vyapardesk-data-updated', syncSidebarMeta);
    return () => {
      window.removeEventListener('storage', syncSidebarMeta);
      window.removeEventListener('vyapardesk-data-updated', syncSidebarMeta);
    };
  }, [location.pathname, user?.businessName]);

  return (
    <aside className={`sidebar ${mobileOpen ? 'sidebar-mobile-open' : ''}`}>
      <div className="sidebar-brand">
        <NavLink to="/dashboard" className="sidebar-brand-link" onClick={onCloseMobile}>
          <div className="sidebar-brand-logo" aria-hidden="true">
            <TrendingUp size={20} strokeWidth={2.4} />
          </div>
          <div className="sidebar-brand-text">
            <h2>
              Vyapar<span>Desk</span>
            </h2>
            <p className="sidebar-tagline">Business. Simple Way.</p>
          </div>
        </NavLink>
      </div>

      <nav className="sidebar-nav" aria-label="Primary navigation">
        <ul>
          {PRIMARY_NAV_ITEMS.map((item) => {
            const NavIcon = item.icon;
            return (
              <li key={item.href}>
                <NavLink
                  to={item.href}
                  onClick={onCloseMobile}
                  className={({ isActive }) =>
                    isActive ? 'sidebar-item-active' : 'sidebar-item-inactive'
                  }
                >
                  <NavIcon className="sidebar-icon" aria-hidden="true" />
                  <span className="sidebar-text">{item.name}</span>
                  {item.showAlertBadge && inventoryAlertCount > 0 && (
                    <span
                      className="sidebar-badge"
                      title={`${inventoryAlertCount} inventory alert(s)`}
                    >
                      {inventoryAlertCount}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="sidebar-footer">
        <NavLink
          to="/settings"
          onClick={onCloseMobile}
          className={({ isActive }) =>
            `sidebar-footer-item ${isActive ? 'sidebar-footer-active' : ''}`
          }
        >
          <Settings className="sidebar-icon" aria-hidden="true" />
          <span className="sidebar-text">Settings</span>
        </NavLink>

        <NavLink
          to="/help"
          onClick={onCloseMobile}
          className={({ isActive }) =>
            `sidebar-footer-item ${isActive ? 'sidebar-footer-active' : ''}`
          }
        >
          <HelpCircle className="sidebar-icon" aria-hidden="true" />
          <span className="sidebar-text">Help &amp; Support</span>
        </NavLink>

        <div className="sidebar-user-card">
          <div className="sidebar-avatar" aria-hidden="true">
            {initials}
          </div>
          <div className="sidebar-user-info">
            <span className="sidebar-user-name">{displayName}</span>
            <span className="sidebar-user-business">{businessName}</span>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
