import React, { useState, useEffect } from 'react';
import { Mail, Phone, MapPin, Send, ShieldCheck, Loader2 } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import PublicPageShell from '../components/PublicPageShell';
import SEO from '../components/SEO';
import { trackEvent } from '../utils/analytics';

const Contact = () => {
    const { showToast } = useToast();
    const [searchParams] = useSearchParams();
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        subject: 'Account & Subscription',
        message: '',
    });

    useEffect(() => {
        const subjectParam = searchParams.get('subject');
        if (subjectParam) {
            setFormData((prev) => ({ ...prev, subject: subjectParam }));
        }
    }, [searchParams]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            await axios.post('/api/support/contact', formData);
            trackEvent('Lead', { source: 'contact_form', subject: formData.subject });
            showToast('Message sent! Our team will contact you soon.', 'success');
            setFormData({
                name: '',
                email: '',
                subject: 'Account & Subscription',
                message: '',
            });
        } catch (err: any) {
            showToast(err.response?.data?.message || 'Failed to send message', 'error');
        } finally {
            setLoading(false);
        }
    };

    const inputClass =
        'w-full bg-surface-50 border border-slate-200 rounded-xl py-3.5 px-4 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all';

    return (
        <PublicPageShell maxWidthClass="max-w-6xl">
            <SEO
                title="Contact Us - BillScale | Support & Sales"
                description="Get in touch with the BillScale team for billing software support, bug reports, feature requests, or custom business plans."
                path="/contact"
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
                {/* Left Side: 30% Navy Contact Info & Priority Support */}
                <div className="lg:col-span-5 space-y-6">
                    <div>
                        <span className="inline-block px-3 py-1 rounded-full bg-accent-50 border border-accent-200 text-accent-700 text-[10px] font-black uppercase tracking-[0.2em] mb-3">
                            Support &amp; Sales
                        </span>
                        <h1 className="text-4xl sm:text-5xl font-black text-navy-900 tracking-tight mb-3">
                            Get in <span className="text-accent-600">Touch</span>
                        </h1>
                        <p className="text-slate-600 text-base font-medium leading-relaxed">
                            Have questions about BillScale billing software or need help setting up your store? We&apos;re here to help you scale.
                        </p>
                    </div>

                    <div className="space-y-3.5">
                        <div className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm">
                            <div className="w-11 h-11 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center shrink-0">
                                <Mail size={20} />
                            </div>
                            <div className="min-w-0">
                                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                                    Email Us
                                </h3>
                                <p className="text-sm font-bold text-navy-900 truncate">
                                    manishankar6011@gmail.com
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm">
                            <div className="w-11 h-11 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center shrink-0">
                                <Phone size={20} />
                            </div>
                            <div>
                                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                                    Call Support
                                </h3>
                                <p className="text-sm font-bold text-navy-900">+91 7061338807</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm">
                            <div className="w-11 h-11 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center shrink-0">
                                <MapPin size={20} />
                            </div>
                            <div>
                                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                                    Our Office
                                </h3>
                                <p className="text-sm font-bold text-navy-900">
                                    Malikana, Panthpakar, Sitamarhi, Bihar, India
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Navy Priority Card */}
                    <div className="p-7 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 rounded-3xl text-white shadow-xl border border-navy-700/70">
                        <div className="flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 bg-navy-800 border border-navy-700 text-accent-400 rounded-xl flex items-center justify-center">
                                <ShieldCheck size={20} />
                            </div>
                            <h3 className="text-lg font-black">Priority Support</h3>
                        </div>
                        <p className="text-navy-200 text-sm font-medium leading-relaxed">
                            Business Pro members receive dedicated 24/7 support and faster onboarding assistance.
                        </p>
                    </div>
                </div>

                {/* Right Side: White Form Card on 60% Off-White Canvas */}
                <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-9 shadow-[0_20px_50px_-15px_rgba(11,31,58,0.1)] border border-slate-200/80">
                    <div className="mb-6">
                        <h2 className="text-2xl font-black text-navy-900 tracking-tight">
                            Send us a message
                        </h2>
                        <p className="text-sm text-slate-500 font-medium mt-1">
                            Fill out the form below and our team will reply as soon as possible.
                        </p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase tracking-wider text-navy-800 ml-0.5 block">
                                    Full Name
                                </label>
                                <input
                                    required
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    className={inputClass}
                                    placeholder="Rahul Sharma"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black uppercase tracking-wider text-navy-800 ml-0.5 block">
                                    Email Address
                                </label>
                                <input
                                    required
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                    className={inputClass}
                                    placeholder="name@business.com"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[11px] font-black uppercase tracking-wider text-navy-800 ml-0.5 block">
                                Subject
                            </label>
                            <select
                                value={formData.subject}
                                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                                className={inputClass}
                            >
                                <option>Account &amp; Subscription</option>
                                <option>Technical Issue</option>
                                <option>Report a Bug</option>
                                <option>Request a Feature</option>
                                <option>Business Partnership</option>
                                <option>Other</option>
                            </select>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[11px] font-black uppercase tracking-wider text-navy-800 ml-0.5 block">
                                Message
                            </label>
                            <textarea
                                required
                                rows={5}
                                value={formData.message}
                                onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                                className={inputClass}
                                placeholder="Tell us how we can help..."
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3.5 px-6 bg-accent-600 hover:bg-accent-700 text-white rounded-xl font-black uppercase tracking-[0.16em] text-xs shadow-[0_12px_24px_-6px_rgba(234,88,12,0.45)] transition-all active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                            {loading ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" />
                                    <span>Sending...</span>
                                </>
                            ) : (
                                <>
                                    <Send size={16} />
                                    <span>Send Message</span>
                                </>
                            )}
                        </button>
                    </form>
                </div>
            </div>
        </PublicPageShell>
    );
};

export default Contact;
