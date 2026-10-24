import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router';
import { AuthProvider, useAuth } from './auth';
import { ConfirmProvider, CountBadge, Loading, ToastProvider } from './ui';
import { OPEN_NOUN, useOrderCounts } from './orderCounts';
import { badgedLinkLabel } from '@/lib/count-badge';
import LoginPage from './pages/Login';
import './admin.css';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Products = lazy(() => import('./pages/Products'));
const ProductEdit = lazy(() => import('./pages/ProductEdit'));
const Categories = lazy(() => import('./pages/Categories'));
const Orders = lazy(() => import('./pages/Orders'));
const OrderDetail = lazy(() => import('./pages/OrderDetail'));
const Coupons = lazy(() => import('./pages/Coupons'));
const Content = lazy(() => import('./pages/Content'));
const Policies = lazy(() => import('./pages/Policies'));
const Recipes = lazy(() => import('./pages/Recipes'));
const Zones = lazy(() => import('./pages/Zones'));
const Enquiries = lazy(() => import('./pages/Enquiries'));
const Reviews = lazy(() => import('./pages/Reviews'));
const Reports = lazy(() => import('./pages/Reports'));
const AuditLog = lazy(() => import('./pages/AuditLog'));

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false } },
});

const NAV: { to: string; label: string; adminOnly?: boolean; group: string }[] = [
  { to: '/', label: 'Dashboard', group: 'Overview' },
  // Lands on the Open tab — the same set the badge counts.
  { to: '/orders?view=open', label: 'Orders', group: 'Sales' },
  { to: '/reports', label: 'Reports', group: 'Sales' },
  { to: '/products', label: 'Products', group: 'Catalogue', adminOnly: true },
  { to: '/categories', label: 'Categories', group: 'Catalogue', adminOnly: true },
  { to: '/coupons', label: 'Coupons', group: 'Catalogue', adminOnly: true },
  { to: '/zones', label: 'Delivery zones', group: 'Catalogue', adminOnly: true },
  { to: '/enquiries', label: 'Enquiries', group: 'Customers' },
  { to: '/reviews', label: 'Reviews', group: 'Customers', adminOnly: true },
  { to: '/content', label: 'Site content & settings', group: 'Content', adminOnly: true },
  { to: '/policies', label: 'Policy pages', group: 'Content', adminOnly: true },
  { to: '/recipes', label: 'Recipes', group: 'Content', adminOnly: true },
  { to: '/audit', label: 'Audit log', group: 'System', adminOnly: true },
];

function Shell({ children }: { children: ReactNode }) {
  const { email, role, signOut } = useAuth();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  // Move focus to the page on navigation (announces the new screen to assistive tech).
  useEffect(() => {
    mainRef.current?.focus();
  }, [location.pathname]);
  const groups = [...new Set(NAV.map((n) => n.group))];
  const counts = useOrderCounts(role === 'admin' || role === 'staff');

  return (
    <div className="ad-shell">
      <a href="#ad-main" className="ad-skip">
        Skip to content
      </a>
      <aside className="ad-side" aria-label="Admin navigation">
        <Link to="/" className="ad-brand">
          Lunia Foods <span>Admin</span>
        </Link>
        <nav>
          {groups.map((g) => (
            <div key={g} className="ad-nav-group">
              <p className="ad-nav-title">{g}</p>
              <ul>
                {NAV.filter((n) => n.group === g && (!n.adminOnly || role === 'admin')).map((n) => (
                  <li key={n.to}>
                    <NavLink
                      to={n.to}
                      end={n.to === '/'}
                      aria-label={
                        n.label === 'Orders'
                          ? badgedLinkLabel('Orders', counts.data?.open, OPEN_NOUN)
                          : undefined
                      }
                    >
                      {n.label}
                      {n.label === 'Orders' && <CountBadge count={counts.data?.open} />}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="ad-side-foot">
          <p className="ad-muted" title={email ?? ''}>
            {email} · {role}
          </p>
          <a href="/" target="_blank" rel="noopener">
            View store ↗
          </a>
          <button type="button" className="ad-link" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </aside>
      <main id="ad-main" ref={mainRef} tabIndex={-1} className="ad-main">
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </main>
    </div>
  );
}

function Gate({ children, adminOnly }: { children: ReactNode; adminOnly?: boolean }) {
  const { session, role, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Checking your access…" />;
  if (!session)
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (!role)
    return (
      <div className="ad-center">
        <h1>No admin access</h1>
        <p className="ad-muted">
          This account isn’t an admin or staff member. Ask an administrator to grant access.
        </p>
        <a href="/">Back to the store</a>
      </div>
    );
  if (adminOnly && role !== 'admin')
    return (
      <Shell>
        <h1>Admins only</h1>
        <p className="ad-muted">
          Staff accounts can manage orders and enquiries. This section needs an administrator.
        </p>
      </Shell>
    );
  return <Shell>{children}</Shell>;
}

export default function AdminApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <ConfirmProvider>
            <BrowserRouter basename="/admin">
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route
                  path="/"
                  element={
                    <Gate>
                      <Dashboard />
                    </Gate>
                  }
                />
                <Route
                  path="/orders"
                  element={
                    <Gate>
                      <Orders />
                    </Gate>
                  }
                />
                <Route
                  path="/orders/:id"
                  element={
                    <Gate>
                      <OrderDetail />
                    </Gate>
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <Gate>
                      <Reports />
                    </Gate>
                  }
                />
                <Route
                  path="/enquiries"
                  element={
                    <Gate>
                      <Enquiries />
                    </Gate>
                  }
                />
                <Route
                  path="/products"
                  element={
                    <Gate adminOnly>
                      <Products />
                    </Gate>
                  }
                />
                <Route
                  path="/products/:id"
                  element={
                    <Gate adminOnly>
                      <ProductEdit />
                    </Gate>
                  }
                />
                <Route
                  path="/categories"
                  element={
                    <Gate adminOnly>
                      <Categories />
                    </Gate>
                  }
                />
                <Route
                  path="/coupons"
                  element={
                    <Gate adminOnly>
                      <Coupons />
                    </Gate>
                  }
                />
                <Route
                  path="/zones"
                  element={
                    <Gate adminOnly>
                      <Zones />
                    </Gate>
                  }
                />
                <Route
                  path="/reviews"
                  element={
                    <Gate adminOnly>
                      <Reviews />
                    </Gate>
                  }
                />
                <Route
                  path="/content"
                  element={
                    <Gate adminOnly>
                      <Content />
                    </Gate>
                  }
                />
                <Route
                  path="/policies"
                  element={
                    <Gate adminOnly>
                      <Policies />
                    </Gate>
                  }
                />
                <Route
                  path="/recipes"
                  element={
                    <Gate adminOnly>
                      <Recipes />
                    </Gate>
                  }
                />
                <Route
                  path="/audit"
                  element={
                    <Gate adminOnly>
                      <AuditLog />
                    </Gate>
                  }
                />
                <Route
                  path="*"
                  element={
                    <Gate>
                      <h1>Not found</h1>
                    </Gate>
                  }
                />
              </Routes>
            </BrowserRouter>
          </ConfirmProvider>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
