import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Gift, Copy, Check, Users, Sparkles, TrendingUp, Calendar } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTranslation } from 'react-i18next';

interface Referral {
    _id: string;
    companyName: string;
    planType: string;
    createdAt: string;
    referralRewardClaimed: boolean;
}

const ReferAndEarn: React.FC = () => {
    const { t } = useTranslation();
    const { user } = useAuth();
    const { showToast } = useToast();
    const [referrals, setReferrals] = useState<Referral[]>([]);
    const [loading, setLoading] = useState(true);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const fetchReferrals = async () => {
            try {
                const { data } = await axios.get('/api/auth/referrals');
                setReferrals(data);
            } catch (err) {
                console.error('Failed to fetch referrals:', err);
            } finally {
                setLoading(false);
            }
        };
        fetchReferrals();
    }, []);

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        showToast(t('referral.copied'), 'success');
        setTimeout(() => setCopied(false), 2000);
    };

    const referralLink = `${window.location.origin}/register?ref=${user?.referralCode}`;

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Hero Section */}
            <div className="relative overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 rounded-3xl p-6 sm:p-8 md:p-10 text-white shadow-xl shadow-navy-950/20">
                <div className="relative z-10 max-w-2xl">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-white/10 border border-white/15 backdrop-blur-md rounded-full text-xs font-black uppercase tracking-widest mb-5">
                        <Sparkles size={14} className="text-accent-400" />
                        {t('referral.title')}
                    </div>
                    <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight mb-4 leading-none">
                        {t('referral.title')}
                    </h1>
                    <p className="text-base md:text-lg text-navy-200 font-medium mb-8 leading-relaxed">
                        {t('referral.subtitle')}
                    </p>
                    
                    <div className="flex flex-col sm:flex-row gap-4">
                        <div className="flex-1 bg-white/10 backdrop-blur-xl border border-white/15 rounded-2xl p-4 flex items-center justify-between">
                            <div className="overflow-hidden">
                                <p className="text-[10px] font-black uppercase tracking-widest text-accent-400 mb-1">{t('referral.share_link')}</p>
                                <p className="text-2xl font-black tracking-widest">{user?.referralCode}</p>
                            </div>
                            <button 
                                onClick={() => copyToClipboard(user?.referralCode || '')}
                                className="p-3 bg-white text-navy-900 rounded-xl hover:bg-navy-50 transition-all active:scale-95 shadow-lg"
                            >
                                {copied ? <Check size={20} className="text-emerald-600" /> : <Copy size={20} />}
                            </button>
                        </div>
                        <button 
                            onClick={() => copyToClipboard(referralLink)}
                            className="px-7 py-4 bg-accent-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-accent-500 transition-all shadow-lg shadow-accent-600/25 flex items-center justify-center gap-2 active:scale-95"
                        >
                            <Gift size={18} />
                            {t('referral.copy_link')}
                        </button>
                    </div>
                </div>
                
                {/* Abstract Background Decoration */}
                <div className="absolute top-0 right-0 w-96 h-96 bg-accent-500/15 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
                <div className="absolute bottom-0 left-1/2 w-64 h-64 bg-navy-600/30 rounded-full blur-3xl pointer-events-none"></div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Stats Cards */}
                <div className="lg:col-span-2 space-y-5">
                    <h2 className="text-xl font-black text-navy-900 tracking-tight flex items-center gap-3 uppercase">
                        <TrendingUp className="text-accent-600" />
                        {t('referral.referral_history')}
                    </h2>
                    
                    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
                        {loading ? (
                            <div className="p-16 text-center text-slate-400 font-bold">{t('common.loading')}</div>
                        ) : referrals.length === 0 ? (
                            <div className="p-16 text-center space-y-4">
                                <div className="w-16 h-16 bg-navy-50 border border-navy-100 rounded-2xl flex items-center justify-center mx-auto text-navy-400">
                                    <Users size={32} />
                                </div>
                                <p className="text-slate-500 font-bold tracking-tight">{t('referral.no_referrals')}</p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[500px] border-collapse">
                                    <thead className="bg-navy-50/90 border-b border-navy-100">
                                        <tr className="text-[10px] font-black uppercase tracking-widest text-navy-700">
                                            <th className="px-6 py-4 text-left font-black">{t('billing.customer')}</th>
                                            <th className="px-6 py-4 text-left">{t('common.date')}</th>
                                            <th className="px-6 py-4 text-left">{t('dashboard.status')}</th>
                                            <th className="px-6 py-4 text-right font-black">Reward</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {referrals.map((ref) => (
                                            <tr key={ref._id} className="hover:bg-navy-50/30 transition-colors group">
                                                <td className="px-6 py-4">
                                                    <p className="font-bold text-navy-900">{ref.companyName}</p>
                                                    <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                                                        {ref.planType === 'free' ? t('referral.free_user') : t('referral.plan_type', { type: ref.planType.toUpperCase() })}
                                                    </p>
                                                </td>
                                                <td className="px-6 py-4 text-xs text-slate-500 font-medium">
                                                    {new Date(ref.createdAt).toLocaleDateString()}
                                                </td>
                                                <td className="px-6 py-4">
                                                    {ref.referralRewardClaimed ? (
                                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full text-[10px] font-black uppercase tracking-widest">
                                                            <Check size={10} /> {t('billing.paid')}
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-500 rounded-full text-[10px] font-black uppercase tracking-widest">
                                                            {t('billing.pending')}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-right font-black text-xs">
                                                    {ref.referralRewardClaimed ? (
                                                        <span className="text-emerald-600">{t('referral.reward_added')}</span>
                                                    ) : (
                                                        <span className="text-slate-400">{t('referral.wait_upgrade')}</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>

                {/* How it Works Section */}
                <div className="space-y-5">
                    <h2 className="text-xl font-black text-navy-900 tracking-tight uppercase">{t('referral.how_it_works')}</h2>
                    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-7 space-y-6">
                        <div className="flex gap-4">
                            <div className="w-10 h-10 bg-navy-900 text-accent-400 rounded-xl flex-shrink-0 flex items-center justify-center font-black">1</div>
                            <div>
                                <h3 className="font-black text-navy-900 uppercase text-xs tracking-widest mb-1">Share Code</h3>
                                <p className="text-xs text-slate-500 leading-relaxed font-medium">{t('referral.step1')}</p>
                            </div>
                        </div>
                        <div className="flex gap-4">
                            <div className="w-10 h-10 bg-navy-50 text-navy-900 border border-navy-100 rounded-xl flex-shrink-0 flex items-center justify-center font-black">2</div>
                            <div>
                                <h3 className="font-black text-navy-900 uppercase text-xs tracking-widest mb-1">They Upgrade</h3>
                                <p className="text-xs text-slate-500 leading-relaxed font-medium">{t('referral.step2')}</p>
                            </div>
                        </div>
                        <div className="flex gap-4">
                            <div className="w-10 h-10 bg-accent-600 text-white rounded-xl flex-shrink-0 flex items-center justify-center font-black">3</div>
                            <div>
                                <h3 className="font-black text-navy-900 uppercase text-xs tracking-widest mb-1">Get 30 Days Free</h3>
                                <p className="text-xs text-slate-500 leading-relaxed font-medium">{t('referral.step3')}</p>
                            </div>
                        </div>

                        <div className="pt-4 border-t border-slate-100">
                            <div className="p-5 bg-navy-50/70 rounded-2xl border border-navy-100">
                                <div className="flex items-center gap-2.5 mb-2">
                                    <Calendar className="text-accent-600" size={16} />
                                    <span className="text-[10px] font-black uppercase tracking-widest text-navy-700">Pro Tip</span>
                                </div>
                                <p className="text-xs text-slate-600 font-medium leading-relaxed italic">
                                    "{t('referral.referral_bonus_msg')}"
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ReferAndEarn;
