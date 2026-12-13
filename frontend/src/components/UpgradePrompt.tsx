import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, Lock, ArrowRight, X } from 'lucide-react';

interface UpgradePromptProps {
    feature: string;
    description: string;
    onClose?: () => void;
}

const UpgradePrompt: React.FC<UpgradePromptProps> = ({ feature, description, onClose }) => {
    const navigate = useNavigate();

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="bg-white rounded-3xl p-8 md:p-10 max-w-md w-full shadow-2xl border border-slate-200/80 relative overflow-hidden group">
                <div className="absolute -top-4 -right-4 p-8 text-navy-50 opacity-80 group-hover:scale-110 transition-transform -z-0">
                    <Crown size={120} />
                </div>
                
                {onClose && (
                    <button 
                        onClick={onClose}
                        className="absolute top-6 right-6 w-9 h-9 rounded-xl bg-slate-100 hover:bg-navy-900 hover:text-white text-slate-500 flex items-center justify-center transition-colors z-10"
                    >
                        <X size={18} />
                    </button>
                )}

                <div className="relative z-10">
                    <div className="w-16 h-16 bg-navy-900 rounded-2xl flex items-center justify-center text-accent-400 mb-6 shadow-lg shadow-navy-950/20">
                        <Lock size={30} />
                    </div>

                    <h2 className="text-2xl font-black text-navy-900 tracking-tight mb-4 uppercase">
                        Upgrade to Unlock
                    </h2>
                    
                    <div className="bg-navy-50/70 p-4 rounded-2xl border border-navy-100 mb-7">
                        <h3 className="font-black text-accent-600 text-xs uppercase tracking-widest mb-1">{feature}</h3>
                        <p className="text-slate-600 text-sm font-medium leading-relaxed">
                            {description}
                        </p>
                    </div>

                    <div className="space-y-3">
                        <button 
                            onClick={() => navigate('/dashboard/pricing')}
                            className="w-full py-4 bg-accent-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-lg shadow-accent-600/25 hover:bg-accent-700 transition-all flex items-center justify-center gap-3 active:scale-[0.99]"
                        >
                            View Pricing Plans <ArrowRight size={18} />
                        </button>
                        <p className="text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            Plans start from just ₹139/month
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default UpgradePrompt;
