import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import PrintableInvoice from '../components/PrintableInvoice';
import { ArrowLeft, Download, Loader2, MessageCircle } from 'lucide-react';
import { generateInvoice } from '../utils/invoiceGenerator';
import { buildWhatsAppBillMessage, getWhatsAppShareUrl } from '../utils/whatsapp';

const PublicInvoice = () => {
    const { id } = useParams();
    const [sale, setSale] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchSale = async () => {
            try {
                const response = await axios.get(`/api/transactions/public-sale/${id}`);
                setSale(response.data);
            } catch (err: any) {
                setError(err.response?.data?.message || 'Failed to load invoice');
            } finally {
                setLoading(false);
            }
        };
        fetchSale();
    }, [id]);

    if (loading) {
        return (
            <div className="min-h-screen bg-surface flex items-center justify-center p-6">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 size={40} className="animate-spin text-accent-600" />
                    <p className="text-navy-700 font-bold uppercase tracking-widest text-[10px]">Loading Invoice...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen bg-surface flex items-center justify-center p-6 text-center">
                <div className="bg-white p-10 rounded-3xl shadow-sm border border-slate-200/80 max-w-md">
                    <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
                        <ArrowLeft size={32} />
                    </div>
                    <h2 className="text-2xl font-black text-navy-900 tracking-tight mb-2">Invoice Not Found</h2>
                    <p className="text-slate-500 mb-8">{error}</p>
                    <a href="/" className="px-6 py-3 bg-accent-600 hover:bg-accent-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest inline-flex shadow-md shadow-accent-600/20 transition-all">Go to Home</a>
                </div>
            </div>
        );
    }

    const businessName = sale.tenantId?.companyName || 'BillScale';
    const ownerName = sale.tenantId?.name;
    const companyLogo = sale.tenantId?.logoUrl;
    const companyPhone = sale.tenantId?.phone;
    const companyAddress = sale.tenantId?.billingAddress;
    const companyEmail = sale.tenantId?.billingEmail;
    const signature = sale.tenantId?.signature;
    const upiId = sale.showQRCode ? sale.tenantId?.upiId : undefined;

    return (
        <div className="min-h-screen bg-surface pt-24 pb-12 px-4 md:px-0">
            {/* Header / Actions */}
            <div className="fixed top-0 left-0 right-0 bg-white/95 backdrop-blur-md border-b border-slate-200 z-50 p-4 shadow-sm">
                <div className="max-w-2xl mx-auto flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center font-black shrink-0 shadow-sm">B</div>
                        <h1 className="font-black text-navy-900 truncate">{businessName}</h1>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button 
                            onClick={() => {
                                const msg = buildWhatsAppBillMessage(sale, businessName, window.location.href, sale.tenantId?.socialLinks);
                                const url = getWhatsAppShareUrl(sale.customerPhone, msg);
                                window.open(url, '_blank');
                            }}
                            className="flex items-center gap-2 bg-navy-900 text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-navy-800 transition-all shadow-sm"
                            title="Share on WhatsApp"
                        >
                            <MessageCircle size={14} className="text-accent-400" /> Share
                        </button>
                        <button 
                            onClick={() => generateInvoice(sale, businessName, ownerName, companyLogo, companyAddress, companyPhone, companyEmail, signature, upiId)}
                            className="flex items-center gap-2 bg-accent-600 text-white px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-accent-700 transition-all shadow-md shadow-accent-600/20"
                        >
                            <Download size={14} /> Download PDF
                        </button>
                    </div>
                </div>
            </div>

            {/* Invoice Content */}
            <div className="max-w-2xl mx-auto">
                <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-6 md:p-10 overflow-hidden">
                    {/* Reuse PrintableInvoice but make it visible */}
                    <div className="block">
                        {/* We use the component but manually styling it for public view to avoid the 'hidden' class from index.css print rule */}
                        <div id="public-invoice-view">
                            <PrintableInvoice 
                                sale={sale} 
                                businessName={businessName} 
                                ownerName={ownerName} 
                                companyLogo={companyLogo}
                                companyPhone={companyPhone}
                                companyAddress={companyAddress}
                                companyEmail={companyEmail}
                                signature={signature}
                                upiId={upiId}
                            />
                        </div>
                    </div>
                </div>

                <div className="mt-8 text-center">
                    <p className="text-slate-400 text-[10px] font-bold uppercase tracking-[0.2em]">Generated by BillScale</p>
                </div>
            </div>

            {/* Inject custom style to force visibility of PrintableInvoice in this page */}
            <style>{`
                #public-invoice-view #printable-invoice {
                    display: block !important;
                    visibility: visible !important;
                }
            `}</style>
        </div>
    );
};

export default PublicInvoice;
