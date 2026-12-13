import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { 
    ShieldCheck, 
    Calendar, 
    Download, 
    ArrowUpRight, 
    ArrowDownLeft, 
    TrendingUp,
    FileText,
    Activity,
    Info,
    CheckCircle2
} from 'lucide-react';
import { cn } from '../lib/utils';
import { TableSkeleton } from '../components/Skeleton';
import { format } from 'date-fns';
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { canUseFeature, type PlanType } from "../utils/planLimits";
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

const GSTReports = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [month, setMonth] = useState(new Date().getMonth() + 1);
    const [year, setYear] = useState(new Date().getFullYear());
    const [activeTab, setActiveTab] = useState<'gstr1' | 'gstr3b'>('gstr1');

    const hasAccess = canUseFeature((user?.planType as PlanType) || 'free', 'hasGSTReports');

    if (!hasAccess) {
        return (
            <div className="flex flex-col items-center justify-center py-12 px-4 animate-in fade-in zoom-in duration-500">
                <div className="bg-white border border-slate-200/80 shadow-sm rounded-3xl p-10 md:p-12 max-w-lg w-full flex flex-col items-center text-center">
                    <div className="w-20 h-20 bg-navy-900 text-accent-400 rounded-3xl flex items-center justify-center mb-6 shadow-xl shadow-navy-950/20">
                        <ShieldCheck size={40} />
                    </div>
                    <h2 className="text-3xl font-black text-navy-900 tracking-tight mb-3">
                        GST Reports are <span className="text-accent-600">Locked</span>
                    </h2>
                    <p className="text-slate-500 font-medium text-sm mb-8 leading-relaxed">
                        GST compliance tools and detailed GSTR-1 / GSTR-3B tax reports are available in our <strong className="text-navy-900">Basic</strong> and <strong className="text-navy-900">Business Pro</strong> plans. Upgrade now to simplify your tax filing.
                    </p>
                    <div className="flex flex-wrap justify-center gap-3 w-full">
                        <button 
                            onClick={() => navigate(-1)}
                            className="px-6 py-3.5 bg-navy-50 text-navy-800 border border-navy-100 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-navy-100 transition-all"
                        >
                            Go Back
                        </button>
                        <button 
                            onClick={() => navigate('/dashboard/pricing')}
                            className="px-7 py-3.5 bg-accent-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-accent-700 transition-all shadow-lg shadow-accent-600/25"
                        >
                            View Plans
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const { data: gstr1Data, isLoading: loadingGSTR1 } = useQuery({
        queryKey: ['gstr1', month, year],
        queryFn: async () => {
            const res = await axios.get(`/api/reports/gstr-1?month=${month}&year=${year}`);
            return res.data;
        }
    });

    const { data: gstr3bData, isLoading: loadingGSTR3B } = useQuery({
        queryKey: ['gstr3b', month, year],
        queryFn: async () => {
            const res = await axios.get(`/api/reports/gstr-3b?month=${month}&year=${year}`);
            return res.data;
        }
    });

    const months = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];

    const exportToPDF = (data: any[], type: 'B2B' | 'B2C' | 'GSTR3B') => {
        const doc = new jsPDF();
        const currentMonthName = months[month - 1];
        
        // Header
        doc.setFontSize(22);
        doc.setTextColor(30, 41, 59); // slate-800
        doc.text("BillScale - GST Report", 14, 20);
        
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139); // slate-400
        doc.text(
            `${type === 'GSTR3B' ? 'GSTR-3B Summary' : `GSTR-1 ${type} Sales`} | Period: ${currentMonthName} ${year} | Generated: ${format(new Date(), "dd-MMM-yyyy HH:mm")}`,
            14,
            28,
        );

        if (type === 'GSTR3B') {
            // GSTR-3B Summary Table
            autoTable(doc, {
                startY: 40,
                head: [["Category", "Taxable Value", "Tax Amount"]],
                body: [
                    ["Outward Supplies (Sales)", `Rs. ${(gstr3bData?.outwardSupplies?.taxableValue || 0).toLocaleString()}`, `Rs. ${(gstr3bData?.outwardSupplies?.taxAmount || 0).toLocaleString()}`],
                    ["Inward Supplies (ITC)", `Rs. ${(gstr3bData?.inwardSupplies?.taxableValue || 0).toLocaleString()}`, `Rs. ${(gstr3bData?.inwardSupplies?.taxAmount || 0).toLocaleString()}`],
                    ["Net Tax Payable", "-", `Rs. ${Math.max(0, gstr3bData?.netTaxPayable || 0).toLocaleString()}`]
                ],
                theme: "grid",
                headStyles: { fillColor: [11, 31, 58], fontSize: 10, fontStyle: "bold" },
                styles: { fontSize: 9, cellPadding: 5 }
            });
        } else {
            // GSTR-1 B2B or B2C Table
            const headers = type === 'B2B' 
                ? [["GSTIN", "Invoice #", "Date", "Customer", "Taxable Value", "Tax Amount", "Total"]]
                : [["Invoice #", "Date", "Customer", "Taxable Value", "Tax Amount", "Total"]];

            const body = data.map(sale => {
                const row = [
                    sale.invoiceNumber,
                    format(new Date(sale.date), "dd/MM/yyyy"),
                    sale.customerName,
                    (sale.totalAmount - (sale.taxAmount || 0)).toFixed(2),
                    (sale.taxAmount || 0).toFixed(2),
                    sale.totalAmount.toFixed(2)
                ];
                if (type === 'B2B') row.unshift(sale.customerGSTIN);
                return row;
            });

            autoTable(doc, {
                startY: 40,
                head: headers,
                body: body,
                theme: "striped",
                headStyles: { fillColor: type === 'B2B' ? [11, 31, 58] : [234, 88, 12], fontSize: 9, fontStyle: "bold" },
                styles: { fontSize: 8, cellPadding: 3 }
            });
        }

        doc.save(`GSTR_${type}_${currentMonthName}_${year}.pdf`);
    };


    return (
        <div className="space-y-8 pb-20 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white p-6 md:p-8 rounded-3xl border border-slate-200/80 shadow-sm">
                <div className="flex items-center gap-4">
                    <div className="w-14 h-14 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-lg shadow-navy-950/20 shrink-0">
                        <ShieldCheck size={28} />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-navy-900 tracking-tight leading-none mb-1.5">GST Compliance</h1>
                        <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px] flex items-center gap-2">
                            <Activity size={12} className="text-accent-600" />
                            GSTR-1 & GSTR-3B Tax Reports
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 bg-navy-50/70 p-1.5 rounded-2xl border border-navy-100">
                    <select 
                        value={month} 
                        onChange={(e) => setMonth(Number(e.target.value))}
                        className="bg-white font-bold text-sm text-navy-900 outline-none px-4 py-2 rounded-xl border border-slate-200 cursor-pointer"
                    >
                        {months.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
                    </select>
                    <select 
                        value={year} 
                        onChange={(e) => setYear(Number(e.target.value))}
                        className="bg-white font-bold text-sm text-navy-900 outline-none px-4 py-2 rounded-xl border border-slate-200 cursor-pointer"
                    >
                        {[2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1.5 bg-navy-50 p-1.5 rounded-2xl w-fit border border-navy-100">
                <button
                    onClick={() => setActiveTab('gstr1')}
                    className={cn(
                        "px-7 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all duration-200",
                        activeTab === 'gstr1' ? "bg-navy-900 text-white shadow-md" : "text-slate-600 hover:text-navy-900 hover:bg-white/70"
                    )}
                >
                    GSTR-1 (Sales)
                </button>
                <button
                    onClick={() => setActiveTab('gstr3b')}
                    className={cn(
                        "px-7 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all duration-200",
                        activeTab === 'gstr3b' ? "bg-navy-900 text-white shadow-md" : "text-slate-600 hover:text-navy-900 hover:bg-white/70"
                    )}
                >
                    GSTR-3B (Summary)
                </button>
            </div>

            {loadingGSTR1 || loadingGSTR3B ? (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
                        {[1, 2, 3, 4].map(i => <div key={i} className="h-32 bg-white border border-slate-200/80 rounded-3xl animate-pulse"></div>)}
                    </div>
                    <div className="h-96 bg-white border border-slate-200/80 rounded-3xl animate-pulse"></div>
                </div>
            ) : activeTab === 'gstr1' ? (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    {/* GSTR-1 Summary Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        <div className="p-6 bg-white rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all">
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Total Taxable Value</p>
                            <p className="text-2xl font-black text-navy-900 tracking-tight">₹{(gstr1Data?.summary?.totalTaxableValue || 0).toLocaleString()}</p>
                        </div>
                        <div className="p-6 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 rounded-3xl text-white shadow-lg shadow-navy-950/15 transition-all">
                            <p className="text-[10px] font-black text-accent-400 uppercase tracking-widest mb-1.5">Total GST Collected</p>
                            <p className="text-2xl font-black text-white tracking-tight">₹{(gstr1Data?.summary?.totalTaxAmount || 0).toLocaleString()}</p>
                        </div>
                        <div className="p-6 bg-white rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all">
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">B2B Invoices</p>
                            <p className="text-2xl font-black text-navy-900 tracking-tight">{gstr1Data?.summary?.b2bCount || 0}</p>
                        </div>
                        <div className="p-6 bg-white rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all">
                            <p className="text-[10px] font-black text-accent-600 uppercase tracking-widest mb-1.5">B2C Invoices</p>
                            <p className="text-2xl font-black text-accent-600 tracking-tight">{gstr1Data?.summary?.b2cCount || 0}</p>
                        </div>
                    </div>

                    {/* B2B Invoices Table */}
                    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 md:p-8 relative overflow-hidden group">
                        <div className="relative z-10">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                                <h3 className="text-lg font-black text-navy-900 tracking-tight uppercase flex items-center gap-3">
                                    <div className="w-10 h-10 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center shadow-sm">
                                        <ArrowUpRight size={20} />
                                    </div>
                                    B2B Sales (Registered Customers)
                                </h3>
                                <button 
                                    onClick={() => exportToPDF(gstr1Data?.b2b, 'B2B')}
                                    className="flex items-center justify-center gap-2.5 px-6 py-3 bg-accent-600 text-white rounded-2xl text-[11px] font-black uppercase tracking-widest hover:bg-accent-700 transition-all shadow-md shadow-accent-600/20 active:scale-95"
                                >
                                    <Download size={16} /> Export B2B PDF
                                </button>
                            </div>
                            <div className="overflow-x-auto custom-scrollbar">
                                <table className="w-full min-w-[600px] text-left">
                                    <thead className="bg-navy-50/90 border-b border-navy-100">
                                        <tr>
                                            <th className="px-5 py-3.5 text-[10px] font-black uppercase tracking-widest text-navy-700">GSTIN</th>
                                            <th className="px-5 py-3.5 text-[10px] font-black uppercase tracking-widest text-navy-700">Invoice #</th>
                                            <th className="px-5 py-3.5 text-[10px] font-black uppercase tracking-widest text-navy-700">Date</th>
                                            <th className="px-5 py-3.5 text-[10px] font-black uppercase tracking-widest text-navy-700">Taxable Value</th>
                                            <th className="px-5 py-3.5 text-[10px] font-black uppercase tracking-widest text-navy-700">Tax Amount</th>
                                            <th className="px-5 py-3.5 text-[10px] font-black uppercase tracking-widest text-navy-700">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {(gstr1Data?.b2b || []).map((sale: any) => (
                                            <tr key={sale._id} className="hover:bg-navy-50/30 transition-colors">
                                                <td className="px-5 py-4">
                                                    <span className="text-xs font-black text-navy-800 uppercase tracking-tight bg-navy-50 border border-navy-100 px-2.5 py-1 rounded-lg">{sale.customerGSTIN}</span>
                                                </td>
                                                <td className="px-5 py-4">
                                                    <span className="text-sm font-black text-accent-600 font-mono">{sale.invoiceNumber}</span>
                                                </td>
                                                <td className="px-5 py-4 text-xs font-bold text-slate-500">{format(new Date(sale.date), "dd/MM/yyyy")}</td>
                                                <td className="px-5 py-4 text-sm font-bold text-navy-900">₹{(sale.totalAmount - (sale.taxAmount || 0)).toLocaleString()}</td>
                                                <td className="px-5 py-4 text-sm font-bold text-emerald-600">₹{(sale.taxAmount || 0).toLocaleString()}</td>
                                                <td className="px-5 py-4 text-sm font-black text-navy-900">₹{sale.totalAmount.toLocaleString()}</td>
                                            </tr>
                                        ))}
                                        {(gstr1Data?.b2b || []).length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="px-6 py-16 text-center">
                                                    <div className="flex flex-col items-center gap-3">
                                                        <div className="w-14 h-14 bg-navy-50 text-navy-300 rounded-2xl flex items-center justify-center">
                                                            <FileText size={28} />
                                                        </div>
                                                        <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">No B2B invoices this month</p>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    {/* B2C Invoices Summary */}
                    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 md:p-8 relative overflow-hidden">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div className="flex items-center gap-3.5">
                                <div className="w-11 h-11 bg-accent-50 text-accent-600 border border-accent-100 rounded-2xl flex items-center justify-center">
                                    <Users className="w-5 h-5" />
                                </div>
                                <h3 className="text-lg font-black text-navy-900 uppercase tracking-tight">B2C Sales (Retail)</h3>
                            </div>
                            <div className="flex flex-wrap items-center justify-between md:justify-end gap-5 md:gap-10">
                                <div className="text-right">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Invoices</p>
                                    <p className="text-lg font-black text-navy-900">{gstr1Data?.summary?.b2cCount || 0}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Value</p>
                                    <p className="text-lg font-black text-emerald-600">₹{((gstr1Data?.b2c || []).reduce((acc: number, s: any) => acc + s.totalAmount, 0)).toLocaleString()}</p>
                                </div>
                                <button 
                                    onClick={() => exportToPDF(gstr1Data?.b2c, 'B2C')}
                                    className="p-3 bg-accent-600 text-white rounded-2xl hover:bg-accent-700 transition-all shadow-md shadow-accent-600/20"
                                    title="Export B2C PDF"
                                >
                                    <Download size={18} />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    {/* GSTR-3B Analysis */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Outward Supplies */}
                        <div className="p-8 bg-white rounded-3xl border border-slate-200/80 shadow-sm relative overflow-hidden group">
                            <div className="absolute -top-4 -right-4 p-8 text-navy-50 opacity-70 group-hover:scale-105 transition-transform duration-700 pointer-events-none">
                                <TrendingUp size={140} />
                            </div>
                            <div className="relative z-10">
                                <h3 className="text-lg font-black text-navy-900 uppercase tracking-tight mb-6 flex items-center gap-3.5">
                                    <div className="w-11 h-11 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-md shadow-navy-950/15">
                                        <ArrowUpRight size={22} />
                                    </div>
                                    Outward Supplies (Sales)
                                </h3>
                                <div className="space-y-6">
                                    <div className="flex justify-between items-end pb-4 border-b border-slate-100">
                                        <div>
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Total Taxable Turnover</p>
                                            <p className="text-2xl md:text-3xl font-black text-navy-900 tracking-tight">₹{(gstr3bData?.outwardSupplies?.taxableValue || 0).toLocaleString()}</p>
                                        </div>
                                    </div>
                                    <div className="flex justify-between items-end">
                                        <div>
                                            <p className="text-[10px] font-black text-accent-600 uppercase tracking-widest mb-1">Total Output Tax (Liability)</p>
                                            <p className="text-3xl md:text-4xl font-black text-accent-600 tracking-tight">₹{(gstr3bData?.outwardSupplies?.taxAmount || 0).toLocaleString()}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Inward Supplies */}
                        <div className="p-8 bg-white rounded-3xl border border-slate-200/80 shadow-sm relative overflow-hidden group">
                            <div className="absolute -top-4 -right-4 p-8 text-navy-50 opacity-70 group-hover:scale-105 transition-transform duration-700 pointer-events-none">
                                <ArrowDownLeft size={140} />
                            </div>
                            <div className="relative z-10">
                                <h3 className="text-lg font-black text-navy-900 uppercase tracking-tight mb-6 flex items-center gap-3.5">
                                    <div className="w-11 h-11 bg-navy-50 text-navy-900 border border-navy-100 rounded-2xl flex items-center justify-center">
                                        <ArrowDownLeft size={22} />
                                    </div>
                                    Inward Supplies (ITC)
                                </h3>
                                <div className="space-y-6">
                                    <div className="flex justify-between items-end pb-4 border-b border-slate-100">
                                        <div>
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Total Purchase Value</p>
                                            <p className="text-2xl md:text-3xl font-black text-navy-900 tracking-tight">₹{(gstr3bData?.inwardSupplies?.taxableValue || 0).toLocaleString()}</p>
                                        </div>
                                    </div>
                                    <div className="flex justify-between items-end">
                                        <div>
                                            <p className="text-[10px] font-black text-navy-700 uppercase tracking-widest mb-1">Input Tax Credit (Eligible)</p>
                                            <p className="text-3xl md:text-4xl font-black text-navy-900 tracking-tight">₹{(gstr3bData?.inwardSupplies?.taxAmount || 0).toLocaleString()}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Net Tax Result */}
                    <div className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 rounded-3xl p-8 md:p-12 text-white flex flex-col md:flex-row items-center justify-between gap-10 relative overflow-hidden shadow-xl shadow-navy-950/20">
                        <div className="relative z-10">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-10 h-10 bg-accent-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-accent-600/30">
                                    <CheckCircle2 size={22} />
                                </div>
                                <h4 className="text-base font-black uppercase tracking-[0.18em] text-accent-400">Monthly Tax Settlement</h4>
                            </div>
                            <p className="text-navy-200 text-sm font-medium max-w-md leading-relaxed">
                                Our system automatically calculates your <strong className="text-white">Net Tax Payable</strong> by subtracting your Input Tax Credit (Purchases) from your Output Tax Liability (Sales).
                            </p>
                        </div>
                        <div className="text-center md:text-right relative z-10 flex flex-col items-center md:items-end gap-4">
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-navy-300 mb-1.5">Final Net Payable to Govt.</p>
                                <p className={cn(
                                    "text-3xl sm:text-5xl font-black tracking-tighter mb-2",
                                    (gstr3bData?.netTaxPayable || 0) > 0 ? "text-white" : "text-emerald-400"
                                )}>
                                    ₹{Math.max(0, gstr3bData?.netTaxPayable || 0).toLocaleString()}
                                </p>
                                {(gstr3bData?.netTaxPayable || 0) < 0 && (
                                    <p className="text-xs font-bold text-emerald-400 bg-emerald-400/10 border border-emerald-400/20 px-4 py-2 rounded-xl inline-block">
                                        Extra Credit: ₹{Math.abs(gstr3bData?.netTaxPayable || 0).toLocaleString()} (Carried Forward)
                                    </p>
                                )}
                            </div>
                            <button 
                                onClick={() => exportToPDF([], 'GSTR3B')}
                                className="flex items-center justify-center gap-2.5 px-7 py-3.5 bg-accent-600 text-white rounded-2xl text-[11px] font-black uppercase tracking-widest hover:bg-accent-500 transition-all shadow-lg shadow-accent-600/25 active:scale-95 w-fit"
                            >
                                <Download size={16} /> Download GSTR-3B Summary
                            </button>
                        </div>
                    </div>

                    <div className="flex items-start md:items-center gap-5 p-6 md:p-8 bg-accent-50/70 rounded-3xl border border-accent-200/80 text-navy-900">
                        <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-accent-600 shrink-0 border border-accent-100 shadow-sm">
                            <Info size={24} />
                        </div>
                        <div>
                            <p className="text-sm font-black uppercase tracking-tight mb-1 text-navy-900">Disclaimer for Tax Filing</p>
                            <p className="text-xs md:text-sm font-medium text-slate-600 leading-relaxed max-w-3xl">
                                These values are generated based on your digital records in BillScale. While we strive for accuracy, tax compliance rules can change. Always cross-verify these summaries with your original physical bills and consult your professional tax advisor before finalizing your GST returns.
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

const Users = ({ className }: { className?: string }) => (
    <svg 
        xmlns="http://www.w3.org/2000/svg" 
        width="24" 
        height="24" 
        viewBox="0 0 24 24" 
        fill="none" 
        stroke="currentColor" 
        strokeWidth="2" 
        strokeLinecap="round" 
        strokeLinejoin="round" 
        className={className}
    >
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
);

export default GSTReports;
