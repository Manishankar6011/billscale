import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, ArrowDownLeft, Search, Filter } from "lucide-react";
import axios from "axios";
import type { Sale, Purchase } from "../types";
import { useAuth } from "../context/AuthContext";
import { TableSkeleton } from "../components/Skeleton";
import { useToast } from "../context/ToastContext";
import { format } from "date-fns";

const Ledger = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();

  // Queries
  const { data: salesResponse, isLoading: salesLoading } = useQuery<{ sales: Sale[]; summary?: { totalUnpaid?: number } }>({
    queryKey: ["sales", "unpaid-ledger"],
    queryFn: async () => {
      const res = await axios.get("/api/transactions/sales", {
        params: { status: "unpaid", limit: 500 },
        headers: { Authorization: `Bearer ${user?.token}` },
      });
      return res.data;
    },
    enabled: !!user?.token,
  });
  const sales = salesResponse?.sales || [];

  const { data: purchases = [], isLoading: purchasesLoading } = useQuery<
    Purchase[]
  >({
    queryKey: ["purchases", "pending"],
    queryFn: async () => {
      const res = await axios.get("/api/transactions/purchases", {
        params: { paymentStatus: "pending", limit: 500 },
        headers: { Authorization: `Bearer ${user?.token}` },
      });
      const purchasesArray = res.data.purchases || [];
      return purchasesArray.filter((p: Purchase) => p.paymentStatus === "pending");
    },
    enabled: !!user?.token,
  });

  const loading = salesLoading || purchasesLoading;
  const [tab, setTab] = useState<"customer" | "supplier">("customer");

  if (loading) return <TableSkeleton rows={10} />;

  const totalCustomerCredit =
    salesResponse?.summary?.totalUnpaid !== undefined
      ? salesResponse.summary.totalUnpaid
      : sales.reduce((acc, sale) => acc + (Number(sale.balanceDue ?? sale.totalAmount) || 0), 0);
  const totalSupplierPending = purchases.reduce(
    (acc, purchase) => acc + purchase.totalAmount,
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm">
        <div>
          <h1 className="text-2xl font-black text-navy-900 tracking-tight">
            {t("ledger.title")}
          </h1>
          <p className="text-slate-500 text-sm font-medium">{t("ledger.subtitle")}</p>
        </div>
      </div>

      {/* 30% Navy + White Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white p-7 rounded-3xl border border-navy-700/70 shadow-lg relative overflow-hidden group">
          <div className="flex items-center gap-4 mb-3">
            <div className="w-12 h-12 bg-accent-600 text-white rounded-2xl flex items-center justify-center shadow-md">
              <ArrowDownLeft size={22} />
            </div>
            <span className="text-xs font-black uppercase tracking-widest text-navy-300">
              {t("billing.receivable")}
            </span>
          </div>
          <p className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            ₹{totalCustomerCredit.toLocaleString()}
          </p>
        </div>

        <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm relative overflow-hidden group">
          <div className="flex items-center gap-4 mb-3">
            <div className="w-12 h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center">
              <ArrowUpRight size={22} />
            </div>
            <span className="text-xs font-black uppercase tracking-widest text-slate-400">
              {t("billing.payable")}
            </span>
          </div>
          <p className="text-3xl sm:text-4xl font-black text-navy-900 tracking-tight">
            ₹{totalSupplierPending.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 p-1.5 bg-navy-50 border border-navy-100 rounded-2xl w-fit">
        <button
          onClick={() => setTab("customer")}
          className={`px-7 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
            tab === "customer"
              ? "bg-navy-900 text-white shadow-sm"
              : "text-navy-700 hover:text-navy-900"
          }`}
        >
          {t("billing.customer_udhaar")}
        </button>
        <button
          onClick={() => setTab("supplier")}
          className={`px-7 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
            tab === "supplier"
              ? "bg-navy-900 text-white shadow-sm"
              : "text-navy-700 hover:text-navy-900"
          }`}
        >
          {t("billing.supplier_dues")}
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-navy-50/90 border-b border-navy-100">
                <th className="px-7 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                  {t("common.date")}
                </th>
                <th className="px-7 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                  {tab === "customer"
                    ? t("billing.customer")
                    : t("billing.supplier")}
                </th>
                <th className="px-7 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                  {t("billing.items_count")}
                </th>
                <th className="px-7 py-4 text-xs font-black uppercase text-navy-700 tracking-widest text-right">
                  {t("billing.pending_amount")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tab === "customer"
                ? sales.map((sale) => (
                    <tr
                      key={sale._id}
                      onClick={() => {
                        if (sale.customerId) {
                          navigate(`/dashboard/customers?id=${sale.customerId}`);
                        }
                      }}
                      className="hover:bg-surface-50 transition-colors cursor-pointer group"
                    >
                      <td className="px-7 py-4 text-sm text-slate-500 font-medium">
                        {format(new Date(sale.date), "dd MMM yyyy")}
                      </td>
                      <td className="px-7 py-4">
                        <p className="font-bold text-navy-900 group-hover:text-accent-600 transition-colors">
                          {sale.customerName}
                        </p>
                        {sale.customerId && (
                          <span className="text-[10px] font-bold text-accent-600 opacity-0 group-hover:opacity-100 transition-opacity">
                            View Statement →
                          </span>
                        )}
                      </td>
                      <td className="px-7 py-4">
                        <div className="flex flex-col gap-1">
                          {sale.items.map((item, i: number) => (
                            <span
                              key={i}
                              className="text-sm font-medium text-slate-600"
                            >
                              {(item.productId as any)?.name} ({item.quantity})
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-7 py-4 text-right">
                        <p className="text-lg font-black text-rose-600">
                          ₹{(Number(sale.balanceDue ?? sale.totalAmount) || 0).toLocaleString()}
                        </p>
                        {Number(sale.amountPaid || 0) > 0 && (
                          <p className="text-[11px] font-bold text-slate-400">
                            of ₹{(Number(sale.totalAmount) || 0).toLocaleString()}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))
                : purchases.map((purchase) => (
                    <tr
                      key={purchase._id}
                      className="hover:bg-surface-50 transition-colors"
                    >
                      <td className="px-7 py-4 text-sm text-slate-500 font-medium">
                        {format(new Date(purchase.date), "dd MMM yyyy")}
                      </td>
                      <td className="px-7 py-4">
                        <p className="font-bold text-navy-900">
                          {purchase.supplierName}
                        </p>
                      </td>
                      <td className="px-7 py-4">
                        <div className="flex flex-col gap-1">
                          {purchase.items.map((item, i) => (
                            <span
                              key={i}
                              className="text-sm font-medium text-slate-600"
                            >
                              {item.name} ({item.quantity})
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-7 py-4 text-right">
                        <p className="text-lg font-black text-accent-600">
                          ₹{purchase.totalAmount.toLocaleString()}
                        </p>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Ledger;
