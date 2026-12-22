import React from 'react';
import {
    FileText,
    ClipboardList,
    Scale,
    AlertCircle,
    RefreshCcw,
    Handshake,
} from 'lucide-react';
import PublicPageShell from '../components/PublicPageShell';
import SEO from '../components/SEO';

const Terms = () => {
    const sections = [
        {
            icon: Handshake,
            title: '1. Acceptance of Terms',
            body: 'By accessing or using BillScale (operated by TechMani System), you agree to be bound by these Terms of Service. If you do not agree to these terms, please discontinue use of our platform.',
        },
        {
            icon: ClipboardList,
            title: '2. Subscription & Payments',
            body: 'Fees for BillScale services are billed based on the plan you select (Free Starter, Basic Plan, or Business Pro). Completed payments are non-refundable. You are responsible for maintaining an active subscription to continue using premium features such as Bulk Upload and AI Assistant.',
        },
        {
            icon: RefreshCcw,
            title: '3. Renewals & Cancellations',
            body: 'Subscriptions expire automatically at the end of the active billing period unless renewed. You may cancel or choose not to renew at any time; however, partial refunds are not issued for remaining days in a billing cycle.',
        },
        {
            icon: Scale,
            title: '4. Limitation of Liability',
            body: 'BillScale is provided on an "as is" and "as available" basis. While we strive for high availability and accurate calculations, we are not liable for any indirect data loss, business interruption, or financial loss resulting from use of the platform. Always verify official GST filings with your tax advisor.',
        },
    ];

    return (
        <PublicPageShell maxWidthClass="max-w-4xl">
            <SEO
                title="Terms of Service - BillScale"
                description="Read the Terms of Service for using BillScale GST billing, invoicing, and inventory software."
                path="/terms"
            />

            <div className="bg-white rounded-3xl overflow-hidden shadow-[0_20px_50px_-15px_rgba(11,31,58,0.1)] border border-slate-200/80">
                {/* 30% Navy Header Banner */}
                <div className="bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 text-white p-7 sm:p-10 flex items-center gap-5">
                    <div className="w-14 h-14 bg-navy-800 border border-navy-700 text-accent-400 rounded-2xl flex items-center justify-center shrink-0">
                        <FileText size={28} />
                    </div>
                    <div>
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-accent-600/20 text-accent-300 text-[10px] font-black uppercase tracking-widest mb-1.5">
                            Service Agreement
                        </span>
                        <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
                            Terms of Service
                        </h1>
                        <p className="text-navy-200 font-bold uppercase tracking-widest text-[10px] mt-1">
                            TechMani System &bull; Effective Date: December 2026
                        </p>
                    </div>
                </div>

                {/* Content Sections */}
                <div className="p-7 sm:p-10 space-y-8">
                    {sections.map((section) => {
                        const Icon = section.icon;
                        return (
                            <section
                                key={section.title}
                                className="p-6 rounded-2xl bg-surface-50 border border-slate-200/70 space-y-2.5"
                            >
                                <div className="flex items-center gap-3 text-navy-900">
                                    <div className="w-9 h-9 rounded-xl bg-navy-900 text-accent-400 flex items-center justify-center shrink-0">
                                        <Icon size={18} />
                                    </div>
                                    <h2 className="text-xl font-black tracking-tight">
                                        {section.title}
                                    </h2>
                                </div>
                                <p className="text-slate-600 text-sm sm:text-base font-medium leading-relaxed pl-12">
                                    {section.body}
                                </p>
                            </section>
                        );
                    })}

                    <div className="p-6 bg-accent-50 rounded-2xl border border-accent-200 flex items-start gap-4">
                        <div className="w-9 h-9 rounded-xl bg-accent-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                            <AlertCircle size={18} />
                        </div>
                        <div>
                            <h3 className="font-black text-navy-900 mb-1">Important Note</h3>
                            <p className="text-navy-800 text-sm font-medium leading-relaxed">
                                Using BillScale for any illegal activities, unauthorized scraping, or fraudulent billing will result in immediate termination of your account without prior notice.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </PublicPageShell>
    );
};

export default Terms;
