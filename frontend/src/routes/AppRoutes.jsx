import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import ProtectedRoute from '../components/auth/ProtectedRoute';

// Auth & Onboarding pages
const Login = lazy(() => import('../pages/auth/Login'));
const Register = lazy(() => import('../pages/auth/Register'));
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('../pages/auth/ResetPassword'));
const Onboarding = lazy(() => import('../pages/auth/Onboarding'));

// Internal application pages
const Dashboard = lazy(() => import('../pages/dashboard'));
const Reports = lazy(() => import('../pages/reports'));
const AIInsights = lazy(() => import('../pages/ai-insights'));
const Sales = lazy(() => import('../pages/sales'));
const Purchases = lazy(() => import('../pages/purchases'));
const Products = lazy(() => import('../pages/products'));
const Inventory = lazy(() => import('../pages/inventory'));
const Customers = lazy(() => import('../pages/customers'));
const Suppliers = lazy(() => import('../pages/suppliers'));
const Payments = lazy(() => import('../pages/payments'));
const Expenses = lazy(() => import('../pages/expenses'));
const Transactions = lazy(() => import('../pages/transactions'));
const Settings = lazy(() => import('../pages/settings'));
const Help = lazy(() => import('../pages/help'));

const PageLoader = () => (
  <div className="vd-skeleton-page" role="status" aria-label="Loading page">
    <div className="vd-skeleton-header">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="vd-skeleton-line h-title" />
        <div className="vd-skeleton-line h-sub" />
      </div>
      <div className="vd-skeleton-line h-btn" />
    </div>
    <div className="vd-skeleton-kpis">
      {[1, 2, 3, 4].map((slot) => (
        <div key={slot} className="vd-skeleton-card">
          <div className="vd-skeleton-line h-kpi-label" />
          <div className="vd-skeleton-line h-kpi-val" />
        </div>
      ))}
    </div>
    <div className="vd-skeleton-card">
      <div className="vd-skeleton-line h-block" />
    </div>
  </div>
);

const ProtectedPage = ({ children }) => (
  <ProtectedRoute>
    <MainLayout>
      <Suspense fallback={<PageLoader />}>{children}</Suspense>
    </MainLayout>
  </ProtectedRoute>
);

const AppRoutes = () => {
  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route
        path="/login"
        element={
          <Suspense fallback={<PageLoader />}>
            <Login />
          </Suspense>
        }
      />
      <Route
        path="/register"
        element={
          <Suspense fallback={<PageLoader />}>
            <Register />
          </Suspense>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <Suspense fallback={<PageLoader />}>
            <ForgotPassword />
          </Suspense>
        }
      />
      <Route
        path="/reset-password"
        element={
          <Suspense fallback={<PageLoader />}>
            <ResetPassword />
          </Suspense>
        }
      />
      <Route path="/auth" element={<Navigate to="/login" replace />} />

      {/* Onboarding Wizard (Authenticated, prior to dashboard completion) */}
      <Route
        path="/onboarding"
        element={
          <ProtectedRoute requireOnboardingComplete={false}>
            <Suspense fallback={<PageLoader />}>
              <Onboarding />
            </Suspense>
          </ProtectedRoute>
        }
      />

      {/* Protected Business Routes */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard" element={<ProtectedPage><Dashboard /></ProtectedPage>} />
      <Route path="/sales" element={<ProtectedPage><Sales /></ProtectedPage>} />
      <Route path="/purchases" element={<ProtectedPage><Purchases /></ProtectedPage>} />
      <Route path="/products" element={<ProtectedPage><Products /></ProtectedPage>} />
      <Route path="/inventory" element={<ProtectedPage><Inventory /></ProtectedPage>} />
      <Route path="/customers" element={<ProtectedPage><Customers /></ProtectedPage>} />
      <Route path="/suppliers" element={<ProtectedPage><Suppliers /></ProtectedPage>} />
      <Route path="/payments" element={<ProtectedPage><Payments /></ProtectedPage>} />
      <Route path="/expenses" element={<ProtectedPage><Expenses /></ProtectedPage>} />
      <Route path="/transactions" element={<ProtectedPage><Transactions /></ProtectedPage>} />
      <Route path="/reports" element={<ProtectedPage><Reports /></ProtectedPage>} />
      <Route path="/ai-insights" element={<ProtectedPage><AIInsights /></ProtectedPage>} />
      <Route path="/settings" element={<ProtectedPage><Settings /></ProtectedPage>} />
      <Route path="/help" element={<ProtectedPage><Help /></ProtectedPage>} />

      <Route
        path="*"
        element={
          <ProtectedPage>
            <div className="vd-page">
              <h1>404 - Page Not Found</h1>
            </div>
          </ProtectedPage>
        }
      />
    </Routes>
  );
};

export default AppRoutes;
