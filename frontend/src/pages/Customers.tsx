import { useRef, useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  Users,
  Search,
  Phone,
  MapPin,
  IndianRupee,
  TrendingUp,
  X,
  CreditCard,
  FileText,
  ArrowDownToLine,
  ArrowUpFromLine,
  Loader2,
  Edit2,
  Trash2,
  Plus,
  PackageSearch,
  Receipt,
  CheckCircle2,
  AlertCircle,
  Calendar,
  MessageCircle,
  Send
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { canUseFeature } from "../utils/planLimits";
import { format } from "date-fns";
import Skeleton from "../components/Skeleton";
import { generateCustomerReportPDF } from "../utils/CustomerReportPDF";
import { generateCustomerItemsPDF } from "../utils/CustomerItemsPDF";
import { formatWhatsAppPhone } from "../utils/whatsapp";

interface CustomerItem {
  _id: string;
  name: string;
  unit: string;
  totalQuantity: number;
  totalAmount: number;
  firstPurchaseDate: string;
  lastPurchaseDate: string;
}

interface LedgerItem {
  name: string;
  quantity: number;
  unit: string;
  price: number;
  mrp?: number;
  total: number;
}

interface LedgerEntry {
  id: string;
  type: 'sale' | 'payment';
  date: string;
  amount: number;
  paid?: number;
  due?: number;
  invoiceNumber?: string;
  paymentMode?: string;
  notes?: string;
  items?: LedgerItem[];
  runningBalance: number;
  status?: string;
  returnStatus?: 'none' | 'partial' | 'full';
  returnedAmount?: number;
  originalTotalAmount?: number;
  returns?: {
    _id: string;
    creditNoteNumber: string;
    totalReturnAmount: number;
    dueReduced?: number;
    cashRefunded?: number;
    refundMode?: string;
    reason?: string;
    returnDate: string;
  }[];
}

interface CustomerData {
  _id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  gstin?: string;
  totalSales: number;
  totalAmount: number;
  totalPaid: number;
  totalDue: number;
  lastSaleDate?: string;
  lastWhatsAppReminderAt?: string;
  invoiceCount: number;
}

const Customers = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const hasAutoWhatsApp = canUseFeature(user?.planType || 'free', 'hasAutoWhatsAppReminders');
  const { data: customers = [], isLoading: loading } = useQuery<CustomerData[]>({
    queryKey: ["customers"],
    queryFn: async () => {
      const res = await axios.get("/api/customers", {
        headers: { Authorization: `Bearer ${user?.token}` },
      });
      return res.data;
    },
    enabled: !!user?.token,
  });

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<CustomerData | null>(null);
  const [searchParams] = useSearchParams();
  const [transactionFilter, setTransactionFilter] = useState<'all' | 'sales' | 'payments'>('all');

  useEffect(() => {
    const custId = searchParams.get('id');
    if (custId && customers.length > 0 && !selected) {
      const found = customers.find(c => c._id === custId);
      if (found) {
        handleSelectCustomer(found);
      }
    }
  }, [searchParams, customers]);

  const queryClient = useQueryClient();
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [customerItems, setCustomerItems] = useState<CustomerItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [activeTab, setActiveTab] = useState<'ledger' | 'items'>('ledger');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerData | null>(null);
  const [customerForm, setCustomerForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    gstin: "",
    state: "Bihar",
    stateCode: "10"
  });
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState("cash");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [submittingCustomer, setSubmittingCustomer] = useState(false);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportStartDate, setReportStartDate] = useState("");
  const [reportEndDate, setReportEndDate] = useState("");
  const [generatingReport, setGeneratingReport] = useState(false);

  const [sendingSingleReminder, setSendingSingleReminder] = useState(false);
  const [showBulkReminderModal, setShowBulkReminderModal] = useState(false);
  const [sendingBulkReminders, setSendingBulkReminders] = useState(false);
  const [respectCooldown, setRespectCooldown] = useState(true);

  const handleSendSingleApiReminder = async () => {
    if (!selected || sendingSingleReminder) return;
    setSendingSingleReminder(true);
    try {
      const res = await axios.post(
        `/api/whatsapp/remind/${selected._id}`,
        {},
        { headers: { Authorization: `Bearer ${user?.token}` } }
      );
      showToast(res.data.message || "WhatsApp reminder sent!", "success");
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to send WhatsApp reminder", "error");
    } finally {
      setSendingSingleReminder(false);
    }
  };

  const handleSendBulkReminders = async () => {
    if (sendingBulkReminders) return;
    setSendingBulkReminders(true);
    try {
      const res = await axios.post(
        "/api/whatsapp/remind-all",
        { respectCooldown },
        { headers: { Authorization: `Bearer ${user?.token}` } }
      );
      showToast(res.data.message || "Bulk reminders processed", res.data.failed > 0 && res.data.sent === 0 ? "error" : "success");
      setShowBulkReminderModal(false);
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to send bulk reminders", "error");
    } finally {
      setSendingBulkReminders(false);
    }
  };

  const handleDeleteCustomer = async (e: React.MouseEvent, c: CustomerData) => {
    e.stopPropagation();
    if (!window.confirm(`Are you sure you want to delete ${c.name}? This will remove their record from your database.`)) return;
    
    try {
      await axios.delete(`/api/customers/${c._id}`, {
        headers: { Authorization: `Bearer ${user?.token}` }
      });
      showToast("Customer deleted successfully", "success");
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      if (selected?._id === c._id) setSelected(null);
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to delete customer", "error");
    }
  };

  const handleEditCustomer = (e: React.MouseEvent, c: any) => {
    e.stopPropagation();
    setIsEditing(true);
    setEditingCustomer(c);
    setCustomerForm({
      name: c.name,
      phone: c.phone || "",
      email: c.email || "",
      address: c.address || "",
      gstin: c.gstin || "",
      state: c.state || "Bihar",
      stateCode: c.stateCode || "10"
    });
    setShowCustomerModal(true);
  };

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingCustomer(true);
    try {
      if (isEditing && editingCustomer) {
        await axios.put(`/api/customers/${editingCustomer._id}`, customerForm, {
          headers: { Authorization: `Bearer ${user?.token}` }
        });
        showToast("Customer updated successfully", "success");
      } else {
        await axios.post("/api/customers", customerForm, {
          headers: { Authorization: `Bearer ${user?.token}` }
        });
        showToast("Customer created successfully", "success");
      }
      setShowCustomerModal(false);
      setEditingCustomer(null);
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    } catch (err: any) {
      showToast(err.response?.data?.message || "Action failed", "error");
    } finally {
      setSubmittingCustomer(false);
    }
  };

  const handleSelectCustomer = async (c: CustomerData) => {
    setSelected(c);
    setLoadingLedger(true);
    setLoadingItems(true);
    setActiveTab('ledger');
    try {
      const [ledgerRes, itemsRes] = await Promise.all([
        axios.get(`/api/customers/${c._id}/ledger`, { headers: { Authorization: `Bearer ${user?.token}` } }),
        axios.get(`/api/customers/${c._id}/items`, { headers: { Authorization: `Bearer ${user?.token}` } })
      ]);
      setLedger(ledgerRes.data);
      setCustomerItems(itemsRes.data);
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to load customer data", "error");
    } finally {
      setLoadingLedger(false);
      setLoadingItems(false);
    }
  };

  const handleDownloadReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setGeneratingReport(true);
    try {
      const params = new URLSearchParams();
      if (reportStartDate) params.append('startDate', reportStartDate);
      if (reportEndDate) params.append('endDate', reportEndDate);
      
      const res = await axios.get(`/api/customers/${selected._id}/report?${params.toString()}`, {
        headers: { Authorization: `Bearer ${user?.token}` }
      });
      
      generateCustomerReportPDF({
        customer: res.data.customer,
        summary: res.data.summary,
        transactions: res.data.transactions,
        dateRange: { start: reportStartDate, end: reportEndDate },
        companyName: user?.companyName || "BILLSCALE"
      });
      
      showToast("Report generated successfully", "success");
      setShowReportModal(false);
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to generate report", "error");
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleDownloadItems = () => {
    if (!selected || customerItems.length === 0) return;
    try {
      generateCustomerItemsPDF(selected, customerItems, user?.companyName || "BILLSCALE");
      showToast("Items list downloaded successfully", "success");
    } catch (err) {
      showToast("Failed to generate PDF", "error");
    }
  };

  const isSubmittingPaymentRef = useRef(false);

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !paymentAmount || isSubmittingPaymentRef.current) return;
    isSubmittingPaymentRef.current = true;
    setSubmittingPayment(true);
    try {
      await axios.post(`/api/customers/${selected._id}/payments`, {
        amount: Number(paymentAmount),
        paymentMode,
        notes: paymentNotes
      }, {
        headers: { Authorization: `Bearer ${user?.token}` }
      });
      showToast("Payment recorded successfully", "success");
      setShowPaymentModal(false);
      setPaymentAmount("");
      setPaymentNotes("");
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      const curDue = Number(selected.totalDue) || 0;
      const curPaid = Number(selected.totalPaid) || 0;
      const payAmount = Number(paymentAmount) || 0;
      const updatedCustomer = { ...selected, totalDue: curDue - payAmount, totalPaid: curPaid + payAmount };
      handleSelectCustomer(updatedCustomer);
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to record payment", "error");
    } finally {
      isSubmittingPaymentRef.current = false;
      setSubmittingPayment(false);
    }
  };

  const searchLower = (search || "").toLowerCase().trim();
  const filtered = customers.filter((c) => {
    if (!c) return false;
    const name = (c.name || "").toLowerCase();
    const phone = (c.phone || "").toLowerCase();
    const address = (c.address || "").toLowerCase();
    const gstin = (c.gstin || "").toLowerCase();
    return (
      name.includes(searchLower) ||
      phone.includes(searchLower) ||
      address.includes(searchLower) ||
      gstin.includes(searchLower)
    );
  });

  const totalCustomers = customers.length;
  const totalRevenue = customers.reduce((a, c) => a + (Number(c.totalAmount) || 0), 0);
  const totalDueAll = customers.reduce((a, c) => a + Math.max(0, Number(c.totalDue) || 0), 0);
  const dueCustomersWithPhone = customers.filter(
    (c) => (Number(c.totalDue) || 0) > 0 && formatWhatsAppPhone(c.phone).length >= 10
  );

  if (loading) return <Skeleton count={5} />;

  return (
    <div className="space-y-6">
      {/* Customer Detail side panel */}
      {selected && (
        <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm z-[100] flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-4xl max-h-[92vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-5 sm:p-6 bg-navy-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="w-12 h-12 bg-accent-600 rounded-2xl flex items-center justify-center text-white font-black text-xl shadow-lg">
                  {(selected.name || "C").charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-2">
                    {selected.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-navy-200 font-medium mt-0.5">
                    {selected.phone && (
                      <span className="flex items-center gap-1">
                        <Phone size={12} className="text-accent-400" /> {selected.phone}
                      </span>
                    )}
                    {selected.address && (
                      <span className="flex items-center gap-1 max-w-xs truncate">
                        <MapPin size={12} className="text-accent-400" /> {selected.address}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {selected.phone && (Number(selected.totalDue) || 0) > 0 && (
                  <>
                    {hasAutoWhatsApp && (
                      <button
                        type="button"
                        onClick={handleSendSingleApiReminder}
                        disabled={sendingSingleReminder}
                        className="p-2.5 bg-accent-600 hover:bg-accent-500 text-white rounded-xl transition-all shadow-md flex items-center gap-1.5 disabled:opacity-60"
                        title="Send Official Meta WhatsApp Template Reminder"
                      >
                        {sendingSingleReminder ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Send size={14} />
                        )}
                        <span className="text-xs font-black px-0.5">Auto Remind</span>
                      </button>
                    )}
                    <a
                      href={`https://wa.me/${formatWhatsAppPhone(selected.phone)}?text=${encodeURIComponent(
                        `Hello ${selected.name},\nYour total outstanding dues amount is: Rs. ${(Number(selected.totalDue) || 0).toLocaleString()}.\nPlease clear the payment at your earliest convenience.\nThank you,\n${user?.companyName || "BillScale"}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition-all shadow-md"
                      title="Open Manual WhatsApp Chat"
                    >
                      <span className="text-xs font-black px-1">WhatsApp</span>
                    </a>
                  </>
                )}
                <button
                  onClick={() => setSelected(null)}
                  className="p-2.5 bg-navy-800 hover:bg-navy-700 text-navy-200 hover:text-white rounded-xl transition-all"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Dues and Business Summary Cards */}
            <div className="p-4 sm:p-6 bg-surface-50 border-b border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                {/* Total Dues Card */}
                <div
                  className={`p-4 rounded-2xl border ${
                    (selected.totalDue || 0) > 0
                      ? "bg-rose-50 border-rose-200 text-rose-900"
                      : "bg-emerald-50 border-emerald-200 text-emerald-900"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider opacity-70">
                      {(selected.totalDue || 0) > 0 
                        ? "Total Outstanding Due" 
                        : ((selected.totalDue || 0) < 0 ? "Advance Credit (Jama)" : "Account Status")}
                    </span>
                    {(selected.totalDue || 0) > 0 ? (
                      <AlertCircle size={16} className="text-rose-600" />
                    ) : (
                      <CheckCircle2 size={16} className="text-emerald-600" />
                    )}
                  </div>
                  <p className="text-2xl sm:text-3xl font-black tracking-tight">
                    ₹{Math.abs(selected.totalDue || 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] font-bold mt-1 opacity-80">
                    {(selected.totalDue || 0) > 0 
                      ? "Pending payment from customer" 
                      : ((selected.totalDue || 0) < 0 ? "Advance credit deposited with merchant" : "All cleared (No Dues)")}
                  </p>
                </div>

                {/* Total Business Card */}
                <div className="p-4 rounded-2xl bg-navy-900 text-white border border-navy-800 shadow-sm">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-navy-300">
                      Total Business
                    </span>
                    <TrendingUp size={16} className="text-accent-400" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    ₹{Number(selected.totalAmount || 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] font-semibold text-navy-200 mt-1">
                    Total {selected.invoiceCount} invoices generated
                  </p>
                </div>

                {/* Total Paid Card */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 text-navy-900 shadow-sm">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Total Paid
                    </span>
                    <IndianRupee size={16} className="text-emerald-600" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-emerald-600 tracking-tight">
                    ₹{Number(selected.totalPaid || 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] font-bold text-slate-500 mt-1">
                    {selected.lastSaleDate
                      ? `Last Invoice: ${format(new Date(selected.lastSaleDate), "dd MMM yyyy")}`
                      : "New Account"}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-200/80">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('ledger')}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                      activeTab === 'ledger'
                        ? "bg-navy-900 text-white shadow"
                        : "bg-white text-navy-800 border border-slate-200 hover:bg-navy-50"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Receipt size={14} /> Date-Wise Invoices &amp; Items
                    </div>
                  </button>
                  <button
                    onClick={() => setActiveTab('items')}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                      activeTab === 'items'
                        ? "bg-navy-900 text-white shadow"
                        : "bg-white text-navy-800 border border-slate-200 hover:bg-navy-50"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <PackageSearch size={14} /> Items Summary
                    </div>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowReportModal(true)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-white text-navy-800 border border-slate-200 rounded-xl text-xs font-bold hover:bg-navy-50 transition-colors shadow-sm"
                  >
                    <ArrowDownToLine size={14} /> PDF Statement
                  </button>
                  <button
                    onClick={() => setShowPaymentModal(true)}
                    className="flex items-center gap-1.5 px-4 py-2 bg-accent-600 text-white rounded-xl text-xs font-black hover:bg-accent-700 transition-colors shadow-lg shadow-accent-600/30"
                  >
                    <IndianRupee size={14} /> Receive Payment
                  </button>
                </div>
              </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {activeTab === 'ledger' ? (
                <div>
                  {/* Transaction Filter Chips */}
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                      Transaction & Items History (Date-Wise):
                    </p>
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-xl text-[10px] font-bold">
                      <button
                        onClick={() => setTransactionFilter('all')}
                        className={`px-3 py-1 rounded-lg transition-all ${
                          transactionFilter === 'all'
                            ? "bg-white text-slate-900 shadow-sm font-black"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        All ({ledger.length})
                      </button>
                      <button
                        onClick={() => setTransactionFilter('sales')}
                        className={`px-3 py-1 rounded-lg transition-all ${
                          transactionFilter === 'sales'
                            ? "bg-white text-rose-600 shadow-sm font-black"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Invoices & Items ({ledger.filter(e => e.type === 'sale').length})
                      </button>
                      <button
                        onClick={() => setTransactionFilter('payments')}
                        className={`px-3 py-1 rounded-lg transition-all ${
                          transactionFilter === 'payments'
                            ? "bg-white text-emerald-600 shadow-sm font-black"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Payments Received ({ledger.filter(e => e.type === 'payment').length})
                      </button>
                    </div>
                  </div>

                  {loadingLedger ? (
                    <div className="p-12 flex flex-col items-center justify-center text-slate-400">
                      <Loader2 size={32} className="text-primary-600 animate-spin mb-2" />
                      <p className="text-xs font-bold">Loading ledger history...</p>
                    </div>
                  ) : ledger.length === 0 ? (
                    <div className="p-12 text-center bg-slate-50 rounded-2xl border border-slate-100 text-slate-400 text-sm font-medium">
                      No transaction records found for this customer.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {ledger
                        .filter(entry => {
                          if (transactionFilter === 'sales') return entry.type === 'sale';
                          if (transactionFilter === 'payments') return entry.type === 'payment';
                          return true;
                        })
                        .map((entry, idx) => {
                          const isSale = entry.type === 'sale';
                          const isRefundOut = !isSale && entry.amount < 0;
                          const hasDueOnBill = isSale && (entry.due || 0) > 0;

                          return (
                            <div
                              key={idx}
                              className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                                isSale
                                  ? entry.status === 'returned'
                                    ? "bg-purple-50/30 border-purple-200 hover:border-purple-300 shadow-sm"
                                    : hasDueOnBill
                                    ? "bg-white border-rose-200 hover:border-rose-300 shadow-sm"
                                    : "bg-white border-slate-200 hover:border-slate-300 shadow-sm"
                                  : isRefundOut
                                  ? "bg-purple-50/40 border-purple-200 hover:border-purple-300 shadow-sm"
                                  : "bg-emerald-50/50 border-emerald-200 hover:border-emerald-300 shadow-sm"
                              }`}
                            >
                              {/* Top Row: Date, Invoice / Payment title, and Amount */}
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                                <div className="flex items-center gap-3">
                                  <div
                                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                                      isSale
                                        ? entry.status === 'returned'
                                          ? "bg-purple-100 text-purple-700"
                                          : hasDueOnBill
                                          ? "bg-rose-100 text-rose-700"
                                          : "bg-slate-100 text-slate-700"
                                        : isRefundOut
                                        ? "bg-purple-100 text-purple-700"
                                        : "bg-emerald-100 text-emerald-700"
                                    }`}
                                  >
                                    {isSale ? <Receipt size={20} /> : isRefundOut ? <ArrowUpFromLine size={20} /> : <ArrowDownToLine size={20} />}
                                  </div>
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="text-sm font-black text-slate-900">
                                        {isSale
                                          ? `Invoice #${entry.invoiceNumber || 'INV'}`
                                          : isRefundOut
                                          ? `Refund Paid (Return)`
                                          : `Payment Received`}
                                      </p>
                                      {isSale && (
                                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                          {entry.paymentMode || 'cash'}
                                        </span>
                                      )}
                                      {isSale && entry.status === 'returned' && (
                                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-purple-100 text-purple-700">
                                          Returned{entry.originalTotalAmount ? ` (Orig ₹${entry.originalTotalAmount.toLocaleString()})` : ''}
                                        </span>
                                      )}
                                      {isSale && entry.returnStatus === 'partial' && (
                                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-purple-100 text-purple-700">
                                          Partial Return (-₹{(entry.returnedAmount || 0).toLocaleString()})
                                        </span>
                                      )}
                                      {!isSale && entry.paymentMode && (
                                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                          isRefundOut ? "bg-purple-100 text-purple-800" : "bg-emerald-100 text-emerald-800"
                                        }`}>
                                          {entry.paymentMode}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-500 font-semibold flex items-center gap-1 mt-0.5">
                                      <Calendar size={12} className="text-slate-400" />
                                      {format(new Date(entry.date), "dd MMM yyyy, hh:mm a")}
                                    </p>
                                  </div>
                                </div>

                                {/* Amounts Summary */}
                                <div className="flex items-baseline justify-between sm:justify-end gap-3 sm:gap-6 pt-2 sm:pt-0">
                                  <div className="text-left sm:text-right">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                      {isSale ? "Invoice Total" : isRefundOut ? "Refunded Amount" : "Received Amount"}
                                    </span>
                                    <span
                                      className={`text-base font-black ${
                                        isSale ? "text-slate-900" : isRefundOut ? "text-purple-700" : "text-emerald-600"
                                      }`}
                                    >
                                      {isSale ? "" : isRefundOut ? "- " : "+ "}₹{Math.abs(entry.amount).toLocaleString()}
                                    </span>
                                  </div>

                                  {isSale && (
                                    <>
                                      <div className="text-left sm:text-right">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                          Amount Paid
                                        </span>
                                        <span className="text-sm font-black text-emerald-600">
                                          ₹{(entry.paid || 0).toLocaleString()}
                                        </span>
                                      </div>

                                      <div className="text-left sm:text-right">
                                        <span className="text-[10px] font-black uppercase tracking-wider text-rose-500 block">
                                          Due on Bill
                                        </span>
                                        <span
                                          className={`text-sm font-black px-2 py-0.5 rounded-lg inline-block ${
                                            entry.status === 'returned'
                                              ? "bg-purple-100 text-purple-700"
                                              : hasDueOnBill
                                              ? "bg-rose-100 text-rose-700"
                                              : "bg-emerald-100 text-emerald-700"
                                          }`}
                                        >
                                          {entry.status === 'returned'
                                            ? "Returned"
                                            : hasDueOnBill
                                            ? `₹${(entry.due || 0).toLocaleString()}`
                                            : "Paid"}
                                        </span>
                                      </div>
                                    </>
                                  )}

                                  <div className="text-left sm:text-right bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-100">
                                    <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">
                                      {entry.runningBalance < 0 ? "Advance Credit" : "Balance Due"}
                                    </span>
                                    <span className={`text-xs font-black ${entry.runningBalance < 0 ? "text-emerald-600" : "text-slate-800"}`}>
                                      {entry.runningBalance < 0
                                        ? `₹${Math.abs(entry.runningBalance).toLocaleString()} (Cr)`
                                        : `₹${entry.runningBalance.toLocaleString()}`}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Purchased Items List: "Kya kya saman liya hai" */}
                              {isSale && entry.items && entry.items.length > 0 && (
                                <div className="mt-3 pt-3 bg-slate-50/70 rounded-xl p-3 border border-slate-100">
                                  <div className="flex items-center justify-between mb-2">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                                      <PackageSearch size={12} className="text-primary-600" />
                                      Purchased Items ({entry.items.length} items):
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    {entry.items.map((item, itemIdx) => (
                                      <div
                                        key={itemIdx}
                                        className="bg-white p-2.5 rounded-xl border border-slate-100 flex items-center justify-between text-xs"
                                      >
                                        <div>
                                          <p className="font-bold text-slate-800 leading-tight">
                                            {item.name}
                                          </p>
                                          <p className="text-[10px] font-semibold text-slate-400 mt-0.5">
                                            Qty: {item.quantity} {item.unit || "pcs"} × ₹{item.price}
                                          </p>
                                        </div>
                                        <p className="font-black text-slate-900 text-sm">
                                          ₹{item.total.toLocaleString()}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Credit Notes / Returns attached to this bill */}
                              {isSale && entry.returns && entry.returns.length > 0 && (
                                <div className="mt-3 pt-2.5 bg-purple-50/70 rounded-xl p-3 border border-purple-100 space-y-1.5">
                                  <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 block">
                                    Credit Notes / Returns ({entry.returns.length}):
                                  </span>
                                  {entry.returns.map((ret) => (
                                    <div key={ret._id} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white px-2.5 py-1.5 rounded-lg border border-purple-100">
                                      <span className="font-bold text-slate-700">
                                        <span className="text-purple-700 font-black">{ret.creditNoteNumber}</span>
                                        {" "}({format(new Date(ret.returnDate), "dd MMM yyyy")})
                                        {ret.reason ? ` — ${ret.reason}` : ""}
                                      </span>
                                      <span className="font-black text-purple-700">
                                        -₹{ret.totalReturnAmount.toLocaleString()}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Payment Notes */}
                              {!isSale && entry.notes && (
                                <div className="mt-2 text-xs font-medium text-slate-600 bg-white/60 p-2 rounded-lg border border-emerald-100">
                                  <span className="font-bold text-slate-500">Notes: </span>
                                  {entry.notes}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              ) : (
                /* Items Summary Tab */
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                      All Products Purchased to Date (Consolidated):
                    </p>
                    <button
                      onClick={handleDownloadItems}
                      className="flex items-center gap-1.5 bg-white text-slate-700 border border-slate-200 px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-slate-100 transition-colors"
                    >
                      <ArrowDownToLine size={13} /> Download Items PDF
                    </button>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                    {loadingItems ? (
                      <div className="p-8 flex justify-center">
                        <Loader2 size={24} className="text-primary-500 animate-spin" />
                      </div>
                    ) : customerItems.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 text-sm font-medium">
                        No item purchase records found
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                        {customerItems.map((item, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 sm:p-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
                          >
                            <div>
                              <p className="text-sm font-bold text-slate-800">
                                {item.name}
                              </p>
                              <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                                Last Purchase: {format(new Date(item.lastPurchaseDate), "dd MMM yyyy")}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-black text-slate-800">
                                {item.totalQuantity} {item.unit || "pcs"}
                              </p>
                              <p className="text-[11px] text-primary-600 font-black mt-0.5">
                                Total: ₹{item.totalAmount.toLocaleString()}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {showPaymentModal && selected && (
        <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in duration-200">
            <div className="bg-navy-900 p-6 text-white text-center">
              <div className="w-14 h-14 bg-accent-600 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg">
                <CreditCard size={28} />
              </div>
              <h3 className="text-xl font-black">Receive Payment</h3>
              <p className="text-navy-200 text-sm mt-1">from {selected.name}</p>
            </div>
            <form onSubmit={handlePaymentSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-black uppercase tracking-widest text-navy-800 mb-2">
                  Amount Received (₹)
                </label>
                <div className="relative">
                  <IndianRupee className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                  <input
                    type="number"
                    required
                    min="1"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="w-full bg-surface-50 border border-slate-200 rounded-xl py-3 pl-12 pr-4 text-navy-900 font-bold focus:bg-white focus:ring-4 focus:ring-accent-500/10 focus:border-accent-500 outline-none transition-all"
                    placeholder="Enter amount"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-black uppercase tracking-widest text-navy-800 mb-2">
                  Payment Mode
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full bg-surface-50 border border-slate-200 rounded-xl p-3 text-navy-900 font-bold focus:bg-white focus:ring-4 focus:ring-accent-500/10 focus:border-accent-500 outline-none"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-black uppercase tracking-widest text-navy-800 mb-2">
                  Notes (Optional)
                </label>
                <textarea
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  className="w-full bg-surface-50 border border-slate-200 rounded-xl p-3 text-navy-900 font-medium focus:bg-white focus:ring-4 focus:ring-accent-500/10 focus:border-accent-500 outline-none resize-none"
                  placeholder="e.g. Cleared pending dues"
                  rows={2}
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="flex-1 py-3 bg-accent-600 text-white font-black uppercase tracking-wider text-xs rounded-xl hover:bg-accent-700 transition-colors shadow-lg shadow-accent-600/30 disabled:opacity-70 flex justify-center items-center gap-2"
                >
                  {submittingPayment ? <Loader2 size={18} className="animate-spin" /> : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {showReportModal && selected && (
        <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in duration-200">
            <div className="bg-navy-900 p-6 text-white text-center">
              <div className="w-14 h-14 bg-navy-800 border border-navy-700 text-accent-400 rounded-2xl flex items-center justify-center mx-auto mb-3">
                <FileText size={28} />
              </div>
              <h3 className="text-xl font-black">Download Report</h3>
              <p className="text-navy-200 text-sm mt-1">for {selected.name}</p>
            </div>
            <form onSubmit={handleDownloadReport} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-black uppercase tracking-widest text-navy-800 mb-2">
                  Start Date (Optional)
                </label>
                <input
                  type="date"
                  value={reportStartDate}
                  onChange={(e) => setReportStartDate(e.target.value)}
                  className="w-full bg-surface-50 border border-slate-200 rounded-xl p-3 text-navy-900 font-bold focus:bg-white focus:border-accent-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-black uppercase tracking-widest text-navy-800 mb-2">
                  End Date (Optional)
                </label>
                <input
                  type="date"
                  value={reportEndDate}
                  onChange={(e) => setReportEndDate(e.target.value)}
                  className="w-full bg-surface-50 border border-slate-200 rounded-xl p-3 text-navy-900 font-bold focus:bg-white focus:border-accent-500 outline-none"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generatingReport}
                  className="flex-1 py-3 bg-accent-600 text-white font-black uppercase tracking-wider text-xs rounded-xl hover:bg-accent-700 transition-colors shadow-lg shadow-accent-600/30 disabled:opacity-70 flex justify-center items-center gap-2"
                >
                  {generatingReport ? <Loader2 size={18} className="animate-spin" /> : 'Download PDF'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div>
          <h1 className="text-2xl font-black text-navy-900 tracking-tight">Customers</h1>
          <p className="text-slate-500 text-sm font-medium">
            View and manage your customer database &amp; udhaar
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (!hasAutoWhatsApp) {
                showToast("Upgrade to Basic or Business plan for WhatsApp Auto-Reminders", "info");
                navigate("/dashboard/pricing");
                return;
              }
              setShowBulkReminderModal(true);
            }}
            disabled={hasAutoWhatsApp && dueCustomersWithPhone.length === 0}
            className="flex items-center justify-center gap-2 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl font-black uppercase tracking-wider text-xs hover:bg-emerald-700 transition-all shadow-md shadow-emerald-600/20 active:scale-95 disabled:opacity-50"
          >
            <MessageCircle size={17} />
            Send Due Reminders ({dueCustomersWithPhone.length})
          </button>
          <button
            onClick={() => {
              setIsEditing(false);
              setCustomerForm({
                name: "",
                phone: "",
                email: "",
                address: "",
                gstin: "",
                state: "Bihar",
                stateCode: "10"
              });
              setShowCustomerModal(true);
            }}
            className="flex items-center justify-center gap-2 bg-accent-600 text-white px-6 py-3.5 rounded-2xl font-black uppercase tracking-wider text-xs hover:bg-accent-700 transition-all shadow-[0_10px_24px_-6px_rgba(234,88,12,0.45)] active:scale-95"
          >
            <Plus size={18} />
            Add Customer
          </button>
        </div>
      </div>

      {/* Bulk WhatsApp Due Reminders Modal */}
      {showBulkReminderModal && (
        <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm z-[120] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in duration-200">
            <div className="bg-navy-900 p-6 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-emerald-600 rounded-2xl flex items-center justify-center">
                  <MessageCircle size={22} />
                </div>
                <div>
                  <h3 className="text-lg font-black">Bulk Udhaar Reminders</h3>
                  <p className="text-xs text-navy-200">Via Official Meta WhatsApp API</p>
                </div>
              </div>
              <button onClick={() => setShowBulkReminderModal(false)} className="text-navy-200 hover:text-white">
                <X size={22} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 bg-surface rounded-2xl border border-slate-200">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Due Customers</p>
                  <p className="text-2xl font-black text-navy-900 mt-1">{dueCustomersWithPhone.length}</p>
                </div>
                <div className="p-4 bg-rose-50 rounded-2xl border border-rose-100">
                  <p className="text-[10px] font-black uppercase tracking-widest text-rose-500">Total Pending</p>
                  <p className="text-2xl font-black text-rose-600 mt-1">₹{totalDueAll.toLocaleString("en-IN")}</p>
                </div>
              </div>

              <label className="flex items-start gap-3 p-3.5 bg-surface rounded-2xl border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={respectCooldown}
                  onChange={(e) => setRespectCooldown(e.target.checked)}
                  className="mt-0.5 accent-emerald-600"
                />
                <span className="text-xs text-slate-700 font-medium leading-relaxed">
                  Skip customers who already received a reminder within your configured cooldown days &amp; minimum due threshold
                </span>
              </label>

              <p className="text-[11px] text-slate-500 font-medium">
                You can configure BillScale or your own Meta WhatsApp API token &amp; daily auto-cron in{" "}
                <button
                  type="button"
                  onClick={() => {
                    setShowBulkReminderModal(false);
                    navigate("/dashboard/settings?tab=whatsapp");
                  }}
                  className="text-emerald-600 font-bold underline"
                >
                  Settings → WhatsApp Reminders
                </button>
                .
              </p>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBulkReminderModal(false)}
                  className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-100 rounded-xl transition-colors text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSendBulkReminders}
                  disabled={sendingBulkReminders}
                  className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-wider text-xs rounded-xl transition-colors shadow-lg shadow-emerald-600/25 disabled:opacity-60 flex justify-center items-center gap-2"
                >
                  {sendingBulkReminders ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
                  {sendingBulkReminders ? "Sending..." : "Send Now"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Summary Cards: 30% Navy + White */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white border border-navy-700/70 rounded-3xl p-6 shadow-lg">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2.5 bg-accent-600 text-white rounded-xl">
              <Users size={18} />
            </div>
            <p className="text-[10px] font-black uppercase tracking-widest text-navy-300">
              Total Customers
            </p>
          </div>
          <p className="text-3xl font-black text-white">{totalCustomers}</p>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2.5 bg-navy-900 text-accent-400 rounded-xl">
              <TrendingUp size={18} />
            </div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Total Revenue
            </p>
          </div>
          <p className="text-3xl font-black text-navy-900">
            ₹{totalRevenue.toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-rose-200 rounded-3xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl border border-rose-100">
              <IndianRupee size={18} />
            </div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Total Due
            </p>
          </div>
          <p className="text-3xl font-black text-rose-600">
            ₹{totalDueAll.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="flex items-center relative bg-white rounded-2xl border border-slate-200/80 shadow-sm focus-within:ring-4 focus-within:ring-accent-500/10 focus-within:border-accent-500 transition-all">
        <Search className="absolute left-4 text-slate-400" size={20} />
        <input
          type="text"
          placeholder="Search by name or phone..."
          className="w-full bg-transparent !border-none py-4 pl-12 pr-4 !outline-none text-navy-900 font-bold placeholder:font-medium"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Customer Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((c) => (
          <div
            key={c._id}
            onClick={() => handleSelectCustomer(c)}
            className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 cursor-pointer hover:shadow-lg hover:border-navy-300 transition-all group"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="w-12 h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center font-black text-lg shadow-sm group-hover:bg-accent-600 group-hover:text-white transition-colors">
                {(c.name || "C").charAt(0).toUpperCase()}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={(e) => handleEditCustomer(e, c)}
                  className="p-2 bg-surface-50 text-navy-700 hover:text-accent-600 hover:bg-accent-50 rounded-xl transition-all"
                >
                  <Edit2 size={16} />
                </button>
                <button
                  onClick={(e) => handleDeleteCustomer(e, c)}
                  className="p-2 bg-surface-50 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <h3 className="text-lg font-black text-navy-900 group-hover:text-accent-600 transition-colors tracking-tight">
              {c.name}
            </h3>
            {c.phone && (
              <div className="flex items-center gap-2 mt-1">
                <Phone size={12} className="text-slate-400" />
                <p className="text-sm text-slate-500 font-medium">{c.phone}</p>
              </div>
            )}
            {c.address && (
              <div className="flex items-center gap-2 mt-1">
                <MapPin size={12} className="text-slate-400" />
                <p className="text-sm text-slate-500 font-medium truncate">
                  {c.address}
                </p>
              </div>
            )}
            <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Total Business
                </p>
                <p className="text-xl font-black text-navy-900">
                  ₹{c.totalAmount.toLocaleString()}
                </p>
              </div>
              {c.totalDue > 0 && (
                <div className="text-right">
                  <p className="text-[10px] font-black uppercase tracking-widest text-rose-400">
                    Due
                  </p>
                  <p className="text-lg font-black text-rose-600">
                    ₹{c.totalDue.toLocaleString()}
                  </p>
                </div>
              )}
              {c.lastSaleDate && (
                <div className="text-right">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Last Sale
                  </p>
                  <p className="text-xs font-bold text-navy-700">
                    {format(new Date(c.lastSaleDate), "dd MMM yy")}
                  </p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-slate-200">
          <div className="w-16 h-16 bg-navy-50 text-navy-300 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Users size={32} />
          </div>
          <h3 className="text-lg font-bold text-navy-900">
            No customers found
          </h3>
          <p className="text-slate-500">
            Record sales to automatically add customers here.
          </p>
        </div>
      )}

      {/* Add/Edit Customer Modal */}
      {showCustomerModal && (
        <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm z-[120] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in duration-200">
            <div className="bg-navy-900 p-6 text-white flex items-center justify-between">
              <h3 className="text-xl font-black">{isEditing ? 'Edit Customer' : 'Add New Customer'}</h3>
              <button onClick={() => setShowCustomerModal(false)} className="text-navy-200 hover:text-white">
                <X size={24} />
              </button>
            </div>
            <form onSubmit={handleCustomerSubmit} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-black uppercase tracking-widest text-navy-800 mb-2">Customer Name*</label>
                <input
                  type="text"
                  required
                  value={customerForm.name}
                  onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })}
                  className="w-full bg-surface-50 border border-slate-200 rounded-xl p-3 text-navy-900 font-bold focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 outline-none"
                  placeholder="e.g. Rahul Kumar"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black uppercase tracking-widest text-navy-800 mb-2">Phone</label>
                  <input
                    type="tel"
                    value={customerForm.phone}
                    onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })}
                    className="w-full bg-surface-50 border border-slate-200 rounded-xl p-3 text-navy-900 font-bold focus:bg-white focus:border-accent-500 outline-none"
                    placeholder="10 digit number"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black uppercase tracking-widest text-navy-800 mb-2">GSTIN</label>
                  <input
                    type="text"
                    value={customerForm.gstin}
                    onChange={(e) => setCustomerForm({ ...customerForm, gstin: e.target.value.toUpperCase() })}
                    className="w-full bg-surface-50 border border-slate-200 rounded-xl p-3 text-navy-900 font-bold focus:bg-white focus:border-accent-500 outline-none"
                    placeholder="GSTIN Number"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-black uppercase tracking-widest text-navy-800 mb-2">Email</label>
                <input
                  type="email"
                  value={customerForm.email}
                  onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })}
                  className="w-full bg-surface-50 border border-slate-200 rounded-xl p-3 text-navy-900 font-bold focus:bg-white focus:border-accent-500 outline-none"
                  placeholder="customer@email.com"
                />
              </div>
              <div>
                <label className="block text-xs font-black uppercase tracking-widest text-navy-800 mb-2">Address</label>
                <textarea
                  value={customerForm.address}
                  onChange={(e) => setCustomerForm({ ...customerForm, address: e.target.value })}
                  className="w-full bg-surface-50 border border-slate-200 rounded-xl p-3 text-navy-900 font-medium focus:bg-white focus:border-accent-500 outline-none resize-none"
                  placeholder="Full address"
                  rows={2}
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCustomerModal(false)}
                  className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCustomer}
                  className="flex-1 py-3 bg-accent-600 text-white font-black uppercase tracking-wider text-xs rounded-xl hover:bg-accent-700 transition-colors shadow-lg shadow-accent-600/30 disabled:opacity-70 flex justify-center items-center gap-2"
                >
                  {submittingCustomer ? <Loader2 size={18} className="animate-spin" /> : (isEditing ? 'Update' : 'Add')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Customers;
