import { Suspense, lazy, useEffect } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { ToastProvider } from "./context/ToastContext";
import { ToastContainer } from "./components/Toast";
import { useAuth } from "./context/AuthContext";
import Layout from "./components/Layout";
import ErrorBoundary from "./components/ErrorBoundary";
import GoogleOneTap from "./components/GoogleOneTap";
import WhatsAppFloat from "./components/WhatsAppFloat";
import { captureAttributionFromUrl, trackPageView } from "./utils/analytics";
import { Loader2 } from "lucide-react";
import { usePermission } from "./hooks/usePermission";

const PermissionRoute = ({ module, children }: { module: string; children: React.ReactNode }) => {
  const { can } = usePermission();
  if (!can(module, 'view')) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

// Lazy Loaded Components
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Purchases = lazy(() => import("./pages/Purchases"));
const Sales = lazy(() => import("./pages/Sales"));
const Staff = lazy(() => import("./pages/Staff"));
const Attendance = lazy(() => import("./pages/Attendance"));
const Salary = lazy(() => import("./pages/Salary"));
const Ledger = lazy(() => import("./pages/Ledger"));
const Settings = lazy(() => import("./pages/Settings"));
const Reports = lazy(() => import("./pages/Reports.tsx"));
const ItemSalesReport = lazy(() => import("./pages/ItemSalesReport"));
const GSTReports = lazy(() => import("./pages/GSTReports.tsx"));
const Customers = lazy(() => import("./pages/Customers"));
const ReferAndEarn = lazy(() => import("./pages/ReferAndEarn"));
const Landing = lazy(() => import("./pages/Landing"));
const Pricing = lazy(() => import("./pages/Pricing"));
const Success = lazy(() => import("./pages/Success"));
const ResetPassword = lazy(() => import("./pages/ResetPassword").then(m => ({ default: m.ResetPassword })));
const PublicInvoice = lazy(() => import("./pages/PublicInvoice"));
const Contact = lazy(() => import("./pages/Contact"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const Catalog = lazy(() => import("./pages/Catalog"));

const PageLoader = () => (
  <div className="flex flex-col items-center justify-center min-h-screen bg-surface gap-4">
    <div className="w-14 h-14 rounded-2xl bg-navy-900 flex items-center justify-center shadow-xl shadow-navy-950/20">
      <Loader2 className="w-7 h-7 text-accent-500 animate-spin" />
    </div>
    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-navy-700 animate-pulse">
      Loading BillScale...
    </p>
  </div>
);

const RouteTracker = () => {
  const location = useLocation();

  useEffect(() => {
    captureAttributionFromUrl(location.search, location.pathname);
    trackPageView(`${location.pathname}${location.search}`);
  }, [location.pathname, location.search]);

  return null;
};

const App: React.FC = () => {
  const { user } = useAuth();

  const hostname = window.location.hostname;
  const isCustomDomain = 
    !hostname.includes('localhost') && 
    !hostname.includes('127.0.0.1') && 
    !hostname.includes('buildmate-erp.vercel.app') &&
    !hostname.includes('businessmate.onrender.com') &&
    !hostname.includes('onrender.com') &&
    !hostname.includes('businessmate-plum.vercel.app') &&
    !hostname.includes('billscale.in'); // Also exclude the main production domain

  if (isCustomDomain) {
    return (
      <ToastProvider>
        <ToastContainer />
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/*" element={<Catalog customDomainMode={true} />} />
          </Routes>
        </Suspense>
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <ToastContainer />
      <RouteTracker />
      <GoogleOneTap />
      <WhatsAppFloat />
      <Suspense fallback={<PageLoader />}>
        <ErrorBoundary>
          <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Landing />} />
          <Route
            path="/login"
            element={
              user ? (
                <Navigate to={user.onboardingCompleted === false ? "/onboarding" : "/dashboard"} replace />
              ) : (
                <Login />
              )
            }
          />
          <Route
            path="/register"
            element={
              user ? (
                <Navigate to={user.onboardingCompleted === false ? "/onboarding" : "/dashboard"} replace />
              ) : (
                <Register />
              )
            }
          />
          <Route
            path="/onboarding"
            element={
              !user ? (
                <Navigate to="/login" replace />
              ) : user.onboardingCompleted !== false ? (
                <Navigate to="/dashboard" replace />
              ) : (
                <Onboarding />
              )
            }
          />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/public-invoice/:id" element={<PublicInvoice />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/catalog/:slug" element={<Catalog />} />
          <Route path="/catalog/:slug/item/:productId" element={<Catalog />} />

          {/* Protected Dashboard Routes */}
          <Route
            path="/dashboard"
            element={
              !user ? (
                <Navigate to="/login" />
              ) : user.onboardingCompleted === false ? (
                <Navigate to="/onboarding" replace />
              ) : (
                <Layout />
              )
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="inventory" element={<PermissionRoute module="inventory"><Inventory /></PermissionRoute>} />
            <Route path="purchases" element={<PermissionRoute module="purchases"><Purchases /></PermissionRoute>} />
            <Route path="sales" element={<PermissionRoute module="sales"><Sales /></PermissionRoute>} />
            <Route path="staff" element={<PermissionRoute module="staff"><Staff /></PermissionRoute>} />
            <Route path="attendance" element={<PermissionRoute module="attendance"><Attendance /></PermissionRoute>} />
            <Route path="salary" element={<PermissionRoute module="salary"><Salary /></PermissionRoute>} />
            <Route path="ledger" element={<PermissionRoute module="ledger"><Ledger /></PermissionRoute>} />
            <Route path="reports" element={<PermissionRoute module="reports"><Reports /></PermissionRoute>} />
            <Route path="item-sales" element={<PermissionRoute module="reports"><ItemSalesReport /></PermissionRoute>} />
            <Route path="gst-reports" element={<PermissionRoute module="reports"><GSTReports /></PermissionRoute>} />
            <Route path="settings" element={<PermissionRoute module="settings"><Settings /></PermissionRoute>} />
            <Route path="customers" element={<PermissionRoute module="customers"><Customers /></PermissionRoute>} />
            <Route path="referral" element={<ReferAndEarn />} />
            <Route path="pricing" element={<Pricing />} />
            <Route path="success" element={<Success />} />
            <Route path="contact" element={<Contact />} />
            <Route path="privacy" element={<Privacy />} />
            <Route path="terms" element={<Terms />} />
          </Route>

          {/* Catch-all Redirect */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </ErrorBoundary>
      </Suspense>
    </ToastProvider>
  );
};

export default App;
