import React, { useEffect } from 'react';
import { CheckCircle2, ArrowRight, PartyPopper } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

const Success = () => {
    const navigate = useNavigate();

    useEffect(() => {
        const timer = setTimeout(() => {
            navigate('/dashboard');
        }, 5000);
        return () => clearTimeout(timer);
    }, [navigate]);

    return (
        <div className="min-h-screen bg-surface flex items-center justify-center p-4 font-['Inter']">
            <div className="max-w-md w-full bg-white rounded-3xl p-8 sm:p-10 shadow-[0_24px_60px_-15px_rgba(11,31,58,0.12)] border border-slate-200/80 text-center">
                <div className="relative inline-block mb-7">
                    <div className="w-24 h-24 bg-navy-900 rounded-3xl flex items-center justify-center text-accent-400 shadow-xl animate-in zoom-in duration-500">
                        <CheckCircle2 size={48} />
                    </div>
                    <div className="absolute -top-3 -right-3 w-10 h-10 bg-accent-600 rounded-2xl flex items-center justify-center text-white shadow-lg animate-bounce">
                        <PartyPopper size={20} />
                    </div>
                </div>

                <h1 className="text-3xl font-black text-navy-900 tracking-tight mb-3">
                    Payment Successful!
                </h1>
                <p className="text-slate-600 text-sm font-medium leading-relaxed mb-8">
                    Your BillScale subscription is now active. Redirecting you to your dashboard in 5 seconds...
                </p>

                <div className="space-y-4">
                    <Link
                        to="/dashboard"
                        className="w-full py-3.5 px-6 bg-accent-600 hover:bg-accent-700 text-white rounded-xl font-black uppercase tracking-wider text-xs shadow-[0_12px_24px_-6px_rgba(234,88,12,0.45)] transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
                    >
                        <span>Go to Dashboard</span>
                        <ArrowRight size={16} />
                    </Link>
                    <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                        A confirmation email has been sent to you.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default Success;
