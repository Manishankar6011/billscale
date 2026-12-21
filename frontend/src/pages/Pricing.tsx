import React, { useState } from 'react';
import { Check, Zap, Crown, Loader2, ShieldCheck, CreditCard, Sparkles } from 'lucide-react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNavigate } from 'react-router-dom';
import PublicPageShell from '../components/PublicPageShell';
import SEO from '../components/SEO';
import { trackEvent } from '../utils/analytics';

declare global {
    interface Window {
        Razorpay: any;
    }
}

const PLANS = [
    {
        id: 'free',
        name: 'Free Starter',
        prices: {
            monthly: 0,
            yearly: 0,
        },
        amounts: {
            monthly: 0,
            yearly: 0,
        },
        description: 'Perfect for micro-shops getting started.',
        icon: Zap,
        features: [
            '50 Bills per Month',
            'Up to 100 Products',
            'WhatsApp Sharing',
            'Customer Ledger (Udhaar)',
            'Up to 5 Staff Accounts',
            'Basic Inventory',
        ],
    },
    {
        id: 'basic',
        name: 'Basic Plan',
        prices: {
            monthly: 179,
            yearly: 139,
        },
        amounts: {
            monthly: 179,
            yearly: 1668,
        },
        description: 'Unlimited growth for single owners.',
        icon: Zap,
        features: [
            'Unlimited Bills & Products',
            'WhatsApp & Printing',
            'Digital Catalog (Basic)',
            'Up to 50 Staff Accounts',
            'Low Stock Alerts',
            'Basic GST Reports',
        ],
    },
    {
        id: 'business',
        name: 'Business Pro',
        prices: {
            monthly: 399,
            yearly: 299,
        },
        amounts: {
            monthly: 399,
            yearly: 3588,
        },
        description: 'Everything for managing your team.',
        icon: Crown,
        popular: true,
        features: [
            'Everything in Basic',
            'Digital Catalog (Advanced)',
            'Unlimited Staff Accounts',
            'Daily Profit/Loss Analytics',
            'Expense Tracking',
            'AI Smart Assistant',
            'Priority Support',
        ],
    },
];

