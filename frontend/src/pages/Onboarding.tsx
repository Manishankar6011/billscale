import React, { useState } from 'react';
import {
    Building2,
    Store,
    Stethoscope,
    Truck,
    Factory,
    HardHat,
    Hammer,
    Briefcase,
    Layers,
    Phone,
    Gift,
    ArrowRight,
    Loader2,
    Sparkles,
    Receipt,
    ShieldCheck,
    LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import AuthShell, { type AuthHighlight } from '../components/AuthShell';
import SEO from '../components/SEO';

const BUSINESS_TYPES = [
    { value: 'Retail', label: 'Retail / Kirana', icon: Store },
    { value: 'Medical', label: 'Pharmacy / Medical', icon: Stethoscope },
    { value: 'Wholesale', label: 'Wholesale / Trade', icon: Truck },
    { value: 'Factory', label: 'Manufacturing', icon: Factory },
    { value: 'Construction', label: 'Hardware / Cement', icon: Hammer },
    { value: 'Contractor', label: 'Contractor / Builder', icon: HardHat },
    { value: 'Services', label: 'Services / Agency', icon: Briefcase },
    { value: 'Other', label: 'Other Business', icon: Layers },
];

const ONBOARDING_HIGHLIGHTS: AuthHighlight[] = [
    {
        icon: Sparkles,
        title: 'Tailored to Your Business Type',
        desc: 'BillScale adapts invoice fields, inventory units, and modules for your industry.',
    },
    {
        icon: Receipt,
        title: '7-Day Free Trial Unlocked',
        desc: 'Start creating GST invoices, tracking stock, and sharing WhatsApp bills immediately.',
    },
    {
        icon: ShieldCheck,
        title: 'Change Anytime in Settings',
        desc: 'Add GSTIN, bank UPI QR, logo, and staff permissions whenever you are ready.',
    },
];

const Onboarding: React.FC = () => {
    const { user, completeOnboarding, logout } = useAuth();
    const { showToast } = useToast();

    const defaultPlaceholderName =
        user?.companyName && !user.companyName.endsWith("'s Business")
            ? user.companyName
            : '';

    const [companyName, setCompanyName] = useState(defaultPlaceholderName);
    const [businessType, setBusinessType] = useState(user?.businessType || 'Retail');
    const [phone, setPhone] = useState(user?.phone || '');
    const [referralCode, setReferralCode] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!companyName.trim()) {
            showToast('Please enter your business or shop name', 'error');
            return;
        }
        setLoading(true);
        try {
            await completeOnboarding({
                companyName: companyName.trim(),
                businessType,
                phone: phone.trim() || undefined,
                referralCode: referralCode.trim() || undefined,
            });
            showToast('Business setup complete! Welcome to BillScale.', 'success');
        } catch (error: any) {
            showToast(error.response?.data?.message || 'Could not save business details', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleSkip = async () => {
        setLoading(true);
        try {
            await completeOnboarding({ skip: true });
        } catch (error: any) {
            showToast(error.response?.data?.message || 'Could not continue', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell
            badgeText="Almost Ready • 1 Quick Step"
            headline="Personalize BillScale for your shop."
            subheadline="Tell us your business name and category so we can configure your billing workspace."
            highlights={ONBOARDING_HIGHLIGHTS}
            footerLeft="Instant Workspace Setup"
            mobileTag="Setup"
            topRightLabel="Step 2 of 2"
            maxWidthClass="max-w-lg"
        >
            <SEO
                title="Complete Business Setup - BillScale"
                description="Set up your business name and category on BillScale."
                path="/onboarding"
            />

            {/* Signed-in Google Profile Pill */}
            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-navy-50 border border-navy-100 mb-6">
                {user?.avatar ? (
                    <img
                        src={user.avatar}
                        alt={user.name}
                        className="w-10 h-10 rounded-xl object-cover border border-navy-200 shrink-0"
                    />
                ) : (
                    <div className="w-10 h-10 rounded-xl bg-navy-900 text-white flex items-center justify-center font-black text-sm shrink-0">
                        {user?.name?.charAt(0)?.toUpperCase() || 'B'}
                    </div>
                )}
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-navy-900 truncate">
                        Welcome, {user?.name || 'Business Owner'}!
                    </p>
                    <p className="text-xs text-slate-500 font-medium truncate">
                        {user?.email}
                    </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-accent-50 border border-accent-200 text-accent-700 text-[10px] font-bold shrink-0">
                    Google Verified
                </span>
            </div>

            <div className="mb-5">
                <h2 className="text-2xl font-black text-navy-900 tracking-tight">
                    Tell us about your business
                </h2>
                <p className="text-sm text-slate-500 font-medium mt-1">
                    This appears on your GST invoices and online catalog.
                </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
                {/* Business Name */}
                <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                        Business / Shop Name *
                    </label>
                    <div className="relative">
                        <Building2
                            size={16}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        <input
                            type="text"
                            autoFocus
                            required
                            className="w-full pl-10 pr-4 py-3.5 rounded-xl bg-surface-50 border border-slate-200 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all"
                            placeholder="e.g. Sharma Traders / City Medicals"
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                        />
                    </div>
                </div>

                {/* Business Type Selector */}
                <div className="space-y-2">
                    <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                        Business Type *
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                        {BUSINESS_TYPES.map((bt) => {
                            const Icon = bt.icon;
                            const isSelected = businessType === bt.value;
                            return (
                                <button
                                    key={bt.value}
                                    type="button"
                                    onClick={() => setBusinessType(bt.value)}
                                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all ${
                                        isSelected
                                            ? 'border-accent-500 bg-accent-50 text-navy-900 shadow-sm ring-2 ring-accent-500/15'
                                            : 'border-slate-200 bg-surface-50 text-slate-600 hover:border-navy-200 hover:bg-white'
                                    }`}
                                >
                                    <div
                                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                            isSelected
                                                ? 'bg-accent-600 text-white'
                                                : 'bg-white text-navy-700 border border-slate-200'
                                        }`}
                                    >
                                        <Icon size={14} />
                                    </div>
                                    <span className="text-xs font-bold leading-tight truncate">
                                        {bt.label}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Optional Phone & Referral Code */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                        <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                            Phone <span className="text-slate-400 font-semibold normal-case">(Optional)</span>
                        </label>
                        <div className="relative">
                            <Phone
                                size={15}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                            />
                            <input
                                type="tel"
                                className="w-full pl-10 pr-4 py-3 rounded-xl bg-surface-50 border border-slate-200 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all"
                                placeholder="+91 98765 43210"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                            Referral Code <span className="text-slate-400 font-semibold normal-case">(Optional)</span>
                        </label>
                        <div className="relative">
                            <Gift
                                size={15}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                            />
                            <input
                                type="text"
                                className="w-full pl-10 pr-4 py-3 rounded-xl bg-surface-50 border border-slate-200 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all"
                                placeholder="e.g. BILL100"
                                value={referralCode}
                                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                            />
                        </div>
                    </div>
                </div>

                {/* 10% Orange Accent Primary CTA */}
                <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 px-6 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-xs font-black uppercase tracking-[0.16em] shadow-[0_12px_24px_-6px_rgba(234,88,12,0.45)] hover:shadow-[0_16px_28px_-6px_rgba(234,88,12,0.55)] active:scale-[0.99] transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                    {loading ? (
                        <Loader2 size={15} className="animate-spin" />
                    ) : (
                        <>
                            <span>Complete Setup & Start Billing</span>
                            <ArrowRight size={15} />
                        </>
                    )}
                </button>

                <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={handleSkip}
                        className="py-2 text-xs font-bold text-slate-400 hover:text-navy-800 transition-colors"
                    >
                        Skip for now (use default settings)
                    </button>

                    <button
                        type="button"
                        disabled={loading}
                        onClick={logout}
                        className="inline-flex items-center gap-1.5 py-2 text-xs font-bold text-rose-500 hover:text-rose-600 transition-colors shrink-0"
                    >
                        <LogOut size={13} />
                        Switch Account
                    </button>
                </div>
            </form>
        </AuthShell>
    );
};

export default Onboarding;
