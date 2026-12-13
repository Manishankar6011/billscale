import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from "recharts";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  TrendingUp,
  Package,
  Users,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  Clock,
  ChevronRight,
  ArrowRightLeft,
  HandCoins,
  Banknote,
  X,
  Printer,
  Download,
  RefreshCw,
  AlertCircle,
  Receipt,
  ArrowUpCircle,
  Search,
  Lock,
  Plus,
} from "lucide-react";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { DashboardSkeleton } from "../components/Skeleton";
import { format } from "date-fns";
import { canUseFeature } from "../utils/planLimits";
import { usePermission } from "../hooks/usePermission";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const MetricCard = ({
  title,
  subtitle,
  value,
  icon,
  trend,
  variant = "white",
  alertTone = false,
}: any) => {
  const isNavy = variant === "navy";
  const isNegative = trend?.startsWith("-");

  return (
    <div
      className={`p-7 rounded-3xl flex flex-col justify-between h-52 transition-all duration-300 hover:-translate-y-1 relative overflow-hidden group ${
        isNavy
          ? "bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white border border-navy-700/70 shadow-xl shadow-navy-900/15"
          : "bg-white text-navy-900 border border-slate-200/80 shadow-sm hover:shadow-xl hover:border-navy-200"
      }`}
    >
      {/* Subtle watermark icon */}
      <div
        className={`absolute -bottom-7 -right-7 transition-opacity duration-300 ${
          isNavy
            ? "text-white opacity-[0.04] group-hover:opacity-[0.08]"
            : "text-navy-900 opacity-[0.03] group-hover:opacity-[0.06]"
        }`}
      >
        {React.cloneElement(icon, { size: 145 })}
      </div>

      <div className="flex justify-between items-start relative z-10">
        <div
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-105 duration-300 ${
            isNavy
              ? "bg-accent-600 text-white shadow-lg shadow-accent-600/30"
              : alertTone
                ? "bg-rose-50 text-rose-600 border border-rose-100"
                : "bg-navy-900 text-accent-400 shadow-sm"
          }`}
        >
          {icon}
        </div>
        {trend && (
          <div
            className={`flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
              isNegative
                ? "bg-rose-500/15 text-rose-500 border-rose-500/20"
                : isNavy
                  ? "bg-navy-800 text-accent-300 border-navy-700"
                  : alertTone
                    ? "bg-rose-50 text-rose-600 border-rose-200"
                    : "bg-navy-50 text-navy-800 border-navy-100"
            }`}
          >
            {isNegative ? (
              <ArrowDownRight size={12} />
            ) : (
              <ArrowUpRight size={12} />
            )}
            {trend}
          </div>
        )}
      </div>

      <div className="relative z-10">
        <p
          className={`text-[10px] font-black uppercase tracking-widest mb-1 leading-none ${
            isNavy ? "text-navy-300" : "text-slate-400"
          }`}
        >
          {title}
        </p>
        <h3
          className={`text-3xl font-black tracking-tight leading-tight ${
            isNavy ? "text-white" : "text-navy-900"
          }`}
        >
          {value}
        </h3>
        <p
          className={`text-xs font-medium mt-0.5 ${
            isNavy ? "text-navy-200" : "text-slate-500"
          }`}
        >
          {subtitle}
        </p>
      </div>
    </div>
  );
};

const ErrorState = ({ message, onRetry }: any) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center py-20 px-8 bg-white rounded-3xl border border-rose-200 shadow-sm animate-in zoom-in-95 duration-300">
      <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mb-5 border border-rose-100">
        <AlertCircle size={32} />
      </div>
      <h3 className="text-2xl font-black text-navy-900 mb-2">
        {t("dashboard.connection_issue")}
      </h3>
      <p className="text-slate-500 font-medium mb-7 text-center max-w-md">
        {message || t("dashboard.connection_desc")}
      </p>
      <button
        onClick={onRetry}
        className="px-7 py-3.5 bg-accent-600 hover:bg-accent-700 text-white rounded-xl font-black uppercase tracking-wider text-xs shadow-lg shadow-accent-600/30 transition-all flex items-center gap-2.5 active:scale-95"
      >
        <RefreshCw size={16} />
        {t("dashboard.try_again")}
      </button>
    </div>
  );
};

const CustomTooltip = ({ active, payload, label, timeRange }: any) => {
  if (active && payload && payload.length) {
    const d = new Date(label.replace(" ", "T"));
    let labelText = "";
    if (timeRange === "today" || timeRange === "yesterday") {
      labelText = d.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } else {
      labelText = d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }

    return (
      <div className="bg-navy-950/95 backdrop-blur-xl border border-navy-700 shadow-2xl rounded-2xl p-4 min-w-[200px] text-white">
        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-navy-300 mb-3 border-b border-navy-800 pb-2">
          {labelText}
        </p>
        <div className="space-y-2.5">
          {payload.map((entry: any, index: number) => (
            <div
              key={index}
              className="flex items-center justify-between gap-6"
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: entry.color || entry.fill }}
                />
                <span className="text-xs font-bold text-navy-200 capitalize">
                  {entry.name}
                </span>
              </div>
              <span className="text-sm font-black text-white tracking-tight">
                ₹{entry.value.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
};

const ActivityItem = ({ activity, onClick }: any) => {
  const { t } = useTranslation();
  return (
    <div
      onClick={onClick}
      className="flex items-center justify-between p-4 bg-white border border-slate-200/80 rounded-2xl hover:border-navy-300 hover:shadow-md transition-all group cursor-pointer"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-all ${
            activity.status === "paid"
              ? "bg-navy-900 text-accent-400 group-hover:bg-accent-600 group-hover:text-white"
              : activity.status === "returned"
                ? "bg-purple-50 text-purple-600 border border-purple-100"
                : "bg-accent-50 text-accent-600 border border-accent-200"
          }`}
        >
          {activity.status === "paid" ? (
            <Banknote size={19} />
          ) : (
            <Clock size={19} />
          )}
        </div>
        <div className="min-w-0">
          <h4 className="font-bold text-navy-900 group-hover:text-accent-600 tracking-tight transition-colors truncate">
            {activity.title}
          </h4>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <p className="text-[10px] font-black uppercase tracking-wider text-navy-700">
              {activity.invoiceNumber}
            </p>
            <span className="w-1 h-1 bg-slate-300 rounded-full" />
            <p className="text-[11px] text-slate-400 font-medium">
              {activity.date
                ? format(new Date(activity.date), "dd MMM, hh:mm a")
                : "N/A"}
            </p>
          </div>
        </div>
      </div>
      <div className="text-right shrink-0 pl-3">
        <p className="font-black text-navy-900 text-base">
          ₹{(activity.amount || 0).toLocaleString()}
        </p>
        <div className="flex items-center justify-end gap-1 mt-0.5">
          <span className="text-[10px] font-bold uppercase tracking-tight text-slate-400">
            {activity.itemCount || 0} {t("dashboard.items_sold")}
          </span>
          <ChevronRight
            size={13}
            className="text-slate-300 group-hover:text-accent-600 group-hover:translate-x-0.5 transition-all"
          />
        </div>
      </div>
    </div>
  );
};

