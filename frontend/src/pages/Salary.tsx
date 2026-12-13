import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { 
  Wallet, DollarSign, Calendar, Eye, Send, Trash2, History, 
  User, CheckCircle2, Clock, XCircle, ArrowUpRight, Search, Plus
} from "lucide-react";
import axios from "axios";
import type { Staff } from "../types";
import { useAuth } from "../context/AuthContext";
import { TableSkeleton } from "../components/Skeleton";
import { useToast } from "../context/ToastContext";
import UpgradePrompt from "../components/UpgradePrompt";

interface PaymentItem {
  _id: string;
  amount: number;
  date: string;
  note?: string;
}

interface StaffSummaryData {
  staff: Staff;
  totalEarned: number;
  totalPaid: number;
  balance: number;
  workingDays: number;
  fullDays: number;
  halfDays: number;
  absentDays: number;
  payments: PaymentItem[];
}

const Salary = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const isContractor = user?.businessType === 'Contractor';

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const { data: staffList = [], isLoading: loading } = useQuery<Staff[]>({
    queryKey: ["staff"],
    queryFn: async () => {
      const res = await axios.get("/api/staff", {
        headers: { Authorization: `Bearer ${user?.token}` },
      });
      return res.data;
    },
    enabled: !!user?.token,
  });

  const { data: selectedStaff, isLoading: summaryLoading } = useQuery<StaffSummaryData>({
    queryKey: ["staff-summary", selectedStaffId],
    queryFn: async () => {
      const res = await axios.get(`/api/staff/summary/${selectedStaffId}`, {
        headers: { Authorization: `Bearer ${user?.token}` },
      });
      return res.data;
    },
    enabled: !!selectedStaffId,
  });

  // Pay mutation
  const payMutation = useMutation({
    mutationFn: async (data: any) => {
      return axios.post("/api/staff/pay", data, {
        headers: { Authorization: `Bearer ${user?.token}` },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["staff-summary", selectedStaffId],
      });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      showToast(t("staff.payment_success"), "success");
      setAmount("");
      setNote("");
    },
    onError: () => {
      showToast(t("staff.payment_error"), "error");
    },
  });

  // Delete Payment mutation
  const deletePaymentMutation = useMutation({
    mutationFn: async (paymentId: string) => {
      return axios.delete(`/api/staff/payment/${paymentId}`, {
        headers: { Authorization: `Bearer ${user?.token}` },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["staff-summary", selectedStaffId],
      });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      showToast("Payment entry deleted", "success");
    },
    onError: () => {
      showToast("Failed to delete payment entry", "error");
    },
  });

  const fetchStaffSummary = (staffId: string) => {
    setSelectedStaffId(staffId);
    setIsModalOpen(true);
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff || !amount || Number(amount) <= 0) return;

    payMutation.mutate({
      staffId: selectedStaff.staff._id!,
      amount: Number(amount),
      note,
      date: new Date(),
    });
  };

  const term = (searchTerm || "").toLowerCase().trim();
  const filteredStaff = staffList.filter(s => {
    if (!s) return false;
    const name = (s.name || "").toLowerCase();
    const role = (s.role || "").toLowerCase();
    return name.includes(term) || role.includes(term);
  });

  if (loading) return <TableSkeleton rows={10} />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-navy-900 tracking-tight">
            {isContractor ? "Worker Salary & Wage Khata" : t("common.salary")}
          </h1>
          <p className="text-slate-500 text-sm font-medium mt-0.5">
            {isContractor 
              ? "Track daily wages, advance payments (Diyagaya paisa), and remaining balance (Baki) for all workers."
              : t("staff.track_earnings")
            }
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-2 flex items-center shadow-sm max-w-md focus-within:border-navy-700 transition-colors">
        <Search className="text-slate-400 ml-3 mr-2" size={20} />
        <input 
          type="text" 
          placeholder="Search worker by name or role..." 
          className="w-full bg-transparent border-none py-2 pl-2 pr-4 focus:ring-0 text-navy-900 font-bold placeholder:text-slate-400 placeholder:font-medium outline-none"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Main Workers Ledger Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-navy-50/90 border-b border-navy-100">
                <th className="px-6 py-4 text-[10px] font-black uppercase text-navy-700 tracking-widest">
                  Worker / Staff
                </th>
                <th className="px-6 py-4 text-[10px] font-black uppercase text-navy-700 tracking-widest">
                  Wage Type & Rate
                </th>
                <th className="px-6 py-4 text-[10px] font-black uppercase text-navy-700 tracking-widest text-right">
                  Actions & Ledger
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStaff.map((staff) => (
                <tr
                  key={staff._id}
                  className="hover:bg-navy-50/30 transition-colors"
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center font-black text-base shadow-sm">
                        {staff.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-bold text-navy-900">{staff.name}</p>
                        <p className="text-[10px] text-accent-600 font-black uppercase tracking-wider">
                          {staff.role}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <span className="font-black text-navy-900 text-base">
                        ₹{staff.salaryAmount.toLocaleString()}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                          staff.salaryType === "monthly"
                            ? "bg-navy-50 text-navy-800 border-navy-100"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {staff.salaryType === "monthly" ? "Per Month" : "Per Day"}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => fetchStaffSummary(staff._id!)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-navy-900 text-white text-[11px] font-black uppercase tracking-widest rounded-xl hover:bg-accent-600 transition-all shadow-sm"
                    >
                      <Eye size={15} /> Open Worker Khata
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filteredStaff.length === 0 && (
            <div className="p-10 text-center text-slate-500 font-medium">
              No workers found. Go to Workers section to add team members.
            </div>
          )}
        </div>
      </div>

      {/* Staff Ledger & Payout Modal */}
      {isModalOpen && selectedStaff && (
        <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-slate-200/80 p-7 md:p-9 animate-in fade-in zoom-in duration-200 overflow-y-auto max-h-[90vh] relative custom-scrollbar">
            
            {/* Header */}
            <div className="flex justify-between items-start mb-6 pb-5 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h2 className="text-2xl md:text-3xl font-black text-navy-900 tracking-tight">
                    {selectedStaff.staff.name}
                  </h2>
                  <span className="px-3 py-1 bg-navy-50 text-navy-800 border border-navy-100 text-xs font-black rounded-full uppercase tracking-wider">
                    {selectedStaff.staff.role}
                  </span>
                </div>
                <p className="text-slate-500 text-sm font-medium">
                  Rate: ₹{selectedStaff.staff.salaryAmount.toLocaleString()} ({selectedStaff.staff.salaryType === 'monthly' ? 'Monthly' : 'Daily Wage'})
                </p>
              </div>
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  setSelectedStaffId(null);
                }}
                className="bg-navy-50 hover:bg-navy-900 w-9 h-9 rounded-xl text-navy-700 hover:text-white transition-all font-bold flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            {/* Attendance & Wages Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-7">
              <div className="bg-surface p-4 rounded-2xl border border-slate-200/80">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                  Attendance
                </p>
                <p className="text-lg font-black text-navy-900">
                  {selectedStaff.fullDays} Full <span className="text-slate-400 font-normal">|</span> {selectedStaff.halfDays} Half
                </p>
                <p className="text-[11px] font-semibold text-slate-500 mt-1">
                  Total {selectedStaff.workingDays} working days
                </p>
              </div>

              <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200/80">
                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700 mb-1">
                  Total Earned (Kamaee)
                </p>
                <p className="text-xl font-black text-emerald-700">
                  ₹{selectedStaff.totalEarned.toLocaleString()}
                </p>
                <p className="text-[11px] font-semibold text-emerald-600 mt-1">
                  Calculated from attendance
                </p>
              </div>

              <div className="bg-navy-50/80 p-4 rounded-2xl border border-navy-100">
                <p className="text-[10px] font-black uppercase tracking-widest text-navy-700 mb-1">
                  Total Paid (Diyagaya)
                </p>
                <p className="text-xl font-black text-navy-900">
                  ₹{selectedStaff.totalPaid.toLocaleString()}
                </p>
                <p className="text-[11px] font-semibold text-navy-600 mt-1">
                  Advance + payouts
                </p>
              </div>

              <div className="bg-accent-50/70 p-4 rounded-2xl border border-accent-200/80">
                <p className="text-[10px] font-black uppercase tracking-widest text-accent-700 mb-1">
                  Pending Dues (Baki)
                </p>
                <p className="text-xl font-black text-accent-700">
                  ₹{selectedStaff.balance.toLocaleString()}
                </p>
                <p className="text-[11px] font-semibold text-accent-600 mt-1">
                  {selectedStaff.balance > 0 ? "To be paid" : "Settled / Clear"}
                </p>
              </div>
            </div>

            {/* Record Payment Form */}
            <div className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white p-6 rounded-3xl mb-7 shadow-xl shadow-navy-950/20">
              <h3 className="text-base font-black mb-4 flex items-center gap-2">
                <Send className="text-accent-400" size={18} /> Give Payment / Advance (Paisa Diya)
              </h3>
              <form onSubmit={handlePayment} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-navy-200 mb-1 block">
                    Amount (₹)
                  </label>
                  <input
                    required
                    type="number"
                    className="w-full bg-navy-900/90 border border-navy-700 rounded-xl p-3 text-white outline-none focus:ring-2 focus:ring-accent-500 font-bold placeholder:text-navy-400"
                    placeholder="Enter amount (e.g. 500)"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    onWheel={(e) => e.currentTarget.blur()}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-widest text-navy-200 mb-1 block">
                    Note / Purpose (Optional)
                  </label>
                  <input
                    type="text"
                    className="w-full bg-navy-900/90 border border-navy-700 rounded-xl p-3 text-white outline-none focus:ring-2 focus:ring-accent-500 font-bold placeholder:text-navy-400"
                    placeholder="e.g. Advance for site, Kharcha..."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={payMutation.isPending}
                    className="w-full py-3.5 bg-accent-600 hover:bg-accent-500 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-accent-600/25 flex items-center justify-center gap-2"
                  >
                    {payMutation.isPending ? "Recording..." : "Record Payment"}
                  </button>
                </div>
              </form>
            </div>

            {/* Payment History (Kab-Kab kitna diya) */}
            <div>
              <h3 className="text-base font-black text-navy-900 mb-4 flex items-center gap-2">
                <History className="text-accent-600" size={18} /> Payment History (Kab Kitna Paisa Diya)
              </h3>

              {selectedStaff.payments && selectedStaff.payments.length > 0 ? (
                <div className="border border-slate-200/80 rounded-2xl overflow-hidden max-h-60 overflow-y-auto custom-scrollbar">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-navy-50 text-[10px] font-black uppercase tracking-widest text-navy-700 sticky top-0 border-b border-navy-100">
                      <tr>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Note</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                      {selectedStaff.payments.map((p) => (
                        <tr key={p._id} className="hover:bg-navy-50/30">
                          <td className="px-4 py-3">
                            {new Date(p.date).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric"
                            })}
                          </td>
                          <td className="px-4 py-3 font-black text-navy-900">
                            ₹{p.amount.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-slate-500 text-xs">
                            {p.note || "-"}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => {
                                if (window.confirm("Are you sure you want to delete this payment entry?")) {
                                  deletePaymentMutation.mutate(p._id);
                                }
                              }}
                              className="text-slate-400 hover:text-rose-600 p-1 rounded-lg transition-colors"
                              title="Delete payment entry"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 bg-surface border border-slate-100 rounded-2xl text-center text-slate-400 text-xs font-semibold">
                  No payment history recorded yet. Use the form above to record cash/advance given to worker.
                </div>
              )}
            </div>

          </div>
        </div>
      )}
    </div>
  );
};

export default Salary;
