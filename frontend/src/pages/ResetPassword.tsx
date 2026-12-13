import React, { useState } from 'react';
import { useParams, useNavigate, NavLink } from 'react-router-dom';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { Lock, ShieldCheck, KeyRound, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import AuthShell, { type AuthHighlight } from '../components/AuthShell';
import SEO from '../components/SEO';

const RESET_HIGHLIGHTS: AuthHighlight[] = [
    {
        icon: ShieldCheck,
        title: 'Protected Account Access',
        desc: 'Your business bills, inventory, and customer ledgers stay encrypted.',
    },
    {
        icon: KeyRound,
        title: 'Quick Password Recovery',
        desc: 'Set a strong new password and resume billing in seconds.',
    },
];

const ResetPassword = () => {
    const { token } = useParams<{ token: string }>();
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { showToast } = useToast();
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (password !== confirmPassword) {
            showToast('Passwords do not match', 'error');
            return;
        }
        setLoading(true);
        try {
            await axios.put(`/api/auth/reset-password/${token}`, { password });
            showToast(t('auth.reset_success'), 'success');
            navigate('/login');
        } catch (error: any) {
            showToast(error.response?.data?.message || 'Reset failed', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell
            badgeText="Account Security"
            headline="Reset your BillScale password securely."
            subheadline="Choose a strong password to protect your billing counter and business reports."
            highlights={RESET_HIGHLIGHTS}
            footerLeft="256-bit Cloud Sync"
            mobileTag="Security"
            topRightLabel="Reset Password"
            maxWidthClass="max-w-md"
        >
            <SEO
                title="Reset Password - BillScale"
                description="Reset your BillScale account password securely."
            />

            <div className="mb-6">
                <h2 className="text-2xl font-black text-navy-900 tracking-tight">
                    {t('auth.reset_password')}
                </h2>
                <p className="text-sm text-slate-500 font-medium mt-1">
                    Enter and confirm your new password below.
                </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                        {t('common.password')}
                    </label>
                    <div className="relative">
                        <Lock
                            size={16}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        <input
                            type={showPassword ? 'text' : 'password'}
                            className="w-full pl-11 pr-11 py-3.5 rounded-xl bg-surface-50 border border-slate-200 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all"
                            placeholder="New Password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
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

                <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-navy-800 uppercase tracking-wider ml-0.5 block">
                        Confirm Password
                    </label>
                    <div className="relative">
                        <Lock
                            size={16}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                        />
                        <input
                            type={showPassword ? 'text' : 'password'}
                            className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-surface-50 border border-slate-200 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all"
                            placeholder="Confirm New Password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                            minLength={6}
                        />
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 px-6 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-xs font-black uppercase tracking-[0.16em] shadow-[0_12px_24px_-6px_rgba(234,88,12,0.45)] hover:shadow-[0_16px_28px_-6px_rgba(234,88,12,0.55)] active:scale-[0.99] transition-all disabled:opacity-50 mt-2 flex items-center justify-center gap-2"
                >
                    {loading && <Loader2 size={15} className="animate-spin" />}
                    {loading ? 'Updating...' : t('auth.reset_password')}
                </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 text-center text-xs">
                <NavLink
                    to="/login"
                    className="text-accent-600 hover:text-accent-700 font-extrabold hover:underline"
                >
                    {t('auth.back_to_login')}
                </NavLink>
            </div>
        </AuthShell>
    );
};

export { ResetPassword };
export default ResetPassword;
