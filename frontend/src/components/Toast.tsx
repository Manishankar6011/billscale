import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle, XCircle, Info, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const ToastContainer: React.FC = () => {
    const { toasts, removeToast } = useToast();

    return (
        <div className="fixed top-4 sm:top-6 right-3 sm:right-6 left-3 sm:left-auto z-[9999] flex flex-col gap-3 pointer-events-none sm:w-full sm:max-w-sm print:hidden">
            <AnimatePresence>
                {toasts.map((toast) => (
                    <motion.div
                        key={toast.id}
                        initial={{ opacity: 0, x: 50, scale: 0.9 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{ opacity: 0, x: 20, scale: 0.95 }}
                        className={cn(
                            "group pointer-events-auto p-4 rounded-2xl shadow-2xl shadow-navy-950/30 border border-navy-800 border-l-4 bg-navy-950/95 text-white flex items-center gap-3.5 relative overflow-hidden backdrop-blur-md transition-all",
                            toast.type === 'success' && "border-l-emerald-500",
                            toast.type === 'error' && "border-l-rose-500",
                            toast.type === 'info' && "border-l-accent-500"
                        )}
                    >
                        <div className={cn(
                            "flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center",
                            toast.type === 'success' && "bg-emerald-500/15 text-emerald-400",
                            toast.type === 'error' && "bg-rose-500/15 text-rose-400",
                            toast.type === 'info' && "bg-accent-500/15 text-accent-400"
                        )}>
                            {toast.type === 'success' && <CheckCircle className="w-5 h-5" />}
                            {toast.type === 'error' && <XCircle className="w-5 h-5" />}
                            {toast.type === 'info' && <Info className="w-5 h-5" />}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                            <p className={cn(
                                "text-[10px] font-black uppercase tracking-widest mb-0.5",
                                toast.type === 'success' && "text-emerald-400",
                                toast.type === 'error' && "text-rose-400",
                                toast.type === 'info' && "text-accent-400"
                            )}>
                                {toast.type === 'success' ? 'Success' : toast.type === 'error' ? 'Error' : 'Notification'}
                            </p>
                            <p className="text-xs font-bold leading-relaxed text-slate-100">{toast.message}</p>
                        </div>

                        <button 
                            onClick={() => removeToast(toast.id)}
                            className="p-1.5 rounded-xl text-navy-300 hover:text-white hover:bg-white/10 transition-colors"
                        >
                            <X size={15} />
                        </button>

                        {/* Progress Bar */}
                        <motion.div 
                            initial={{ width: '100%' }}
                            animate={{ width: '0%' }}
                            transition={{ duration: 5, ease: 'linear' }}
                            className={cn(
                                "absolute bottom-0 left-0 h-1",
                                toast.type === 'success' && "bg-emerald-500",
                                toast.type === 'error' && "bg-rose-500",
                                toast.type === 'info' && "bg-accent-500"
                            )}
                        />
                    </motion.div>
                ))}
            </AnimatePresence>
        </div>
    );
};
