import { useEffect, useState } from "react";
import { Outlet, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  LayoutDashboard,
  Box,
  ShoppingCart,
  Receipt,
  Users,
  CalendarCheck,
  Wallet,
  FileText,
  Settings,
  LogOut,
  UserRound,
  Gift,
  Plus,
  Bug,
  Lightbulb,
  MessageSquare,
  ShieldCheck,
  BarChart3,
  PackageSearch,
  Keyboard,
  X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { cn } from "../lib/utils";
import AIAssistant from "./AIAssistant";
import OrderNotifications from "./OrderNotifications";

import { canUseFeature, type PlanType } from "../utils/planLimits";
import ErrorBoundary from "./ErrorBoundary";
import { usePermission } from "../hooks/usePermission";

const Layout = () => {
  const { logout, user } = useAuth();
  const { can, isOwner } = usePermission();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const handleOpenNewSale = () => {
    if (location.pathname === "/dashboard/sales") {
      window.dispatchEvent(new CustomEvent("open-new-sale-modal"));
    } else {
      navigate("/dashboard/sales", { state: { openModal: Date.now() } });
    }
  };

  const isExpired = user?.subscriptionStatus === 'inactive';
  const daysLeft = user?.subscriptionExpiryDate 
    ? Math.ceil((new Date(user.subscriptionExpiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)) 
    : 0;
  const isAboutToExpire = daysLeft >= 0 && daysLeft <= 7;

  const [showShortcuts, setShowShortcuts] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey) {
        switch (e.code) {
          case 'KeyS':
            e.preventDefault();
            navigate("/dashboard/sales", { state: { openModal: true } });
            break;
          case 'KeyP':
            e.preventDefault();
            navigate("/dashboard/purchases", { state: { openModal: true } });
            break;
          case 'KeyI':
            e.preventDefault();
            navigate("/dashboard/inventory");
            break;
          case 'KeyC':
            e.preventDefault();
            navigate("/dashboard/customers");
            break;
          case 'KeyD':
            e.preventDefault();
            navigate("/dashboard");
            break;
          case 'KeyR':
            e.preventDefault();
            navigate("/dashboard/reports");
            break;
          case 'KeyK':
            e.preventDefault();
            setShowShortcuts(prev => !prev);
            break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  const isContractor = user?.businessType === 'Contractor';

  const navItems = [
    { name: t("common.dashboard"), path: "/dashboard", icon: LayoutDashboard, module: "dashboard" },
    { name: t("common.inventory"), path: "/dashboard/inventory", icon: Box, hideForContractor: true, module: "inventory" },
    {
      name: t("common.purchases"),
      path: "/dashboard/purchases",
      icon: ShoppingCart,
      hideForContractor: true,
      module: "purchases"
    },
    { name: t("common.sales"), path: "/dashboard/sales", icon: Receipt, hideForContractor: true, module: "sales" },
    { name: "Customers", path: "/dashboard/customers", icon: UserRound, hideForContractor: true, module: "customers" },
    { name: isContractor ? "Workers" : t("common.staff"), path: "/dashboard/staff", icon: Users, module: "staff", ownerOnly: true },
    {
      name: isContractor ? "Attendance" : t("common.attendance"),
      path: "/dashboard/attendance",
      icon: CalendarCheck,
      module: "attendance",
      ownerOnly: true
    },
    { name: isContractor ? "Salary & Ledger" : t("common.salary"), path: "/dashboard/salary", icon: Wallet, module: "salary", ownerOnly: true },
    { name: t("common.ledger"), path: "/dashboard/ledger", icon: FileText, module: "ledger", ownerOnly: true },
    { name: "Reports", path: "/dashboard/reports", icon: BarChart3, ownerOnly: true, hideForContractor: true, module: "reports" },
    { name: "Product Sales", path: "/dashboard/item-sales", icon: PackageSearch, ownerOnly: true, hideForContractor: true, module: "reports" },
    { 
      name: "GST Reports", 
      path: "/dashboard/gst-reports", 
      icon: ShieldCheck, 
      ownerOnly: true,
      planRestricted: 'hasGSTReports',
      hideForContractor: true,
      module: "reports"
    },
    { name: t("common.settings"), path: "/dashboard/settings", icon: Settings, ownerOnly: true, module: "settings" },
    { name: "Refer & Earn", path: "/dashboard/referral", icon: Gift },
  ].filter(item => {
    if (item.hideForContractor && isContractor) return false;
    if (item.planRestricted) {
      if (!canUseFeature((user?.planType as PlanType) || 'free', item.planRestricted as any)) {
        return false;
      }
    }
    if (item.module) {
      if (!can(item.module, 'view')) {
        return false;
      }
    } else if (item.ownerOnly && !isOwner) {
      return false;
    }
    return true;
  });

  if (!user) return null;

  return (
    <div className="flex flex-col min-h-screen lg:flex-row bg-surface text-navy-900">
      {/* 30% Navy Blue Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 bg-gradient-to-b from-navy-950 via-navy-900 to-navy-800 text-white border-r border-navy-800 p-5 fixed h-full overflow-y-auto print:hidden z-40 custom-scrollbar">
        {/* Brand Logo */}
        <div
          className="mb-7 flex items-center gap-3 cursor-pointer group px-1"
          onClick={() => navigate("/")}
        >
          <div className="w-10 h-10 bg-accent-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-accent-900/40 group-hover:scale-105 transition-transform">
            <span className="text-xl font-black">B</span>
          </div>
          <div>
            <span className="text-xl font-black tracking-tight text-white block leading-none">
              Bill<span className="text-accent-400">Scale</span>
            </span>
            <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-navy-300 mt-1 block">
              Billing Software
            </span>
          </div>
        </div>

        {/* 10% Orange Accent Primary CTA */}
        <button
          onClick={handleOpenNewSale}
          className="w-full mb-6 py-3.5 px-4 bg-accent-600 hover:bg-accent-700 text-white rounded-2xl font-black uppercase tracking-wider text-[11px] shadow-[0_10px_24px_-6px_rgba(234,88,12,0.55)] hover:shadow-[0_14px_28px_-6px_rgba(234,88,12,0.65)] transition-all flex items-center justify-center gap-2 group shrink-0 active:scale-[0.98]"
        >
          <Plus size={16} className="group-hover:rotate-90 transition-transform duration-300" />
          Create Sales Invoice
        </button>

        {/* Primary Navigation */}
        <nav className="flex-1 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/dashboard"}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all",
                  isActive
                    ? "bg-navy-800 text-white border border-navy-700/80 shadow-sm"
                    : "text-navy-200 hover:bg-navy-800/50 hover:text-white",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    className={cn(
                      "w-[18px] h-[18px] shrink-0 transition-colors",
                      isActive ? "text-accent-400" : "text-navy-300",
                    )}
                  />
                  <span className="truncate">{item.name}</span>
                  {isActive && (
                    <span className="ml-auto w-1.5 h-1.5 rounded-full bg-accent-500 shrink-0" />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Help & Support */}
        <div className="mt-6 pt-5 border-t border-navy-800/90">
          <p className="px-3 mb-3 text-[10px] font-black uppercase tracking-[0.2em] text-navy-300">
            Help &amp; Support
          </p>
          <div className="space-y-1">
            <button
              onClick={() => setShowShortcuts(true)}
              className="flex w-full items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold text-navy-200 hover:bg-navy-800/60 hover:text-white transition-all"
            >
              <Keyboard className="w-4 h-4 text-accent-400" />
              Keyboard Shortcuts
            </button>
            <NavLink
              to="/dashboard/contact"
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all",
                  isActive
                    ? "bg-navy-800 text-white"
                    : "text-navy-200 hover:bg-navy-800/60 hover:text-white",
                )
              }
            >
              <MessageSquare className="w-4 h-4 text-navy-300" />
              Contact Us
            </NavLink>
            <NavLink
              to="/dashboard/contact?subject=Report%20a%20Bug"
              className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold text-navy-200 hover:bg-navy-800/60 hover:text-rose-300 transition-all"
            >
              <Bug className="w-4 h-4 text-navy-300" />
              Report Bug
            </NavLink>
            <NavLink
              to="/dashboard/contact?subject=Request%20a%20Feature"
              className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold text-navy-200 hover:bg-navy-800/60 hover:text-accent-300 transition-all"
            >
              <Lightbulb className="w-4 h-4 text-navy-300" />
              Request Feature
            </NavLink>
            <NavLink
              to="/dashboard/privacy"
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all",
                  isActive
                    ? "bg-navy-800 text-white"
                    : "text-navy-200 hover:bg-navy-800/60 hover:text-white",
                )
              }
            >
              <ShieldCheck className="w-4 h-4 text-navy-300" />
              Privacy Policy
            </NavLink>
            <NavLink
              to="/dashboard/terms"
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all",
                  isActive
                    ? "bg-navy-800 text-white"
                    : "text-navy-200 hover:bg-navy-800/60 hover:text-white",
                )
              }
            >
              <FileText className="w-4 h-4 text-navy-300" />
              Terms of Service
            </NavLink>
          </div>
        </div>

        {/* User Profile & Logout */}
        <div className="mt-6 pt-5 border-t border-navy-800/90">
          <div className="flex items-center gap-3 mb-3 p-2.5 rounded-2xl bg-navy-800/70 border border-navy-700/60">
            {user.logoUrl ? (
              <img
                src={user.logoUrl}
                alt="Logo"
                className="w-9 h-9 rounded-xl object-contain bg-white border border-navy-700 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-accent-600 text-white flex items-center justify-center font-black text-sm shrink-0">
                {user.companyName?.charAt(0) || user.name.charAt(0)}
              </div>
            )}
            <div className="overflow-hidden flex-1">
              <p className="text-sm font-bold text-white truncate leading-tight">
                {user.name}
              </p>
              {user.referralCode && (
                <p className="text-[10px] font-bold text-navy-300 mt-0.5 flex items-center gap-1">
                  <span className="uppercase tracking-tighter">Code:</span>
                  <span className="text-accent-400 tracking-wider">{user.referralCode}</span>
                </p>
              )}
              <div className="flex items-center gap-1.5 mt-1 overflow-hidden">
                <span className="text-[8px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-wider bg-navy-700 text-navy-100 border border-navy-600">
                  {user.planType === 'business'
                    ? 'Business Pro'
                    : user.planType === 'basic'
                      ? 'Basic Plan'
                      : 'Free Starter'}
                </span>
                <span
                  className={cn(
                    "text-[8px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-wider",
                    user.subscriptionStatus === 'active'
                      ? "bg-accent-500/20 text-accent-300"
                      : user.subscriptionStatus === 'trial'
                        ? "bg-navy-700/90 text-navy-200 border border-navy-600"
                        : "bg-rose-500/20 text-rose-300",
                  )}
                >
                  {user.subscriptionStatus}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={logout}
            className="flex items-center gap-3 w-full px-3.5 py-2.5 text-navy-200 hover:text-rose-300 hover:bg-rose-500/15 rounded-xl transition-all"
          >
            <LogOut className="w-4 h-4" />
            <span className="text-sm font-bold">{t("common.logout")}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Nav (Navy Anchor) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-navy-950/95 backdrop-blur-md border-t border-navy-800 px-2 py-2.5 flex justify-around items-center z-50 shadow-[0_-8px_24px_rgba(7,20,38,0.2)] overflow-x-auto print:hidden">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/dashboard"}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center gap-1 min-w-[64px] py-1 transition-all",
                isActive ? "text-accent-400" : "text-navy-300 hover:text-white",
              )
            }
          >
            <item.icon className="w-5 h-5" />
            <span className="text-[9px] font-bold tracking-tight uppercase text-center leading-tight">
              {item.name}
            </span>
          </NavLink>
        ))}
      </nav>

      {/* 60% Off-White Main Content Workspace */}
      <main className="flex-1 lg:ml-64 p-4 lg:p-8 pb-24 lg:pb-10 min-h-screen flex flex-col min-w-0 bg-surface">
        {/* Subscription Alert Banner */}
        {(isExpired || (isAboutToExpire && !isExpired)) && (
          <div
            className={cn(
              "mb-6 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in slide-in-from-top-4 duration-500 print:hidden",
              isExpired
                ? "bg-rose-600 text-white shadow-lg shadow-rose-200/50"
                : "bg-navy-900 border border-navy-800 text-white shadow-md",
            )}
          >
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                  isExpired ? "bg-white/20" : "bg-navy-800 text-accent-400",
                )}
              >
                <CalendarCheck size={20} />
              </div>
              <div>
                <p className="text-sm font-black uppercase tracking-wider">
                  {isExpired
                    ? "Subscription Expired"
                    : `Subscription Expiring in ${daysLeft} Days`}
                </p>
                <p className="text-xs font-medium opacity-80">
                  {isExpired
                    ? "Access to premium features is currently blocked."
                    : "Renew now to avoid service interruption."}
                </p>
              </div>
            </div>
            <button
              onClick={() => navigate('/dashboard/pricing')}
              className={cn(
                "px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all active:scale-95 shrink-0",
                isExpired
                  ? "bg-white text-rose-600 hover:bg-slate-50"
                  : "bg-accent-600 text-white hover:bg-accent-700 shadow-lg shadow-accent-600/30",
              )}
            >
              Renew Now
            </button>
          </div>
        )}

        {/* Top actions bar on desktop */}
        <div className="hidden lg:flex items-center justify-between mb-6 print:hidden">
          <div className="flex items-center gap-2.5 text-xs font-bold text-slate-500">
            <span className="px-3 py-1 rounded-full bg-navy-900 text-white font-black uppercase tracking-wider text-[10px]">
              {user.companyName || 'BillScale'}
            </span>
            <span className="text-slate-400">•</span>
            <span className="text-navy-700 font-semibold">{user.businessType || 'Retail'}</span>
          </div>
          <div className="flex items-center gap-3">
            {!isContractor && can('sales', 'create') && (
              <button
                onClick={handleOpenNewSale}
                className="group relative px-4 py-2 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-[11px] font-black uppercase tracking-wider shadow-[0_10px_24px_-6px_rgba(234,88,12,0.55)] hover:shadow-[0_14px_28px_-4px_rgba(234,88,12,0.7)] hover:-translate-y-0.5 flex items-center gap-1.5 transition-all active:scale-95"
              >
                <Plus size={14} className="group-hover:rotate-90 transition-transform duration-300" />
                New Sale
              </button>
            )}
            <OrderNotifications />
          </div>
        </div>

        {/* Mobile Header (Navy Strip) */}
        <header className="lg:hidden flex items-center justify-between mb-5 bg-navy-900 text-white px-4 py-3 rounded-2xl shadow-md border border-navy-800 print:hidden">
          <div
            className="flex items-center gap-2.5 cursor-pointer"
            onClick={() => navigate("/")}
          >
            <div className="w-8 h-8 bg-accent-600 rounded-lg flex items-center justify-center text-white text-xs font-black">
              B
            </div>
            <span className="font-black text-white tracking-tight">
              Bill<span className="text-accent-400">Scale</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <OrderNotifications />
            <button
              onClick={logout}
              className="p-2 text-navy-200 hover:text-rose-300 rounded-lg"
              aria-label="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>

        {/* Global Floating Right-Side New Sale Button (All Screens) */}
        {!isContractor && can('sales', 'create') && (
          <div className="fixed right-4 sm:right-6 bottom-[164px] lg:bottom-[108px] z-[55] print:hidden">
            <span className="pointer-events-none absolute -inset-1 rounded-full bg-accent-500/30 animate-ping opacity-75" />
            <button
              type="button"
              onClick={handleOpenNewSale}
              className="group relative flex items-center gap-2 pl-3.5 pr-4 sm:pl-4 sm:pr-5 py-3 sm:py-3.5 rounded-full bg-gradient-to-r from-accent-600 to-accent-500 hover:from-accent-700 hover:to-accent-600 text-white font-black uppercase tracking-wider text-[11px] shadow-[0_14px_32px_-4px_rgba(234,88,12,0.7)] hover:shadow-[0_18px_40px_-4px_rgba(234,88,12,0.85)] hover:-translate-y-1 transition-all duration-300 active:scale-95 border border-white/25"
              title="Create New Sale (Alt + S)"
            >
              <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <Plus size={15} className="group-hover:rotate-90 transition-transform duration-300" />
              </span>
              <span>{t("billing.new_sale") || "New Sale"}</span>
            </button>
          </div>
        )}

        <div className="print:hidden">
          <AIAssistant />
        </div>
      </main>

      {/* Keyboard Shortcuts Modal */}
      {showShortcuts && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-6 bg-navy-900 text-white">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-navy-800 border border-navy-700 text-accent-400 flex items-center justify-center">
                  <Keyboard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black">Keyboard Shortcuts</h3>
                  <p className="text-xs text-navy-200">Navigate faster using your keyboard</p>
                </div>
              </div>
              <button
                onClick={() => setShowShortcuts(false)}
                className="p-2 text-navy-200 hover:text-white hover:bg-navy-800 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <div className="space-y-3">
                {[
                  { key: 'Alt + S', desc: 'Create Sales Invoice' },
                  { key: 'Alt + P', desc: 'Create Purchase Invoice' },
                  { key: 'Alt + I', desc: 'Go to Inventory' },
                  { key: 'Alt + C', desc: 'Go to Customers' },
                  { key: 'Alt + D', desc: 'Go to Dashboard' },
                  { key: 'Alt + R', desc: 'Go to Reports' },
                  { key: 'Alt + K', desc: 'Show this Menu' },
                ].map((shortcut) => (
                  <div
                    key={shortcut.key}
                    className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0"
                  >
                    <span className="text-sm font-semibold text-navy-900">{shortcut.desc}</span>
                    <kbd className="px-2.5 py-1 bg-surface-100 border border-slate-200 rounded-lg text-xs font-bold text-navy-800 font-mono shadow-sm">
                      {shortcut.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-4 bg-surface-50 text-center border-t border-slate-100">
              <p className="text-[11px] font-medium text-slate-500">
                Mac users can use{' '}
                <kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded shadow-sm mx-0.5">
                  Option
                </kbd>{' '}
                instead of Alt
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Layout;
