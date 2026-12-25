import React from 'react';
import { Shield, Lock, Eye, Globe, Bell, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import PublicPageShell from '../components/PublicPageShell';
import SEO from '../components/SEO';

const Privacy = () => {
    const navigate = useNavigate();

    const sections = [
        {
            icon: Eye,
            title: 'Data We Collect',
            body: 'At BillScale (a product of TechMani System), we collect information essential for your billing and business operations. This includes your name, business name, contact details, and invoice/inventory data you enter into the system. We never sell your personal or business data to third parties.',
        },
        {
            icon: Lock,
            title: 'How We Secure Your Data',
            body: 'Your data is stored in secure, encrypted cloud databases. We use HTTPS/TLS encryption for all data transmissions and AES-256-GCM encryption at rest for sensitive WhatsApp Cloud API credentials. Subscription payments are handled separately by Razorpay, a PCI-DSS compliant payment gateway, ensuring your card or UPI credentials are never stored on our servers.',
        },
        {
            icon: Shield,
            title: 'WhatsApp Cloud API & Service Providers',
            body: 'When you connect your WhatsApp Business Account via Meta Embedded Signup or send reminders, BillScale processes data strictly on your behalf using trusted cloud infrastructure providers—Vercel Inc., MongoDB Inc., and Oracle Cloud Infrastructure—alongside Meta Platforms. We never sell or rent your data or Meta Platform Data to third parties.',
        },
        {
            icon: Globe,
            title: 'Public Authority Data Requests',
            body: 'TechMani System reviews every public-authority or law-enforcement data request for legal validity, challenges unlawful or overbroad requests, applies strict data minimization to disclose only the minimum required information, and documents all requests, legal reasoning, and responses.',
        },
        {
            icon: Globe,
            title: 'Cookie Policy',
            body: 'We use essential cookies and local session storage to keep you signed in securely and remember your language or invoice preferences. Disabling cookies in your browser may limit certain features.',
        },
        {
            icon: Bell,
            title: 'Changes to This Policy',
            body: 'We may update this Privacy Policy periodically to reflect improvements to BillScale or legal requirements. Significant updates will be communicated via the email address associated with your account.',
        },
    ];

    return (
        <PublicPageShell maxWidthClass="max-w-4xl">
            <SEO
                title="Privacy Policy - BillScale"
                description="Learn how BillScale collects, protects, and handles your business billing and account data."
                path="/privacy"
            />

            <div className="bg-white rounded-3xl overflow-hidden shadow-[0_20px_50px_-15px_rgba(11,31,58,0.1)] border border-slate-200/80">
                {/* 30% Navy Header Banner */}
                <div className="bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 text-white p-7 sm:p-10 flex items-center gap-5">
                    <div className="w-14 h-14 bg-navy-800 border border-navy-700 text-accent-400 rounded-2xl flex items-center justify-center shrink-0">
                        <Shield size={28} />
                    </div>
                    <div>
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-accent-600/20 text-accent-300 text-[10px] font-black uppercase tracking-widest mb-1.5">
                            Legal &amp; Trust
                        </span>
                        <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
                            Privacy Policy
                        </h1>
                        <p className="text-navy-200 font-bold uppercase tracking-widest text-[10px] mt-1">
                            TechMani System &bull; Last Updated: December 2026
                        </p>
                    </div>
                </div>

                {/* 60% Clean White/Off-White Reading Body */}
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

                    <div className="p-6 sm:p-7 bg-navy-900 text-white rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div>
                            <h3 className="font-black text-lg">Questions about your privacy?</h3>
                            <p className="text-navy-200 text-sm font-medium mt-0.5">
                                Reach out to our Data Protection &amp; Support Team anytime.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigate('/contact')}
                            className="px-6 py-3 bg-accent-600 hover:bg-accent-700 text-white rounded-xl font-black uppercase tracking-wider text-xs shadow-lg transition-all inline-flex items-center gap-2 shrink-0"
                        >
                            <span>Contact Us</span>
                            <ArrowRight size={15} />
                        </button>
                    </div>
                </div>
            </div>
        </PublicPageShell>
    );
};

export default Privacy;
