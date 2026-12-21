import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { NavLink, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Building2,
    User as UserIcon,
    Mail,
    Lock,
    Eye,
    EyeOff,
    Briefcase,
    Gift,
    Zap,
    Package,
    Store,
    Loader2,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import SEO from '../components/SEO';
import AuthShell, { type AuthHighlight } from '../components/AuthShell';
import GoogleSignInBox from '../components/GoogleSignInBox';
import { getStoredAttribution } from '../utils/analytics';

const REGISTER_HIGHLIGHTS: AuthHighlight[] = [
    {
        icon: Zap,
        title: 'Start Billing in 60 Seconds',
        desc: '7-day free trial included. Create GST & non-GST invoices right away.',
    },
    {
        icon: Package,
        title: 'Smart Stock & Barcode Support',
        desc: 'Import items via Excel, track expiry/batches, and get low-stock alerts.',
    },
    {
        icon: Store,
        title: 'Your Online Digital Catalog',
        desc: 'Share your store link so customers can browse and order on WhatsApp.',
    },
];

const Register: React.FC = () => {
    const { t } = useTranslation();
    const { showToast } = useToast();
    const { register } = useAuth();
    const [searchParams] = useSearchParams();

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        companyName: '',
        businessType: 'Retail',
        referralCode: '',
    });
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);

    useEffect(() => {
        const refCode = searchParams.get('ref') || getStoredAttribution()?.refCode;
        if (refCode) {
            setFormData((prev) => ({ ...prev, referralCode: refCode.toUpperCase() }));
        }
    }, [searchParams]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await register(
                formData.name,
                formData.email,
                formData.password,
                formData.companyName,
                formData.businessType,
                formData.referralCode
            );
            showToast(t('auth.register_success'), 'success');
        } catch (error: any) {
            showToast(error.response?.data?.message || 'Registration failed', 'error');
        } finally {
            setLoading(false);
        }
    };

    const inputClass =
        'w-full pl-10 pr-4 py-3 rounded-xl bg-surface-50 border border-slate-200 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all';

    return (
        <AuthShell
            badgeText="7-Day Free Trial"
            headline="Launch your digital billing counter today."
            subheadline="Set up your shop profile in under 2 minutes with zero credit card required."
            highlights={REGISTER_HIGHLIGHTS}
            footerLeft="No Credit Card Required"
            mobileTag="Free Trial"
            topRightLabel="Create Account"
            maxWidthClass="max-w-lg"
        >
            <SEO
                title="Register - BillScale | Create Your Free Billing Account"
                description="Create your free BillScale account with Google One Tap or email to start GST billing, inventory management, and customer accounting."
                path="/register"
            />

            <div className="mb-5">
                <h2 className="text-2xl font-black text-navy-900 tracking-tight">
                    {t('auth.create_account')}
                </h2>
                <p className="text-sm text-slate-500 font-medium mt-1">
                    Instant setup with Google or register your business with email.
                </p>
            </div>

            {/* Primary Top Section: Continue with Google */}
            <GoogleSignInBox
                label="Sign up with Google"
                buttonText="signup_with"
                referralCode={formData.referralCode}
                companyName={formData.companyName}
                businessType={formData.businessType}
                onLoadingChange={setGoogleLoading}
            />

            {/* OR Divider */}
            <div className="relative flex items-center justify-center my-5">
                <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200" />
                </div>
                <span className="relative bg-white px-3 text-[11px] font-black uppercase tracking-[0.18em] text-slate-400">
                    or register with email
                </span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                        <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                            {t('common.name')}
                        </label>
                        <div className="relative">
                            <UserIcon
                                size={15}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                            />
                            <input
                                type="text"
                                className={inputClass}
                                placeholder={t('placeholders.name')}
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                required
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                            {t('auth.org_name')}
                        </label>
                        <div className="relative">
                            <Building2
                                size={15}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                            />
                            <input
                                type="text"
                                className={inputClass}
                                placeholder={t('placeholders.company_name')}
                                value={formData.companyName}
                                onChange={(e) =>
                                    setFormData({ ...formData, companyName: e.target.value })
                                }
                                required
                            />
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                        <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                            Business Type
                        </label>
                        <div className="relative">
                            <Briefcase
                                size={15}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                            />
                            <select
                                className={`${inputClass} appearance-none cursor-pointer`}
                                value={formData.businessType}
                                onChange={(e) =>
                                    setFormData({ ...formData, businessType: e.target.value })
                                }
                                required
                            >
                                <option value="Retail">Retail / Kirana / Shop</option>
                                <option value="Medical">Pharmacy / Medical</option>
                                <option value="Wholesale">Wholesale / Distribution</option>
                                <option value="Factory">Factory / Manufacturing</option>
                                <option value="Construction">Construction / Materials</option>
                                <option value="Contractor">Contractor / Builder</option>
                                <option value="Services">Services / Agency</option>
                                <option value="Other">Other</option>
                            </select>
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
                                className={inputClass}
                                placeholder="e.g. BILL100"
                                value={formData.referralCode}
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        referralCode: e.target.value.toUpperCase(),
                                    })
                                }
                            />
                        </div>
                    </div>
                </div>

                <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                        {t('common.email')}
                    </label>
                    <div className="relative">
                        <Mail
                            size={15}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        <input
                            type="email"
                            className={inputClass}
                            placeholder={t('placeholders.email')}
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            required
                        />
                    </div>
                </div>

                <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                        {t('common.password')}
                    </label>
                    <div className="relative">
                        <Lock
                            size={15}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        <input
                            type={showPassword ? 'text' : 'password'}
                            className="w-full pl-10 pr-11 py-3 rounded-xl bg-surface-50 border border-slate-200 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all"
                            placeholder={t('placeholders.password')}
                            value={formData.password}
                            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                            required
                            minLength={6}
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-700 p-1"
                        >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                    </div>
                </div>

                {/* 10% Orange Accent Primary CTA */}
                <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="w-full py-3.5 px-6 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-xs font-black uppercase tracking-[0.16em] shadow-[0_12px_24px_-6px_rgba(234,88,12,0.45)] hover:shadow-[0_16px_28px_-6px_rgba(234,88,12,0.55)] active:scale-[0.99] transition-all disabled:opacity-50 mt-2 flex items-center justify-center gap-2"
                >
                    {loading && <Loader2 size={15} className="animate-spin" />}
                    {loading ? t('auth.signing_up') : 'Create Free Account'}
                </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 text-center text-xs">
                <span className="text-slate-500 font-medium">{t('auth.has_account')} </span>
                <NavLink
                    to="/login"
                    className="text-accent-600 hover:text-accent-700 font-extrabold hover:underline ml-1"
                >
                    {t('common.login')}
                </NavLink>
            </div>
        </AuthShell>
    );
};

export default Register;
