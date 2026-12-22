import React from 'react';
import { NavLink } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Sparkles, type LucideIcon } from 'lucide-react';

export interface AuthHighlight {
    icon: LucideIcon;
    title: string;
    desc: string;
}

interface AuthShellProps {
    badgeText: string;
    headline: string;
    subheadline: string;
    highlights: AuthHighlight[];
    footerLeft: string;
    mobileTag: string;
    topRightLabel: string;
    maxWidthClass?: string;
    children: React.ReactNode;
}

/**
 * Shared 60-30-10 authentication layout shell:
 * - 30% Navy Blue showcase panel (desktop left / mobile top card)
 * - 60% Off-white main workspace
 * - 10% Orange accent highlights & primary CTAs
 */
const AuthShell: React.FC<AuthShellProps> = ({
    badgeText,
    headline,
    subheadline,
    highlights,
    footerLeft,
    mobileTag,
    topRightLabel,
    maxWidthClass = 'max-w-md',
    children,
}) => {
    return (
        <div className="min-h-screen bg-surface flex flex-col lg:flex-row font-['Inter']">
            {/* 30% Navy Blue Brand Showcase Panel */}
            <aside className="hidden lg:flex lg:w-[38%] xl:w-[36%] bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white p-10 xl:p-12 flex-col justify-between relative overflow-hidden shrink-0">
                <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-navy-600/20 blur-3xl pointer-events-none" />
                <div className="absolute -bottom-28 -left-20 w-80 h-80 rounded-full bg-accent-500/15 blur-3xl pointer-events-none" />

                <div className="relative z-10">
                    <NavLink to="/" className="inline-flex items-center gap-3 group">
                        <div className="w-11 h-11 rounded-2xl bg-accent-600 flex items-center justify-center text-white font-black text-xl shadow-lg shadow-accent-900/40 group-hover:scale-105 transition-transform">
                            B
                        </div>
                        <div>
                            <span className="text-2xl font-black tracking-tight text-white block leading-none">
                                BillScale
                            </span>
                            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-navy-200 mt-1 block">
                                By TechMani System
                            </span>
                        </div>
                    </NavLink>

                    <div className="mt-12 space-y-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-navy-800/90 border border-navy-700 text-accent-400 text-[11px] font-bold uppercase tracking-wider">
                            <Sparkles size={13} />
                            {badgeText}
                        </div>
                        <h1 className="text-3xl xl:text-4xl font-black tracking-tight leading-[1.15] text-white">
                            {headline}
                        </h1>
                        <p className="text-navy-200 text-sm leading-relaxed max-w-sm">
                            {subheadline}
                        </p>
                    </div>

                    <div className="mt-10 space-y-3.5">
                        {highlights.map((item) => (
                            <div
                                key={item.title}
                                className="p-4 rounded-2xl bg-navy-800/75 border border-navy-700/70 backdrop-blur-sm flex items-start gap-3.5"
                            >
                                <div className="w-9 h-9 rounded-xl bg-navy-700/80 text-accent-400 flex items-center justify-center shrink-0 mt-0.5">
                                    <item.icon size={18} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-white leading-snug">
                                        {item.title}
                                    </h3>
                                    <p className="text-xs text-navy-200/90 mt-1 leading-relaxed">
                                        {item.desc}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="relative z-10 pt-8 mt-8 border-t border-navy-800 flex items-center justify-between text-xs text-navy-200">
                    <div className="flex items-center gap-2 font-semibold">
                        <CheckCircle2 size={15} className="text-accent-400" />
                        <span>{footerLeft}</span>
                    </div>
                    <span className="text-navy-300 font-medium">TechMani System</span>
                </div>
            </aside>

            {/* 60% Off-White Main Authentication Area */}
            <main className="flex-1 flex flex-col justify-center items-center p-4 sm:p-8 lg:p-10 relative">
                <div className={`w-full ${maxWidthClass}`}>
                    {/* Top Navigation Link */}
                    <div className="mb-5 flex items-center justify-between">
                        <NavLink
                            to="/"
                            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-navy-700 hover:text-navy-900 transition-colors"
                        >
                            <ArrowLeft size={14} />
                            Back to Home
                        </NavLink>
                        <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                            {topRightLabel}
                        </span>
                    </div>

                    {/* Mobile Navy Brand Card */}
                    <div className="lg:hidden bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 text-white rounded-3xl p-5 mb-5 shadow-lg border border-navy-800 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-accent-600 flex items-center justify-center text-white font-black text-lg shadow-md">
                                B
                            </div>
                            <div>
                                <h1 className="text-xl font-black tracking-tight leading-none">
                                    BillScale
                                </h1>
                                <p className="text-[11px] font-semibold text-navy-200 mt-1">
                                    Smart GST Billing & Inventory
                                </p>
                            </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-navy-800 border border-navy-700 text-[10px] font-bold text-accent-400 uppercase tracking-wider">
                            {mobileTag}
                        </span>
                    </div>

                    {/* White Form Card on Off-White 60% Canvas */}
                    <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_20px_50px_-15px_rgba(11,31,58,0.1)] border border-slate-200/80">
                        {children}
                    </div>
                </div>
            </main>
        </div>
    );
};

export default AuthShell;