const Pricing = () => {
    const { user } = useAuth();
    const { showToast } = useToast();
    const navigate = useNavigate();
    const [isYearly, setIsYearly] = useState(true);
    const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
    const [selectedPlan, setSelectedPlan] = useState(PLANS[1]);

    const loadRazorpayScript = () => {
        return new Promise((resolve) => {
            const script = document.createElement('script');
            script.src = 'https://checkout.razorpay.com/v1/checkout.js';
            script.onload = () => resolve(true);
            script.onerror = () => resolve(false);
            document.body.appendChild(script);
        });
    };

    const handleSubscription = async (plan: any) => {
        if (!user) {
            showToast('Please register or login to subscribe.', 'info');
            navigate('/register');
            return;
        }

        if (plan.id === 'free') {
            showToast('You are on the Free Starter plan.', 'info');
            navigate('/dashboard');
            return;
        }

        setLoadingPlan(plan.id);
        const res = await loadRazorpayScript();

        if (!res) {
            showToast('Razorpay SDK failed to load. Are you online?', 'error');
            setLoadingPlan(null);
            return;
        }

        try {
            const { data: order } = await axios.post(
                '/api/subscription/order',
                {
                    planType: plan.id,
                    billingCycle: isYearly ? 'yearly' : 'monthly',
                },
                { headers: { Authorization: `Bearer ${user?.token}` } }
            );

            const options = {
                key: import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_your_key',
                amount: order.amount,
                currency: order.currency,
                name: 'BillScale',
                description: isYearly
                    ? `${plan.name} Plan - Annual Membership (Breakdown: ₹${plan.prices.yearly}/mo x 12 Months)`
                    : `${plan.name} Plan - Monthly Subscription (Breakdown: ₹${plan.prices.monthly}/mo x 1 Month)`,
                image: '/logo.png',
                order_id: order.id,
                handler: async (response: any) => {
                    try {
                        const verifyData = {
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature,
                            planType: plan.id,
                            billingCycle: isYearly ? 'yearly' : 'monthly',
                        };

                        await axios.post('/api/subscription/verify', verifyData, {
                            headers: { Authorization: `Bearer ${user?.token}` },
                        });

                        trackEvent('Purchase', {
                            value: isYearly ? plan.amounts.yearly : plan.amounts.monthly,
                            currency: 'INR',
                            plan_id: plan.id,
                            billing_cycle: isYearly ? 'yearly' : 'monthly',
                        });

                        showToast('Subscription activated!', 'success');
                        window.location.href = '/dashboard/success';
                    } catch (err: any) {
                        showToast(err.response?.data?.message || 'Verification failed', 'error');
                    }
                },
                prefill: {
                    name: user?.name,
                    email: user?.email,
                    contact: '',
                },
                notes: {
                    address: 'BillScale Headquarters',
                },
                theme: {
                    color: '#0B1F3A',
                },
            };

            const paymentObject = new window.Razorpay(options);
            paymentObject.open();
        } catch (err: any) {
            showToast(err.response?.data?.message || 'Error creating order', 'error');
        } finally {
            setLoadingPlan(null);
        }
    };

    const SelectedIcon = selectedPlan?.icon || Zap;

    return (
        <PublicPageShell maxWidthClass="max-w-6xl">
            <SEO
                title="Pricing Plans - BillScale | GST Billing & Inventory Software"
                description="Simple, affordable pricing plans for Indian retail shops, wholesalers, and growing businesses on BillScale."
                path="/pricing"
            />

            {/* Header */}
            <div className="text-center mb-12">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-navy-50 border border-navy-100 text-navy-800 text-[10px] font-black uppercase tracking-[0.2em] mb-4">
                    <Sparkles size={12} className="text-accent-600" />
                    Simple Transparent Pricing
                </span>
                <h1 className="text-4xl md:text-5xl font-black text-navy-900 tracking-tight mb-3">
                    Upgrade to <span className="text-accent-600">Growth</span>
                </h1>
                <p className="text-slate-600 text-base sm:text-lg font-medium max-w-2xl mx-auto">
                    Choose the plan that fits your billing volume. Manage GST invoices, inventory, and customer ledger like a pro.
                </p>

                {/* Billing Cycle Toggle */}
                <div className="mt-8 flex flex-col items-center gap-6">
                    <div className="inline-flex items-center gap-4 bg-white px-5 py-2.5 rounded-2xl border border-slate-200 shadow-sm">
                        <span
                            className={`text-sm font-extrabold ${
                                !isYearly ? 'text-navy-900' : 'text-slate-400'
                            }`}
                        >
                            Monthly
                        </span>
                        <button
                            type="button"
                            onClick={() => setIsYearly(!isYearly)}
                            aria-label="Toggle yearly or monthly billing"
                            className="relative w-14 h-7 bg-navy-900 rounded-full p-1 transition-all duration-300"
                        >
                            <div
                                className={`w-5 h-5 bg-accent-500 rounded-full shadow-md transition-all duration-300 transform ${
                                    isYearly ? 'translate-x-7' : 'translate-x-0'
                                }`}
                            />
                        </button>
                        <div className="flex items-center gap-2">
                            <span
                                className={`text-sm font-extrabold ${
                                    isYearly ? 'text-navy-900' : 'text-slate-400'
                                }`}
                            >
                                Yearly
                            </span>
                            <span className="bg-accent-50 border border-accent-200 text-accent-700 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                                Save ~30%
                            </span>
                        </div>
                    </div>

                    {/* Dynamic Order Summary (Navy Bar) */}
                    <div className="bg-navy-900 text-white rounded-3xl p-5 sm:p-6 shadow-xl border border-navy-800 flex flex-col md:flex-row items-center justify-between gap-6 max-w-3xl w-full">
                        <div className="flex items-center gap-4 md:border-r md:border-navy-700 md:pr-8 w-full md:w-auto">
                            <div className="w-12 h-12 bg-navy-800 border border-navy-700 text-accent-400 rounded-2xl flex items-center justify-center shrink-0">
                                <SelectedIcon size={22} />
                            </div>
                            <div className="text-left">
                                <p className="text-[10px] font-black uppercase tracking-widest text-navy-300 leading-none mb-1">
                                    Selected Plan
                                </p>
                                <p className="text-base font-black text-white">
                                    {selectedPlan?.name} ({isYearly ? 'Annual' : 'Monthly'})
                                </p>
                            </div>
                        </div>

                        <div className="flex-grow grid grid-cols-2 gap-6 w-full md:w-auto">
                            <div className="text-left">
                                <p className="text-[10px] font-black uppercase tracking-widest text-navy-300 leading-none mb-1">
                                    Calculation
                                </p>
                                <p className="text-xs font-bold text-navy-100">
                                    ₹{isYearly ? selectedPlan?.prices.yearly : selectedPlan?.prices.monthly} x{' '}
                                    {isYearly ? '12 Months' : '1 Month'}
                                </p>
                                {isYearly && selectedPlan?.id !== 'free' && (
                                    <p className="text-[11px] font-black text-accent-400 mt-0.5">
                                        Save ₹
                                        {((selectedPlan?.prices.monthly || 0) -
                                            (selectedPlan?.prices.yearly || 0)) *
                                            12}{' '}
                                        / yr
                                    </p>
                                )}
                            </div>
                            <div className="text-right">
                                <p className="text-[10px] font-black uppercase tracking-widest text-navy-300 leading-none mb-1">
                                    Total Payable
                                </p>
                                <p className="text-2xl font-black text-accent-400 tracking-tight">
                                    ₹
                                    {isYearly
                                        ? selectedPlan?.amounts.yearly.toLocaleString()
                                        : selectedPlan?.amounts.monthly.toLocaleString()}
                                </p>
                                <p className="text-[9px] font-bold text-navy-300 uppercase tracking-widest">
                                    + 0% GST (Introductory)
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Pricing Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
                {PLANS.map((plan) => {
                    const Icon = plan.icon;
                    const isPopular = Boolean(plan.popular);
                    const isSelected = selectedPlan?.id === plan.id;

                    return (
                        <div
                            key={plan.id}
                            onMouseEnter={() => setSelectedPlan(plan)}
                            onClick={() => setSelectedPlan(plan)}
                            className={`relative rounded-[2rem] p-8 transition-all duration-300 cursor-pointer flex flex-col ${
                                isPopular
                                    ? 'bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white border-2 border-accent-500 shadow-[0_24px_60px_-15px_rgba(11,31,58,0.45)]'
                                    : `bg-white text-navy-900 border-2 shadow-sm hover:shadow-xl ${
                                          isSelected ? 'border-navy-700 ring-4 ring-navy-100' : 'border-slate-200/80'
                                      }`
                            }`}
                        >
                            {isPopular && (
                                <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-accent-600 text-white px-5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-lg">
                                    Most Popular
                                </div>
                            )}

                            <div
                                className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-5 ${
                                    isPopular
                                        ? 'bg-accent-600 text-white shadow-lg shadow-accent-600/30'
                                        : 'bg-navy-50 text-navy-900 border border-navy-100'
                                }`}
                            >
                                <Icon size={24} />
                            </div>

                            <h2 className={`text-2xl font-black mb-1.5 ${isPopular ? 'text-white' : 'text-navy-900'}`}>
                                {plan.name}
                            </h2>
                            <p
                                className={`text-sm font-medium mb-6 min-h-[2.5rem] ${
                                    isPopular ? 'text-navy-200' : 'text-slate-500'
                                }`}
                            >
                                {plan.description}
                            </p>

                            <div className="mb-6 pb-6 border-b border-current/10">
                                <div className="flex items-baseline gap-1">
                                    <span
                                        className={`text-4xl font-black tracking-tight ${
                                            isPopular ? 'text-white' : 'text-navy-900'
                                        }`}
                                    >
                                        ₹{isYearly ? plan.prices.yearly : plan.prices.monthly}
                                    </span>
                                    <span className={isPopular ? 'text-navy-300 font-bold' : 'text-slate-400 font-bold'}>
                                        /mo
                                    </span>
                                </div>
                                {plan.prices.yearly > 0 && (
                                    <p
                                        className={`text-[11px] font-bold uppercase tracking-wider mt-1 ${
                                            isPopular ? 'text-accent-400' : 'text-slate-400'
                                        }`}
                                    >
                                        {isYearly
                                            ? `Billed annually (₹${plan.amounts.yearly})`
                                            : `Billed monthly (₹${plan.amounts.monthly})`}
                                    </p>
                                )}
                            </div>

                            <ul className="space-y-3 mb-8 flex-1">
                                {plan.features.map((feature, i) => (
                                    <li
                                        key={i}
                                        className={`flex items-center gap-3 text-sm font-semibold ${
                                            isPopular ? 'text-navy-100' : 'text-slate-600'
                                        }`}
                                    >
                                        <div
                                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                                isPopular
                                                    ? 'bg-accent-600/20 text-accent-400'
                                                    : 'bg-navy-50 text-navy-800'
                                            }`}
                                        >
                                            <Check size={12} />
                                        </div>
                                        {feature}
                                    </li>
                                ))}
                            </ul>

                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleSubscription(plan);
                                }}
                                disabled={!!loadingPlan}
                                className={`w-full py-3.5 rounded-xl font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.99] ${
                                    isPopular
                                        ? 'bg-accent-600 hover:bg-accent-700 text-white shadow-[0_12px_24px_-6px_rgba(234,88,12,0.5)]'
                                        : 'bg-navy-900 hover:bg-navy-800 text-white'
                                }`}
                            >
                                {loadingPlan === plan.id ? (
                                    <Loader2 size={18} className="animate-spin" />
                                ) : (
                                    <>
                                        <CreditCard size={16} />
                                        <span>Get Started</span>
                                    </>
                                )}
                            </button>
                        </div>
                    );
                })}
            </div>

            {/* Payment Guarantee */}
            <div className="mt-14 p-7 sm:p-8 bg-white rounded-3xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-5">
                    <div className="w-12 h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shrink-0">
                        <ShieldCheck size={26} />
                    </div>
                    <div>
                        <h3 className="font-black text-navy-900 tracking-tight">
                            Secure Payment Guarantee
                        </h3>
                        <p className="text-slate-500 text-sm font-medium">
                            Your payments are processed by Razorpay with 256-bit SSL encryption.
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-4 opacity-70">
                    <span className="px-3 py-1.5 rounded-lg bg-surface-100 text-navy-800 text-xs font-black tracking-wider">
                        UPI
                    </span>
                    <span className="px-3 py-1.5 rounded-lg bg-surface-100 text-navy-800 text-xs font-black tracking-wider">
                        VISA
                    </span>
                    <span className="px-3 py-1.5 rounded-lg bg-surface-100 text-navy-800 text-xs font-black tracking-wider">
                        MASTERCARD
                    </span>
                </div>
            </div>
        </PublicPageShell>
    );
};

export default Pricing;
