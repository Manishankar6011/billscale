import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Receipt,
    BarChart3,
    ShieldCheck,
    Eye,
    EyeOff,
    Mail,
    Lock,
    Loader2,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import axios from 'axios';
import SEO from '../components/SEO';
import AuthShell, { type AuthHighlight } from '../components/AuthShell';
import GoogleSignInBox from '../components/GoogleSignInBox';

const LOGIN_HIGHLIGHTS: AuthHighlight[] = [
    {
        icon: Receipt,
        title: '3-Second GST & Thermal Bills',
        desc: 'Generate A4, GST & 80mm POS invoices with instant WhatsApp sharing.',
    },
    {
        icon: BarChart3,
        title: 'Live Stock & Margin Control',
        desc: 'Track real-time inventory, low-stock alerts, and item-wise profit.',
    },
    {
        icon: ShieldCheck,
        title: 'Customer Khata & Staff RBAC',
        desc: 'Automated udhaar ledger, payment reminders, and role-based access.',
    },
];

const Login: React.FC = () => {
    const { t } = useTranslation();
    const { showToast } = useToast();
    const { login } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [forgotMode, setForgotMode] = useState(false);
    const [resetToken, setResetToken] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await login(email, password);
            showToast(t('auth.login_success'), 'success');
        } catch (error: any) {
            showToast(error.response?.data?.message || 'Login failed', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleForgotPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const { data } = await axios.post('/api/auth/forgot-password', { email });
            setResetToken(data.resetToken || null);
            showToast(t('auth.reset_email_sent'), 'success');
        } catch (error: any) {
            showToast(error.response?.data?.message || 'Error occurred', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell
            badgeText="GST Billing Software"
            headline="Bill faster. Track every rupee with confidence."
            subheadline="Built for Indian retail shops, wholesalers, pharmacies, and growing businesses."
            highlights={LOGIN_HIGHLIGHTS}
            footerLeft="256-bit Cloud Sync"
            mobileTag="Billing OS"
            topRightLabel="Secure Login"
            maxWidthClass="max-w-md"
        >
            <SEO
                title="Login - BillScale | Smart GST Billing & Inventory Software"
                description="Sign in to BillScale with Google One Tap or email to manage GST billing, invoices, inventory, and customer accounts."
                path="/login"
            />

            <div className="mb-6">
                <h2 className="text-2xl font-black text-navy-900 tracking-tight">
                    {forgotMode ? t('auth.reset_password') : t('auth.welcome_back')}
                </h2>
                <p className="text-sm text-slate-500 font-medium mt-1">
                    {forgotMode
                        ? 'Enter your registered email to receive a reset link.'
                        : 'Sign in with Google for instant access or use your email.'}
                </p>
            </div>

            {!forgotMode && (
                <>
                    <GoogleSignInBox
                        label="Continue with Google"
                        buttonText="continue_with"
                        onLoadingChange={setGoogleLoading}
                    />

                    <div className="relative flex items-center justify-center my-6">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-slate-200" />
                        </div>
                        <span className="relative bg-white px-3 text-[11px] font-black uppercase tracking-[0.18em] text-slate-400">
                            or login with email
                        </span>
                    </div>
                </>
            )}

            <form
                onSubmit={forgotMode ? handleForgotPassword : handleSubmit}
                className="space-y-4"
            >
                <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                        {t('common.email')}
                    </label>
                    <div className="relative">
                        <Mail
                            size={16}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        <input
                            type="email"
                            className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-surface-50 border border-slate-200 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all"
                            placeholder={t('placeholders.email')}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>
                </div>

                {!forgotMode && (
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5">
                                {t('common.password')}
                            </label>
                            <button
                                type="button"
                                onClick={() => setForgotMode(true)}
                                className="text-[11px] font-bold text-navy-700 hover:text-accent-600 transition-colors"
                            >
                                {t('auth.forgot_password')}
                            </button>
                        </div>
                        <div className="relative">
                            <Lock
                                size={16}
                                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                            />
                            <input
                                type={showPassword ? 'text' : 'password'}
                                className="w-full pl-11 pr-11 py-3.5 rounded-xl bg-surface-50 border border-slate-200 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all"
                                placeholder={t('placeholders.password')}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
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
                )}

                {resetToken && (
                    <div className="p-4 bg-accent-50 border border-accent-200 rounded-2xl">
                        <p className="text-[11px] font-black text-accent-700 uppercase mb-2">
                            Reset Token Generated
                        </p>
                        <code className="block text-xs font-mono break-all font-bold text-accent-900">
                            {resetToken}
                        </code>
                        <NavLink
                            to={`/reset-password/${resetToken}`}
                            className="mt-3 block text-center btn-accent py-2 text-[11px]"
                        >
                            Go to Reset Page
                        </NavLink>
                    </div>
                )}

                {/* 10% Orange Accent Primary CTA */}
                <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="w-full py-3.5 px-6 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-xs font-black uppercase tracking-[0.16em] shadow-[0_12px_24px_-6px_rgba(234,88,12,0.45)] hover:shadow-[0_16px_28px_-6px_rgba(234,88,12,0.55)] active:scale-[0.99] transition-all disabled:opacity-50 mt-2 flex items-center justify-center gap-2"
                >
                    {loading && <Loader2 size={15} className="animate-spin" />}
                    {loading
                        ? t('auth.signing_in')
                        : forgotMode
                          ? t('auth.send_reset_link')
                          : t('common.login')}
                </button>

                {forgotMode && (
                    <button
                        type="button"
                        onClick={() => {
                            setForgotMode(false);
                            setResetToken(null);
                        }}
                        className="w-full py-2 text-xs font-bold text-slate-500 hover:text-navy-900 transition-colors"
                    >
                        {t('auth.back_to_login')}
                    </button>
                )}
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 text-center text-xs">
                <span className="text-slate-500 font-medium">{t('auth.no_account')} </span>
                <NavLink
                    to="/register"
                    className="text-accent-600 hover:text-accent-700 font-extrabold hover:underline ml-1"
                >
                    {t('common.register')}
                </NavLink>
            </div>
        </AuthShell>
    );
};

export default Login;
