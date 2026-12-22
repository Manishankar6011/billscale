import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface PublicPageShellProps {
    children: React.ReactNode;
    maxWidthClass?: string;
}

/**
 * Shared 60-30-10 shell for public footer pages (/pricing, /contact, /privacy, /terms).
 * Automatically omits standalone top nav and footer when rendered inside /dashboard/*.
 */
const PublicPageShell: React.FC<PublicPageShellProps> = ({
    children,
    maxWidthClass = 'max-w-6xl',
}) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { user } = useAuth();
    const isInsideDashboard = location.pathname.startsWith('/dashboard');

    return (
        <div
            className={
                isInsideDashboard
                    ? 'py-4'
                    : "min-h-screen bg-surface text-navy-900 font-['Inter'] flex flex-col"
            }
        >
            {!isInsideDashboard && (
                <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/80">
                    <div className="max-w-7xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <Link to="/" className="flex items-center gap-2.5 group">
                                <div className="w-9 h-9 bg-navy-900 rounded-xl flex items-center justify-center text-white font-black shadow-sm group-hover:bg-accent-600 transition-colors">
                                    B
                                </div>
                                <span className="text-lg font-black tracking-tight text-navy-900">
                                    Bill<span className="text-accent-600">Scale</span>
                                </span>
                            </Link>
                        </div>

                        <div className="hidden md:flex items-center gap-6 text-xs font-bold uppercase tracking-wider text-slate-500">
                            <Link to="/" className="hover:text-navy-900 transition-colors">
                                Home
                            </Link>
                            <Link to="/pricing" className="hover:text-navy-900 transition-colors">
                                Pricing
                            </Link>
                            <Link to="/contact" className="hover:text-navy-900 transition-colors">
                                Contact
                            </Link>
                            <Link to="/privacy" className="hover:text-navy-900 transition-colors">
                                Privacy
                            </Link>
                            <Link to="/terms" className="hover:text-navy-900 transition-colors">
                                Terms
                            </Link>
                        </div>

                        <div className="flex items-center gap-3">
                            {user ? (
                                <button
                                    onClick={() => navigate('/dashboard')}
                                    className="px-4 py-2 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-xs font-black uppercase tracking-wider shadow-md transition-all"
                                >
                                    Dashboard
                                </button>
                            ) : (
                                <>
                                    <Link
                                        to="/login"
                                        className="px-3 py-2 text-xs font-extrabold text-navy-900 hover:text-accent-600 transition-colors"
                                    >
                                        Login
                                    </Link>
                                    <Link
                                        to="/register"
                                        className="px-4 py-2 rounded-xl bg-accent-600 hover:bg-accent-700 text-white text-xs font-black uppercase tracking-wider shadow-md shadow-accent-600/25 transition-all"
                                    >
                                        Get Started
                                    </Link>
                                </>
                            )}
                        </div>
                    </div>
                </header>
            )}

            <main className={`flex-1 w-full ${maxWidthClass} mx-auto px-4 sm:px-6 ${isInsideDashboard ? 'py-2' : 'py-10 sm:py-14'}`}>
                <div className="mb-6">
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-navy-700 hover:text-accent-600 transition-colors"
                    >
                        <ArrowLeft size={15} /> Back
                    </button>
                </div>
                {children}
            </main>

            {!isInsideDashboard && (
                <footer className="bg-navy-950 text-white py-10 mt-12 border-t border-navy-800">
                    <div className="max-w-7xl mx-auto px-5 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 bg-accent-600 rounded-lg flex items-center justify-center text-white font-black text-xs">
                                B
                            </div>
                            <span className="text-sm font-black tracking-tight">
                                Bill<span className="text-accent-400">Scale</span>
                            </span>
                            <span className="text-navy-400 text-xs ml-2">
                                &copy; {new Date().getFullYear()} TechMani System. All rights reserved.
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-5 text-[11px] font-bold uppercase tracking-wider text-navy-200">
                            <Link to="/pricing" className="hover:text-accent-400 transition-colors">
                                Pricing
                            </Link>
                            <Link to="/contact" className="hover:text-accent-400 transition-colors">
                                Contact Us
                            </Link>
                            <Link to="/privacy" className="hover:text-accent-400 transition-colors">
                                Privacy Policy
                            </Link>
                            <Link to="/terms" className="hover:text-accent-400 transition-colors">
                                Terms of Service
                            </Link>
                        </div>
                    </div>
                </footer>
            )}
        </div>
    );
};

export default PublicPageShell;
