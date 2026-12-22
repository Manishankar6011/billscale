import React from "react";
import { useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  Package,
  Menu,
  X,
  Zap,
  ArrowRight,
  PlayCircle,
  Star,
  CheckCircle2,
  LineChart,
  BookOpen,
  Globe,
  ShieldCheck,
  Receipt,
  TrendingUp,
  Plus,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import SEO from "../components/SEO";

const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const Landing = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  const [showVideo, setShowVideo] = React.useState(false);

  React.useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const changeLanguage = (lng: string) => {
    i18n.changeLanguage(lng);
  };

  const features = [
    {
      icon: Zap,
      title: t("landing.ultra_fast_billing"),
      description: t("landing.billing_desc"),
      featured: true,
    },
    {
      icon: Package,
      title: t("landing.smart_inventory"),
      description: t("landing.inventory_desc"),
      featured: false,
    },
    {
      icon: Globe,
      title: t("landing.digital_catalog"),
      description: t("landing.digital_catalog_desc"),
      featured: false,
    },
    {
      icon: ShieldCheck,
      title: t("landing.staff_rbac"),
      description: t("landing.staff_rbac_desc"),
      featured: false,
    },
    {
      icon: BookOpen,
      title: t("landing.customer_ledger"),
      description: t("landing.customer_ledger_desc"),
      featured: false,
    },
    {
      icon: LineChart,
      title: t("landing.analytics_reports"),
      description: t("landing.analytics_reports_desc"),
      featured: false,
    },
  ];

  const steps = [
    {
      title: t("landing.step1_title"),
      description: t("landing.step1_desc"),
      icon: "01",
    },
    {
      title: t("landing.step2_title"),
      description: t("landing.step2_desc"),
      icon: "02",
    },
    {
      title: t("landing.step3_title"),
      description: t("landing.step3_desc"),
      icon: "03",
    },
  ];

  return (
    <div className="min-h-screen bg-surface text-navy-900 font-['Inter'] selection:bg-accent-100 selection:text-accent-900 overflow-x-hidden">
      <SEO />

      {/* Header / Nav */}
      <nav
        className={cn(
          "fixed top-0 w-full z-50 transition-all duration-300",
          scrolled
            ? "bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-sm py-3.5"
            : "bg-surface/80 backdrop-blur-md py-5",
        )}
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-6 flex items-center justify-between">
          <div
            className="flex items-center gap-2.5 group cursor-pointer"
            onClick={() => navigate("/")}
          >
            <div className="w-10 h-10 bg-navy-900 rounded-xl flex items-center justify-center text-white shadow-md group-hover:bg-accent-600 transition-colors duration-300">
              <span className="text-lg font-black">B</span>
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-black tracking-tight text-navy-900 leading-none">
                Bill<span className="text-accent-600">Scale</span>
              </span>
              <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400 mt-0.5">
                Billing Software
              </span>
            </div>
          </div>

          {/* Desktop Menu */}
          <div className="hidden md:flex items-center gap-8">
            <div className="flex items-center gap-7 text-sm font-bold text-slate-600">
              <a
                href="#features"
                className="hover:text-navy-900 transition-colors"
              >
                {t("landing.features_link")}
              </a>
              <a
                href="#how-it-works"
                className="hover:text-navy-900 transition-colors"
              >
                {t("landing.how_it_works")}
              </a>
              <Link
                to="/pricing"
                className="hover:text-navy-900 transition-colors"
              >
                {t("landing.pricing")}
              </Link>
            </div>

            <div className="h-5 w-px bg-slate-200" />

            <div className="flex items-center gap-4">
              {/* Language Switcher */}
              <div className="flex items-center gap-1 bg-navy-50 border border-navy-100 p-1 rounded-xl">
                <button
                  onClick={() => changeLanguage("en")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[10px] font-black transition-all",
                    i18n.language === "en"
                      ? "bg-navy-900 text-white shadow-sm"
                      : "text-navy-700 hover:text-navy-900",
                  )}
                >
                  EN
                </button>
                <button
                  onClick={() => changeLanguage("hi")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[10px] font-black transition-all",
                    i18n.language === "hi"
                      ? "bg-navy-900 text-white shadow-sm"
                      : "text-navy-700 hover:text-navy-900",
                  )}
                >
                  हिन्दी
                </button>
              </div>

              <div className="flex items-center gap-3">
                {user ? (
                  <button
                    onClick={() => navigate("/dashboard")}
                    className="px-6 py-2.5 bg-accent-600 text-white rounded-xl text-xs font-black uppercase tracking-wider hover:bg-accent-700 transition-all shadow-lg shadow-accent-600/25"
                  >
                    {t("common.dashboard")}
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => navigate("/login")}
                      className="px-4 py-2 text-sm font-extrabold text-navy-900 hover:text-accent-600 transition-colors"
                    >
                      {t("common.login")}
                    </button>
                    <button
                      onClick={() => navigate("/register")}
                      className="px-6 py-2.5 bg-accent-600 text-white rounded-xl text-xs font-black uppercase tracking-wider hover:bg-accent-700 transition-all shadow-[0_10px_20px_-6px_rgba(234,88,12,0.45)] active:scale-[0.98]"
                    >
                      {t("common.get_started")}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Toggle */}
          <button
            className="md:hidden p-2 rounded-xl bg-navy-50 text-navy-900 border border-navy-100"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label="Toggle Menu"
          >
            {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {/* Mobile Menu (30% Navy Drawer) */}
        {isMenuOpen && (
          <div className="md:hidden fixed inset-0 bg-navy-950 text-white z-50 p-6 flex flex-col animate-in fade-in duration-200">
            <div className="flex justify-between items-center mb-10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-accent-600 rounded-xl flex items-center justify-center text-white font-black">
                  B
                </div>
                <span className="text-xl font-black tracking-tight">
                  Bill<span className="text-accent-400">Scale</span>
                </span>
              </div>
              <button
                onClick={() => setIsMenuOpen(false)}
                className="p-2 rounded-xl bg-navy-800 text-white"
                aria-label="Close Menu"
              >
                <X size={24} />
              </button>
            </div>

            <div className="flex flex-col gap-5 text-xl font-black mb-10">
              <a
                href="#features"
                onClick={() => setIsMenuOpen(false)}
                className="py-2 border-b border-navy-800 hover:text-accent-400 transition-colors"
              >
                {t("landing.features_link")}
              </a>
              <a
                href="#how-it-works"
                onClick={() => setIsMenuOpen(false)}
                className="py-2 border-b border-navy-800 hover:text-accent-400 transition-colors"
              >
                {t("landing.how_it_works")}
              </a>
              <button
                type="button"
                onClick={() => {
                  navigate("/pricing");
                  setIsMenuOpen(false);
                }}
                className="py-2 border-b border-navy-800 text-left hover:text-accent-400 transition-colors"
              >
                {t("landing.pricing")}
              </button>

              {/* Mobile Language Switcher */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={() => {
                    changeLanguage("en");
                    setIsMenuOpen(false);
                  }}
                  className={cn(
                    "px-4 py-2 rounded-xl text-sm font-black border",
                    i18n.language === "en"
                      ? "bg-accent-600 border-accent-500 text-white"
                      : "bg-navy-900 border-navy-700 text-navy-200",
                  )}
                >
                  English
                </button>
                <button
                  onClick={() => {
                    changeLanguage("hi");
                    setIsMenuOpen(false);
                  }}
                  className={cn(
                    "px-4 py-2 rounded-xl text-sm font-black border",
                    i18n.language === "hi"
                      ? "bg-accent-600 border-accent-500 text-white"
                      : "bg-navy-900 border-navy-700 text-navy-200",
                  )}
                >
                  हिन्दी
                </button>
              </div>
            </div>

            <div className="mt-auto flex flex-col gap-3">
              {user ? (
                <button
                  onClick={() => {
                    navigate("/dashboard");
                    setIsMenuOpen(false);
                  }}
                  className="w-full py-4 bg-accent-600 text-white rounded-2xl font-black uppercase tracking-wider text-sm"
                >
                  {t("common.dashboard")}
                </button>
              ) : (
                <>
                  <button
                    onClick={() => {
                      navigate("/login");
                      setIsMenuOpen(false);
                    }}
                    className="w-full py-4 bg-navy-800 border border-navy-700 text-white rounded-2xl font-black"
                  >
                    {t("common.login")}
                  </button>
                  <button
                    onClick={() => {
                      navigate("/register");
                      setIsMenuOpen(false);
                    }}
                    className="w-full py-4 bg-accent-600 text-white rounded-2xl font-black shadow-xl shadow-accent-900/40"
                  >
                    {t("landing.get_started_free")}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </nav>

      {/* Hero Section: 60% Off-White Canvas + 30% Navy POS Preview Card + 10% Orange CTA */}
      <section className="relative pt-28 md:pt-36 pb-16 md:pb-24 px-5 sm:px-6 overflow-hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Hero Copy (60% off-white space) */}
          <div className="lg:col-span-7 text-center lg:text-left space-y-7 max-w-2xl mx-auto lg:mx-0">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-navy-50 rounded-full border border-navy-100 text-navy-800 text-[11px] font-black uppercase tracking-[0.16em] animate-in fade-in slide-in-from-bottom-4 duration-700">
              <Star size={14} className="fill-accent-500 text-accent-500" />
              {t("landing.hero_tagline")}
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl xl:text-[4rem] font-black text-navy-900 tracking-[-0.03em] leading-[1.06] animate-in fade-in slide-in-from-bottom-6 duration-700">
              {t("landing.hero_title_part1")}{" "}
              <span className="text-accent-600">
                {t("landing.hero_highlight", { defaultValue: "Billing" })}
              </span>{" "}
              {t("landing.hero_title_part2")}
            </h1>

            <p className="text-base sm:text-lg text-slate-600 font-medium leading-relaxed max-w-xl mx-auto lg:mx-0 animate-in fade-in slide-in-from-bottom-8 duration-700">
              {t("landing.hero_subtitle")}
            </p>

            {/* Primary 10% Orange Accent CTA + Secondary Navy Outline */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2 animate-in fade-in slide-in-from-bottom-10 duration-700">
              <button
                onClick={() => navigate(user ? "/dashboard" : "/register")}
                className="w-full sm:w-auto px-8 py-4 bg-accent-600 hover:bg-accent-700 text-white rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm shadow-[0_14px_30px_-8px_rgba(234,88,12,0.5)] hover:shadow-[0_18px_36px_-8px_rgba(234,88,12,0.6)] hover:-translate-y-0.5 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5"
              >
                {user ? t("common.dashboard") : t("landing.get_started_free")}
                <ArrowRight size={18} />
              </button>
              <button
                onClick={() => setShowVideo(true)}
                className="w-full sm:w-auto px-7 py-4 bg-white text-navy-900 rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm border border-navy-100 hover:border-navy-200 hover:bg-navy-50/60 transition-all shadow-sm flex items-center justify-center gap-2.5"
              >
                <PlayCircle size={18} className="text-accent-600" />
                {t("landing.view_demo")}
              </button>
            </div>

            {!user && (
              <div className="flex items-center justify-center lg:justify-start gap-2 text-xs font-semibold text-slate-500">
                <Sparkles size={14} className="text-accent-600" />
                <span>Quick access with Google One Tap or</span>
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="text-navy-900 font-extrabold underline decoration-accent-500 underline-offset-4 hover:text-accent-600 transition-colors"
                >
                  Sign in here
                </button>
              </div>
            )}

            {/* Stats Row */}
            <div className="flex items-center justify-center lg:justify-start gap-8 pt-4 border-t border-slate-200/80 max-w-md mx-auto lg:mx-0">
              <div>
                <span className="text-2xl font-black text-navy-900 block">24/7</span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  {t("landing.support")}
                </span>
              </div>
              <div className="w-px h-9 bg-slate-200" />
              <div>
                <span className="text-2xl font-black text-navy-900 block">99.9%</span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  {t("landing.uptime")}
                </span>
              </div>
              <div className="w-px h-9 bg-slate-200" />
              <div>
                <span className="text-2xl font-black text-navy-900 block">100%</span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  {t("landing.secure")}
                </span>
              </div>
            </div>
          </div>

          {/* Right Hero Card: 30% Navy Blue Live Billing UI Preview */}
          <div className="lg:col-span-5 relative animate-in fade-in slide-in-from-right-10 duration-700">
            <div className="relative bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white rounded-[2rem] p-6 sm:p-7 shadow-[0_30px_70px_-20px_rgba(11,31,58,0.45)] border border-navy-700/70 overflow-hidden">
              <div className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-accent-500/15 blur-3xl pointer-events-none" />

              {/* Top Mock App Header */}
              <div className="relative z-10 flex items-center justify-between pb-5 border-b border-navy-700/70">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-accent-600 flex items-center justify-center font-black text-sm">
                    B
                  </div>
                  <div>
                    <p className="text-sm font-black leading-none">BillScale POS</p>
                    <p className="text-[10px] text-navy-200 mt-0.5">Live Counter Preview</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(user ? "/dashboard/sales" : "/register")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-[10px] font-black uppercase tracking-wider shadow-md transition-colors"
                >
                  <Plus size={12} />
                  New Sale
                </button>
              </div>

              {/* Navy Shade KPI Cards */}
              <div className="relative z-10 grid grid-cols-2 gap-3 my-5">
                <div className="p-4 rounded-2xl bg-navy-800/90 border border-navy-700/80">
                  <div className="flex items-center justify-between text-navy-200 text-[10px] font-bold uppercase tracking-wider">
                    <span>Today&apos;s Billing</span>
                    <TrendingUp size={14} className="text-accent-400" />
                  </div>
                  <p className="text-2xl font-black text-white mt-1.5">₹48,920</p>
                  <p className="text-[11px] text-accent-400 font-bold mt-1">
                    +18% vs yesterday
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-navy-800/90 border border-navy-700/80">
                  <div className="flex items-center justify-between text-navy-200 text-[10px] font-bold uppercase tracking-wider">
                    <span>GST Invoices</span>
                    <Receipt size={14} className="text-accent-400" />
                  </div>
                  <p className="text-2xl font-black text-white mt-1.5">36 Bills</p>
                  <p className="text-[11px] text-navy-200 font-semibold mt-1">
                    A4 &amp; Thermal Ready
                  </p>
                </div>
              </div>

              {/* Recent Invoices Preview */}
              <div className="relative z-10 rounded-2xl bg-navy-950/60 border border-navy-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-navy-300">
                    Recent GST Bills
                  </span>
                  <span className="text-[10px] font-bold text-accent-400">
                    Auto WhatsApp Share
                  </span>
                </div>

                {[
                  { id: "#INV-2048", party: "Sharma Hardware", amt: "₹12,450", status: "Paid" },
                  { id: "#INV-2047", party: "City Medicals", amt: "₹6,820", status: "UPI" },
                  { id: "#INV-2046", party: "Gupta Kirana", amt: "₹4,190", status: "Paid" },
                ].map((bill) => (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between py-2 border-b border-navy-800/80 last:border-0 text-xs"
                  >
                    <div>
                      <p className="font-bold text-white">{bill.party}</p>
                      <p className="text-[10px] text-navy-300 font-medium">{bill.id}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-black text-white">{bill.amt}</p>
                      <span className="inline-block px-2 py-0.5 rounded-full bg-accent-600/20 text-accent-300 text-[9px] font-bold uppercase">
                        {bill.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid (60% Off-White Canvas + Crisp White & Navy Cards) */}
      <section id="features" className="py-20 md:py-28 px-5 sm:px-6 bg-white border-y border-slate-200/70">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-3">
            <span className="inline-block px-3.5 py-1 rounded-full bg-accent-50 border border-accent-200 text-[10px] font-black text-accent-700 uppercase tracking-[0.22em]">
              {t("landing.features_tag")}
            </span>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-navy-900 tracking-tight">
              {t("landing.features_title")}
            </h2>
            <p className="text-base sm:text-lg text-slate-600 font-medium">
              {t("landing.features_desc")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, idx) => (
              <div
                key={idx}
                className={cn(
                  "group p-7 rounded-3xl border transition-all duration-300",
                  feature.featured
                    ? "bg-navy-900 text-white border-navy-800 shadow-xl shadow-navy-900/15"
                    : "bg-surface-50 border-slate-200/80 hover:bg-white hover:border-navy-200 hover:shadow-xl hover:shadow-navy-900/5",
                )}
              >
                <div
                  className={cn(
                    "w-12 h-12 rounded-2xl flex items-center justify-center mb-6 transition-transform duration-300 group-hover:scale-105",
                    feature.featured
                      ? "bg-accent-600 text-white shadow-lg shadow-accent-600/30"
                      : "bg-navy-900 text-accent-400",
                  )}
                >
                  <feature.icon className="w-6 h-6" />
                </div>
                <h3
                  className={cn(
                    "text-xl font-black mb-2.5",
                    feature.featured ? "text-white" : "text-navy-900",
                  )}
                >
                  {feature.title}
                </h3>
                <p
                  className={cn(
                    "text-sm font-medium leading-relaxed mb-5",
                    feature.featured ? "text-navy-200" : "text-slate-600",
                  )}
                >
                  {feature.description}
                </p>
                <button
                  type="button"
                  onClick={() => navigate(user ? "/dashboard" : "/register")}
                  className={cn(
                    "inline-flex items-center gap-1.5 font-black text-xs uppercase tracking-wider transition-colors",
                    feature.featured
                      ? "text-accent-400 hover:text-accent-300"
                      : "text-navy-800 group-hover:text-accent-600",
                  )}
                >
                  {t("landing.learn_more")} <ChevronRight size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it Works: 60% Off-White Left + 30% Navy CTA Card Right */}
      <section id="how-it-works" className="py-20 md:py-28 px-5 sm:px-6 bg-surface">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            <div className="space-y-9">
              <div className="space-y-3 text-center lg:text-left">
                <span className="inline-block text-[11px] font-black text-accent-600 uppercase tracking-[0.25em]">
                  {t("landing.process_tag")}
                </span>
                <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-navy-900 tracking-tight leading-tight">
                  {t("landing.process_title")}
                </h2>
                <p className="text-base sm:text-lg text-slate-600 font-medium max-w-xl mx-auto lg:mx-0">
                  {t("landing.process_desc")}
                </p>
              </div>

              <div className="space-y-5">
                {steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="flex gap-5 p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm group hover:border-navy-200 transition-all"
                  >
                    <div className="w-12 h-12 bg-navy-900 text-white rounded-xl flex items-center justify-center font-black text-lg shrink-0 group-hover:bg-accent-600 transition-colors duration-300">
                      {step.icon}
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-lg font-black text-navy-900 tracking-tight">
                        {step.title}
                      </h3>
                      <p className="text-sm text-slate-600 font-medium leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 30% Navy Card with 10% Orange Accent Button */}
            <div className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white rounded-[2.25rem] p-9 sm:p-12 lg:p-14 relative overflow-hidden shadow-2xl border border-navy-700/70">
              <div className="absolute -bottom-16 -right-16 w-64 h-64 rounded-full bg-accent-500/15 blur-3xl pointer-events-none" />
              <div className="relative z-10 space-y-6">
                <div className="w-14 h-14 bg-navy-800 border border-navy-700 rounded-2xl flex items-center justify-center shadow-inner">
                  <CheckCircle2 className="text-accent-400 w-7 h-7" />
                </div>
                <h3 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight">
                  {t("landing.cta_title")}
                </h3>
                <p className="text-base text-navy-200 font-medium leading-relaxed">
                  {t("landing.cta_desc")}
                </p>
                <div className="pt-2">
                  <button
                    onClick={() => navigate(user ? "/dashboard" : "/register")}
                    className="px-8 py-4 bg-accent-600 hover:bg-accent-700 text-white rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm transition-all shadow-[0_12px_28px_-6px_rgba(234,88,12,0.5)] inline-flex items-center gap-2.5"
                  >
                    {user ? t("common.dashboard") : t("landing.start_trial")}
                    <ArrowRight size={17} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner (30% Navy + 10% Orange Accent) */}
      <section className="py-16 md:py-20 px-5 sm:px-6 bg-white border-t border-slate-200/70">
        <div className="max-w-5xl mx-auto bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 rounded-[2.5rem] p-10 sm:p-14 md:p-16 text-center text-white relative overflow-hidden shadow-[0_30px_80px_-20px_rgba(11,31,58,0.4)] border border-navy-700/60">
          <div className="absolute top-[-20%] right-[-10%] w-[280px] h-[280px] bg-accent-500/15 rounded-full blur-[90px]" />
          <div className="absolute bottom-[-20%] left-[-10%] w-[280px] h-[280px] bg-navy-500/20 rounded-full blur-[90px]" />

          <div className="relative z-10 max-w-2xl mx-auto space-y-6">
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight leading-tight">
              {t("landing.growth_journey")}
            </h2>
            <p className="text-navy-200 text-base sm:text-lg font-medium">
              {t("landing.no_card_req")}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-3">
              <button
                onClick={() => navigate(user ? "/dashboard" : "/register")}
                className="w-full sm:w-auto px-9 py-4 bg-accent-600 hover:bg-accent-700 text-white rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm transition-all shadow-[0_12px_28px_-6px_rgba(234,88,12,0.5)]"
              >
                {user ? t("common.dashboard") : t("landing.create_account")}
              </button>
              <button
                onClick={() => navigate("/contact")}
                className="w-full sm:w-auto px-9 py-4 bg-navy-800 hover:bg-navy-700 border border-navy-600 text-white rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm transition-all"
              >
                {t("landing.talk_sales")}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer (Deep Navy Anchor) */}
      <footer className="py-16 bg-navy-950 text-white">
        <div className="max-w-7xl mx-auto px-5 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-14">
            <div className="col-span-1 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-accent-600 rounded-xl flex items-center justify-center text-white font-black">
                  B
                </div>
                <span className="text-xl font-black tracking-tight text-white">
                  Bill<span className="text-accent-400">Scale</span>
                </span>
              </div>
              <p className="text-navy-200 text-sm font-medium leading-relaxed">
                {t("landing.footer_desc")}
              </p>
              <p className="text-[11px] font-black uppercase tracking-widest text-accent-400">
                A TechMani System Product
              </p>
            </div>

            <div>
              <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-navy-300 mb-5">
                {t("landing.product")}
              </h4>
              <ul className="space-y-3">
                <li>
                  <Link
                    to="/pricing"
                    className="text-navy-100 hover:text-accent-400 text-sm font-semibold transition-colors block"
                  >
                    {t("landing.pricing")}
                  </Link>
                </li>
                <li>
                  <a
                    href="#features"
                    className="text-navy-100 hover:text-accent-400 text-sm font-semibold transition-colors block"
                  >
                    {t("landing.features_link")}
                  </a>
                </li>
                <li>
                  <Link
                    to="/register"
                    className="text-navy-100 hover:text-accent-400 text-sm font-semibold transition-colors block"
                  >
                    {t("common.register")}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-navy-300 mb-5">
                {t("landing.support_label")}
              </h4>
              <ul className="space-y-3">
                <li>
                  <Link
                    to="/contact"
                    className="text-navy-100 hover:text-accent-400 text-sm font-semibold transition-colors block"
                  >
                    {t("landing.contact_us")}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/contact?subject=Report%20a%20Bug"
                    className="text-navy-100 hover:text-accent-400 text-sm font-semibold transition-colors block"
                  >
                    {t("landing.report_bug")}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/contact?subject=Request%20a%20Feature"
                    className="text-navy-100 hover:text-accent-400 text-sm font-semibold transition-colors block"
                  >
                    {t("landing.request_feature")}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-navy-300 mb-5">
                {t("landing.legal")}
              </h4>
              <ul className="space-y-3">
                <li>
                  <Link
                    to="/privacy"
                    className="text-navy-100 hover:text-accent-400 text-sm font-semibold transition-colors block"
                  >
                    {t("landing.privacy_policy")}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/terms"
                    className="text-navy-100 hover:text-accent-400 text-sm font-semibold transition-colors block"
                  >
                    {t("landing.terms_service")}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-navy-800 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-navy-300 text-[11px] font-bold uppercase tracking-widest">
              &copy; {new Date().getFullYear()} BillScale by TechMani System. All rights reserved.
            </p>
            <span className="text-[11px] font-bold uppercase tracking-widest text-accent-400">
              {t("landing.made_in_india")}
            </span>
          </div>
        </div>
      </footer>

      {/* Video Modal */}
      <AnimatePresence>
        {showVideo && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowVideo(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-10 bg-navy-950/90 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-5xl aspect-video bg-black rounded-3xl overflow-hidden shadow-2xl border border-navy-700"
            >
              <button
                onClick={() => setShowVideo(false)}
                className="absolute top-4 right-4 z-10 p-2 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors backdrop-blur-md"
                aria-label="Close Video"
              >
                <X size={24} />
              </button>
              <iframe
                src="https://www.youtube.com/embed/Oo-anzrFgug?autoplay=1&mute=0"
                title="BillScale Demo"
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Landing;