const Dashboard = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { can } = usePermission();
  const [timeRange, setTimeRange] = useState("today");
  const [stockValueDisplay, setStockValueDisplay] = useState<
    "purchase" | "sell"
  >("purchase");

  const {
    data: dashboardData,
    isLoading: loading,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: ["dashboard-stats", timeRange],
    queryFn: async () => {
      const response = await axios.get(
        `/api/dashboard/stats?timeRange=${timeRange}`,
      );
      return response.data;
    },
    enabled: !!user?.token,
  });

  const stats = dashboardData?.stats;
  const chartData = dashboardData?.chartData || [];
  const recentActivity = dashboardData?.recentActivity || [];
  const alerts = dashboardData?.alerts || [];

  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [transactionSearch, setTransactionSearch] = useState("");

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const filteredActivity = (recentActivity || [])
    .filter(
      (act: any) =>
        act.customerName
          ?.toLowerCase()
          .includes(transactionSearch.toLowerCase()) ||
        act.invoiceNumber
          ?.toLowerCase()
          .includes(transactionSearch.toLowerCase()) ||
        act.amount?.toString().includes(transactionSearch),
    )
    .sort(
      (a: any, b: any) =>
        new Date(b.date).getTime() - new Date(a.date).getTime(),
    );

  const handlePrint = (sale: any) => {
    if (!sale) return;
    handleDownloadPDF(sale, true);
  };

  const handleDownloadPDF = (sale: any, shouldPrint = false) => {
    if (!sale) return;
    const doc = new jsPDF();

    doc.setFontSize(20);
    doc.text(user?.companyName || "BillScale", 105, 20, {
      align: "center",
    });
    doc.setFontSize(10);
    doc.text(`Invoice: ${sale.invoiceNumber}`, 20, 40);
    doc.text(`Date: ${format(new Date(sale.date), "dd MMM, yyyy")}`, 20, 45);
    doc.text(`Customer: ${sale.customerName || "Cash Sale"}`, 20, 50);

    const tableData = [
      ...(sale.items || []).map((item: any) => [
        item.productId?.name || "Item",
        item.quantity,
        `Rs.${item.sellingPrice}`,
        `Rs.${item.quantity * item.sellingPrice}`,
      ]),
      ...(sale.additionalItems || []).map((item: any) => [
        item.name,
        1,
        `Rs.${item.price}`,
        `Rs.${item.price}`,
      ]),
    ];

    autoTable(doc, {
      startY: 60,
      head: [["Item", "Qty", "Price", "Total"]],
      body: tableData,
      foot: [["", "", "Grand Total", `Rs.${sale.amount}`]],
      theme: "grid",
      headStyles: { fillColor: [11, 31, 58] },
    });

    if (shouldPrint) {
      doc.autoPrint();
      window.open(doc.output("bloburl"), "_blank");
    } else {
      doc.save(`Invoice_${sale.invoiceNumber}.pdf`);
    }
  };

  const error = queryError
    ? (queryError as any).response?.data?.message || "Failed to load dashboard"
    : null;

  const getFilterLabel = () => {
    switch (timeRange) {
      case "today":
        return t("dashboard.today");
      case "yesterday":
        return t("dashboard.yesterday");
      case "week":
        return t("dashboard.week");
      case "month":
        return t("dashboard.month");
      case "year":
        return t("dashboard.year");
      case "all":
        return t("dashboard.all") || "All Time";
      default:
        return "Period";
    }
  };

  if (loading) return <DashboardSkeleton />;

  const isContractor = user?.businessType === "Contractor";

  return (
    <div className="space-y-7 animate-in fade-in duration-500">
      {/* Invoice Modal */}
      {selectedSale && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-navy-950/65 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-hidden shadow-2xl border border-slate-200 flex flex-col animate-in zoom-in-95 duration-200">
            {/* Navy Modal Header */}
            <div className="p-6 bg-navy-900 text-white flex justify-between items-start">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 bg-accent-600 rounded-xl flex items-center justify-center text-white shadow-lg">
                  <TrendingUp size={22} />
                </div>
                <div>
                  <h2 className="text-xl font-black tracking-tight">
                    {t("dashboard.invoice_details")}
                  </h2>
                  <p className="text-xs font-bold text-accent-400 uppercase tracking-widest mt-0.5">
                    {selectedSale.invoiceNumber}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedSale(null)}
                className="p-2 bg-navy-800 hover:bg-navy-700 rounded-xl text-navy-200 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 sm:p-8 overflow-y-auto flex-1 custom-scrollbar">
              {/* Client Info */}
              <div className="grid grid-cols-2 gap-6 mb-6 pb-6 border-b border-slate-100">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                    {t("billing.customer")}
                  </p>
                  <h3 className="font-bold text-navy-900 text-lg">
                    {selectedSale.customerName}
                  </h3>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                    {t("common.date")}
                  </p>
                  <h3 className="font-bold text-navy-900 text-lg">
                    {format(new Date(selectedSale.date), "dd MMM, yyyy")}
                  </h3>
                </div>
              </div>

              {/* Items Table */}
              <div className="mb-6 overflow-x-auto rounded-2xl border border-slate-200/80">
                <table className="w-full min-w-[480px] text-left border-collapse">
                  <thead className="bg-navy-50">
                    <tr className="text-[10px] font-black uppercase tracking-widest text-navy-700">
                      <th className="px-5 py-3.5">
                        {t("inventory.product_details")}
                      </th>
                      <th className="px-5 py-3.5">{t("common.qty")}</th>
                      <th className="px-5 py-3.5">{t("common.price")}</th>
                      <th className="px-5 py-3.5 text-right">
                        {t("common.total")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selectedSale.items || []).map((item: any, i: number) => (
                      <tr
                        key={i}
                        className="text-sm text-slate-600 hover:bg-surface-50 transition-colors"
                      >
                        <td className="px-5 py-3.5 font-bold text-navy-900 flex items-center gap-2">
                          <span className="w-5 h-5 flex items-center justify-center bg-navy-50 text-navy-700 rounded text-[10px] font-black">
                            {i + 1}
                          </span>
                          {item.productId?.name || "Item"}
                        </td>
                        <td className="px-5 py-3.5">
                          {item.quantity}{" "}
                          {item.unit || item.productId?.unit || "units"}
                        </td>
                        <td className="px-5 py-3.5">
                          ₹{(item.sellingPrice || 0).toLocaleString()}
                        </td>
                        <td className="px-5 py-3.5 text-right font-black text-navy-900">
                          ₹{item.quantity * item.sellingPrice}
                        </td>
                      </tr>
                    ))}
                    {selectedSale.additionalItems?.map(
                      (item: any, i: number) => (
                        <tr
                          key={`add-${i}`}
                          className="text-sm text-slate-600 hover:bg-surface-50 transition-colors"
                        >
                          <td className="px-5 py-3.5 font-bold text-navy-900 flex items-center gap-2">
                            <span className="w-5 h-5 flex items-center justify-center bg-accent-50 text-accent-600 rounded text-[10px] font-black">
                              {(selectedSale.items?.length || 0) + i + 1}
                            </span>
                            {item.name}
                          </td>
                          <td className="px-5 py-3.5">1</td>
                          <td className="px-5 py-3.5">₹{item.price}</td>
                          <td className="px-5 py-3.5 text-right font-black text-navy-900">
                            ₹{item.price}
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>

              {/* Status & Total */}
              <div className="bg-surface-50 p-5 rounded-2xl border border-slate-200/70 space-y-3">
                {typeof selectedSale.roundOffAmount === "number" &&
                  selectedSale.roundOffAmount !== 0 && (
                    <div className="flex justify-between items-center text-sm font-bold text-slate-500">
                      <span>Round Off:</span>
                      <span>
                        {selectedSale.roundOffAmount > 0 ? "+" : ""}
                        {selectedSale.roundOffAmount.toFixed(2)}
                      </span>
                    </div>
                  )}
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                      {t("dashboard.status")}
                    </p>
                    <span
                      className={`px-3.5 py-1 rounded-full text-[10px] font-black uppercase border ${
                        selectedSale.status === "paid"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : selectedSale.status === "returned"
                            ? "bg-purple-50 text-purple-700 border-purple-200"
                            : "bg-accent-50 text-accent-700 border-accent-200"
                      }`}
                    >
                      {selectedSale.status}
                    </span>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                      {t("common.total")}
                    </p>
                    <h3 className="text-3xl font-black text-navy-900 tracking-tight">
                      ₹{(selectedSale.amount || 0).toLocaleString()}
                    </h3>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-surface-50 p-5 border-t border-slate-200 flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => handleDownloadPDF(selectedSale)}
                className="flex-1 py-3.5 bg-white border border-slate-200 rounded-xl font-black uppercase tracking-wider text-xs text-navy-900 hover:bg-navy-50 transition-all flex items-center justify-center gap-2"
              >
                <Download size={16} />
                {t("dashboard.download_pdf")}
              </button>
              <button
                onClick={() => handlePrint(selectedSale)}
                className="flex-1 py-3.5 bg-accent-600 hover:bg-accent-700 text-white rounded-xl font-black uppercase tracking-wider text-xs shadow-lg shadow-accent-600/30 transition-all flex items-center justify-center gap-2"
              >
                <Printer size={16} />
                {t("dashboard.print_invoice")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Control Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="relative">
            <div className="w-14 h-14 bg-navy-900 rounded-2xl flex items-center justify-center text-accent-400 shadow-md">
              <TrendingUp size={26} />
            </div>
            {refreshing && (
              <div className="absolute -top-1 -right-1 w-5 h-5 bg-accent-600 rounded-full flex items-center justify-center shadow animate-spin">
                <RefreshCw size={11} className="text-white" />
              </div>
            )}
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-navy-900 tracking-tight leading-none mb-1">
              {isContractor
                ? "Contractor Control Center"
                : t("dashboard.business_overview")}
            </h1>
            <p className="text-sm text-slate-500 font-medium">
              {isContractor
                ? "Worker Attendance, Daily Wages, and Salary Khata"
                : t("dashboard.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isContractor && (
            <button
              onClick={() =>
                navigate("/dashboard/sales", { state: { openModal: true } })
              }
              className="lg:hidden px-4 py-2.5 bg-accent-600 hover:bg-accent-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-1.5"
            >
              <Plus size={14} />
              New Sale
            </button>
          )}
          <button
            onClick={handleRefresh}
            aria-label="Refresh dashboard"
            className={`p-3 bg-surface-50 border border-slate-200 rounded-xl text-navy-700 hover:text-accent-600 hover:border-accent-200 transition-all active:scale-95 ${
              refreshing ? "animate-spin" : ""
            }`}
          >
            <RefreshCw size={18} />
          </button>
          <div className="flex items-center gap-1 bg-navy-50 p-1 rounded-2xl border border-navy-100 overflow-x-auto no-scrollbar max-w-full">
            {["today", "yesterday", "week", "month", "year", "all"].map(
              (range) => (
                <button
                  key={range}
                  onClick={() => setTimeRange(range)}
                  className={`px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap ${
                    timeRange === range
                      ? "bg-navy-900 text-white shadow-sm"
                      : "text-navy-700 hover:text-navy-900"
                  }`}
                >
                  {t(`dashboard.${range}`)}
                </button>
              ),
            )}
          </div>
        </div>
      </div>

      {isContractor && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div
            onClick={() => navigate("/dashboard/staff")}
            className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-lg hover:border-navy-300 transition-all cursor-pointer group flex items-center gap-4"
          >
            <div className="w-12 h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center group-hover:bg-accent-600 group-hover:text-white transition-colors">
              <Users size={24} />
            </div>
            <div>
              <h3 className="font-black text-navy-900 text-base">
                Workers Management
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Add/edit staff, daily rate &amp; role
              </p>
            </div>
          </div>

          <div
            onClick={() => navigate("/dashboard/attendance")}
            className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-lg hover:border-navy-300 transition-all cursor-pointer group flex items-center gap-4"
          >
            <div className="w-12 h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center group-hover:bg-accent-600 group-hover:text-white transition-colors">
              <Clock size={24} />
            </div>
            <div>
              <h3 className="font-black text-navy-900 text-base">
                Daily Attendance
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Mark full day, half day or absent
              </p>
            </div>
          </div>

          <div
            onClick={() => navigate("/dashboard/salary")}
            className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-lg hover:border-navy-300 transition-all cursor-pointer group flex items-center gap-4"
          >
            <div className="w-12 h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center group-hover:bg-accent-600 group-hover:text-white transition-colors">
              <Wallet size={24} />
            </div>
            <div>
              <h3 className="font-black text-navy-900 text-base">
                Wage &amp; Payment Khata
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Check baki paisa &amp; give advance
              </p>
            </div>
          </div>
        </div>
      )}

      {error ? (
        <ErrorState message={error} onRetry={() => refetch()} />
      ) : (
        <div className="space-y-8 pb-8">
          {/* Metrics Grid: Navy Featured Cards + White Supporting Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <MetricCard
              title={`${getFilterLabel()} ${t("common.sales")}`}
              subtitle={t("dashboard.revenue")}
              value={`₹${stats?.periodSales?.toLocaleString() || 0}`}
              icon={<TrendingUp size={22} />}
              trend={stats?.salesTrend}
              variant="navy"
            />

            <MetricCard
              title={t("dashboard.staff_present")}
              subtitle={`${stats?.presentToday || 0}/${stats?.totalStaff || 0} active today`}
              value={(stats?.presentToday || 0).toString()}
              icon={<Users size={22} />}
              trend={stats?.presentToday > 0 ? "Active" : "N/A"}
            />

            {can("sales", "viewProfit") && (
              <>
                {canUseFeature(
                  user?.planType || "free",
                  "hasProfitAnalytics",
                ) ? (
                  <MetricCard
                    title={`${getFilterLabel()} ${t("dashboard.profit")}`}
                    subtitle={t("dashboard.growth_analysis")}
                    value={`₹${stats?.periodProfit?.toLocaleString() || 0}`}
                    icon={<ArrowUpCircle size={22} />}
                    trend={stats?.profitTrend}
                    variant="navy"
                  />
                ) : (
                  <div className="rounded-3xl bg-navy-50 border border-navy-100 p-7 h-52 flex flex-col justify-center items-center text-center">
                    <div className="w-11 h-11 rounded-2xl bg-navy-900 text-accent-400 flex items-center justify-center mb-3">
                      <Lock size={20} />
                    </div>
                    <h4 className="text-xs font-black text-navy-900 uppercase tracking-widest mb-1">
                      Profit Analytics
                    </h4>
                    <p className="text-[11px] text-slate-500 font-semibold mb-3.5">
                      Available in Business Pro
                    </p>
                    <button
                      onClick={() => navigate("/dashboard/pricing")}
                      className="px-4 py-2 bg-accent-600 hover:bg-accent-700 text-white text-[10px] font-black uppercase tracking-wider rounded-xl shadow-md transition-all"
                    >
                      Upgrade
                    </button>
                  </div>
                )}

                {canUseFeature(
                  user?.planType || "free",
                  "hasExpenseTracking",
                ) ? (
                  <MetricCard
                    title={`${getFilterLabel()} ${t("dashboard.expenses")}`}
                    subtitle={t("dashboard.budget_vs_spending")}
                    value={`₹${stats?.periodExpenses?.toLocaleString() || 0}`}
                    icon={<Receipt size={22} />}
                    trend={stats?.expensesTrend}
                  />
                ) : (
                  <div className="rounded-3xl bg-navy-50 border border-navy-100 p-7 h-52 flex flex-col justify-center items-center text-center">
                    <div className="w-11 h-11 rounded-2xl bg-navy-900 text-accent-400 flex items-center justify-center mb-3">
                      <Lock size={20} />
                    </div>
                    <h4 className="text-xs font-black text-navy-900 uppercase tracking-widest mb-1">
                      Expense Tracking
                    </h4>
                    <p className="text-[11px] text-slate-500 font-semibold mb-3.5">
                      Available in Business Pro
                    </p>
                    <button
                      onClick={() => navigate("/dashboard/pricing")}
                      className="px-4 py-2 bg-accent-600 hover:bg-accent-700 text-white text-[10px] font-black uppercase tracking-wider rounded-xl shadow-md transition-all"
                    >
                      Upgrade
                    </button>
                  </div>
                )}

                <MetricCard
                  title={t("dashboard.to_collect")}
                  subtitle={t("billing.receivable")}
                  value={`₹${stats?.toCollect?.toLocaleString() || 0}`}
                  icon={<Clock size={22} />}
                  trend={t("billing.pending")}
                />

                <MetricCard
                  title={t("dashboard.to_pay")}
                  subtitle={t("billing.payable")}
                  value={`₹${stats?.toPay?.toLocaleString() || 0}`}
                  icon={<HandCoins size={22} />}
                  trend={t("billing.pending")}
                />

                {canUseFeature(
                  user?.planType || "free",
                  "hasProfitAnalytics",
                ) ? (
                  <div className="relative group">
                    <MetricCard
                      title={t("dashboard.stock_value")}
                      subtitle={
                        stockValueDisplay === "purchase"
                          ? "At Purchase Price"
                          : "At Selling Price"
                      }
                      value={`₹${(stockValueDisplay === "purchase"
                        ? stats?.stockValue
                        : stats?.stockSellingValue
                      )?.toLocaleString() || 0}`}
                      icon={<Package size={22} />}
                      trend={
                        stats?.lowStockCount > 0
                          ? `${stats?.lowStockCount} items low`
                          : t("dashboard.all_clear")
                      }
                    />
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setStockValueDisplay(
                          stockValueDisplay === "purchase" ? "sell" : "purchase",
                        );
                      }}
                      className="absolute bottom-6 right-6 p-2 bg-navy-50 border border-navy-100 rounded-xl shadow-sm hover:bg-accent-600 hover:text-white hover:border-accent-600 transition-all z-20 text-navy-700"
                      title="Toggle Purchase/Selling Value"
                    >
                      <RefreshCw
                        size={14}
                        className={
                          stockValueDisplay === "sell"
                            ? "rotate-180 transition-transform"
                            : "transition-transform"
                        }
                      />
                    </button>
                  </div>
                ) : (
                  <MetricCard
                    title={t("dashboard.stock_value")}
                    subtitle="At Purchase Price"
                    value={`₹${stats?.stockValue?.toLocaleString() || 0}`}
                    icon={<Package size={22} />}
                    trend={
                      stats?.lowStockCount > 0
                        ? `${stats?.lowStockCount} items low`
                        : t("dashboard.all_clear")
                    }
                  />
                )}

                {canUseFeature(
                  user?.planType || "free",
                  "hasProfitAnalytics",
                ) ? (
                  <MetricCard
                    title={t("dashboard.est_balance")}
                    subtitle={t("dashboard.stats.monthly_revenue")}
                    value={`₹${stats?.estimatedBalance?.toLocaleString() || 0}`}
                    icon={<Wallet size={22} />}
                    trend="Real-time"
                    variant="navy"
                  />
                ) : (
                  <div className="rounded-3xl bg-navy-50 border border-navy-100 p-7 h-52 flex flex-col justify-center items-center text-center">
                    <div className="w-11 h-11 rounded-2xl bg-navy-900 text-accent-400 flex items-center justify-center mb-3">
                      <Lock size={20} />
                    </div>
                    <h4 className="text-xs font-black text-navy-900 uppercase tracking-widest mb-1">
                      Balance Analysis
                    </h4>
                    <p className="text-[11px] text-slate-500 font-semibold mb-3.5">
                      Available in Business Pro
                    </p>
                    <button
                      onClick={() => navigate("/dashboard/pricing")}
                      className="px-4 py-2 bg-accent-600 hover:bg-accent-700 text-white text-[10px] font-black uppercase tracking-wider rounded-xl shadow-md transition-all"
                    >
                      Upgrade
                    </button>
                  </div>
                )}
              </>
            )}

            <MetricCard
              title={t("dashboard.system_alerts")}
              subtitle={`${alerts?.length || 0} items need attention`}
              value={(alerts?.length || 0).toString()}
              icon={<AlertTriangle size={22} />}
              trend={
                alerts?.length > 0
                  ? t("dashboard.action_reqd")
                  : t("dashboard.all_clear")
              }
              alertTone={alerts?.length > 0}
            />
          </div>

          {/* Recent Transactions */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-6 sm:p-7 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-navy-900 text-accent-400 flex items-center justify-center shrink-0">
                  <ArrowRightLeft size={20} />
                </div>
                <div>
                  <h2 className="text-xl font-black text-navy-900 tracking-tight">
                    {t("dashboard.recent_transactions")}
                  </h2>
                  <p className="text-slate-500 text-xs font-medium">
                    {t("dashboard.showing_latest")}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 w-full md:w-auto">
                <div className="relative flex-1 md:w-72">
                  <Search
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    size={16}
                  />
                  <input
                    type="text"
                    placeholder="Search invoices, customers..."
                    className="w-full bg-surface-50 border border-slate-200 rounded-xl py-2.5 pl-10 pr-9 text-sm font-semibold text-navy-900 placeholder:text-slate-400 focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 transition-all outline-none"
                    value={transactionSearch}
                    onChange={(e) => setTransactionSearch(e.target.value)}
                  />
                  {transactionSearch && (
                    <button
                      onClick={() => setTransactionSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 bg-slate-200 text-slate-500 hover:text-rose-600 rounded-lg transition-colors"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 h-[380px] overflow-y-auto custom-scrollbar bg-surface-50/70">
              <div className="space-y-2.5">
                {filteredActivity.map((activity: any, idx: number) => (
                  <ActivityItem
                    key={activity.id || idx}
                    activity={activity}
                    onClick={() => setSelectedSale(activity)}
                  />
                ))}
                {filteredActivity.length === 0 && (
                  <div className="py-20 text-center">
                    <div className="w-16 h-16 bg-white border border-slate-200 text-slate-300 rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <Banknote size={30} />
                    </div>
                    <h3 className="text-base font-black text-navy-900 mb-1">
                      No transactions found
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Try adjusting your search terms or create a new sale
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sales & Profit Area Chart */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <div className="flex items-center gap-3 mb-1.5">
                  <div className="w-10 h-10 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center">
                    <TrendingUp size={20} />
                  </div>
                  <h3 className="text-xl font-black text-navy-900 tracking-tight">
                    {t("dashboard.sales_report")}
                  </h3>
                </div>
                <p className="text-slate-500 text-xs font-medium ml-1">
                  {chartData.length > 0
                    ? `${new Date(chartData[0]?.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} to ${new Date(chartData[chartData.length - 1]?.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`
                    : t("dashboard.no_data")}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1 bg-navy-50 p-1 rounded-xl border border-navy-100">
                  {["today", "yesterday", "week", "month", "year", "all"].map(
                    (range) => (
                      <button
                        key={range}
                        onClick={() => setTimeRange(range)}
                        className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all ${
                          timeRange === range
                            ? "bg-navy-900 text-white shadow-sm"
                            : "text-navy-700 hover:text-navy-900"
                        }`}
                      >
                        {t(`dashboard.${range}`)}
                      </button>
                    ),
                  )}
                </div>

                <div className="flex items-center gap-4 text-xs font-bold">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-navy-900" />
                    <span className="text-slate-600">
                      {t("dashboard.revenue")}
                    </span>
                  </div>
                  {can("sales", "viewProfit") &&
                    canUseFeature(
                      user?.planType || "free",
                      "hasProfitAnalytics",
                    ) && (
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full bg-accent-600" />
                        <span className="text-slate-600">
                          {t("dashboard.profit")}
                        </span>
                      </div>
                    )}
                </div>
              </div>
            </div>

            <div className="h-[340px] w-full relative">
              {chartData.length === 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300">
                  <TrendingUp size={44} className="mb-2 opacity-30" />
                  <p className="text-[11px] font-black uppercase tracking-widest">
                    {t("dashboard.no_data")}
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 10, right: 10, left: 0, bottom: 20 }}
                  >
                    <defs>
                      <linearGradient
                        id="colorSalesNavy"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#0B1F3A"
                          stopOpacity={0.28}
                        />
                        <stop
                          offset="95%"
                          stopColor="#0B1F3A"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                      <linearGradient
                        id="colorProfitOrange"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#EA580C"
                          stopOpacity={0.28}
                        />
                        <stop
                          offset="95%"
                          stopColor="#EA580C"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      vertical={false}
                      stroke="#E2E8F0"
                      strokeDasharray="5 5"
                    />
                    <XAxis
                      dataKey="date"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#64748b", fontSize: 11, fontWeight: 700 }}
                      dy={14}
                      tickFormatter={(str) => {
                        const d = new Date(str.replace(" ", "T"));
                        if (timeRange === "today" || timeRange === "yesterday")
                          return d.getHours() + ":00";
                        if (timeRange === "month")
                          return d.getDate().toString();
                        const days = [
                          "Sun",
                          "Mon",
                          "Tue",
                          "Wed",
                          "Thu",
                          "Fri",
                          "Sat",
                        ];
                        return timeRange === "year"
                          ? d.toLocaleDateString("en-US", { month: "short" })
                          : days[d.getDay()] || d.getDate().toString();
                      }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#64748b", fontSize: 10, fontWeight: 700 }}
                      tickFormatter={(v) =>
                        `₹${v >= 1000 ? (v / 1000).toFixed(0) + "k" : v}`
                      }
                    />
                    <Tooltip
                      content={<CustomTooltip timeRange={timeRange} />}
                      cursor={{
                        stroke: "#94a3b8",
                        strokeWidth: 1.5,
                        strokeDasharray: "6 6",
                      }}
                    />
                    <Area
                      type="monotone"
                      name={t("dashboard.revenue")}
                      dataKey="revenue"
                      stroke="#0B1F3A"
                      strokeWidth={3.5}
                      fillOpacity={1}
                      fill="url(#colorSalesNavy)"
                      activeDot={{
                        r: 7,
                        strokeWidth: 3,
                        stroke: "#fff",
                        fill: "#0B1F3A",
                      }}
                      dot={false}
                    />
                    {can("sales", "viewProfit") &&
                      canUseFeature(
                        user?.planType || "free",
                        "hasProfitAnalytics",
                      ) && (
                        <Area
                          type="monotone"
                          name={t("dashboard.profit")}
                          dataKey="profit"
                          stroke="#EA580C"
                          strokeWidth={3.5}
                          fillOpacity={1}
                          fill="url(#colorProfitOrange)"
                          activeDot={{
                            r: 7,
                            strokeWidth: 3,
                            stroke: "#fff",
                            fill: "#EA580C",
                          }}
                          dot={false}
                        />
                      )}
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Bottom Split: Revenue vs Expenses Bar Chart & Critical Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className={alerts.length > 0 ? "lg:col-span-8" : "lg:col-span-12"}>
              <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8 h-full">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-xl font-black text-navy-900 tracking-tight">
                      {t("dashboard.revenue_vs_expenses")}
                    </h3>
                    <p className="text-slate-500 text-xs font-medium">
                      {t("dashboard.budget_vs_spending")}
                    </p>
                  </div>
                  <div className="w-10 h-10 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center">
                    <Receipt size={20} />
                  </div>
                </div>
                <div className="h-[300px] w-full relative">
                  {chartData.length === 0 ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300">
                      <Receipt size={44} className="mb-2 opacity-30" />
                      <p className="text-[11px] font-black uppercase tracking-widest">
                        {t("dashboard.no_data")}
                      </p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid
                          vertical={false}
                          stroke="#E2E8F0"
                          strokeDasharray="3 3"
                        />
                        <XAxis dataKey="date" hide />
                        <YAxis hide />
                        <Tooltip
                          content={<CustomTooltip timeRange={timeRange} />}
                          cursor={{ fill: "#F1F5F9", opacity: 0.6 }}
                        />
                        <Bar
                          name={t("dashboard.revenue")}
                          dataKey="revenue"
                          fill="#0B1F3A"
                          radius={[6, 6, 0, 0]}
                          barSize={14}
                        />
                        <Bar
                          name={t("dashboard.expenses")}
                          dataKey="expenses"
                          fill="#EA580C"
                          radius={[6, 6, 0, 0]}
                          barSize={14}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>

            {alerts.length > 0 && (
              <div className="lg:col-span-4">
                <div className="bg-navy-900 text-white rounded-3xl p-6 sm:p-7 border border-navy-800 shadow-xl h-full">
                  <div className="flex items-center justify-between mb-5">
                    <h2 className="text-accent-400 font-black uppercase tracking-widest text-xs flex items-center gap-2">
                      <AlertTriangle size={16} />
                      {t("dashboard.critical_alerts")}
                    </h2>
                    <span className="px-2.5 py-1 bg-accent-600 text-white rounded-lg text-[10px] font-black">
                      {alerts.length}
                    </span>
                  </div>
                  <div className="space-y-3 max-h-[300px] overflow-y-auto custom-scrollbar pr-1">
                    {alerts.map((alert: any, i: number) => (
                      <div
                        key={i}
                        className="flex gap-3 p-3.5 bg-navy-800/80 rounded-2xl border border-navy-700/70"
                      >
                        <div className="shrink-0 w-9 h-9 bg-accent-600/20 text-accent-400 rounded-xl flex items-center justify-center">
                          <Package size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white tracking-tight truncate">
                            {alert.title}
                          </p>
                          <p className="text-xs text-navy-200 font-medium mt-0.5">
                            {alert.message}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
