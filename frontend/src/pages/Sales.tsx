import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  useMemo,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  useQuery,
  type InfiniteData,
} from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Plus,
  Receipt,
  Search,
  Filter,
  Scan,
  Barcode,
  Trash2,
  IndianRupee,
  UserPlus,
  Phone,
  MapPin,
  X,
  User,
  Loader2,
  Printer,
  MessageCircle,
  TrendingUp,
  TrendingDown,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  ShoppingCart,
  Edit,
  Eye,
  EyeOff,
  Zap,
  ChevronDown,
  Lock,
  RotateCcw,
  FileText,
} from "lucide-react";
import BarcodeScanner from "../components/BarcodeScanner";
import CustomerSearch from "../components/CustomerSearch";
// import NewSaleButton from "../components/NewSaleButton";
import axios from "axios";
import { buildWhatsAppBillMessage, getWhatsAppShareUrl } from "../utils/whatsapp";
import type {
  Sale,
  SaleReturn,
  Product,
  Customer,
  PaginatedResponse,
  PaginatedSalesResponse,
} from "../types";
import { useAuth } from "../context/AuthContext";
import { TableSkeleton, MetricsSkeleton } from "../components/Skeleton";
import { useToast } from "../context/ToastContext";
import { format } from "date-fns";
import PrintableInvoice from "../components/PrintableInvoice";
import A4Invoice from "../components/A4Invoice";
import GSTInvoice from "../components/GSTInvoice";
import { generateInvoice } from "../utils/invoiceGenerator";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { canUseFeature, PLAN_LIMITS } from "../utils/planLimits";
import UpgradePrompt from "../components/UpgradePrompt";
import { usePermission } from "../hooks/usePermission";

const UNIT_GROUPS: Record<string, string[]> = {
  weight: ["kg", "gm", "quintal", "ton", "bag", "bundle", "pack"],
  construction: ["cft", "brass", "cum", "trolley"],
  volume: ["litre", "ml"],
  count: ["nos", "piece", "box", "dozen", "roll", "coil", "unit"],
  length: ["meter", "ft", "inch"],
  area: ["sqft", "sqmtr"],
};

const ALL_UNITS = Object.values(UNIT_GROUPS).flat();

const getUnitGroup = (unit: string) => {
  return (
    Object.keys(UNIT_GROUPS).find((group) =>
      UNIT_GROUPS[group]?.includes(unit.toLowerCase()),
    ) || "other"
  );
};

type CartItem = {
  productId: string;
  name: string;
  quantity: number;
  sellingPrice: number;
  originalSellingPrice: number; // base price before discount
  discountPercent: number;       // 0–100 discount applied on this item
  savedDiscountPercent?: number; // saved when user toggles discounts off
  savedSellingPrice?: number;    // saved when user toggles discounts off
  purchasePrice: number;
  mrp: number;
  unit: string;
  conversionFactor: number;
  hsnCode?: string | undefined;
  gstRate?: number | undefined;
  batchNumber?: string | undefined;
  expiryDate?: string | undefined;
  isSubUnit?: boolean;
};

const SummaryCard = ({
  title,
  value,
  sub,
  color,
  onClick,
  isClickable,
}: {
  title: string;
  value: string;
  sub?: string;
  color: "purple" | "emerald" | "rose";
  onClick?: () => void;
  isClickable?: boolean;
}) => {
  const colorMap = {
    purple: "bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white border border-navy-700/70 shadow-lg",
    emerald: "bg-white border border-slate-200/80 text-navy-900",
    rose: "bg-white border border-rose-200 text-navy-900",
  };
  const iconColorMap = {
    purple: "w-12 h-12 rounded-2xl bg-accent-600 text-white flex items-center justify-center shadow-md",
    emerald: "w-12 h-12 rounded-2xl bg-navy-900 text-emerald-400 flex items-center justify-center",
    rose: "w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center",
  };
  const icons = {
    purple: <TrendingUp size={22} />,
    emerald: <CheckCircle2 size={22} />,
    rose: <AlertCircle size={22} />,
  };
  return (
    <div
      onClick={onClick}
      className={`rounded-3xl p-6 flex items-center gap-4 shadow-sm transition-all duration-300 w-full h-full overflow-hidden min-w-0 ${colorMap[color]} ${
        isClickable
          ? "cursor-pointer hover:shadow-xl hover:-translate-y-0.5 active:scale-[0.99]"
          : ""
      }`}
    >
      <div className={`${iconColorMap[color]} shrink-0`}>{icons[color]}</div>
      <div className="flex-1 min-w-0 w-0">
        <p
          className={`text-[10px] font-black uppercase tracking-widest ${color === "purple" ? "text-navy-300" : "text-slate-400"}`}
        >
          {title}
        </p>
        <p
          className={`text-2xl font-black tracking-tight overflow-x-auto whitespace-nowrap no-scrollbar max-w-full ${color === "purple" ? "text-white" : "text-navy-900"}`}
        >
          {value}
        </p>
        {sub && (
          <p
            className={`text-[10px] font-semibold truncate max-w-full ${color === "purple" ? "text-accent-300" : "text-slate-400"}`}
          >
            {sub}
          </p>
        )}
      </div>
      {isClickable && (
        <div
          className={`${color === "purple" ? "text-navy-300" : "text-slate-300"}`}
        >
          <Filter size={16} />
        </div>
      )}
    </div>
  );
};

const getSubUnitMrp = (p: Product) => (p.subUnitMrp && p.subUnitMrp > 0 && p.subUnitMrp < (p.mrp || 0)) ? p.subUnitMrp : ((p.mrp || 0) / (p.subUnitValue || 1));
const getSubUnitSalePrice = (p: Product) => (p.subUnitSalePrice && p.subUnitSalePrice > 0 && p.subUnitSalePrice < (p.pricePerUnit || 0)) ? p.subUnitSalePrice : ((p.pricePerUnit || 0) / (p.subUnitValue || 1));
const getSubUnitPurchasePrice = (p: Product) => (p.subUnitPurchasePrice && p.subUnitPurchasePrice > 0 && p.subUnitPurchasePrice < (p.purchasePrice || 0)) ? p.subUnitPurchasePrice : ((p.purchasePrice || 0) / (p.subUnitValue || 1));

const Sales = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { can } = usePermission();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const isSubmittingRef = useRef(false);

  // State Declarations (Moved to top)
  const [filterSearch, setFilterSearch] = useState("");
  const [debouncedFilterSearch, setDebouncedFilterSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timeRange, setTimeRange] = useState("all");
  const [showRangeMenu, setShowRangeMenu] = useState(false);
  const [showProfitRangeMenu, setShowProfitRangeMenu] = useState(false);
  const [filterStatus, setFilterStatus] = useState<"all" | "paid" | "unpaid" | "returned">("all");

  const handleRangeSelect = (range: string) => {
    const today = new Date();
    let start = "";
    let end = format(today, "yyyy-MM-dd");

    if (range === "today") {
      start = end;
    } else if (range === "yesterday") {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      start = format(yesterday, "yyyy-MM-dd");
      end = start;
    } else if (range === "week") {
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay());
      start = format(startOfWeek, "yyyy-MM-dd");
    } else if (range === "month") {
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      start = format(startOfMonth, "yyyy-MM-dd");
    } else if (range === "year") {
      const startOfYear = new Date(today.getFullYear(), 0, 1);
      start = format(startOfYear, "yyyy-MM-dd");
    } else if (range === "custom") {
      // Don't change dates, just set range label
      setTimeRange("custom");
      setShowRangeMenu(false);
      setShowProfitRangeMenu(false);
      return;
    } else {
      start = "";
      end = "";
    }

    setStartDate(start);
    setEndDate(end);
    setTimeRange(range);
    setShowRangeMenu(false);
    setShowProfitRangeMenu(false);
  };

  const [saleTypeFilter, setSaleTypeFilter] = useState<'all' | 'inventory' | 'direct'>('all');
  const [itemSearch, setItemSearch] = useState("");
  const [debouncedItemSearch, setDebouncedItemSearch] = useState("");
  const [scannedProducts, setScannedProducts] = useState<Product[]>([]);
  const [selectedProducts, setSelectedProducts] = useState<Record<string, Product>>({});
  const barcodeLocalMap = useRef<Map<string, Product>>(new Map());
  const [itemsModalMode, setItemsModalMode] = useState<"all" | "scan" | null>(null);
  const [itemQtyMap, setItemQtyMap] = useState<Record<string, string>>({});
  const [itemPriceMap, setItemPriceMap] = useState<Record<string, string>>({});
  const [itemUnitMap, setItemUnitMap] = useState<Record<string, 'unit' | 'subunit'>>({});

  // Quick item search on the New Sale form
  const [quickSearch, setQuickSearch] = useState("");
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState(false);
  const quickSearchWrapperRef = useRef<HTMLDivElement>(null);

  // Debounce search terms
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedFilterSearch(filterSearch), 500);
    return () => clearTimeout(timer);
  }, [filterSearch]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedItemSearch(itemSearch), 200);
    return () => clearTimeout(timer);
  }, [itemSearch]);

  // Infinite Query for Sales
  const {
    data: salesData,
    isLoading: salesLoading,
    fetchNextPage: fetchNextSalesPage,
    hasNextPage: hasNextSalesPage,
    isFetchingNextPage: isFetchingNextSalesPage,
  } = useInfiniteQuery<PaginatedSalesResponse>({
    queryKey: ["sales", debouncedFilterSearch, startDate, endDate, filterStatus, saleTypeFilter],
    queryFn: async ({ pageParam = 1 }) => {
      const res = await axios.get<PaginatedSalesResponse>(
        "/api/transactions/sales",
        {
          params: {
            page: pageParam,
            limit: 20,
            search: debouncedFilterSearch,
            startDate,
            endDate,
            status: filterStatus,
            saleType: saleTypeFilter !== "all" ? saleTypeFilter : undefined,
          },
          headers: { Authorization: `Bearer ${user?.token}` },
        },
      );
      return res.data;
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.pagination.currentPage < lastPage.pagination.totalPages) {
        return lastPage.pagination.currentPage + 1;
      }
      return undefined;
    },
    initialPageParam: 1,
    enabled: !!user?.token,
  });

  const sales = useMemo(() => {
    return salesData?.pages.flatMap((page) => page.sales) || [];
  }, [salesData]);

  const salesSummary = useMemo(() => {
    return (
      salesData?.pages[0]?.summary || {
        totalAmount: 0,
        totalPaid: 0,
        totalUnpaid: 0,
        totalProfit: 0,
        totalAdditionalCharges: 0,
        totalRoundOff: 0,
        paidCount: 0,
        pendingCount: 0,
      }
    );
  }, [salesData]);

  // Specific query for monthly count (to enforce limits)
  const { data: monthlyCountData } = useQuery({
    queryKey: ['monthly-sales-count'],
    queryFn: async () => {
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);
      const res = await axios.get('/api/transactions/sales', {
        params: {
          startDate: startOfMonth.toISOString().split('T')[0],
          limit: 1
        },
        headers: { Authorization: `Bearer ${user?.token}` }
      });
      return res.data.pagination.totalCount;
    },
    enabled: !!user?.token && user?.planType === 'free'
  });

  // Infinite Query for Inventory
  const {
    data: productsData,
    isLoading: productsLoading,
    fetchNextPage: fetchNextProductsPage,
    hasNextPage: hasNextProductsPage,
    isFetchingNextPage: isFetchingNextProductsPage,
  } = useInfiniteQuery<PaginatedResponse<Product>>({
    queryKey: ["inventory", debouncedItemSearch],
    queryFn: async ({ pageParam = 1 }) => {
      const res = await axios.get<PaginatedResponse<Product>>(
        "/api/inventory",
        {
          params: {
            page: pageParam,
            limit: 100,
            search: debouncedItemSearch,
          },
          headers: { Authorization: `Bearer ${user?.token}` },
        },
      );
      return res.data;
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.pagination.currentPage < lastPage.pagination.totalPages) {
        return lastPage.pagination.currentPage + 1;
      }
      return undefined;
    },
    initialPageParam: 1,
    enabled: !!user?.token,
  });

  // Ultra-fast background catalog for 0ms barcode and POS lookup
  const { data: quickCatalogData } = useQuery<Product[]>({
    queryKey: ["quick-catalog"],
    queryFn: async () => {
      const res = await axios.get<Product[]>("/api/inventory/quick-catalog", {
        headers: { Authorization: `Bearer ${user?.token}` },
      });
      return res.data;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    enabled: !!user?.token,
  });

  // Fast unified product catalog: merges quickCatalog, all pages, query cache, scannedProducts, selectedProducts
  const allProductsList = useMemo(() => {
    const map = new Map<string, Product>();

    // Add quick catalog items (covers all products & barcodes in store for instant 0ms lookups)
    quickCatalogData?.forEach((p) => {
      if (p._id && !map.has(p._id)) map.set(p._id, p);
    });

    // Add query cache items
    const cachedQueries = queryClient.getQueriesData<InfiniteData<PaginatedResponse<Product>>>({ queryKey: ["inventory"] });
    cachedQueries.forEach(([_, data]) => {
      data?.pages?.forEach((page) => {
        page.products?.forEach((p) => {
          if (p._id && !map.has(p._id)) map.set(p._id, p);
        });
      });
    });

    // Add current query results
    productsData?.pages.forEach((page) => {
      page.products.forEach((p) => {
        if (p._id && !map.has(p._id)) map.set(p._id, p);
      });
    });

    // Add scanned products
    scannedProducts.forEach((p) => {
      if (p._id && !map.has(p._id)) map.set(p._id, p);
    });

    // Add selected products
    Object.values(selectedProducts).forEach((p) => {
      if (p._id && !map.has(p._id)) map.set(p._id, p);
    });

    // Also index in barcodeLocalMap for instant 0ms lookups
    map.forEach((p) => {
      if (p.barcode && p.barcode.trim()) barcodeLocalMap.current.set(p.barcode.trim(), p);
      if (p.subUnitBarcode && p.subUnitBarcode.trim()) barcodeLocalMap.current.set(p.subUnitBarcode.trim(), p);
    });

    return Array.from(map.values());
  }, [productsData, quickCatalogData, scannedProducts, selectedProducts, queryClient]);

  // Instant Search & Display logic for Item Modal
  // Rule: Searched items come FIRST; previously added items come BELOW (nichhe)
  const { displayItems, matchingCount, addedCount } = useMemo(() => {
    const query = (itemSearch || "").trim().toLowerCase();

    // When NO search query:
    if (!query) {
      if (itemsModalMode === "scan") {
        return { displayItems: scannedProducts, matchingCount: 0, addedCount: scannedProducts.length };
      }
      // "all" mode without search: show already selected/added items first, then the rest
      const added: Product[] = [];
      const unadded: Product[] = [];
      const seen = new Set<string>();

      allProductsList.forEach((p) => {
        if (!p._id || seen.has(p._id)) return;
        seen.add(p._id);
        const isAdded = Boolean(Number(itemQtyMap[p._id] || 0) > 0 || scannedProducts.some((sp) => sp._id === p._id));
        if (isAdded) added.push(p);
        else unadded.push(p);
      });

      return {
        displayItems: [...added, ...unadded],
        matchingCount: 0,
        addedCount: added.length,
      };
    }

    // When user IS searching:
    // 1. Matching searched items FIRST (scored and sorted by relevance)
    const matching: { product: Product; score: number }[] = [];
    const matchedIds = new Set<string>();

    allProductsList.forEach((p) => {
      if (!p._id) return;
      const name = (p.name || "").toLowerCase().trim();
      const barcode = (p.barcode || "").toLowerCase().trim();
      const subBarcode = (p.subUnitBarcode || "").toLowerCase().trim();
      const batch = (p.batchNumber || "").toLowerCase().trim();

      let score = 0;
      if (barcode === query || subBarcode === query) {
        score = 10000; // Exact barcode match
      } else if (name === query) {
        score = 5000; // Exact name match
      } else if (name.startsWith(query)) {
        score = 3000; // Starts with name
      } else if (barcode.startsWith(query) || subBarcode.startsWith(query)) {
        score = 2500;
      } else if (name.split(/\s+/).some((w) => w.startsWith(query))) {
        score = 2000; // Word in name starts with query
      } else if (name.includes(query)) {
        score = 1000; // Name contains query
      } else if (barcode.includes(query) || subBarcode.includes(query)) {
        score = 500; // Barcode contains query
      } else if (batch && batch.includes(query)) {
        score = 200; // Batch match
      }

      if (score > 0) {
        matchedIds.add(p._id);
        matching.push({ product: p, score });
      }
    });

    matching.sort((a, b) => b.score - a.score);
    const sortedMatches = matching.map((m) => m.product);

    // 2. Already added items that DO NOT match the search query (added wala nichhe)
    const addedNonMatching: Product[] = [];
    allProductsList.forEach((p) => {
      if (!p._id || matchedIds.has(p._id)) return;
      const isAdded = Boolean(Number(itemQtyMap[p._id] || 0) > 0 || scannedProducts.some((sp) => sp._id === p._id));
      if (isAdded) {
        addedNonMatching.push(p);
      }
    });

    return {
      displayItems: [...sortedMatches, ...addedNonMatching],
      matchingCount: sortedMatches.length,
      addedCount: addedNonMatching.length,
    };
  }, [itemSearch, itemsModalMode, allProductsList, itemQtyMap, scannedProducts]);

  // Keep `products` referencing `displayItems` for any consumers
  const products = displayItems;

  // Infinite Scroll Observers
  const salesObserver = useRef<IntersectionObserver | null>(null);
  const lastSaleElementRef = useCallback(
    (node: HTMLTableRowElement) => {
      if (salesLoading) return;
      if (salesObserver.current) salesObserver.current.disconnect();
      salesObserver.current = new IntersectionObserver((entries) => {
        if (
          entries[0]?.isIntersecting &&
          hasNextSalesPage &&
          !isFetchingNextSalesPage
        ) {
          fetchNextSalesPage();
        }
      });
      if (node) salesObserver.current.observe(node);
    },
    [
      salesLoading,
      hasNextSalesPage,
      isFetchingNextSalesPage,
      fetchNextSalesPage,
    ],
  );

  const productsObserver = useRef<IntersectionObserver | null>(null);
  const lastProductElementRef = useCallback(
    (node: HTMLTableRowElement) => {
      if (productsLoading) return;
      // Don't trigger infinite scroll if we are in "scan only" mode (showing just scanned items)
      if (itemsModalMode === "scan" && !itemSearch) return;

      if (productsObserver.current) productsObserver.current.disconnect();
      productsObserver.current = new IntersectionObserver((entries) => {
        if (
          entries[0]?.isIntersecting &&
          hasNextProductsPage &&
          !isFetchingNextProductsPage
        ) {
          fetchNextProductsPage();
        }
      });
      if (node) productsObserver.current.observe(node);
    },
    [
      productsLoading,
      hasNextProductsPage,
      isFetchingNextProductsPage,
      fetchNextProductsPage,
      itemsModalMode,
      itemSearch,
    ],
  );

  useEffect(() => {
    if ((location.state as any)?.openModal) {
      setSelectedSaleForEdit(null);
      resetForm();
      setIsModalOpen(true);
      // Clear location state to prevent modal reopening on refresh
      window.history.replaceState({}, document.title || "");
    }
  }, [location.state]);

  useEffect(() => {
    const handleOpenNewSale = () => {
      setSelectedSaleForEdit(null);
      resetForm();
      setIsModalOpen(true);
    };
    window.addEventListener("open-new-sale-modal", handleOpenNewSale);
    return () => window.removeEventListener("open-new-sale-modal", handleOpenNewSale);
  }, []);

  const isInitialLoading =
    (salesLoading || productsLoading) &&
    sales.length === 0 &&
    products.length === 0;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showGstFields, setShowGstFields] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [customerGSTIN, setCustomerGSTIN] = useState("");
  const [customerState, setCustomerState] = useState("");
  const [customerStateCode, setCustomerStateCode] = useState("");
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerPreviousDue, setCustomerPreviousDue] = useState<number>(0);
  const activeCustomerIdRef = useRef<string | null>(null);
  const [paymentMode, setPaymentMode] = useState<"cash" | "credit">("cash");
  const [invoiceFormat, setInvoiceFormat] = useState<"thermal" | "modern" | "gst">(
    "thermal",
  );

  // Sync default invoice format from user settings
  useEffect(() => {
    if (user?.invoiceFormat) {
      setInvoiceFormat(user.invoiceFormat as any);
    }
  }, [user?.invoiceFormat]);

  // Auto-lookup existing customer and previous dues when 10-digit mobile number is entered
  useEffect(() => {
    let isCancelled = false;
    const cleanedPhone = customerPhone.replace(/\D/g, "");
    if (cleanedPhone.length === 10) {
      const timer = setTimeout(async () => {
        try {
          const res = await axios.get(`/api/customers/search?query=${cleanedPhone}`, {
            headers: { Authorization: `Bearer ${user?.token}` }
          });
          if (isCancelled) return;
          if (res.data && res.data.length > 0) {
            const matched = res.data.find((c: any) => c.phone === cleanedPhone || c.phone === customerPhone);
            if (matched && !isCancelled) {
              activeCustomerIdRef.current = matched._id;
              setCustomerId(matched._id);
              if (!selectedSaleForEdit) {
                if (matched.totalDue !== undefined) {
                  setCustomerPreviousDue(matched.totalDue);
                }
              } else {
                try {
                  const dueRes = await axios.get(`/api/customers/${matched._id}/dues`, {
                    params: { excludeSaleId: selectedSaleForEdit._id },
                    headers: { Authorization: `Bearer ${user?.token}` }
                  });
                  if (!isCancelled && dueRes.data?.totalDue !== undefined) {
                    setCustomerPreviousDue(dueRes.data.totalDue);
                  }
                } catch {}
              }
              setCustomerName(prev => !prev.trim() && matched.name ? matched.name : prev);
              setCustomerAddress(prev => !prev && matched.address ? matched.address : prev);
              setCustomerGSTIN(prev => !prev && matched.gstin ? matched.gstin : prev);
            } else if (!matched) {
              activeCustomerIdRef.current = null;
              setCustomerId(null);
              setCustomerPreviousDue(0);
            }
          } else {
            activeCustomerIdRef.current = null;
            setCustomerId(null);
            setCustomerPreviousDue(0);
          }
        } catch (e) {
          // ignore lookup error
        }
      }, 350);
      return () => {
        isCancelled = true;
        clearTimeout(timer);
      };
    } else if (cleanedPhone.length > 0 && cleanedPhone.length < 10) {
      if (customerId) {
        activeCustomerIdRef.current = null;
        setCustomerId(null);
        setCustomerPreviousDue(0);
      }
    }
  }, [customerPhone, user?.token]);

  const canEditInvoiceDate = can("sales", "editInvoiceDate");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));

  // Round-off & change calculator
  const [roundOff, setRoundOff] = useState(false);
  const [amountReceived, setAmountReceived] = useState("");

  // Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [additionalItems, setAdditionalItems] = useState<
    { name: string; price: string; profitPercent: string; mrp?: string; purchasePrice?: string; profitAmount?: string }[]
  >([]);
  const [customItems, setCustomItems] = useState<
    {
      name: string;
      price: string;
      quantity: string;
      profitPercent: string;
      mrp?: string;
      purchasePrice?: string;
      profitAmount?: string;
      gstRate?: string;
      taxRate?: string;
      taxAmount?: string;
      hsnCode?: string;
      isTaxInclusive?: boolean;
      basePrice?: string;
    }[]
  >([]);

  // Item-Add modal (removed itemsModalMode from here)
  // Additional charge inputs (new)
  const [newChargeName, setNewChargeName] = useState("");
  const [newChargePrice, setNewChargePrice] = useState("");
  const [newChargeProfitPercent, setNewChargeProfitPercent] = useState("0");

  const [newCustomName, setNewCustomName] = useState("");
  const [newCustomPrice, setNewCustomPrice] = useState("");
  const [newCustomQuantity, setNewCustomQuantity] = useState("1");
  const [newCustomProfitPercent, setNewCustomProfitPercent] = useState("0");
  const [newCustomMrp, setNewCustomMrp] = useState("");
  const [newCustomPurchasePrice, setNewCustomPurchasePrice] = useState("");
  const [newCustomGstRate, setNewCustomGstRate] = useState("0");
  const [isCustomGst, setIsCustomGst] = useState(false);
  const [customGstType, setCustomGstType] = useState<"exclusive" | "inclusive">("exclusive");
  const [newCustomHsnCode, setNewCustomHsnCode] = useState("");

  // Cart cost visibility toggle (default hidden as per user requirement)
  const [showCartCost, setShowCartCost] = useState(false);
  const [revealedCosts, setRevealedCosts] = useState<Record<number, boolean>>({});
  const isCartCostVisible = (idx: number) => showCartCost || Boolean(revealedCosts[idx]);

  // UI Logic State
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isNewCustomerModalOpen, setIsNewCustomerModalOpen] = useState(false);
  const [matchingProducts, setMatchingProducts] = useState<Product[]>([]);
  const [hwScannerInput, setHwScannerInput] = useState("");
  const [autoPrint, setAutoPrint] = useState(true);
  const [specialDiscountLabel, setSpecialDiscountLabel] = useState("");
  const [specialDiscountAmount, setSpecialDiscountAmount] = useState("");
  const [specialDiscountPercent, setSpecialDiscountPercent] = useState("");
  const [removeItemDiscounts, setRemoveItemDiscounts] = useState(false);
  const [isAdditionalChargesOpen, setIsAdditionalChargesOpen] = useState(false);
  const [isDirectSaleOpen, setIsDirectSaleOpen] = useState(false);
  const [showQRCode, setShowQRCode] = useState(false);
  const [printData, setPrintData] = useState<any>(null);
  const [selectedSaleForEdit, setSelectedSaleForEdit] = useState<Sale | null>(
    null,
  );

  // Sales Return / Credit Note State
  const [returnModalSale, setReturnModalSale] = useState<Sale | null>(null);
  const [returnItemQtys, setReturnItemQtys] = useState<Record<number, string>>({});
  const [returnCustomQtys, setReturnCustomQtys] = useState<Record<number, string>>({});
  const [returnRefundMode, setReturnRefundMode] = useState<
    "cash" | "upi" | "card" | "bank_transfer" | "credit_adjustment"
  >("cash");
  const [returnReason, setReturnReason] = useState("");
  const [isCreditNotesModalOpen, setIsCreditNotesModalOpen] = useState(false);
  const [creditNoteSearch, setCreditNoteSearch] = useState("");
  const [debouncedCreditNoteSearch, setDebouncedCreditNoteSearch] = useState("");
  const [activeCreditNote, setActiveCreditNote] = useState<SaleReturn | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedCreditNoteSearch(creditNoteSearch), 300);
    return () => clearTimeout(timer);
  }, [creditNoteSearch]);

  // Ensure date resets to today when opening modal for a new sale
  useEffect(() => {
    if (isModalOpen && !selectedSaleForEdit) {
      setDate(format(new Date(), "yyyy-MM-dd"));
    }
  }, [isModalOpen, selectedSaleForEdit]);
  const scannerInputRef = useRef<HTMLInputElement>(null);

  // Leave warning
  const [showLeaveWarning, setShowLeaveWarning] = useState(false);
  const [pendingCloseAction, setPendingCloseAction] = useState<
    (() => void) | null
  >(null);

  // Auto-print effect with sessionStorage guard to prevent duplicate prints across remounts
  useEffect(() => {
    if (printData && autoPrint && printData._id) {
      const lastPrintedId = sessionStorage.getItem("last_auto_printed_id");
      if (printData._id !== lastPrintedId) {
        sessionStorage.setItem("last_auto_printed_id", printData._id);
        const timer = setTimeout(() => {
          window.print();
        }, 1000);
        return () => clearTimeout(timer);
      }
    }
  }, [printData, autoPrint]);

  // Handle unsaved changes warning

  const [showProfit, setShowProfit] = useState(false);

  const isFormDirty =
    cart.length > 0 ||
    additionalItems.length > 0 ||
    customItems.length > 0 ||
    customerName !== "" ||
    customerPhone !== "";

  const tryClose = useCallback(
    (action: () => void) => {
      if (isFormDirty) {
        setPendingCloseAction(() => action);
        setShowLeaveWarning(true);
      } else {
        action();
      }
    },
    [isFormDirty],
  );

  const tryCloseItemsModal = () => {
    const hasSelectedItems = Object.values(itemQtyMap).some(
      (q) => Number(q) > 0,
    );
    if (hasSelectedItems) {
      setPendingCloseAction(() => () => {
        setItemsModalMode(null);
        setScannedProducts([]);
        setItemQtyMap({});
        setItemPriceMap({});
        setSelectedProducts({});
      });
      setShowLeaveWarning(true);
    } else {
      setItemsModalMode(null);
      setScannedProducts([]);
      setSelectedProducts({});
    }
  };

  const resetForm = () => {
    setCustomerName("");
    setCustomerPhone("");
    setCustomerAddress("");
    setCustomerGSTIN("");
    setCustomerState("");
    setCustomerStateCode("");
    setCustomerId(null);
    setCustomerPreviousDue(0);
    setCart([]);
    setAdditionalItems([]);
    setCustomItems([]);
    setPaymentMode("cash");
    setAmountReceived("");
    setRoundOff(false);
    setScannedProducts([]);
    setSelectedProducts({});
    setNewChargeProfitPercent("0");
    setNewCustomName("");
    setNewCustomPrice("");
    setNewCustomQuantity("1");
    setNewCustomProfitPercent("0");
    setNewCustomMrp("");
    setNewCustomPurchasePrice("");
    setNewCustomGstRate("0");
    setIsCustomGst(false);
    setCustomGstType("exclusive");
    setNewCustomHsnCode("");
    setShowCartCost(false);
    setRevealedCosts({});
    setSpecialDiscountLabel("");
    setSpecialDiscountAmount("");
    setSpecialDiscountPercent("");
    setRemoveItemDiscounts(false);
    setDate(format(new Date(), "yyyy-MM-dd"));
    setShowGstFields(false);
    setIsAdditionalChargesOpen(false);
    setIsDirectSaleOpen(false);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedSaleForEdit(null);
    resetForm();
  };

  // Toggle per-item discount: removes discount and fills 0 in discount box, or restores original discount
  const toggleItemDiscounts = () => {
    if (!removeItemDiscounts) {
      // Remove discounts: set discount box to 0, restore selling price to undiscounted base
      setCart((prev) =>
        prev.map((item) => {
          const fullBasePrice =
            item.mrp && item.mrp > 0
              ? item.mrp
              : item.originalSellingPrice || item.sellingPrice;
          return {
            ...item,
            savedDiscountPercent:
              item.savedDiscountPercent !== undefined && item.savedDiscountPercent > 0
                ? item.savedDiscountPercent
                : item.discountPercent,
            savedSellingPrice:
              item.savedSellingPrice !== undefined && item.savedSellingPrice > 0
                ? item.savedSellingPrice
                : item.sellingPrice,
            discountPercent: 0,
            sellingPrice: fullBasePrice,
          };
        })
      );
      setRemoveItemDiscounts(true);
    } else {
      // Keep/Restore discounts: fill back each item's original discount % in the discount box
      setCart((prev) =>
        prev.map((item) => {
          const restoredDisc =
            item.savedDiscountPercent !== undefined
              ? item.savedDiscountPercent
              : item.discountPercent;
          let restoredPrice = item.savedSellingPrice;
          if (restoredPrice === undefined || restoredPrice === item.sellingPrice) {
            const base =
              item.mrp && item.mrp > 0
                ? item.mrp
                : item.originalSellingPrice || item.sellingPrice;
            restoredPrice = parseFloat((base * (1 - restoredDisc / 100)).toFixed(2));
          }
          return {
            ...item,
            discountPercent: restoredDisc,
            sellingPrice: restoredPrice,
          };
        })
      );
      setRemoveItemDiscounts(false);
    }
  };

  // Cart is directly synchronized with discount state
  const effectiveCart = cart;

  // Grand total calculations
  const directItemPendingTotal = (() => {
    if (!newCustomName || (!newCustomPrice && !newCustomMrp)) return 0;
    const p = Number(newCustomPrice || newCustomMrp) || 0;
    const q = Number(newCustomQuantity) || 1;
    const gst = Number(newCustomGstRate) || 0;
    const isExcl = customGstType === "exclusive" && gst > 0;
    const unitP = isExcl ? Number((p * (1 + gst / 100)).toFixed(2)) : p;
    return unitP * q;
  })();

  const rawTotal =
    effectiveCart.reduce((acc, item) => acc + item.quantity * item.sellingPrice, 0) +
    additionalItems.reduce((acc, item) => acc + (Number(item.price) || 0), 0) +
    customItems.reduce((acc, item) => acc + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0) +
    (newChargeName && newChargePrice ? (Number(newChargePrice) || 0) : 0) +
    directItemPendingTotal;
  const specialDiscAmt = Number(specialDiscountAmount) || 0;
  const roundOffAmount = roundOff ? Math.round((Math.round(rawTotal - specialDiscAmt) - (rawTotal - specialDiscAmt)) * 100) / 100 : 0;
  const grandTotal = Math.max(0, Math.round((rawTotal + roundOffAmount - specialDiscAmt) * 100) / 100);

  const handleSpecialDiscountPercentChange = (valStr: string) => {
    setSpecialDiscountPercent(valStr);
    const val = Number(valStr);
    if (!valStr || isNaN(val) || val <= 0 || rawTotal <= 0) {
      setSpecialDiscountAmount("");
      return;
    }
    const amt = ((rawTotal * val) / 100).toFixed(2);
    setSpecialDiscountAmount(amt);
  };

  const handleSpecialDiscountAmountChange = (valStr: string) => {
    setSpecialDiscountAmount(valStr);
    const val = Number(valStr);
    if (!valStr || isNaN(val) || val <= 0 || rawTotal <= 0) {
      setSpecialDiscountPercent("");
      return;
    }
    const pct = ((val / rawTotal) * 100).toFixed(2);
    setSpecialDiscountPercent(pct);
  };
  const totalPayableWithDue = Math.max(0, grandTotal + (customerPreviousDue || 0));
  const changeAmount =
    amountReceived !== "" ? Number(amountReceived) - totalPayableWithDue : null;

  // Auto-sync amountReceived for cash sales
  useEffect(() => {
    if (paymentMode === "cash" && isModalOpen && !selectedSaleForEdit) {
      const suggestedAmount = customerPreviousDue < 0
        ? Math.max(0, grandTotal + customerPreviousDue)
        : grandTotal;
      setAmountReceived(suggestedAmount.toString());
    }
  }, [grandTotal, customerPreviousDue, paymentMode, isModalOpen, selectedSaleForEdit]);

  // Mutations
  const createSaleMutation = useMutation({
    mutationFn: async (saleData: Partial<Sale>) => {
      return axios.post<Sale>("/api/transactions/sales", saleData, {
        headers: { Authorization: `Bearer ${user?.token}` },
      });
    },
    onSuccess: (res) => {
      isSubmittingRef.current = false;
      const newSale = res.data;
      showToast(t("billing.sale_recorded"), "success");
      if (autoPrint && newSale) {
        setPrintData(newSale);
      }
      setIsModalOpen(false);

      // Fast optimistic update of stock for instant subsequent barcode scans
      if (newSale?.items && Array.isArray(newSale.items)) {
        const soldMap = new Map<string, number>();
        newSale.items.forEach((item: any) => {
          const pid = (typeof item.productId === 'object' ? item.productId?._id : item.productId)?.toString();
          if (pid) {
            const factor = Number(item.conversionFactor) || 1;
            const qty = Number(item.quantity) / factor;
            soldMap.set(pid, (soldMap.get(pid) || 0) + qty);
          }
        });

        queryClient.setQueryData<Product[]>(["quick-catalog"], (old) => {
          if (!old) return old;
          return old.map((p) => {
            const soldQty = p._id ? soldMap.get(p._id) : undefined;
            if (soldQty !== undefined) {
              const updated = { ...p, stock: Math.max(0, p.stock - soldQty) };
              if (updated.barcode?.trim()) barcodeLocalMap.current.set(updated.barcode.trim(), updated);
              if (updated.subUnitBarcode?.trim()) barcodeLocalMap.current.set(updated.subUnitBarcode.trim(), updated);
              return updated;
            }
            return p;
          });
        });
      }

      // Invalidate sales list so new bill appears immediately
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      // Invalidate inventory & stats so dashboard reflects the new bill immediately
      queryClient.invalidateQueries({ queryKey: ["inventory"], refetchType: "none" });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["quick-catalog"], refetchType: "none" });
      resetForm();
    },
    onError: (err: any) => {
      isSubmittingRef.current = false;
      showToast(
        err.response?.data?.message || t("billing.error_processing_sale"),
        "error",
      );
    },
  });

  const updateSaleMutation = useMutation({
    mutationFn: async (saleData: Partial<Sale>) => {
      return axios.put<Sale>(
        `/api/transactions/sales/${selectedSaleForEdit?._id}`,
        saleData,
        {
          headers: { Authorization: `Bearer ${user?.token}` },
        },
      );
    },
    onSuccess: (res) => {
      isSubmittingRef.current = false;
      showToast(t("billing.sale_updated"), "success");
      if (autoPrint && res.data) {
        setPrintData(res.data);
      }
      setIsModalOpen(false);
      setSelectedSaleForEdit(null);
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"], refetchType: "none" });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["quick-catalog"] });
      resetForm();
    },
    onError: (err: any) => {
      isSubmittingRef.current = false;
      showToast(
        err.response?.data?.message || t("billing.error_updating_sale"),
        "error",
      );
    },
  });

  const deleteSaleMutation = useMutation({
    mutationFn: async (id: string) => {
      return axios.delete(`/api/transactions/sales/${id}`, {
        headers: { Authorization: `Bearer ${user?.token}` },
      });
    },
    onSuccess: () => {
      showToast(t("billing.sale_deleted"), "success");
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"], refetchType: "none" });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["quick-catalog"] });
    },
    onError: (err: any) => {
      showToast(err.response?.data?.message || "Error deleting sale", "error");
    },
  });

  // Fetch Credit Notes / Returns (loaded when Credit Notes modal or Return modal is open)
  const { data: saleReturnsList = [], isLoading: isLoadingReturns } = useQuery<SaleReturn[]>({
    queryKey: [
      "sale-returns",
      isCreditNotesModalOpen ? "history" : returnModalSale?._id || "none",
      isCreditNotesModalOpen ? debouncedCreditNoteSearch : "",
    ],
    queryFn: async () => {
      const params: any = {};
      if (returnModalSale?._id && !isCreditNotesModalOpen) {
        params.saleId = returnModalSale._id;
      }
      if (isCreditNotesModalOpen && debouncedCreditNoteSearch.trim()) {
        params.search = debouncedCreditNoteSearch.trim();
      }
      const res = await axios.get<SaleReturn[]>("/api/transactions/returns", {
        params,
        headers: { Authorization: `Bearer ${user?.token}` },
      });
      return res.data;
    },
    enabled: Boolean(user?.token) && (isCreditNotesModalOpen || Boolean(returnModalSale?._id)),
  });

  const processReturnMutation = useMutation({
    mutationFn: async (payload: {
      saleId: string;
      items: { index: number; productId: string; unit: string; productName: string; quantity: number }[];
      customItems: { index: number; name: string; quantity: number }[];
      refundMode: "cash" | "upi" | "card" | "bank_transfer" | "credit_adjustment";
      reason: string;
    }) => {
      const res = await axios.post(
        `/api/transactions/sales/${payload.saleId}/return`,
        {
          items: payload.items,
          customItems: payload.customItems,
          refundMode: payload.refundMode,
          reason: payload.reason,
        },
        {
          headers: { Authorization: `Bearer ${user?.token}` },
        }
      );
      return res.data;
    },
    onSuccess: (data) => {
      showToast(data?.message || "Sales return processed successfully", "success");
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["sale-returns"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      queryClient.invalidateQueries({ queryKey: ["quick-catalog"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["customer-ledger"] });
      queryClient.invalidateQueries({ queryKey: ["gstr1"] });
      queryClient.invalidateQueries({ queryKey: ["gstr3b"] });
      queryClient.invalidateQueries({ queryKey: ["fastest-selling"] });
      queryClient.invalidateQueries({ queryKey: ["heatmap"] });
      queryClient.invalidateQueries({ queryKey: ["hourly"] });
      setReturnModalSale(null);
      setReturnItemQtys({});
      setReturnCustomQtys({});
      setReturnReason("");
      if (data?.saleReturn) {
        setActiveCreditNote(data.saleReturn);
      }
    },
    onError: (err: any) => {
      showToast(err.response?.data?.message || "Error processing return", "error");
    },
  });

  const openReturnModal = (sale: Sale) => {
    setReturnModalSale(sale);
    setReturnItemQtys({});
    setReturnCustomQtys({});
    setReturnReason("");
    setReturnRefundMode("cash");
  };

  const handleSelectAllReturnItems = () => {
    if (!returnModalSale) return;
    const allItems: Record<number, string> = {};
    (returnModalSale.items || []).forEach((item, idx) => {
      if (Number(item.quantity) > 0) {
        allItems[idx] = String(item.quantity);
      }
    });
    const allCustom: Record<number, string> = {};
    (returnModalSale.customItems || []).forEach((ci, idx) => {
      if (Number(ci.quantity) > 0) {
        allCustom[idx] = String(ci.quantity);
      }
    });
    setReturnItemQtys(allItems);
    setReturnCustomQtys(allCustom);
  };

  const handleClearReturnItems = () => {
    setReturnItemQtys({});
    setReturnCustomQtys({});
  };

  const returnCalc = useMemo(() => {
    if (!returnModalSale) {
      return {
        grossReturn: 0,
        discountAdj: 0,
        netReturn: 0,
        dueReduced: 0,
        excessAfterDue: 0,
        isFullProductReturn: false,
        hasSelection: false,
      };
    }
    const items = returnModalSale.items || [];
    const cItems = returnModalSale.customItems || [];

    let currentGrossItemsTotal = 0;
    let grossReturn = 0;
    let allItemsSelected = true;
    let hasSelection = false;

    items.forEach((item, idx) => {
      const qty = Number(item.quantity) || 0;
      const price = Number(item.sellingPrice) || 0;
      currentGrossItemsTotal += qty * price;
      const retQty = Math.min(qty, Math.max(0, Number(returnItemQtys[idx]) || 0));
      if (retQty > 0) hasSelection = true;
      if (retQty < qty - 1e-6) allItemsSelected = false;
      grossReturn += retQty * price;
    });

    cItems.forEach((ci, idx) => {
      const qty = Number(ci.quantity) || 0;
      const price = Number(ci.price) || 0;
      currentGrossItemsTotal += qty * price;
      const retQty = Math.min(qty, Math.max(0, Number(returnCustomQtys[idx]) || 0));
      if (retQty > 0) hasSelection = true;
      if (retQty < qty - 1e-6) allItemsSelected = false;
      grossReturn += retQty * price;
    });

    const hasAdditional = Array.isArray(returnModalSale.additionalItems) && returnModalSale.additionalItems.length > 0;
    const isFullBillReturn = allItemsSelected && hasSelection && !hasAdditional;

    let netReturn = 0;
    let discountAdj = 0;
    if (isFullBillReturn) {
      netReturn = Number(returnModalSale.totalAmount) || 0;
      discountAdj = Number(returnModalSale.specialDiscount) || 0;
    } else {
      const curSpecDisc = Number(returnModalSale.specialDiscount) || 0;
      if (curSpecDisc > 0 && currentGrossItemsTotal > 0) {
        discountAdj = allItemsSelected
          ? curSpecDisc
          : Math.round((grossReturn / currentGrossItemsTotal) * curSpecDisc * 100) / 100;
      }
      netReturn = Math.max(0, Math.round((grossReturn - discountAdj) * 100) / 100);
      netReturn = Math.min(netReturn, Number(returnModalSale.totalAmount) || 0);
    }

    const curDue = Math.max(0, Number(returnModalSale.balanceDue) || 0);
    const dueReduced = Math.min(curDue, netReturn);
    const excessAfterDue = Math.max(0, Math.round((netReturn - dueReduced) * 100) / 100);

    return {
      grossReturn: Math.round(grossReturn * 100) / 100,
      discountAdj,
      netReturn,
      dueReduced,
      excessAfterDue,
      isFullProductReturn: isFullBillReturn,
      hasSelection,
    };
  }, [returnModalSale, returnItemQtys, returnCustomQtys]);

  const handleConfirmReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnModalSale?._id || !returnCalc.hasSelection) return;

    const itemsPayload: {
      index: number;
      productId: string;
      unit: string;
      productName: string;
      quantity: number;
    }[] = [];

    (returnModalSale.items || []).forEach((item, idx) => {
      const retQty = Math.min(Number(item.quantity) || 0, Math.max(0, Number(returnItemQtys[idx]) || 0));
      if (retQty > 0) {
        const prodId =
          item.productId && typeof item.productId === "object"
            ? (item.productId as any)?._id
            : item.productId || "";
        const prodName =
          item.productId && typeof item.productId === "object"
            ? (item.productId as any)?.name || "Product"
            : "Product";
        itemsPayload.push({
          index: idx,
          productId: prodId,
          unit: item.unit,
          productName: prodName,
          quantity: retQty,
        });
      }
    });

    const customPayload: { index: number; name: string; quantity: number }[] = [];
    (returnModalSale.customItems || []).forEach((ci, idx) => {
      const retQty = Math.min(Number(ci.quantity) || 0, Math.max(0, Number(returnCustomQtys[idx]) || 0));
      if (retQty > 0) {
        customPayload.push({
          index: idx,
          name: ci.name,
          quantity: retQty,
        });
      }
    });

    processReturnMutation.mutate({
      saleId: returnModalSale._id,
      items: itemsPayload,
      customItems: customPayload,
      refundMode: returnRefundMode,
      reason: returnReason.trim(),
    });
  };

  const downloadCreditNotePDF = (cn: SaleReturn) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text("CREDIT NOTE / SALES RETURN", 14, 18);
    doc.setFontSize(11);
    doc.text(`${user?.companyName || "Business"}`, 14, 26);
    doc.setFontSize(9);
    doc.text(`Credit Note #: ${cn.creditNoteNumber}`, 14, 34);
    doc.text(`Original Invoice #: ${cn.invoiceNumber}`, 14, 39);
    doc.text(`Return Date: ${format(new Date(cn.returnDate || cn.createdAt), "dd MMM yyyy hh:mm a")}`, 14, 44);
    doc.text(`Customer: ${cn.customerName}${cn.customerPhone ? ` (${cn.customerPhone})` : ""}`, 14, 49);

    let tableStartY = 55;
    if (cn.reason) {
      const reasonLines = doc.splitTextToSize(`Reason: ${cn.reason}`, 180);
      doc.text(reasonLines, 14, 54);
      tableStartY = 54 + reasonLines.length * 4.5 + 2;
    }

    const tableRows = [
      ...(cn.items || []).map((i) => [
        i.productName || "Product",
        `${i.quantity} ${i.unit}`,
        `Rs.${Number(i.sellingPrice).toFixed(2)}`,
        `Rs.${Number(i.refundAmount).toFixed(2)}`,
      ]),
      ...(cn.customItems || []).map((ci) => [
        `${ci.name} (Direct)`,
        `${ci.quantity}`,
        `Rs.${Number(ci.price).toFixed(2)}`,
        `Rs.${Number(ci.refundAmount).toFixed(2)}`,
      ]),
    ];

    autoTable(doc, {
      head: [["Item", "Returned Qty", "Rate", "Amount"]],
      body: tableRows,
      startY: tableStartY,
    });

    let summaryY = ((doc as any).lastAutoTable?.finalY || 95) + 10;
    doc.setFontSize(10);
    const grossSum =
      (cn.items || []).reduce((s, i) => s + Number(i.refundAmount || 0), 0) +
      (cn.customItems || []).reduce((s, ci) => s + Number(ci.refundAmount || 0), 0);
    const discAdj = Number(cn.discountAdjustment || 0);
    const rOffAdj = Number(cn.roundOffAdjustment || 0);

    if (discAdj > 0 || Math.abs(rOffAdj) > 0.001) {
      doc.text(`Gross Returned Items: Rs.${grossSum.toFixed(2)}`, 14, summaryY);
      summaryY += 6;
      if (discAdj > 0) {
        doc.text(`Less Special Discount Adjusted: -Rs.${discAdj.toFixed(2)}`, 14, summaryY);
        summaryY += 6;
      }
      if (Math.abs(rOffAdj) > 0.001) {
        doc.text(
          `Round-Off Adjusted: ${rOffAdj >= 0 ? "+" : "-"}Rs.${Math.abs(rOffAdj).toFixed(2)}`,
          14,
          summaryY
        );
        summaryY += 6;
      }
    }

    doc.text(`Total Return Value: Rs.${Number(cn.totalReturnAmount).toFixed(2)}`, 14, summaryY);
    summaryY += 6;
    doc.text(`Pending Due Reduced: Rs.${Number(cn.dueReduced || 0).toFixed(2)}`, 14, summaryY);
    summaryY += 6;
    const refundLabel =
      cn.refundMode === "credit_adjustment"
        ? `Credited to Customer Account (Jama): Rs.${Math.max(0, Number(cn.totalReturnAmount) - Number(cn.dueReduced || 0)).toFixed(2)}`
        : `Refunded (${cn.refundMode.toUpperCase()}): Rs.${Number(cn.cashRefunded || 0).toFixed(2)}`;
    doc.text(refundLabel, 14, summaryY);

    doc.save(`CreditNote_${cn.creditNoteNumber}.pdf`);
    showToast(`Downloaded ${cn.creditNoteNumber}.pdf`, "success");
  };

  const createCustomerMutation = useMutation({
    mutationFn: async (data: Partial<Customer>) => {
      return axios.post<Customer>("/api/customers", data, {
        headers: { Authorization: `Bearer ${user?.token}` },
      });
    },
    onSuccess: (res) => {
      showToast("Customer saved to database!", "success");
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      setIsNewCustomerModalOpen(false);
      
      // Auto-select the newly created customer
      setCustomerId(res.data._id || null);
      setCustomerName(res.data.name);
      setCustomerPhone(res.data.phone || "");
      setCustomerAddress(res.data.address || "");
    },
    onError: (err: any) => {
      // If customer already exists, we just close and apply locally
      if (err.response?.status === 400) {
        setIsNewCustomerModalOpen(false);
      } else {
        showToast(
          err.response?.data?.message || "Error saving customer",
          "error",
        );
      }
    },
  });

  const handleWhatsAppShare = (sale: any) => {
    if (!sale) return;
    const storeName = user?.companyName || "BillScale";
    const publicLink = `${window.location.origin}/public-invoice/${sale._id}`;
    const socials = (user as any)?.socialLinks || sale.tenantId?.socialLinks;
    const message = buildWhatsAppBillMessage(sale, storeName, publicLink, socials);
    const whatsappUrl = getWhatsAppShareUrl(sale.customerPhone, message);
    window.open(whatsappUrl, "_blank");
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmittingRef.current) return;
    
    // Plan Limit Check
    const plan = user?.planType || 'free';
    const limit = PLAN_LIMITS[plan].maxBillsPerMonth;
    
    if (limit !== Infinity && !selectedSaleForEdit) {
        const currentMonthSales = monthlyCountData || 0;
        if (currentMonthSales >= limit) {
            showToast(`Monthly limit reached (${limit} bills). Please upgrade for unlimited billing.`, 'error');
            navigate('/dashboard/pricing');
            return;
        }
    }

    if (cart.length === 0 && customItems.length === 0 && !newCustomName && additionalItems.length === 0 && !newChargeName) {
      showToast("Add at least one item to cart", "error");
      return;
    }
    isSubmittingRef.current = true;

    const saleData: Partial<Sale> = {
      ...(customerId ? { customerId } : {}),
      customerName: customerName.trim() || "Cash Sale",
      customerPhone,
      customerAddress,
      customerGSTIN,
      customerState,
      customerStateCode,
      previousBalance: customerPreviousDue,
      items: effectiveCart.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        unit: i.unit,
        conversionFactor: i.conversionFactor,
        sellingPrice: i.sellingPrice,
        purchasePriceAtTime: i.purchasePrice,
        mrpAtTime: i.mrp,
        hsnCode: i.hsnCode,
        taxRate: i.gstRate || 0,
        taxAmount: i.gstRate ? (i.quantity * i.sellingPrice * i.gstRate) / (100 + i.gstRate) : 0,
        batchNumber: i.batchNumber,
        expiryDate: i.expiryDate
      })),
      additionalItems: [
        ...additionalItems.map((i) => ({
          name: i.name,
          price: Number(i.price) || 0,
          profitPercent: Number(i.profitPercent) || 0,
          mrp: Number(i.mrp) || Number(i.price) || 0,
          purchasePrice: Number(i.purchasePrice) || 0,
          profitAmount: Number(i.profitAmount) || 0,
        })),
        ...(newChargeName && newChargePrice
          ? [
              {
                name: newChargeName,
                price: Number(newChargePrice) || 0,
                profitPercent: Number(newChargeProfitPercent) || 0,
                mrp: Number(newChargePrice) || 0,
                purchasePrice: 0,
                profitAmount: 0,
              },
            ]
          : []),
      ],
      customItems: [
        ...customItems.map((i) => {
          const gst = Number(i.gstRate !== undefined ? i.gstRate : i.taxRate) || 0;
          const lineTotal = (Number(i.quantity) || 1) * (Number(i.price) || 0);
          const taxAmt = gst > 0 ? (lineTotal * gst) / (100 + gst) : 0;
          const isTaxInclusive = i.isTaxInclusive !== false;
          const basePrice = i.basePrice !== undefined ? Number(i.basePrice) : (isTaxInclusive && gst > 0 ? Number((Number(i.price) / (1 + gst / 100)).toFixed(2)) : Number(i.price));
          return {
            name: i.name,
            price: Number(i.price) || 0,
            quantity: Number(i.quantity) || 1,
            profitPercent: Number(i.profitPercent) || 0,
            mrp: Number(i.mrp) || Number(i.price) || 0,
            purchasePrice: Number(i.purchasePrice) || 0,
            profitAmount: Number(i.profitAmount) || 0,
            gstRate: gst,
            taxRate: gst,
            taxAmount: taxAmt,
            hsnCode: i.hsnCode || "",
            isTaxInclusive,
            basePrice,
          };
        }),
        ...(newCustomName && (newCustomPrice || newCustomMrp)
          ? [
              (() => {
                const enteredPrice = Number(newCustomPrice || newCustomMrp) || 0;
                const cost = Number(newCustomPurchasePrice) || 0;
                const qty = Number(newCustomQuantity) || 1;
                const gst = Number(newCustomGstRate) || 0;
                const isExcl = customGstType === "exclusive" && gst > 0;
                const effectiveUnitPrice = isExcl ? Number((enteredPrice * (1 + gst / 100)).toFixed(2)) : enteredPrice;
                const lineTotal = effectiveUnitPrice * qty;
                const taxAmt = gst > 0 ? (lineTotal * gst) / (100 + gst) : 0;
                let pAmt = 0;
                let pPct = Number(newCustomProfitPercent) || 0;
                if (cost > 0) {
                  pAmt = (effectiveUnitPrice - cost) * qty;
                  pPct = ((effectiveUnitPrice - cost) / cost) * 100;
                } else {
                  pAmt = (effectiveUnitPrice * qty * pPct) / 100;
                }
                return {
                  name: newCustomName,
                  price: effectiveUnitPrice,
                  quantity: qty,
                  profitPercent: Number(pPct.toFixed(1)),
                  mrp: Number(newCustomMrp) || effectiveUnitPrice,
                  purchasePrice: cost,
                  profitAmount: Number((pAmt / qty).toFixed(2)),
                  gstRate: gst,
                  taxRate: gst,
                  taxAmount: taxAmt,
                  hsnCode: newCustomHsnCode.trim(),
                  isTaxInclusive: !isExcl,
                  basePrice: enteredPrice,
                };
              })(),
            ]
          : []),
      ],

      paymentMode,
      date: (() => {
        if (!canEditInvoiceDate) {
          if (selectedSaleForEdit) {
            return selectedSaleForEdit.date;
          }
          return new Date().toISOString();
        }
        const now = new Date();
        const selectedDateStr = (date || format(now, "yyyy-MM-dd")) as string;
        const isToday = selectedDateStr === format(now, "yyyy-MM-dd");
        
        if (isToday && !selectedSaleForEdit) {
          return now.toISOString();
        }
        
        const d = new Date(selectedDateStr);
        d.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
        return d.toISOString();
      })(),
      status: Number(amountReceived) >= grandTotal && grandTotal > 0 ? "paid" : Number(amountReceived) > 0 ? "partial" : "pending",
      amountPaid: Number(amountReceived) || 0,
      roundOffAmount: roundOffAmount,
      specialDiscount: specialDiscAmt,
      specialDiscountPercent: Number(specialDiscountPercent) || 0,
      specialDiscountLabel: specialDiscountLabel.trim(),
      showQRCode,
    };

    if (selectedSaleForEdit) {
      updateSaleMutation.mutate(saleData);
    } else {
      createSaleMutation.mutate(saleData);
    }
  };

  // Click outside to close quick search dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (quickSearchWrapperRef.current && !quickSearchWrapperRef.current.contains(e.target as Node)) {
        setIsQuickSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Quick item search on billing form
  const quickSearchResults = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return [];
    const scored: { product: Product; score: number }[] = [];
    allProductsList.forEach((p) => {
      if (!p._id) return;
      const name = (p.name || "").toLowerCase().trim();
      const barcode = (p.barcode || "").toLowerCase().trim();
      const subBarcode = (p.subUnitBarcode || "").toLowerCase().trim();

      let score = 0;
      if (barcode === q || subBarcode === q) score = 10000;
      else if (name === q) score = 5000;
      else if (name.startsWith(q)) score = 3000;
      else if (barcode.startsWith(q) || subBarcode.startsWith(q)) score = 2500;
      else if (name.split(/\s+/).some((w) => w.startsWith(q))) score = 2000;
      else if (name.includes(q)) score = 1000;
      else if (barcode.includes(q) || subBarcode.includes(q)) score = 500;

      if (score > 0) scored.push({ product: p, score });
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 8).map((s) => s.product);
  }, [quickSearch, allProductsList]);

  const addQuickItem = useCallback(
    (product: Product) => {
      const pid = product._id!;
      if (product.barcode && product.barcode.trim()) {
        barcodeLocalMap.current.set(product.barcode.trim(), product);
      }
      if (product.subUnitBarcode && product.subUnitBarcode.trim()) {
        barcodeLocalMap.current.set(product.subUnitBarcode.trim(), product);
      }
      setSelectedProducts((prev) => ({ ...prev, [pid]: product }));
      setCart((prev) => {
        const existingIndex = prev.findIndex((item) => item.productId === pid && !item.isSubUnit);
        if (existingIndex !== -1) {
          const item = prev[existingIndex]!;
          const others = prev.filter((_, idx) => idx !== existingIndex);
          return [{ ...item, quantity: item.quantity + 1 }, ...others];
        }
        return [
          {
            productId: pid,
            name: product.name,
            quantity: 1,
            unit: product.unit,
            conversionFactor: 1,
            sellingPrice: product.pricePerUnit,
            originalSellingPrice: product.pricePerUnit,
            discountPercent:
              product.mrp && product.pricePerUnit && product.mrp >= product.pricePerUnit
                ? parseFloat(((1 - product.pricePerUnit / product.mrp) * 100).toFixed(2))
                : 0,
            purchasePrice: product.purchasePrice,
            mrp: product.mrp || 0,
            hsnCode: product.hsnCode,
            gstRate: product.gstRate,
            batchNumber: product.batchNumber,
            expiryDate: product.expiryDate ? format(new Date(product.expiryDate), "dd MMM yy") : undefined,
            isSubUnit: false,
          },
          ...prev,
        ];
      });
      setQuickSearch("");
      setIsQuickSearchOpen(false);
      showToast(`${product.name} added to bill`, "success");
    },
    [showToast]
  );

  const handleScan = useCallback(
    async (code: string) => {
      const trimmedCode = code.trim();
      if (!trimmedCode) return;

      // Close scanner camera right away so it doesn't stay open while processing
      setIsScannerOpen(false);

      // Fast multi-tier local search:
      // 0. Check in-memory fast map
      let product = barcodeLocalMap.current.get(trimmedCode);

      // 1. Check all loaded products by barcode or subunit barcode
      if (!product) {
        product = allProductsList.find(
          (p) =>
            (p.barcode && p.barcode.trim() === trimmedCode) ||
            (p.subUnitBarcode && p.subUnitBarcode.trim() === trimmedCode)
        );
      }

      // 2. Check all loaded products by exact name (case-insensitive)
      if (!product) {
        product = allProductsList.find(
          (p) => p.name && p.name.trim().toLowerCase() === trimmedCode.toLowerCase()
        );
      }

      let isSubUnitScan = false;

      // 3. Fallback to API by exact barcode
      if (!product) {
        try {
          const res = await axios.get(`/api/inventory/barcode/${encodeURIComponent(trimmedCode)}`, {
            headers: { Authorization: `Bearer ${user?.token}` },
          });
          if (res.data && res.data._id) {
            product = res.data;
          }
        } catch (err) {
          // 4. Fallback to API by search
          try {
            const searchRes = await axios.get<PaginatedResponse<Product>>(`/api/inventory`, {
              params: { search: trimmedCode, limit: 1 },
              headers: { Authorization: `Bearer ${user?.token}` },
            });
            if (searchRes.data?.products?.length > 0) {
              const matched = searchRes.data.products[0];
              if (matched) {
                const b = (matched.barcode || "").trim().toLowerCase();
                const sb = (matched.subUnitBarcode || "").trim().toLowerCase();
                const n = (matched.name || "").trim().toLowerCase();
                const q = trimmedCode.toLowerCase();
                if (b === q || sb === q || n === q || n.includes(q)) {
                  product = matched;
                }
              }
            }
          } catch (e) {
            // ignore
          }
        }
      }

      if (!product || !product._id) {
        showToast(`Item "${trimmedCode}" not found`, "error");
        return;
      }

      const pid = product._id;
      isSubUnitScan = Boolean(
        product.hasSubUnit &&
        product.subUnitBarcode &&
        product.subUnitBarcode.trim() === trimmedCode
      );

      if (product.barcode && product.barcode.trim()) {
        barcodeLocalMap.current.set(product.barcode.trim(), product);
      }
      if (product.subUnitBarcode && product.subUnitBarcode.trim()) {
        barcodeLocalMap.current.set(product.subUnitBarcode.trim(), product);
      }
      setSelectedProducts((prev) => ({
        ...prev,
        [pid]: product!,
      }));
      setHwScannerInput("");

      if (itemsModalMode !== null) {
        // Add to scannedProducts so it appears at top of list
        setScannedProducts((prev) => {
          const others = prev.filter((p) => p._id !== pid);
          return [product!, ...others];
        });
        setItemQtyMap((prev) => ({
          ...prev,
          [pid]: (Number(prev[pid] || 0) + 1).toString(),
        }));
        setItemUnitMap((prev) => ({
          ...prev,
          [pid]: isSubUnitScan ? "subunit" : "unit",
        }));
        setItemPriceMap((prev) => ({
          ...prev,
          [pid]: isSubUnitScan
            ? (product!.subUnitSalePrice || product!.pricePerUnit).toString()
            : product!.pricePerUnit.toString(),
        }));
        setItemSearch("");
        showToast(`${product.name} added to list`, "success");
      } else {
        setCart((prev) => {
          // match both product ID AND whether it's a subunit
          const existingIndex = prev.findIndex(
            (item) => item.productId === pid && Boolean(item.isSubUnit) === isSubUnitScan
          );
          if (existingIndex !== -1) {
            // Move existing item to top and increment qty
            const item = prev[existingIndex]!;
            const others = prev.filter((_, idx) => idx !== existingIndex);
            return [{ ...item, quantity: item.quantity + 1 }, ...others];
          }
          // Add new item to top of cart
          return [
            {
              productId: pid,
              name: product!.name,
              quantity: 1,
              unit: isSubUnitScan ? product!.subUnitName || "SubUnit" : product!.unit,
              conversionFactor: isSubUnitScan ? product!.subUnitValue || 1 : 1,
              sellingPrice: isSubUnitScan ? getSubUnitSalePrice(product!) : product!.pricePerUnit,
              originalSellingPrice: isSubUnitScan ? getSubUnitSalePrice(product!) : product!.pricePerUnit,
              discountPercent: (() => {
                const mrp = isSubUnitScan ? getSubUnitMrp(product!) : product!.mrp || 0;
                const sale = isSubUnitScan ? getSubUnitSalePrice(product!) : product!.pricePerUnit || 0;
                return mrp > 0 && sale > 0 && mrp >= sale
                  ? parseFloat(((1 - sale / mrp) * 100).toFixed(2))
                  : 0;
              })(),
              purchasePrice: isSubUnitScan ? getSubUnitPurchasePrice(product!) : product!.purchasePrice,
              mrp: isSubUnitScan ? getSubUnitMrp(product!) : product!.mrp || 0,
              hsnCode: product!.hsnCode,
              gstRate: product!.gstRate,
              batchNumber: product!.batchNumber,
              expiryDate: product!.expiryDate ? format(new Date(product!.expiryDate), "dd MMM yy") : undefined,
              isSubUnit: isSubUnitScan,
            },
            ...prev,
          ];
        });
        showToast(`${product.name} added to cart`, "success");
      }
    },
    [
      allProductsList,
      user?.token,
      showToast,
      itemsModalMode,
      setItemQtyMap,
      setItemUnitMap,
      setItemPriceMap,
      setItemSearch,
      setCart,
      setIsScannerOpen,
      setHwScannerInput,
      setSelectedProducts,
      setScannedProducts,
    ],
  );

  // Global hardware barcode scanner listener
  useEffect(() => {
    let buffer = "";
    let lastKeyTime = Date.now();

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Only listen when New Sale modal is open
      if (!isModalOpen) return;

      const target = e.target as HTMLElement | null;
      if (target?.getAttribute("data-barcode-input") === "true") {
        return;
      }

      const isRegularInput =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      const currentTime = Date.now();
      const timeDiff = currentTime - lastKeyTime;
      lastKeyTime = currentTime;

      if (e.key === "Enter") {
        if (buffer.length >= 3) {
          if (!isRegularInput || timeDiff < 80) {
            e.preventDefault();
            handleScan(buffer.trim());
            buffer = "";
          }
        }
        buffer = "";
        return;
      }

      if (e.key.length === 1) {
        if (timeDiff > 100) {
          buffer = e.key;
        } else {
          buffer += e.key;
        }
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [isModalOpen, handleScan]);

  const addItemsFromModal = () => {
    const newItems: CartItem[] = [];
    Object.entries(itemQtyMap).forEach(([productId, qty]) => {
      if (Number(qty) > 0) {
        const product = products.find((p) => p._id === productId) || selectedProducts[productId];
        if (product) {
          const isSub = Boolean(itemUnitMap[productId] === 'subunit' && product.hasSubUnit);
          const baseSale = isSub ? getSubUnitSalePrice(product) : product.pricePerUnit;
          const baseMrp = isSub ? getSubUnitMrp(product) : (product.mrp || 0);
          const baseCost = isSub ? getSubUnitPurchasePrice(product) : product.purchasePrice;
          const price = Number(itemPriceMap[productId]) || baseSale;

          newItems.push({
            productId,
            name: product.name,
            quantity: Number(qty),
            sellingPrice: price,
            originalSellingPrice: baseSale,
            discountPercent: (() => {
              return baseMrp > 0 && price > 0 && baseMrp >= price
                ? parseFloat(((1 - price / baseMrp) * 100).toFixed(2))
                : 0;
            })(),
            purchasePrice: baseCost,
            mrp: baseMrp,
            unit: isSub ? (product.subUnitName || 'SubUnit') : product.unit,
            conversionFactor: isSub ? (product.subUnitValue || 1) : 1,
            isSubUnit: isSub,
            hsnCode: product.hsnCode,
            gstRate: product.gstRate,
            batchNumber: product.batchNumber,
            expiryDate: product.expiryDate ? format(new Date(product.expiryDate), "dd MMM yy") : undefined,
          });
        }
      }
    });
    if (newItems.length === 0) {
      showToast("Set quantity for at least one item", "error");
      return;
    }
    setCart((prev) => {
      // Put newly added items at the top of cart (first me)
      const updatedCart = [...prev];
      newItems.forEach((newItem) => {
        const existingIdx = updatedCart.findIndex(
          (item) => item.productId === newItem.productId && item.isSubUnit === newItem.isSubUnit,
        );
        if (existingIdx !== -1) {
          const existingItem = updatedCart[existingIdx]!;
          updatedCart.splice(existingIdx, 1);
          updatedCart.unshift({
            ...existingItem,
            quantity: existingItem.quantity + newItem.quantity,
          });
        } else {
          updatedCart.unshift(newItem);
        }
      });
      return updatedCart;
    });
    setScannedProducts([]);
    setItemQtyMap({});
    setItemPriceMap({});
    setSelectedProducts({});
    setItemSearch("");
    setItemsModalMode(null);
  };

  // Helpers for direct item cost calculations
  const getCustomItemCost = (item: any) => {
    const qty = Number(item.quantity) || 1;
    const lineTotal = (Number(item.price) || 0) * qty;
    const purchasePrice = Number(item.purchasePrice) || 0;
    const profitAmount = Number(item.profitAmount) || 0;
    const profitPercent = Number(item.profitPercent) || 0;

    if (purchasePrice > 0) {
      return purchasePrice * qty;
    }
    if (profitAmount > 0) {
      return Math.max(0, lineTotal - profitAmount * qty);
    }
    if (profitPercent > 0) {
      return lineTotal / (1 + profitPercent / 100);
    }
    return lineTotal;
  };

  const getAdditionalItemCost = (item: any) => {
    const lineTotal = Number(item.price) || 0;
    const purchasePrice = Number(item.purchasePrice) || 0;
    const profitAmount = Number(item.profitAmount) || 0;
    const profitPercent = Number(item.profitPercent) || 0;

    if (purchasePrice > 0) {
      return purchasePrice;
    }
    if (profitAmount > 0) {
      return Math.max(0, lineTotal - profitAmount);
    }
    if (profitPercent > 0) {
      return lineTotal / (1 + profitPercent / 100);
    }
    return lineTotal;
  };

  // Sales filtered by active tab filter ('all' | 'inventory' | 'direct')
  const filteredSales = useMemo(() => {
    return sales.filter((sale) => {
      const hasInventory = Boolean(sale.items && sale.items.length > 0);
      const hasDirect = Boolean(
        (sale.customItems && sale.customItems.length > 0) ||
        (sale.additionalItems && sale.additionalItems.length > 0)
      );
      if (saleTypeFilter === "inventory") return hasInventory;
      if (saleTypeFilter === "direct") return hasDirect;
      return true;
    });
  }, [sales, saleTypeFilter]);

  // Dynamic summary metrics based on saleTypeFilter
  const displaySummary = useMemo(() => {
    if (saleTypeFilter === "direct") {
      let dAmount = 0;
      let dCost = 0;
      let dProfit = 0;

      filteredSales.forEach((sale) => {
        (sale.customItems || []).forEach((item) => {
          const qty = Number(item.quantity) || 1;
          const rate = Number(item.price) || 0;
          const lineTotal = rate * qty;
          const cost = getCustomItemCost(item);
          dAmount += lineTotal;
          dCost += cost;
          dProfit += (lineTotal - cost);
        });

        (sale.additionalItems || []).forEach((item) => {
          const rate = Number(item.price) || 0;
          const cost = getAdditionalItemCost(item);
          dAmount += rate;
          dCost += cost;
          dProfit += (rate - cost);
        });
      });

      return {
        totalAmount: dAmount,
        totalProfit: dProfit,
        invoicesCount: salesData?.pages[0]?.pagination?.totalCount ?? filteredSales.length,
        margin: dAmount > 0 ? ((dProfit / dAmount) * 100).toFixed(1) : "0",
      };
    }

    if (saleTypeFilter === "inventory") {
      let iAmount = 0;
      let iCost = 0;
      let iProfit = 0;

      filteredSales.forEach((sale) => {
        (sale.items || []).forEach((item) => {
          let cost = item.purchasePriceAtTime || 0;
          if (item.productId && typeof item.productId === "object") {
            const p = item.productId as any;
            if (p.hasSubUnit && item.unit === p.subUnitName) {
              const boxCost = p.purchasePrice || item.purchasePriceAtTime || 0;
              cost =
                p.subUnitPurchasePrice &&
                p.subUnitPurchasePrice > 0 &&
                p.subUnitPurchasePrice < boxCost
                  ? p.subUnitPurchasePrice
                  : boxCost / (p.subUnitValue || 1);
            } else if (item.unit === p.unit) {
              cost = p.purchasePrice || item.purchasePriceAtTime || 0;
            }
          }
          const itemTotal = item.quantity * item.sellingPrice;
          const itemCost = cost * item.quantity;
          iAmount += itemTotal;
          iCost += itemCost;
          iProfit += (itemTotal - itemCost);
        });
      });

      return {
        totalAmount: iAmount,
        totalProfit: iProfit,
        invoicesCount: salesData?.pages[0]?.pagination?.totalCount ?? filteredSales.length,
        margin: iAmount > 0 ? ((iProfit / iAmount) * 100).toFixed(1) : "0",
      };
    }

    // Default 'all'
    const totalAmount =
      salesSummary.totalAmount -
      (salesSummary.totalAdditionalCharges || 0) -
      (salesSummary.totalRoundOff || 0);
    const totalProfit = salesSummary.totalProfit;
    return {
      totalAmount,
      totalProfit,
      invoicesCount: salesData?.pages[0]?.pagination?.totalCount ?? sales.length,
      margin: totalAmount > 0 ? ((totalProfit / totalAmount) * 100).toFixed(1) : "0",
    };
  }, [filteredSales, sales, saleTypeFilter, salesSummary, salesData]);

  // Summary metrics from backend: use full accurate backend aggregations without artificial deductions
  const totalSales = saleTypeFilter === "all" ? salesSummary.totalAmount : displaySummary.totalAmount;
  const totalPaid = salesSummary.totalPaid;
  const totalUnpaid = salesSummary.totalUnpaid;
  const totalNetProfit = displaySummary.totalProfit;

  // Export PDF
  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`Sales Report — ${user?.companyName || "Business"}`, 14, 20);
    doc.setFontSize(10);
    doc.text(`Generated: ${format(new Date(), "dd MMM yyyy HH:mm")}`, 14, 28);
    const rows = filteredSales.map((sale) => {
      let cost = (sale.items || []).reduce(
        (acc, item) =>
          acc +
          item.purchasePriceAtTime *
            (item.quantity / (item.conversionFactor || 1)),
        0,
      );
      cost += (sale.customItems || []).reduce((acc, item) => acc + getCustomItemCost(item), 0);
      cost += (sale.additionalItems || []).reduce((acc, item) => acc + getAdditionalItemCost(item), 0);
      const profit = sale.totalProfit !== undefined ? sale.totalProfit : sale.totalAmount - cost;
      const margin =
        sale.totalAmount > 0
          ? ((profit / sale.totalAmount) * 100).toFixed(1)
          : "0";
      return [
        format(new Date(sale.date), "dd MMM yy"),
        sale.invoiceNumber,
        sale.customerName,
        `Rs.${(sale.totalAmount || 0).toFixed(0)}`,
        `Rs.${cost.toFixed(0)}`,
        `Rs.${profit.toFixed(0)}`,
        `${margin}%`,
        sale.status.toUpperCase(),
      ];
    });
    autoTable(doc, {
      head: [
        [
          "Date",
          "Invoice#",
          "Customer",
          "Sale",
          "Cost",
          "Profit",
          "Margin",
          "Status",
        ],
      ],
      body: rows,
      startY: 35,
    });
    doc.save(`Sales_Report_${format(new Date(), "yyyyMMdd")}.pdf`);
    showToast("PDF exported!", "success");
  };

  // Export Excel
  const exportExcel = () => {
    const rows = filteredSales.map((sale) => {
      let cost = (sale.items || []).reduce(
        (acc, item) =>
          acc +
          item.purchasePriceAtTime *
            (item.quantity / (item.conversionFactor || 1)),
        0,
      );
      cost += (sale.customItems || []).reduce((acc, item) => acc + getCustomItemCost(item), 0);
      cost += (sale.additionalItems || []).reduce((acc, item) => acc + getAdditionalItemCost(item), 0);
      const profit = sale.totalProfit !== undefined ? sale.totalProfit : sale.totalAmount - cost;
      const margin =
        sale.totalAmount > 0
          ? ((profit / sale.totalAmount) * 100).toFixed(1)
          : "0";
      return {
        Date: format(new Date(sale.date), "dd MMM yyyy"),
        "Invoice#": sale.invoiceNumber,
        Customer: sale.customerName,
        Phone: sale.customerPhone || "",
        "Sale Amount": sale.totalAmount,
        "Cost Price": Number(cost.toFixed(2)),
        "Net Profit": Number(profit.toFixed(2)),
        "Margin %": `${margin}%`,
        Status: sale.status,
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sales");
    XLSX.writeFile(wb, `Sales_Report_${format(new Date(), "yyyyMMdd")}.xlsx`);
    showToast("Excel exported!", "success");
  };

  const handleCustomerSelect = async (customer: Customer) => {
    const selectedId = customer._id || null;
    activeCustomerIdRef.current = selectedId;
    setCustomerName(customer.name);
    setCustomerPhone(customer.phone ?? "");
    setCustomerAddress(customer.address || "");
    setCustomerGSTIN(customer.gstin || "");
    setCustomerState(customer.state || "");
    setCustomerStateCode(customer.stateCode || "");
    setCustomerId(selectedId);

    if (customer.totalDue !== undefined) {
      setCustomerPreviousDue(customer.totalDue);
    }
    if (customer._id) {
      const requestedId = customer._id;
      try {
        const res = await axios.get(`/api/customers/${requestedId}/dues`, {
          headers: { Authorization: `Bearer ${user?.token}` }
        });
        if (activeCustomerIdRef.current === requestedId && res.data?.totalDue !== undefined) {
          setCustomerPreviousDue(res.data.totalDue);
        }
      } catch (e) {
        // keep customer.totalDue
      }
    }
  };
  const handleAddNewCustomer = (query: string) => {
    activeCustomerIdRef.current = null;
    setCustomerId(null);
    setCustomerPreviousDue(0);
    if (/^\d{10}$/.test(query)) {
      setCustomerPhone(query);
      setCustomerName("");
    } else {
      setCustomerName(query);
      setCustomerPhone("");
    }
    setCustomerAddress("");
    setIsNewCustomerModalOpen(true);
  };

  const handleEdit = async (sale: Sale) => {
    setSelectedSaleForEdit(sale);
    activeCustomerIdRef.current = sale.customerId || null;
    setCustomerName(sale.customerName);
    setCustomerPhone(sale.customerPhone || "");
    setCustomerAddress(sale.customerAddress || "");
    setCustomerGSTIN(sale.customerGSTIN || "");
    setCustomerState(sale.customerState || "");
    setCustomerStateCode(sale.customerStateCode || "");
    setCustomerId(sale.customerId || null);
    setCustomerPreviousDue(sale.previousBalance || 0);
    setPaymentMode(sale.paymentMode as any);
    setDate(format(new Date(sale.date), "yyyy-MM-dd"));
    const initialCounterReceived =
      sale.amountReceivedAtBilling !== undefined && sale.amountReceivedAtBilling !== null
        ? sale.amountReceivedAtBilling
        : sale.downPayment !== undefined && sale.downPayment !== null
          ? sale.downPayment
          : sale.amountPaid;
    setAmountReceived(Number(initialCounterReceived || 0).toString());
    setRoundOff(sale.roundOffAmount !== 0);
    setCart(
      sale.items.map((i) => {
        const pId =
          typeof i.productId === "object"
            ? (i.productId as any)?._id
            : i.productId;
        const pName =
          typeof i.productId === "object"
            ? (i.productId as any)?.name
            : "Product";
        return {
          productId: pId || (i as any).productId,
          name: pName || "Product",
          quantity: i.quantity,
          sellingPrice: i.sellingPrice,
          originalSellingPrice: i.sellingPrice,
          discountPercent: (() => {
            const mrp = i.mrpAtTime || 0;
            const sale = i.sellingPrice || 0;
            return mrp > 0 && sale > 0 && mrp >= sale
              ? parseFloat(((1 - sale / mrp) * 100).toFixed(2))
              : 0;
          })(),
          purchasePrice: (() => {
            let cost = i.purchasePriceAtTime || 0;
            if (i.productId && typeof i.productId === 'object') {
              const p = i.productId as any;
              if (p.hasSubUnit && i.unit === p.subUnitName) {
                const boxCost = p.purchasePrice || i.purchasePriceAtTime || 0;
                cost = (p.subUnitPurchasePrice && p.subUnitPurchasePrice > 0 && p.subUnitPurchasePrice < boxCost) ? p.subUnitPurchasePrice : (boxCost / (p.subUnitValue || 1));
              } else if (i.unit === p.unit) {
                cost = p.purchasePrice || i.purchasePriceAtTime || 0;
              }
            }
            return cost;
          })(),
          mrp: (() => {
            let mrp = i.mrpAtTime || 0;
            if (i.productId && typeof i.productId === 'object') {
              const p = i.productId as any;
              if (p.hasSubUnit && i.unit === p.subUnitName) {
                const boxMrp = p.mrp || i.mrpAtTime || 0;
                mrp = (p.subUnitMrp && p.subUnitMrp > 0 && p.subUnitMrp < boxMrp) ? p.subUnitMrp : (boxMrp / (p.subUnitValue || 1));
              } else if (i.unit === p.unit) {
                mrp = p.mrp || i.mrpAtTime || 0;
              }
            }
            return mrp;
          })(),
          unit: i.unit,
          conversionFactor: i.conversionFactor,
          gstRate: i.taxRate,
          hsnCode: i.hsnCode,
        };
      }),
    );
    if ((sale as any).specialDiscount) {
      setSpecialDiscountAmount(((sale as any).specialDiscount).toString());
      setSpecialDiscountPercent((sale as any).specialDiscountPercent ? ((sale as any).specialDiscountPercent).toString() : "");
      setSpecialDiscountLabel((sale as any).specialDiscountLabel || "");
    } else {
      setSpecialDiscountAmount("");
      setSpecialDiscountPercent("");
      setSpecialDiscountLabel("");
    }
    setRemoveItemDiscounts(false);
    setAdditionalItems(
      (sale.additionalItems || []).map((i) => ({
        name: i.name,
        price: i.price.toString(),
        profitPercent: (i.profitPercent || 0).toString(),
        mrp: i.mrp ? i.mrp.toString() : i.price.toString(),
        purchasePrice: (i.purchasePrice || 0).toString(),
        profitAmount: (i.profitAmount || 0).toString(),
      })),
    );
    setCustomItems(
      (sale.customItems || []).map((i) => ({
        name: i.name,
        price: i.price.toString(),
        quantity: (i.quantity || 1).toString(),
        profitPercent: (i.profitPercent || 0).toString(),
        mrp: i.mrp ? i.mrp.toString() : i.price.toString(),
        purchasePrice: (i.purchasePrice || 0).toString(),
        profitAmount: (i.profitAmount || 0).toString(),
        gstRate: (i.taxRate !== undefined ? i.taxRate : (i as any).gstRate !== undefined ? (i as any).gstRate : 0).toString(),
        taxRate: (i.taxRate !== undefined ? i.taxRate : (i as any).gstRate !== undefined ? (i as any).gstRate : 0).toString(),
        taxAmount: (i.taxAmount || 0).toString(),
        hsnCode: (i as any).hsnCode || "",
        isTaxInclusive: (i as any).isTaxInclusive !== false,
        basePrice: (i as any).basePrice !== undefined ? (i as any).basePrice.toString() : i.price.toString(),
      })),
    );
    setIsModalOpen(true);

    if (sale.customerId) {
      const requestedId = sale.customerId;
      try {
        const res = await axios.get(`/api/customers/${requestedId}/dues`, {
          params: sale._id ? { excludeSaleId: sale._id } : undefined,
          headers: { Authorization: `Bearer ${user?.token}` }
        });
        if (activeCustomerIdRef.current === requestedId && res.data?.totalDue !== undefined) {
          setCustomerPreviousDue(res.data.totalDue);
        }
      } catch {
        // keep snapshot previousBalance
      }
    }
  };

  const openBillFromOrder = useCallback((order: any) => {
    resetForm();
    setCustomerName(order.customerName || "");
    setCustomerPhone(order.customerPhone || "");
    setCustomerAddress(order.customerAddress || "");

    if (order.items && order.items.length > 0) {
      const newCart = order.items.map((i: any) => {
        const price = Number(i.price) || 0;
        const mrp = Number(i.mrp) || price;
        const discountPct = mrp > 0 && price > 0 && mrp > price
          ? parseFloat(((1 - price / mrp) * 100).toFixed(2))
          : 0;
        return {
          productId: i.productId?._id || i.productId,
          name: i.name,
          quantity: Number(i.quantity) || 1,
          sellingPrice: price,
          originalSellingPrice: price,
          discountPercent: discountPct,
          purchasePrice: 0,
          mrp: mrp,
          unit: i.unit || "piece",
          conversionFactor: 1,
        };
      });
      setCart(newCart);
    }

    if (order.paymentStatus === "paid") {
      setPaymentMode("cash");
      setAmountReceived((order.totalAmount || 0).toString());
    }

    setIsModalOpen(true);
    showToast(`Order #${order.orderNumber} loaded into bill`, "success");
  }, []);

  useEffect(() => {
    const handleOpenBillEvent = (e: any) => {
      if (e.detail?.order) {
        openBillFromOrder(e.detail.order);
      }
    };
    window.addEventListener("open-bill-order", handleOpenBillEvent as EventListener);
    return () => window.removeEventListener("open-bill-order", handleOpenBillEvent as EventListener);
  }, [openBillFromOrder]);

  const handleDelete = (id: string) => {
    if (
      window.confirm(
        "Are you sure you want to delete this sale? This will revert stock and cannot be undone.",
      )
    ) {
      deleteSaleMutation.mutate(id);
    }
  };

  if (isInitialLoading)
    return (
      <div className="space-y-6">
        <MetricsSkeleton />
        <TableSkeleton rows={10} />
      </div>
    );

  return (
    <div className="w-full">
      <div className="space-y-6 print:hidden">
        {/* Leave Warning Modal */}
        {showLeaveWarning && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl p-8 animate-in zoom-in duration-200">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center">
                  <AlertCircle size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-800">
                    Unsaved Sale Data
                  </h3>
                  <p className="text-sm text-slate-500">
                    You have items in your cart. Are you sure you want to leave?
                  </p>
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowLeaveWarning(false)}
                  className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-200 transition-all"
                >
                  {t("inventory.stay")}
                </button>
                <button
                  onClick={() => {
                    setShowLeaveWarning(false);
                    if (pendingCloseAction) {
                      pendingCloseAction();
                      setPendingCloseAction(null);
                    }
                  }}
                  className="flex-1 py-3 bg-rose-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-rose-700 transition-all"
                >
                  {t("inventory.leave_anyway")}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm">
          <div>
            <h1 className="text-2xl font-black text-navy-900 tracking-tight">
              {t("billing.sale_title")}
            </h1>
            <p className="text-slate-500 text-sm font-medium">{t("billing.sale_subtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setIsCreditNotesModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-navy-50 border border-navy-200 rounded-2xl text-sm font-bold text-navy-800 hover:bg-navy-100 transition-all shadow-sm"
            >
              <RotateCcw size={16} className="text-accent-600" /> Credit Notes
            </button>
            <button
              onClick={exportPDF}
              className="flex items-center gap-2 px-4 py-2.5 bg-surface-50 border border-slate-200 rounded-2xl text-sm font-bold text-navy-800 hover:bg-navy-50 hover:border-navy-200 transition-all shadow-sm"
            >
              <Download size={16} /> PDF
            </button>
            <button
              onClick={exportExcel}
              className="flex items-center gap-2 px-4 py-2.5 bg-surface-50 border border-slate-200 rounded-2xl text-sm font-bold text-navy-800 hover:bg-navy-50 hover:border-navy-200 transition-all shadow-sm"
            >
              <FileSpreadsheet size={16} /> Excel
            </button>
            {/* {can('sales', 'create') && (
              <NewSaleButton
                onClick={() => {
                  setSelectedSaleForEdit(null);
                  resetForm();
                  setIsModalOpen(true);
                }}
                className="ml-auto"
              />
            )} */}
          </div>
        </div>

        {/* Summary Cards */}
        <div className="flex overflow-x-auto gap-4 pb-4 sm:pb-0 sm:grid sm:grid-cols-3 no-scrollbar w-full overflow-y-visible">
          <div className="relative group w-[320px] max-w-[320px] sm:w-full sm:max-w-none min-w-0 flex-shrink-0">
            <SummaryCard
              title={t("billing.total_sales")}
              value={`₹${totalSales.toLocaleString()}`}
              sub={
                timeRange === "all"
                  ? `${salesData?.pages[0]?.pagination.totalCount || 0} ${t("billing.invoices")}`
                  : `${t(`dashboard.${timeRange}`)} ${t("common.sales")}`
              }
              color="purple"
              isClickable={true}
              onClick={() => setShowRangeMenu(!showRangeMenu)}
            />
            {showRangeMenu && (
              <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-2xl shadow-2xl border border-slate-100 z-30 p-2 animate-in slide-in-from-top-2 duration-200">
                {["today", "yesterday", "week", "month", "year", "all", "custom"].map((range) => (
                  <button
                    key={range}
                    onClick={() => handleRangeSelect(range)}
                    className={`w-full text-left px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                      timeRange === range
                        ? "bg-navy-900 text-white shadow-sm"
                        : "text-slate-600 hover:bg-accent-50 hover:text-accent-700"
                    }`}
                  >
                    {range === "all" ? "All Time" : range === "custom" ? "Custom Range" : t(`dashboard.${range}`)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="w-[320px] max-w-[320px] sm:w-full sm:max-w-none min-w-0 flex-shrink-0">
            <SummaryCard
              title={t("billing.total_paid")}
              value={`₹${totalPaid.toLocaleString()}`}
              sub={`${salesSummary.paidCount || 0} ${t("billing.invoices")}`}
              color="emerald"
              isClickable={true}
              onClick={() => setFilterStatus(filterStatus === "paid" ? "all" : "paid")}
            />
          </div>

          <div className="w-[320px] max-w-[320px] sm:w-full sm:max-w-none min-w-0 flex-shrink-0">
            <SummaryCard
              title={t("billing.total_unpaid")}
              value={`₹${totalUnpaid.toLocaleString()}`}
              sub={`${salesSummary.pendingCount || 0} ${t("billing.invoices")}`}
              color="rose"
              isClickable={true}
              onClick={() => setFilterStatus(filterStatus === "unpaid" ? "all" : "unpaid")}
            />
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-navy-50 border border-navy-100 rounded-2xl w-fit">
          {[
            { id: "all", label: "All Invoices" },
            { id: "paid", label: "Paid Only" },
            { id: "unpaid", label: "Unpaid / Pending" },
            { id: "returned", label: `Returned${salesSummary.returnedCount ? ` (${salesSummary.returnedCount})` : ""}` },
          ].map((status) => (
            <button
              key={status.id}
              onClick={() => setFilterStatus(status.id as any)}
              className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                filterStatus === status.id
                  ? "bg-navy-900 text-white shadow-sm"
                  : "text-navy-700 hover:text-navy-900"
              }`}
            >
              {status.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm">
          <div className="md:col-span-1">
            <label className="block text-[10px] font-black uppercase tracking-widest text-navy-800 mb-2">
              {t("billing.search_sales")}
            </label>
            <div className="relative">
              <Search
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
              />
              <input
                type="text"
                className="w-full bg-surface-50 border border-slate-200 rounded-xl py-3 pl-12 pr-4 text-sm font-bold text-navy-900 focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 outline-none transition-all"
                placeholder={t("billing.search_sales_placeholder")}
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-navy-800 mb-2">
              {t("billing.date_from")}
            </label>
            <input
              type="date"
              className="w-full bg-surface-50 border border-slate-200 rounded-xl py-3 px-4 text-sm font-bold text-navy-900 focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 outline-none transition-all"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-navy-800 mb-2">
              {t("billing.date_to")}
            </label>
            <input
              type="date"
              className="w-full bg-surface-50 border border-slate-200 rounded-xl py-3 px-4 text-sm font-bold text-navy-900 focus:bg-white focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10 outline-none transition-all"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>

        {/* Sales Type Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-sm mb-4">
          <div className="flex items-center gap-1.5 bg-navy-50 border border-navy-100 p-1.5 rounded-xl flex-wrap">
            <button
              type="button"
              onClick={() => setSaleTypeFilter('all')}
              className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all ${
                saleTypeFilter === 'all' ? 'bg-navy-900 text-white shadow-sm' : 'text-navy-700 hover:text-navy-900'
              }`}
            >
              All Sales ({sales.length})
            </button>
            <button
              type="button"
              onClick={() => setSaleTypeFilter('inventory')}
              className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                saleTypeFilter === 'inventory' ? 'bg-navy-900 text-white shadow-sm' : 'text-navy-700 hover:text-navy-900'
              }`}
            >
              📦 Inventory Sales ({sales.filter(s => s.items && s.items.length > 0).length})
            </button>
            <button
              type="button"
              onClick={() => setSaleTypeFilter('direct')}
              className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                saleTypeFilter === 'direct' ? 'bg-accent-600 text-white shadow-sm' : 'text-navy-700 hover:text-navy-900'
              }`}
            >
              ⚡ Direct Sales ({sales.filter(s => (s.customItems && s.customItems.length > 0) || (s.additionalItems && s.additionalItems.length > 0)).length})
            </button>
          </div>
        </div>

        {can('sales', 'viewProfit') && (
          <div className="bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row items-center justify-between gap-6 text-white shadow-xl border border-navy-700/70 group relative overflow-visible mb-6">
            <div className="flex flex-col sm:flex-row items-center gap-6 w-full lg:w-auto">
              <div className="flex items-center gap-4 w-full sm:w-auto">
                <div className="p-3 bg-white/10 rounded-2xl flex-shrink-0">
                  <TrendingUp size={24} />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-2 mb-1">
                    {saleTypeFilter === 'direct'
                      ? '⚡ Direct Sales Profit'
                      : saleTypeFilter === 'inventory'
                      ? '📦 Inventory Sales Profit'
                      : t("billing.net_profit")}
                    <button
                      onClick={() => setShowProfit(!showProfit)}
                      className="p-1 hover:bg-white/10 rounded-lg transition-colors text-slate-400 hover:text-white"
                    >
                      {showProfit ? <EyeOff size={12} /> : <Eye size={12} />}
                    </button>
                  </p>
                  <p
                    className={`text-2xl font-black tracking-tight transition-all duration-300 ${showProfit ? (displaySummary.totalProfit >= 0 ? "text-emerald-400" : "text-rose-400") : "text-slate-600 blur-sm select-none"}`}
                  >
                    {showProfit ? (
                      <>
                        {displaySummary.totalProfit >= 0 ? "+" : ""}₹
                        {Math.abs(displaySummary.totalProfit).toLocaleString(undefined, {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 1,
                        })}
                      </>
                    ) : (
                      "₹ *****"
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <button
                    onClick={() => setShowProfitRangeMenu(!showProfitRangeMenu)}
                    className="flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border border-white/5"
                  >
                    <Filter size={14} />
                    {timeRange === "all" ? "All Time" : timeRange === "custom" ? "Custom Range" : t(`dashboard.${timeRange}`)}
                  </button>
                  {showProfitRangeMenu && (
                    <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-2xl shadow-2xl border border-slate-100 z-50 p-2 animate-in slide-in-from-top-2 duration-200 text-slate-800">
                      {["today", "yesterday", "week", "month", "year", "all", "custom"].map((range) => (
                        <button
                          key={range}
                          onClick={() => {
                            handleRangeSelect(range);
                            setShowProfitRangeMenu(false);
                          }}
                          className={`w-full text-left px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                            timeRange === range
                              ? "bg-navy-900 text-white shadow-sm"
                              : "text-slate-600 hover:bg-accent-50 hover:text-accent-700"
                          }`}
                        >
                          {range === "all" ? "All Time" : range === "custom" ? "Custom Range" : t(`dashboard.${range}`)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-8 text-right w-full lg:w-auto justify-between lg:justify-end border-t lg:border-t-0 border-white/10 pt-4 lg:pt-0">
              <div>
                <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mb-1">
                  {saleTypeFilter === 'direct'
                    ? 'Direct Margin'
                    : saleTypeFilter === 'inventory'
                    ? 'Store Margin'
                    : t("billing.margin")}
                </p>
                <p
                  className={`text-xl font-black transition-all duration-300 ${showProfit ? "text-white" : "text-slate-600 blur-sm select-none"}`}
                >
                  {showProfit ? `${displaySummary.margin}%` : "**%"}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mb-1">
                  {saleTypeFilter === 'direct'
                    ? 'Direct Invoices'
                    : saleTypeFilter === 'inventory'
                    ? 'Store Invoices'
                    : t("billing.invoices")}
                </p>
                <p className="text-xl font-black text-white">
                  {displaySummary.invoicesCount}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Sales Table */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-navy-50/90 border-b border-navy-100">
                  <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                    Type
                  </th>
                  <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                    {t("common.date")}
                  </th>
                  <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                    {t("billing.customer")}
                  </th>
                  <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                    {t("common.mrp")}
                  </th>
                  <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                    {t("billing.sale_price")}
                  </th>
                  <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                    {t("billing.total_paid")}
                  </th>
                  <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                    {t("billing.balance_due")}
                  </th>
                  {can('sales', 'viewProfit') && (
                    <>
                      <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                        {t("billing.cost_price")}
                      </th>
                      <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                        {t("billing.profit")}
                      </th>
                      <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                        {t("billing.margin_perc")}
                      </th>
                    </>
                  )}
                  <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                    {t("common.items")}
                  </th>
                  <th className="px-6 py-4 text-xs font-black uppercase text-navy-700 tracking-widest">
                    Billed By
                  </th>
                  <th className="px-6 py-4 text-right pr-10 text-xs font-black uppercase text-navy-700 tracking-widest">
                    {t("common.actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredSales.map((sale, index) => {
                  const isLastElement = index === filteredSales.length - 1;

                  const totalMrp = (sale.items || []).reduce((acc, item) => {
                    let mrp = item.mrpAtTime || 0;
                    if (item.productId && typeof item.productId === 'object') {
                      const p = item.productId as any;
                      if (p.hasSubUnit && item.unit === p.subUnitName) {
                        const boxMrp = p.mrp || item.mrpAtTime || 0;
                        mrp = (p.subUnitMrp && p.subUnitMrp > 0 && p.subUnitMrp < boxMrp) ? p.subUnitMrp : (boxMrp / (p.subUnitValue || 1));
                      } else if (item.unit === p.unit) {
                        mrp = p.mrp || item.mrpAtTime || 0;
                      }
                    }
                    return acc + mrp * item.quantity;
                  }, 0) + (sale.customItems || []).reduce((acc, item) => {
                    const mrp = Number(item.mrp) || Number(item.price) || 0;
                    return acc + mrp * (Number(item.quantity) || 1);
                  }, 0);

                  let totalCost = (sale.items || []).reduce((acc, item) => {
                    let cost = item.purchasePriceAtTime || 0;
                    if (item.productId && typeof item.productId === 'object') {
                      const p = item.productId as any;
                      if (p.hasSubUnit && item.unit === p.subUnitName) {
                        const boxCost = p.purchasePrice || item.purchasePriceAtTime || 0;
                        cost = (p.subUnitPurchasePrice && p.subUnitPurchasePrice > 0 && p.subUnitPurchasePrice < boxCost) ? p.subUnitPurchasePrice : (boxCost / (p.subUnitValue || 1));
                      } else if (item.unit === p.unit) {
                        cost = p.purchasePrice || item.purchasePriceAtTime || 0;
                      }
                    }
                    return acc + cost * item.quantity;
                  }, 0);
                  totalCost += (sale.customItems || []).reduce((acc, item) => acc + getCustomItemCost(item), 0);
                  const additionalChargesTotal = (
                    sale.additionalItems || []
                  ).reduce((acc, item) => acc + (Number(item.price) || 0), 0);
                  const additionalChargesProfit = (
                    sale.additionalItems || []
                  ).reduce(
                    (acc, item) =>
                      acc +
                      ((Number(item.price) || 0) * (item.profitPercent || 0)) /
                        100,
                    0,
                  );
                  const profit = sale.totalProfit !== undefined ? sale.totalProfit :
                    (sale.totalAmount || 0) -
                    additionalChargesTotal +
                    additionalChargesProfit -
                    (sale.roundOffAmount || 0) -
                    totalCost;
                  const netItemSale =
                    (sale.totalAmount || 0) -
                    additionalChargesTotal -
                    (sale.roundOffAmount || 0);
                  const profitPerc =
                    netItemSale > 0
                      ? (profit / netItemSale) * 100
                      : 0;
                  return (
                    <tr
                      key={sale._id}
                      ref={isLastElement ? lastSaleElementRef : null}
                      className="hover:bg-surface-50 transition-all border-l-4 border-transparent hover:border-accent-500"
                    >
                      <td className="px-4 py-5">
                        {(() => {
                          const hasInv = sale.items && sale.items.length > 0;
                          const hasDir = (sale.customItems && sale.customItems.length > 0) || (sale.additionalItems && sale.additionalItems.length > 0);
                          if (!hasInv && !hasDir && sale.status === 'returned') {
                            return <span className="px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded-full text-[10px] font-black uppercase">↩️ Returned</span>;
                          }
                          if (hasInv && hasDir) {
                            return <span className="px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-100 rounded-full text-[10px] font-black uppercase">🔀 Mixed</span>;
                          }
                          if (hasDir) {
                            return <span className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-100 rounded-full text-[10px] font-black uppercase">⚡ Direct</span>;
                          }
                          return <span className="px-2.5 py-1 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-full text-[10px] font-black uppercase">📦 Store</span>;
                        })()}
                      </td>
                      <td className="px-6 py-5">
                        <p className="text-sm font-bold text-slate-800">
                          {format(new Date(sale.date), "dd MMM yy")}
                        </p>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-0.5">
                          {sale.invoiceNumber}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="text-[8px] font-black uppercase tracking-[0.2em] inline-block px-2 py-0.5 rounded-md border">
                            {sale.status === "paid" ? (
                              <span className="text-emerald-600 bg-emerald-50 border-emerald-100">
                                {t("billing.paid")}
                              </span>
                            ) : sale.status === "partial" ? (
                              <span className="text-amber-600 bg-amber-50 border-amber-100">
                                {t("billing.partial")}
                              </span>
                            ) : sale.status === "returned" ? (
                              <span className="text-purple-700 bg-purple-50 border-purple-200">
                                RETURNED
                              </span>
                            ) : (
                              <span className="text-rose-600 bg-rose-50 border-rose-100">
                                {t("billing.pending")}
                              </span>
                            )}
                          </span>
                          {sale.returnStatus === "partial" && (
                            <span className="text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                              Partial Return (-₹{(sale.returnedAmount || 0).toLocaleString()})
                            </span>
                          )}
                          {sale.status === "returned" && (sale.returnedAmount || 0) > 0 && (
                            <span className="text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                              Orig: ₹{(sale.originalTotalAmount || sale.returnedAmount || 0).toLocaleString()}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-slate-800">
                          {sale.customerName}
                        </p>
                        {sale.customerPhone && (
                          <p className="text-[10px] text-slate-400 font-medium flex items-center gap-1">
                            <Phone size={10} /> {sale.customerPhone}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-slate-800">
                          ₹{(totalMrp || 0).toLocaleString()}
                        </p>
                        <p className="text-[10px] text-slate-400 font-medium">
                          Total MRP
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-black text-navy-900">
                          ₹{((sale.totalAmount || 0) - additionalChargesTotal - (sale.roundOffAmount || 0)).toLocaleString()}
                        </p>
                        {additionalChargesTotal > 0 && (
                          <p className="text-[10px] text-amber-600 font-bold">
                            + ₹{additionalChargesTotal.toLocaleString()} Charges
                          </p>
                        )}
                        <p className="text-[10px] text-slate-400 font-medium">
                          Item Total (Bill: ₹{sale.totalAmount?.toLocaleString()})
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-emerald-600">
                          ₹{Math.max(0, (sale.amountPaid || 0) - additionalChargesTotal - (sale.roundOffAmount || 0)).toLocaleString()}
                        </p>
                        <p className="text-[10px] text-slate-400 font-medium">
                          Item Paid (Total: ₹{sale.amountPaid?.toLocaleString()})
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-rose-600">
                          ₹{(sale.balanceDue || 0).toLocaleString()}
                        </p>
                        <p className="text-[10px] text-slate-400 font-medium">
                          Dues
                        </p>
                      </td>
                      {can('sales', 'viewProfit') && (
                        <>
                          <td className="px-6 py-4">
                            <p className="font-bold text-slate-600">
                              ₹{(totalCost || 0).toLocaleString()}
                            </p>
                            <p className="text-[10px] text-slate-400 font-medium">
                              Cost Price
                            </p>
                          </td>
                          <td className="px-6 py-4">
                            <div
                              className={`flex items-center gap-1 font-black ${profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}
                            >
                              {profit >= 0 ? (
                                <TrendingUp size={14} />
                              ) : (
                                <TrendingDown size={14} />
                              )}
                              {profit >= 0 ? "+" : ""}₹
                              {Math.abs(profit).toLocaleString()}
                            </div>
                            <p className="text-[10px] text-slate-400 font-medium">
                              {t("billing.net_profit")}
                            </p>
                          </td>
                          <td className="px-6 py-4">
                            <p
                              className={`font-black uppercase tracking-widest text-xs ${profit >= 0 ? "text-emerald-500" : "text-rose-500"}`}
                            >
                              {profitPerc.toFixed(1)}%
                            </p>
                            <p className="text-[10px] text-slate-400 font-medium">
                              {t("billing.margin")}
                            </p>
                          </td>
                        </>
                      )}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400 border border-slate-100">
                            <Barcode size={14} />
                          </div>
                          <p className="font-black text-slate-800 tracking-tight">
                            {(sale.items?.length || 0) +
                              (sale.additionalItems?.length || 0) +
                              (sale.customItems?.length || 0)}
                          </p>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-slate-600">
                          {sale.createdBy && typeof sale.createdBy === 'object'
                            ? (sale.createdBy as any).name || 'Owner'
                            : (typeof sale.createdBy === 'string' && sale.createdBy ? sale.createdBy : 'Owner')}
                        </p>
                        <p className="text-[10px] text-slate-400 font-medium uppercase tracking-widest">
                          {sale.createdBy && typeof sale.createdBy === 'object' && (sale.createdBy as any).role === 'staff'
                            ? 'Staff Member'
                            : sale.createdBy
                            ? 'Staff / User'
                            : 'Store Owner'}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {can('sales', 'edit') &&
                            sale.status !== 'returned' &&
                            sale.returnStatus !== 'full' &&
                            ((sale.items?.length || 0) > 0 || (sale.customItems?.length || 0) > 0) && (
                              <button
                                onClick={() => openReturnModal(sale)}
                                className="group relative p-2.5 bg-purple-50 text-purple-600 hover:bg-purple-600 hover:text-white rounded-xl transition-all shadow-sm active:scale-95"
                                title="Return Items / Credit Note"
                              >
                                <RotateCcw size={16} />
                                <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                  Return Items
                                </span>
                              </button>
                            )}
                          {can('sales', 'edit') && (!sale.returnStatus || sale.returnStatus === 'none') && (
                            <button
                              onClick={() => handleEdit(sale)}
                              className="group relative p-2.5 bg-amber-50 text-amber-600 hover:bg-amber-600 hover:text-white rounded-xl transition-all shadow-sm active:scale-95"
                              title="Edit Sale"
                            >
                              <Receipt size={16} />
                              <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                Edit Sale
                              </span>
                            </button>
                          )}
                          {can('sales', 'delete') &&
                            sale.status !== 'returned' &&
                            (!sale.returnStatus || sale.returnStatus === 'none') && (
                            <button
                              onClick={() => handleDelete(sale._id!)}
                              className="group relative p-2.5 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white rounded-xl transition-all shadow-sm active:scale-95"
                              title="Delete Sale"
                            >
                              <Trash2 size={16} />
                              <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                Delete Sale
                              </span>
                            </button>
                          )}
                          <button
                            onClick={() => setPrintData(sale)}
                            className="group relative p-2.5 bg-primary-50 text-primary-600 hover:bg-primary-600 hover:text-white rounded-xl transition-all shadow-sm active:scale-95"
                            title="View / Print Invoice"
                          >
                            <Printer size={16} />
                            <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                              {t("billing.view_invoice")}
                            </span>
                          </button>
                          <button
                            onClick={() => handleWhatsAppShare(sale)}
                            className="group relative p-2.5 bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white rounded-xl transition-all shadow-sm active:scale-95"
                            title="Share on WhatsApp"
                          >
                            <MessageCircle size={16} fill="currentColor" />
                            <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                              {t("billing.whatsapp_share")}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {isFetchingNextSalesPage && (
              <div className="flex justify-center p-6 bg-slate-50/30">
                <Loader2 className="animate-spin text-primary-600" size={24} />
              </div>
            )}
            {!hasNextSalesPage && sales.length > 0 && (
              <div className="text-center py-6 text-slate-400 text-[10px] font-black uppercase tracking-widest">
                End of transactions
              </div>
            )}

            {filteredSales.length === 0 && (
              <div className="text-center py-20">
                <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Receipt className="text-slate-300" size={28} />
                </div>
                <p className="text-slate-500 font-medium">
                  {t("billing.no_sales_found")}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sale Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 print:hidden">
          <div className="bg-white w-full max-w-6xl rounded-none sm:rounded-3xl shadow-2xl overflow-hidden border-0 sm:border border-slate-200 animate-in fade-in zoom-in duration-200 h-[100dvh] sm:h-[90vh] flex flex-col">
            <div className="flex justify-between items-center px-4 sm:px-8 py-3.5 sm:py-5 bg-navy-900 text-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-accent-600 text-white flex items-center justify-center shadow-md shrink-0">
                  <Receipt size={18} />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-black tracking-tight leading-tight">
                    {selectedSaleForEdit ? "Edit Sale" : t("billing.new_sale")}
                  </h2>
                  <p className="text-[10px] text-navy-200 font-semibold hidden sm:block">
                    Fast 3-step GST & Retail Billing
                  </p>
                </div>
              </div>
              <button
                onClick={() => tryClose(closeModal)}
                className="p-2 bg-navy-800 hover:bg-accent-600 rounded-xl text-navy-200 hover:text-white transition-all"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex-1 flex flex-col min-h-0"
            >
              <div className="flex-1 overflow-y-auto p-4 sm:p-7 space-y-5 custom-scrollbar">
              {/* Step 1: Customer & Date Section */}
              <div className="space-y-3.5 bg-surface/80 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-navy-800">
                      <span className="w-5 h-5 rounded-full bg-navy-900 text-accent-400 text-[10px] flex items-center justify-center">1</span>
                      <span>{t("billing.customer")}</span>
                      <span className="text-[10px] font-bold text-slate-400 normal-case tracking-normal">(Optional)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsNewCustomerModalOpen(true)}
                      className="text-[10px] font-black uppercase tracking-widest text-accent-600 hover:text-accent-700 flex items-center gap-1"
                    >
                      <UserPlus size={12} /> {t("billing.quick_add")}
                    </button>
                  </div>
                  <CustomerSearch
                    onSelect={handleCustomerSelect}
                    onAddNew={handleAddNewCustomer}
                    initialValue={customerName}
                  />
                  {(customerName || customerPhone) && (
                    <div className="mt-2 p-3 bg-primary-50 rounded-2xl border border-primary-100 flex flex-col gap-2 animate-in slide-in-from-top-1 duration-200">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-white text-primary-600 rounded-lg flex items-center justify-center">
                            <User size={16} />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-800">
                              {customerName}
                            </p>
                            <p className="text-[10px] font-medium text-slate-400">
                              {customerPhone || "No mobile number"}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            activeCustomerIdRef.current = null;
                            setCustomerName("");
                            setCustomerPhone("");
                            setCustomerAddress("");
                            setCustomerId(null);
                            setCustomerPreviousDue(0);
                          }}
                          className="text-slate-300 hover:text-rose-500 transition-colors"
                        >
                          <X size={16} />
                        </button>
                      </div>
                      {customerPreviousDue > 0 && (
                        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between">
                          <span className="text-xs font-black text-rose-800">
                            ⚠️ Previous Dues:
                          </span>
                          <span className="text-xs font-black text-rose-600">
                            ₹{customerPreviousDue.toLocaleString()}
                          </span>
                        </div>
                      )}
                      {customerPreviousDue < 0 && (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
                          <span className="text-xs font-black text-emerald-800">
                            💰 Previous Advance Credit (Jama):
                          </span>
                          <span className="text-xs font-black text-emerald-600">
                            ₹{Math.abs(customerPreviousDue).toLocaleString()}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500">
                        {t("billing.invoice_date")}
                      </label>
                      {!canEditInvoiceDate && (
                        <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-200/80 px-2 py-0.5 rounded-md select-none">
                          <Lock size={10} /> {selectedSaleForEdit ? "Locked" : "Today (Locked)"}
                        </span>
                      )}
                    </div>
                    <input
                      type="date"
                      disabled={!canEditInvoiceDate}
                      className={`w-full border border-slate-200 rounded-xl p-3 transition-all font-bold text-sm outline-none ${
                        !canEditInvoiceDate
                          ? "bg-slate-100 text-slate-500 cursor-not-allowed select-none opacity-80"
                          : "bg-white text-navy-900 focus:border-navy-700"
                      }`}
                      value={!canEditInvoiceDate && !selectedSaleForEdit ? format(new Date(), "yyyy-MM-dd") : date}
                      onChange={(e) => canEditInvoiceDate && setDate(e.target.value)}
                      title={!canEditInvoiceDate ? "Invoice date is locked to today's date. Admin permission required to edit." : ""}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGstFields((prev) => !prev)}
                    className="px-3.5 py-3 bg-white hover:bg-navy-50 border border-slate-200 rounded-xl text-[10px] font-black uppercase tracking-wider text-navy-700 flex items-center justify-center gap-1.5 shrink-0 transition-all"
                  >
                    <ChevronDown size={14} className={`transition-transform ${showGstFields || customerGSTIN || customerState ? "rotate-180" : ""}`} />
                    {showGstFields || customerGSTIN || customerState ? "Hide GSTIN / State" : "+ GSTIN / State (B2B)"}
                  </button>
                </div>

                {(showGstFields || customerGSTIN || customerState || customerStateCode) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/70 animate-in fade-in duration-200">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                        Customer GSTIN
                      </label>
                      <input
                        type="text"
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-navy-900 focus:border-navy-700 outline-none transition-all font-bold text-xs"
                        value={customerGSTIN}
                        onChange={(e) => setCustomerGSTIN(e.target.value.toUpperCase())}
                        placeholder="27AAAAA0000A1Z5"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                        Customer State
                      </label>
                      <input
                        type="text"
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-navy-900 focus:border-navy-700 outline-none transition-all font-bold text-xs"
                        value={customerState}
                        onChange={(e) => setCustomerState(e.target.value)}
                        placeholder="e.g. Bihar"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                        State Code
                      </label>
                      <input
                        type="text"
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-navy-900 focus:border-navy-700 outline-none transition-all font-bold text-xs"
                        value={customerStateCode}
                        onChange={(e) => setCustomerStateCode(e.target.value)}
                        placeholder="e.g. 10"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Instant Item Search & Barcode Scan Input */}
              <div ref={quickSearchWrapperRef} className="relative space-y-2">
                <label className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-navy-800">
                  <span className="w-5 h-5 rounded-full bg-navy-900 text-accent-400 text-[10px] flex items-center justify-center">2</span>
                  <span>Add Items to Bill</span>
                </label>
                <div className="relative group">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-accent-600 transition-colors">
                    <Search size={18} />
                  </div>
                  <input
                    data-barcode-input="true"
                    type="text"
                    placeholder="Type item name or scan barcode..."
                    className="w-full bg-surface border border-slate-200 rounded-2xl py-3.5 pl-12 pr-10 text-sm font-bold text-navy-900 focus:bg-white focus:border-navy-700 focus:ring-4 focus:ring-navy-900/10 transition-all placeholder:text-slate-400 outline-none"
                    value={quickSearch}
                    onChange={(e) => {
                      setQuickSearch(e.target.value);
                      setIsQuickSearchOpen(true);
                    }}
                    onFocus={() => {
                      if (quickSearch.trim()) setIsQuickSearchOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (quickSearchResults.length > 0 && quickSearchResults[0]) {
                          addQuickItem(quickSearchResults[0]);
                        } else if (quickSearch.trim()) {
                          handleScan(quickSearch.trim());
                          setQuickSearch("");
                          setIsQuickSearchOpen(false);
                        }
                      } else if (e.key === "Escape") {
                        setIsQuickSearchOpen(false);
                      }
                    }}
                  />
                  {quickSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickSearch("");
                        setIsQuickSearchOpen(false);
                      }}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-200 transition-colors"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                {/* Instant Suggestions Dropdown */}
                {isQuickSearchOpen && quickSearch.trim() && (
                  <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-slate-100 max-h-72 overflow-y-auto z-50 p-2 space-y-1 custom-scrollbar animate-in fade-in-50 duration-150">
                    {quickSearchResults.length > 0 ? (
                      quickSearchResults.map((prod) => (
                        <button
                          key={prod._id}
                          type="button"
                          onClick={() => addQuickItem(prod)}
                          className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-accent-50/70 text-left transition-all group cursor-pointer"
                        >
                          <div>
                            <p className="font-bold text-navy-900 text-sm group-hover:text-accent-700 transition-colors">
                              {prod.name}
                            </p>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                              {prod.unit} · MRP: ₹{prod.mrp || 0} · Stock: {Number(prod.stock || 0).toFixed(0)}
                              {prod.barcode ? ` · Barcode: ${prod.barcode}` : ""}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-sm font-black text-accent-600">₹{prod.pricePerUnit}</span>
                            <span className="block text-[10px] font-bold text-emerald-600 group-hover:underline">+ Add to Bill</span>
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="p-4 text-center text-xs text-slate-400 font-medium">
                        No product in local cache. Press Enter to search database or scan barcode.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Scan, Add Items & Direct Sale Buttons */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setItemsModalMode("all")}
                  className="col-span-2 sm:col-span-1 sm:order-2 flex items-center justify-center gap-2 p-3.5 sm:p-4 rounded-2xl bg-accent-600 text-white font-black uppercase tracking-widest text-xs sm:text-sm hover:bg-accent-700 transition-all shadow-[0_10px_24px_-6px_rgba(234,88,12,0.45)] active:scale-[0.98]"
                >
                  <ShoppingCart size={18} /> {t("billing.add_from_inventory")}
                </button>
                <button
                  type="button"
                  onClick={() => setItemsModalMode("scan")}
                  className="sm:order-1 flex items-center justify-center gap-2 p-3.5 sm:p-4 rounded-2xl bg-navy-50 border border-navy-200 text-navy-900 font-black uppercase tracking-widest text-[11px] sm:text-xs hover:bg-navy-100 transition-all shadow-sm active:scale-[0.98]"
                >
                  <Scan size={16} className="text-accent-600" />{" "}
                  {t("billing.scan_products") || "Scan Items"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsDirectSaleOpen(true);
                    setTimeout(() => {
                      const el = document.getElementById("direct-sale-section");
                      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                    }, 50);
                  }}
                  className="sm:order-3 flex items-center justify-center gap-2 p-3.5 sm:p-4 rounded-2xl bg-navy-900 border border-navy-800 text-white font-black uppercase tracking-widest text-[11px] sm:text-xs hover:bg-navy-800 transition-all shadow-sm active:scale-[0.98] cursor-pointer"
                >
                  <Zap size={16} className="text-accent-400" /> Direct Sale
                </button>
              </div>

              {/* Cart List */}
              {(cart.length > 0 || additionalItems.length > 0 || customItems.length > 0) && (
                <div className="space-y-2.5 border-y border-slate-100 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-slate-500">
                        Items in Bill ({cart.length + additionalItems.length + customItems.length})
                      </span>
                      {cart.length > 0 && (
                        <button
                          type="button"
                          onClick={toggleItemDiscounts}
                          className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl transition-all border shadow-xs cursor-pointer active:scale-95 ${
                            removeItemDiscounts
                              ? "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                          }`}
                          title={
                            removeItemDiscounts
                              ? "Item discounts removed (0%). Click to restore item discounts."
                              : "Click to remove all item discounts (sets 0% in discount box)."
                          }
                        >
                          {removeItemDiscounts ? (
                            <>
                              <span>❌ Discounts Removed (0%)</span>
                              <span className="text-[9px] font-bold text-rose-500 underline ml-0.5">(Click to Restore)</span>
                            </>
                          ) : (
                            <>
                              <span>🏷️ Keep Item Discounts</span>
                              <span className="text-[9px] font-bold text-emerald-600 ml-0.5">(Click to Remove)</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCartCost(!showCartCost);
                        setRevealedCosts({});
                      }}
                      className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg transition-all cursor-pointer"
                      title={showCartCost ? "Hide all item costs" : "Unhide all item costs"}
                    >
                      {showCartCost ? <EyeOff size={12} className="text-orange-500" /> : <Eye size={12} className="text-slate-400" />}
                      <span>{showCartCost ? "Hide All Costs" : "Unhide All Costs"}</span>
                    </button>
                  </div>
                  {cart.map((item, idx) => (
                    <div
                      key={`cart-${idx}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all group"
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className="w-8 h-8 shrink-0 flex items-center justify-center bg-navy-900 text-accent-400 rounded-xl font-black text-xs mt-0.5">
                          {idx + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-bold text-navy-900 tracking-tight leading-snug">
                              {item.name}
                            </p>
                            <button
                              type="button"
                              onClick={() => setCart(cart.filter((_, i) => i !== idx))}
                              className="sm:hidden p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg shrink-0"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                          {/* Price info badges: Cost Price + MRP */}
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            {item.purchasePrice !== undefined && item.purchasePrice > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedCosts((prev) => ({
                                    ...prev,
                                    [idx]: !isCartCostVisible(idx),
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200/60 px-2 py-0.5 rounded transition-all cursor-pointer shadow-2xs select-none"
                                title={isCartCostVisible(idx) ? "Click to hide cost" : "Click to view cost"}
                              >
                                <span>Cost: {isCartCostVisible(idx) ? `₹${item.purchasePrice.toLocaleString()}` : "••••"}</span>
                                {isCartCostVisible(idx) ? (
                                  <EyeOff size={11} className="text-orange-500" />
                                ) : (
                                  <Eye size={11} className="text-orange-400" />
                                )}
                              </button>
                            )}
                            {item.mrp > 0 && (
                              <span className="text-[9px] font-black uppercase tracking-widest text-purple-500 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-100">
                                MRP: ₹{item.mrp.toLocaleString()}
                              </span>
                            )}
                            {item.hsnCode && (
                              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                                HSN: {item.hsnCode}
                              </span>
                            )}
                            {item.gstRate !== undefined && item.gstRate > 0 && (
                              <span className="text-[9px] font-black uppercase tracking-widest text-primary-500">
                                GST: {item.gstRate}%
                              </span>
                            )}
                            {item.batchNumber && (
                              <span className="text-[9px] font-black uppercase tracking-widest text-emerald-600 bg-emerald-50 px-1 rounded">
                                Batch: {item.batchNumber}
                              </span>
                            )}
                            {item.expiryDate && (
                              <span className="text-[9px] font-black uppercase tracking-widest text-rose-600 bg-rose-50 px-1 rounded">
                                Exp: {item.expiryDate}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? {
                                          ...it,
                                          quantity: Math.max(
                                            1,
                                            it.quantity - 1,
                                          ),
                                        }
                                      : it,
                                  ),
                                )
                              }
                              className="w-6 h-6 flex items-center justify-center bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-all text-xs"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              step="any"
                              value={item.quantity}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setCart((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, quantity: val } : it,
                                  ),
                                );
                              }}
                              onWheel={(e) => e.currentTarget.blur()}
                              className="text-xs font-black text-slate-700 w-12 text-center bg-transparent border-none focus:ring-0 p-0"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.map((it, i) =>
                                    i === idx
                                      ? { ...it, quantity: it.quantity + 1 }
                                      : it,
                                  ),
                                )
                              }
                              className="w-6 h-6 flex items-center justify-center bg-primary-50 text-primary-600 rounded-lg hover:bg-primary-100 transition-all text-xs"
                            >
                              +
                            </button>
                            {/* Discount % input */}
                            <div className="flex items-center py-1 gap-1 px-2 bg-rose-50 border-2 border-rose-100 rounded-2xl hover:border-rose-400 transition-all group/disc shadow-sm">
                              <span className="text-[10px] text-rose-400 font-black uppercase tracking-widest whitespace-nowrap">Disc%</span>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="any"
                                value={item.discountPercent}
                                onChange={(e) => {
                                  const disc = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                                  // Base for discount is MRP. If MRP not set, fallback to original selling price
                                  const base = (item.mrp && item.mrp > 0) ? item.mrp : item.originalSellingPrice;
                                  const newPrice = parseFloat((base * (1 - disc / 100)).toFixed(2));
                                  setCart((prev) =>
                                    prev.map((it, i) =>
                                      i === idx
                                        ? { ...it, discountPercent: disc, sellingPrice: newPrice }
                                        : it,
                                    ),
                                  );
                                }}
                                onWheel={(e) => e.currentTarget.blur()}
                                className="w-10 bg-transparent py-2 px-1 p-0 rounded-md border-none focus:ring-0 text-sm font-black text-rose-600"
                              />
                            </div>
                            {/* Selling price input */}
                            <div className="flex items-center py-1 gap-2 px-4 bg-white border-2 border-slate-100 rounded-2xl hover:border-primary-500 transition-all group/price shadow-sm">
                              <Edit
                                size={14}
                                className="text-slate-300 group-hover/price:text-primary-500 transition-colors"
                              />
                              <div className="flex items-center gap-2 border-slate-100">
                                {(() => {
                                  const originalProduct = products.find(p => p._id === item.productId);
                                  if (originalProduct?.hasSubUnit) {
                                    return (
                                      <select
                                        value={item.isSubUnit ? 'subunit' : 'unit'}
                                        onChange={(e) => {
                                          const isSub = e.target.value === 'subunit';
                                          const mrp = isSub ? getSubUnitMrp(originalProduct) : (originalProduct.mrp || 0);
                                          const sale = isSub ? getSubUnitSalePrice(originalProduct) : (originalProduct.pricePerUnit || 0);
                                          const cost = isSub ? getSubUnitPurchasePrice(originalProduct) : (originalProduct.purchasePrice || 0);
                                          const uName = isSub ? (originalProduct.subUnitName || 'SubUnit') : originalProduct.unit;
                                          const cFactor = isSub ? (originalProduct.subUnitValue || 1) : 1;
                                          
                                          setCart(prev => prev.map((it, i) => i === idx ? {
                                            ...it,
                                            isSubUnit: isSub,
                                            unit: uName,
                                            conversionFactor: cFactor,
                                            sellingPrice: sale,
                                            originalSellingPrice: sale,
                                            mrp: mrp,
                                            purchasePrice: cost,
                                            discountPercent: (mrp > 0 && sale > 0 && mrp >= sale) ? parseFloat(((1 - sale / mrp) * 100).toFixed(2)) : 0
                                          } : it));
                                        }}
                                        className="text-[10px] text-indigo-600 font-black uppercase tracking-widest bg-indigo-50 border-none rounded focus:ring-0 px-1 py-0.5 cursor-pointer mr-1"
                                      >
                                        <option value="unit">{originalProduct.unit}</option>
                                        <option value="subunit">{originalProduct.subUnitName || 'SubUnit'}</option>
                                      </select>
                                    );
                                  }
                                  return (
                                    <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest mr-1">
                                      {item.unit}
                                    </span>
                                  );
                                })()}
                                <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest">
                                  × ₹
                                </span>
                                <input
                                  type="number"
                                  value={item.sellingPrice}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    // When price edited manually, recalculate discount % against MRP (or originalSellingPrice fallback)
                                    const base = (item.mrp && item.mrp > 0) ? item.mrp : (item.originalSellingPrice || val);
                                    const disc = (base > 0 && base >= val) ? parseFloat(((1 - val / base) * 100).toFixed(1)) : 0;
                                    setCart((prev) =>
                                      prev.map((it, i) =>
                                        i === idx
                                          ? { ...it, sellingPrice: val, discountPercent: Math.max(0, disc) }
                                          : it,
                                      ),
                                    );
                                  }}
                                  onWheel={(e) => e.currentTarget.blur()}
                                  className="w-20 bg-transparent py-2 px-2 p-0 rounded-md border-slate-100 focus:ring-0 text-sm font-black hover:border-primary-500"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 sm:hidden">Line Total</span>
                        <p className="font-black text-navy-900 text-base sm:text-sm">
                          ₹
                          {(item.quantity * item.sellingPrice).toLocaleString()}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setCart(cart.filter((_, i) => i !== idx))
                          }
                          className="hidden sm:inline-flex p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {additionalItems.map((item, idx) => (
                    <div
                      key={`add-${idx}`}
                      className="flex items-center justify-between text-sm bg-amber-50/30 p-4 rounded-2xl border border-amber-100/50 shadow-sm"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 flex items-center justify-center bg-amber-100 text-amber-600 rounded-xl font-black text-xs">
                          {cart.length + idx + 1}
                        </div>
                        <div>
                          <p className="font-bold text-slate-800">
                            {item.name}
                          </p>
                          <p className="text-[10px] text-amber-600 font-black uppercase tracking-widest">
                            Additional Charge
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div>
                          <p className="font-black text-slate-800 text-right">
                            ₹{Number(item.price).toLocaleString()}
                          </p>
                          <p className="text-[10px] text-emerald-600 font-bold text-right">
                            Profit: {item.profitPercent}%
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAdditionalItems(
                              additionalItems.filter((_, i) => i !== idx),
                            )
                          }
                          className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {customItems.map((item, idx) => (
                    <div
                      key={`cust-${idx}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-sm bg-navy-50/50 p-3.5 sm:p-4 rounded-2xl border border-navy-100 shadow-sm"
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className="w-8 h-8 shrink-0 flex items-center justify-center bg-navy-900 text-accent-400 rounded-xl font-black text-xs mt-0.5">
                          {cart.length + additionalItems.length + idx + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-navy-900 truncate">
                            {item.name}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <p className="text-[10px] text-accent-600 font-black uppercase tracking-widest">
                              Custom / Direct
                            </p>
                            {Number(item.gstRate) > 0 && (
                              <span className="text-[10px] font-bold bg-navy-100 text-navy-800 px-2 py-0.5 rounded-full">
                                GST: {item.gstRate}% {item.isTaxInclusive === false ? `(+GST)` : `(Incl.)`}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-navy-100/70">
                        <p className="font-bold text-xs text-slate-600">
                          {item.quantity} × ₹{item.price}
                        </p>
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <p className="font-black text-navy-900">
                              ₹{(Number(item.price) * Number(item.quantity)).toLocaleString()}
                            </p>
                            <p className="text-[10px] text-emerald-600 font-bold">
                              Profit: {item.profitPercent}%
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setCustomItems(
                                customItems.filter((_, i) => i !== idx),
                              )
                            }
                            className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {/* Additional Charges Section (Collapsible Accordion) */}
              <div className="bg-amber-50/70 rounded-2xl border border-amber-200/80 overflow-hidden transition-all shadow-xs">
                <button
                  type="button"
                  onClick={() => setIsAdditionalChargesOpen((prev) => !prev)}
                  className="w-full p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-amber-100/60 transition-colors cursor-pointer select-none"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-800 flex items-center justify-center text-xs font-black shrink-0">
                      +
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-black uppercase tracking-wider text-amber-900">
                          {t("billing.additional_charges")}
                        </p>
                        {additionalItems.length > 0 && (
                          <span className="text-[10px] font-black px-2 py-0.5 bg-amber-200 text-amber-900 rounded-full">
                            {additionalItems.length} Added
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-amber-700 font-medium">
                        Delivery, labour, packaging or other extra charges
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-amber-800">
                    <span className="text-[11px] font-black uppercase tracking-widest hidden sm:inline">
                      {isAdditionalChargesOpen ? "Collapse" : "Add Charges"}
                    </span>
                    <ChevronDown
                      size={18}
                      className={`transition-transform duration-200 ${
                        isAdditionalChargesOpen ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {isAdditionalChargesOpen && (
                  <div className="p-4 sm:p-5 pt-1 border-t border-amber-200/60 space-y-3">
                    <div className="flex flex-col sm:flex-row gap-3 items-end">
                      <div className="flex-1 w-full space-y-1">
                        <label className="text-[9px] font-black text-amber-700 ml-1 uppercase tracking-widest">Charge Name</label>
                        <input
                          type="text"
                          placeholder={t("billing.charge_name_placeholder")}
                          className="w-full bg-white border border-amber-200 rounded-xl p-3 text-xs font-bold min-w-0 shadow-sm focus:border-amber-500 focus:ring-0"
                          value={newChargeName}
                          onChange={(e) => setNewChargeName(e.target.value)}
                        />
                      </div>
                      <div className="flex gap-2 sm:w-auto w-full items-end">
                        <div className="flex-1 sm:w-24 space-y-1">
                          <label className="text-[9px] font-black text-amber-700 ml-1 uppercase tracking-widest">Amount</label>
                          <input
                            type="number"
                            placeholder="₹"
                            className="w-full bg-white border border-amber-200 rounded-xl p-3 text-xs font-bold shadow-sm focus:border-amber-500 focus:ring-0"
                            value={newChargePrice}
                            onChange={(e) => setNewChargePrice(e.target.value)}
                            onWheel={(e) => e.currentTarget.blur()}
                          />
                        </div>
                        <div className="flex-1 sm:w-28 space-y-1">
                          <label className="text-[9px] font-black text-amber-700 ml-1 uppercase tracking-widest">Add to Profit</label>
                          <div className="relative">
                            <input
                              type="number"
                              placeholder="%"
                              className="w-full bg-white border border-amber-200 rounded-xl p-3 text-xs font-bold pr-7 shadow-sm focus:border-amber-500 focus:ring-0"
                              value={newChargeProfitPercent}
                              onChange={(e) => setNewChargeProfitPercent(e.target.value)}
                              onWheel={(e) => e.currentTarget.blur()}
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-black text-amber-400">%</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (newChargeName && newChargePrice) {
                              setAdditionalItems((prev) => [
                                ...prev,
                                {
                                  name: newChargeName,
                                  price: newChargePrice,
                                  profitPercent: newChargeProfitPercent || "0",
                                },
                              ]);
                              setNewChargeName("");
                              setNewChargePrice("");
                              setNewChargeProfitPercent("0");
                            }
                          }}
                          className="p-3 bg-amber-500 text-white rounded-xl hover:bg-amber-600 shadow-md hover:shadow-lg transition-all mb-0.5 cursor-pointer"
                        >
                          <Plus size={18} />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Direct Sale (Custom Items) Section (Collapsible Accordion) */}
              <div id="direct-sale-section" className="bg-navy-50/70 rounded-2xl border border-navy-200/80 overflow-hidden transition-all shadow-xs">
                <button
                  type="button"
                  onClick={() => setIsDirectSaleOpen((prev) => !prev)}
                  className="w-full p-3.5 sm:p-4 flex items-center justify-between text-left hover:bg-navy-100/70 transition-colors cursor-pointer select-none"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-navy-900 text-accent-400 flex items-center justify-center text-xs font-black shrink-0">
                      ⚡
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-black uppercase tracking-wider text-navy-900">
                          ⚡ Direct Sale / Custom Item
                        </p>
                        {customItems.length > 0 && (
                          <span className="text-[10px] font-black px-2 py-0.5 bg-accent-600 text-white rounded-full">
                            {customItems.length} Added
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-blue-700 font-medium">
                        One-time items, custom work or materials without inventory entry
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-blue-700">
                    <span className="text-[11px] font-black uppercase tracking-widest hidden sm:inline">
                      {isDirectSaleOpen ? "Collapse" : "Add Direct Item"}
                    </span>
                    <ChevronDown
                      size={18}
                      className={`transition-transform duration-200 ${
                        isDirectSaleOpen ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {isDirectSaleOpen && (
                  <div className="p-4 sm:p-5 pt-1 border-t border-blue-200/60 space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <p className="text-[10px] font-black uppercase tracking-widest text-blue-600">
                        ⚡ Direct Sale / Custom Item
                      </p>
                      {(newCustomPrice || newCustomMrp) && (
                        <div className="flex items-center gap-2 flex-wrap">
                          {Number(newCustomGstRate) > 0 && (
                            <span className="text-[10px] font-black px-2.5 py-1 bg-blue-100 text-blue-700 rounded-full flex items-center gap-1">
                              {customGstType === "exclusive" ? (
                                <>
                                  <span>+GST ({newCustomGstRate}%): ₹{(() => {
                                    const price = Number(newCustomPrice || newCustomMrp) || 0;
                                    const qty = Number(newCustomQuantity) || 1;
                                    const gst = Number(newCustomGstRate) || 0;
                                    return ((price * qty * gst) / 100).toFixed(1);
                                  })()}</span>
                                  <span className="text-blue-500 font-medium">
                                    (Final: ₹{(() => {
                                      const price = Number(newCustomPrice || newCustomMrp) || 0;
                                      const qty = Number(newCustomQuantity) || 1;
                                      const gst = Number(newCustomGstRate) || 0;
                                      return ((price * (1 + gst / 100)) * qty).toFixed(1);
                                    })()})
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span>Incl. GST ({newCustomGstRate}%): ₹{(() => {
                                    const price = Number(newCustomPrice || newCustomMrp) || 0;
                                    const qty = Number(newCustomQuantity) || 1;
                                    const gst = Number(newCustomGstRate) || 0;
                                    return ((price * qty * gst) / (100 + gst)).toFixed(1);
                                  })()}</span>
                                  <span className="text-blue-500 font-medium">
                                    (Net Base: ₹{(() => {
                                      const price = Number(newCustomPrice || newCustomMrp) || 0;
                                      const qty = Number(newCustomQuantity) || 1;
                                      const gst = Number(newCustomGstRate) || 0;
                                      return ((price * qty * 100) / (100 + gst)).toFixed(1);
                                    })()})
                                  </span>
                                </>
                              )}
                            </span>
                          )}
                          <span className="text-[10px] font-black px-2.5 py-1 bg-emerald-100 text-emerald-700 rounded-full">
                            Live Profit: ₹
                            {(() => {
                              const price = Number(newCustomPrice || newCustomMrp) || 0;
                              const cost = Number(newCustomPurchasePrice) || 0;
                              const qty = Number(newCustomQuantity) || 1;
                              if (cost > 0) {
                                return ((price - cost) * qty).toFixed(1);
                              }
                              const pPct = Number(newCustomProfitPercent) || 0;
                              return (((price * qty) * pPct) / 100).toFixed(1);
                            })()}{" "}
                            ({(() => {
                              const price = Number(newCustomPrice || newCustomMrp) || 0;
                              const cost = Number(newCustomPurchasePrice) || 0;
                              if (cost > 0) {
                                return (((price - cost) / cost) * 100).toFixed(1);
                              }
                              return Number(newCustomProfitPercent) || 0;
                            })()}%)
                          </span>
                        </div>
                      )}
                    </div>
                
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-2 items-end">
                      {/* Item Name */}
                      <div className="md:col-span-3 space-y-1">
                        <label className="text-[9px] font-black text-blue-700 ml-1 uppercase tracking-widest">Item Name</label>
                        <input
                          type="text"
                          placeholder="E.g. Custom Pipe / Sand Bag"
                          className="w-full bg-white border border-blue-200 rounded-xl p-3 text-xs font-bold min-w-0 shadow-sm focus:border-blue-500 focus:ring-0"
                          value={newCustomName}
                          onChange={(e) => setNewCustomName(e.target.value)}
                        />
                      </div>

                      {/* Quantity */}
                      <div className="md:col-span-1 space-y-1">
                        <label className="text-[9px] font-black text-blue-700 ml-1 uppercase tracking-widest">Qty</label>
                        <div className="flex items-center bg-white border border-blue-200 rounded-xl shadow-sm focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 overflow-hidden h-[42px]">
                          <button
                            type="button"
                            onClick={() => {
                              const cur = Number(newCustomQuantity) || 1;
                              setNewCustomQuantity(Math.max(1, cur - 1).toString());
                            }}
                            className="w-7 h-full flex items-center justify-center bg-navy-50 hover:bg-navy-900 hover:text-white text-navy-800 font-black text-base transition-colors shrink-0 active:scale-95 select-none"
                            title="Decrease Quantity"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min={1}
                            step="any"
                            placeholder="1"
                            className="w-full min-w-0 bg-transparent border-none text-center px-0.5 text-xs font-bold focus:ring-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            value={newCustomQuantity}
                            onChange={(e) => setNewCustomQuantity(e.target.value)}
                            onWheel={(e) => e.currentTarget.blur()}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const cur = Number(newCustomQuantity) || 0;
                              setNewCustomQuantity((cur + 1).toString());
                            }}
                            className="w-7 h-full flex items-center justify-center bg-navy-50 hover:bg-navy-900 hover:text-white text-navy-800 font-black text-base transition-colors shrink-0 active:scale-95 select-none"
                            title="Increase Quantity"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      {/* Sale Price */}
                      <div className="md:col-span-2 space-y-1">
                        <label className="text-[9px] font-black text-navy-800 ml-1 uppercase tracking-widest">Sale Price (₹)</label>
                        <input
                          type="number"
                          placeholder="Rate"
                          className="w-full bg-white border border-navy-200 rounded-xl p-3 text-xs font-bold shadow-sm focus:border-accent-600 focus:ring-0"
                          value={newCustomPrice}
                          onChange={(e) => {
                            const price = e.target.value;
                            setNewCustomPrice(price);
                            const cost = Number(newCustomPurchasePrice) || 0;
                            if (cost > 0 && Number(price) > 0) {
                              setNewCustomProfitPercent((((Number(price) - cost) / cost) * 100).toFixed(1));
                            }
                          }}
                          onWheel={(e) => e.currentTarget.blur()}
                        />
                      </div>

                      {/* GST Rate (%) Option */}
                      <div className="md:col-span-2 space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[9px] font-black text-navy-800 ml-1 uppercase tracking-widest">
                            GST Rate
                          </label>
                          <div className="inline-flex rounded-md p-0.5 bg-navy-100 border border-navy-200">
                            <button
                              type="button"
                              onClick={() => setCustomGstType("exclusive")}
                              className={`px-1.5 py-0.5 text-[9px] font-black rounded transition-all ${
                                customGstType === "exclusive"
                                  ? "bg-navy-900 text-white shadow-xs"
                                  : "text-navy-700 hover:text-navy-900"
                              }`}
                              title="Exclusive: Price + GST (e.g. ₹100 + 18% = ₹118)"
                            >
                              + GST
                            </button>
                            <button
                              type="button"
                              onClick={() => setCustomGstType("inclusive")}
                              className={`px-1.5 py-0.5 text-[9px] font-black rounded transition-all ${
                                customGstType === "inclusive"
                                  ? "bg-navy-900 text-white shadow-xs"
                                  : "text-navy-700 hover:text-navy-900"
                              }`}
                              title="Inclusive: Price includes GST (e.g. ₹100 incl. 18%)"
                            >
                              Incl.
                            </button>
                          </div>
                        </div>
                        {isCustomGst ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              placeholder="GST %"
                              min="0"
                              step="any"
                              className="w-full bg-white border border-navy-200 rounded-xl p-3 text-xs font-bold shadow-sm focus:border-accent-600 focus:ring-0"
                              value={newCustomGstRate}
                              onChange={(e) => setNewCustomGstRate(e.target.value)}
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setIsCustomGst(false);
                                setNewCustomGstRate("0");
                              }}
                              className="px-2 py-2 text-slate-400 hover:text-navy-900 rounded-lg hover:bg-navy-100 text-xs font-bold shrink-0"
                              title="Back to GST slabs"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <select
                            className="w-full bg-white border border-navy-200 rounded-xl p-3 text-xs font-bold shadow-sm focus:border-accent-600 focus:ring-0 cursor-pointer"
                            value={newCustomGstRate}
                            onChange={(e) => {
                              if (e.target.value === "custom") {
                                setIsCustomGst(true);
                                setNewCustomGstRate("");
                              } else {
                                setNewCustomGstRate(e.target.value);
                              }
                            }}
                          >
                            <option value="0">0% (No GST)</option>
                            <option value="5">5% GST</option>
                            <option value="12">12% GST</option>
                            <option value="18">18% GST</option>
                            <option value="28">28% GST</option>
                            <option value="custom">Custom %</option>
                          </select>
                        )}
                      </div>

                      {/* Cost Price */}
                      <div className="md:col-span-2 space-y-1">
                        <label className="text-[9px] font-black text-blue-700 ml-1 uppercase tracking-widest">Cost Price (₹)</label>
                        <input
                          type="number"
                          placeholder="Cost"
                          className="w-full bg-white border border-blue-200 rounded-xl p-3 text-xs font-bold shadow-sm focus:border-blue-500 focus:ring-0"
                          value={newCustomPurchasePrice}
                          onChange={(e) => {
                            const cost = e.target.value;
                            setNewCustomPurchasePrice(cost);
                            const price = Number(newCustomPrice || newCustomMrp) || 0;
                            if (Number(cost) > 0 && price > 0) {
                              setNewCustomProfitPercent((((price - Number(cost)) / Number(cost)) * 100).toFixed(1));
                            }
                          }}
                          onWheel={(e) => e.currentTarget.blur()}
                        />
                      </div>

                      {/* MRP */}
                      <div className="md:col-span-2 space-y-1">
                        <label className="text-[9px] font-black text-blue-700 ml-1 uppercase tracking-widest">MRP (₹)</label>
                        <input
                          type="number"
                          placeholder="MRP"
                          className="w-full bg-white border border-blue-200 rounded-xl p-3 text-xs font-bold shadow-sm focus:border-blue-500 focus:ring-0"
                          value={newCustomMrp}
                          onChange={(e) => {
                            const mrpVal = e.target.value;
                            setNewCustomMrp(mrpVal);
                            if (!newCustomPrice) setNewCustomPrice(mrpVal);
                          }}
                          onWheel={(e) => e.currentTarget.blur()}
                        />
                      </div>

                      {/* Second row: HSN/SAC code, Profit %, Add button */}
                      <div className="md:col-span-12 flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-blue-100/60 mt-1">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold text-slate-500">HSN/SAC:</span>
                            <input
                              type="text"
                              placeholder="Optional"
                              className="w-24 bg-white border border-blue-200 rounded-xl p-2 text-xs font-bold shadow-sm focus:border-blue-500 focus:ring-0"
                              value={newCustomHsnCode}
                              onChange={(e) => setNewCustomHsnCode(e.target.value)}
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold text-slate-500">Or Profit %:</span>
                            <input
                              type="number"
                              placeholder="%"
                              className="w-20 bg-white border border-blue-200 rounded-xl p-2 text-xs font-bold text-center shadow-sm focus:border-blue-500 focus:ring-0"
                              value={newCustomProfitPercent}
                              onChange={(e) => {
                                const pct = e.target.value;
                                setNewCustomProfitPercent(pct);
                                const price = Number(newCustomPrice || newCustomMrp) || 0;
                                if (price > 0 && Number(pct) >= 0) {
                                  const cost = price / (1 + Number(pct) / 100);
                                  setNewCustomPurchasePrice(cost.toFixed(1));
                                }
                              }}
                              onWheel={(e) => e.currentTarget.blur()}
                            />
                          </div>
                        </div>
                        
                        <button
                          type="button"
                          onClick={() => {
                            const price = newCustomPrice || newCustomMrp;
                            if (newCustomName && price) {
                              const cost = Number(newCustomPurchasePrice) || 0;
                              const enteredRate = Number(price) || 0;
                              const qty = Number(newCustomQuantity) || 1;
                              const gst = Number(newCustomGstRate) || 0;
                              const isExcl = customGstType === "exclusive" && gst > 0;
                              const effectiveUnitPrice = isExcl ? Number((enteredRate * (1 + gst / 100)).toFixed(2)) : enteredRate;
                              const lineTotal = effectiveUnitPrice * qty;
                              const taxAmt = gst > 0 ? (lineTotal * gst) / (100 + gst) : 0;
                              let pAmt = 0;
                              let pPct = Number(newCustomProfitPercent) || 0;
                              if (cost > 0) {
                                pAmt = (effectiveUnitPrice - cost) * qty;
                                pPct = ((effectiveUnitPrice - cost) / cost) * 100;
                              } else {
                                pAmt = ((effectiveUnitPrice * qty) * pPct) / 100;
                              }

                              setCustomItems((prev) => [
                                ...prev,
                                {
                                  name: newCustomName,
                                  price: effectiveUnitPrice.toString(),
                                  quantity: newCustomQuantity || "1",
                                  profitPercent: pPct.toFixed(1),
                                  mrp: newCustomMrp ? (isExcl ? Number((Number(newCustomMrp) * (1 + gst / 100)).toFixed(2)).toString() : newCustomMrp) : effectiveUnitPrice.toString(),
                                  purchasePrice: newCustomPurchasePrice || "0",
                                  profitAmount: (pAmt / qty).toFixed(2),
                                  gstRate: gst.toString(),
                                  taxRate: gst.toString(),
                                  taxAmount: taxAmt.toFixed(2),
                                  hsnCode: newCustomHsnCode.trim(),
                                  isTaxInclusive: !isExcl,
                                  basePrice: enteredRate.toString(),
                                },
                              ]);
                              setNewCustomName("");
                              setNewCustomPrice("");
                              setNewCustomMrp("");
                              setNewCustomPurchasePrice("");
                              setNewCustomQuantity("1");
                              setNewCustomProfitPercent("0");
                              setNewCustomGstRate("0");
                              setIsCustomGst(false);
                              setCustomGstType("exclusive");
                              setNewCustomHsnCode("");
                            }
                          }}
                          className="px-5 py-3 bg-navy-900 hover:bg-navy-800 text-white rounded-xl font-bold text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                        >
                          <Plus size={16} /> Add Direct Item
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              {/* Payment & totals Section */}
              <div className="space-y-4 p-5 bg-slate-50 rounded-3xl">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={paymentMode === "cash"}
                      onChange={(e) => {
                        const isPaid = e.target.checked;
                        setPaymentMode(isPaid ? "cash" : "credit");
                        if (isPaid) {
                          setAmountReceived(grandTotal.toString());
                        } else {
                          setAmountReceived("0");
                        }
                      }}
                      className="w-4 h-4 rounded-lg border-slate-300 text-emerald-600 focus:ring-emerald-500 transition-all cursor-pointer"
                    />
                    <span className="text-xs font-black uppercase tracking-widest text-slate-700 group-hover:text-emerald-600 transition-colors">
                      {t("billing.paid")}
                    </span>
                  </label>
                  {paymentMode === "credit" && (
                    <span className="text-[10px] font-black uppercase tracking-widest text-rose-500 bg-rose-50 px-2 py-1 rounded-lg border border-rose-100">
                      {t("billing.credit")}
                    </span>
                  )}
                  {paymentMode === "cash" && (
                    <span className="text-[10px] font-black uppercase tracking-widest text-emerald-500 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100">
                      {t("billing.cash")}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={roundOff}
                      onChange={(e) => setRoundOff(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                      {/* Need better key? Using total items for now or adding roundoff */}
                      Round Off
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoPrint}
                      onChange={(e) => setAutoPrint(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                      {t("inventory.auto_generate")}
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showQRCode}
                      onChange={(e) => setShowQRCode(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600">
                      {t("billing.show_qr_code")}
                    </span>
                  </label>
                </div>

                {/* Special Offer / Festival Discount */}
                <div className="p-4 bg-gradient-to-r from-amber-50 to-orange-50 rounded-2xl border border-amber-200/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">🎉</span>
                      <label className="text-xs font-black uppercase tracking-widest text-amber-900">
                        Special Offer / Festival Discount
                      </label>
                    </div>
                    {specialDiscAmt > 0 && (
                      <span className="text-xs font-black text-rose-600 bg-white/90 px-2 py-0.5 rounded-lg border border-rose-200">
                        -₹{specialDiscAmt.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <input
                        type="text"
                        placeholder="e.g. Diwali Offer"
                        className="w-full bg-white border border-amber-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-amber-500 outline-none"
                        value={specialDiscountLabel}
                        onChange={(e) => setSpecialDiscountLabel(e.target.value)}
                      />
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        placeholder="Discount %" step="any"
                        className="w-full bg-white border border-amber-200 rounded-xl pl-3 pr-7 py-2 text-xs font-bold text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-amber-500 outline-none"
                        value={specialDiscountPercent}
                        onChange={(e) => handleSpecialDiscountPercentChange(e.target.value)}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-black text-amber-600">%</span>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        placeholder="Amount ₹" step="any"
                        className="w-full bg-white border border-amber-200 rounded-xl pl-6 pr-3 py-2 text-xs font-bold text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-amber-500 outline-none"
                        value={specialDiscountAmount}
                        onChange={(e) => handleSpecialDiscountAmountChange(e.target.value)}
                      />
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-amber-600">₹</span>
                    </div>
                  </div>
                </div>

                {/* Grand Total */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    {t("billing.total")}
                  </p>
                  <p className="text-3xl font-black text-navy-900 tracking-tighter">
                    ₹{grandTotal.toLocaleString()}
                  </p>
                </div>

                {/* Customer Previous Dues summary if dues exist */}
                {customerPreviousDue > 0 && (() => {
                  const paid = Number(amountReceived) || 0;
                  const netDue = (customerPreviousDue + grandTotal) - paid;
                  return (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-slate-600">Previous Dues:</span>
                        <span className="font-black text-rose-600">₹{customerPreviousDue.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-slate-600">Current Bill:</span>
                        <span className="font-black text-slate-800">₹{grandTotal.toLocaleString()}</span>
                      </div>
                      {paid > 0 && (
                        <div className="flex justify-between items-center text-xs font-bold text-emerald-700">
                          <span>Paid Today:</span>
                          <span>-₹{paid.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center text-sm font-black pt-1 border-t border-rose-200">
                        <span className="text-slate-800">{netDue >= 0 ? "Net Total Due:" : "Advance Credit:"}</span>
                        <span className={netDue > 0 ? "text-rose-700" : "text-emerald-700"}>
                          ₹{Math.abs(netDue).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Customer Previous Advance summary if advance exists */}
                {customerPreviousDue < 0 && (() => {
                  const advance = Math.abs(customerPreviousDue);
                  const paid = Number(amountReceived) || 0;
                  const netDue = (grandTotal - advance) - paid;
                  return (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-emerald-800">Previous Advance (Jama):</span>
                        <span className="font-black text-emerald-600">₹{advance.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-slate-600">Current Bill:</span>
                        <span className="font-black text-slate-800">₹{grandTotal.toLocaleString()}</span>
                      </div>
                      {paid > 0 && (
                        <div className="flex justify-between items-center text-xs font-bold text-emerald-700">
                          <span>Paid Today:</span>
                          <span>-₹{paid.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center text-sm font-black pt-1 border-t border-emerald-200">
                        <span className="text-slate-800">{netDue > 0 ? "Net Total Due Remaining:" : "Remaining Advance Credit:"}</span>
                        <span className={netDue > 0 ? "text-rose-700" : "text-emerald-700"}>
                          ₹{Math.abs(netDue).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Amount Received / Change Calculator */}
                <div className="space-y-2">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400">
                    {t("billing.amount_received")}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="number"
                      placeholder="e.g. 500" step="any"
                      className="flex-1 bg-white border border-slate-200 rounded-2xl p-3 text-sm font-bold focus:ring-2 focus:ring-primary-500 transition-all min-w-0"
                      value={amountReceived}
                      onChange={(e) => setAmountReceived(e.target.value)}
                      onWheel={(e) => e.currentTarget.blur()}
                    />
                    <button
                      type="button"
                      onClick={() => setAmountReceived(totalPayableWithDue.toString())}
                      className="px-4 py-3 bg-primary-50 text-primary-600 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-primary-100 transition-all border border-primary-200 whitespace-nowrap"
                    >
                      {t("billing.exact_amount")}
                    </button>
                  </div>
                  {selectedSaleForEdit &&
                    selectedSaleForEdit.downPayment !== undefined &&
                    Number(selectedSaleForEdit.amountPaid || 0) > Number(selectedSaleForEdit.downPayment || 0) && (
                      <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5">
                        + ₹{(Number(selectedSaleForEdit.amountPaid) - Number(selectedSaleForEdit.downPayment)).toLocaleString()} already paid separately via Customer Payments (re-applied automatically on update).
                      </p>
                    )}
                  {changeAmount !== null && (() => {
                    const received = Number(amountReceived) || 0;
                    const totalPayable = totalPayableWithDue;
                    const netDiff = received - totalPayable;
                    return (
                      <div
                        className={`flex items-center justify-between p-3 rounded-2xl ${netDiff >= 0 ? "bg-emerald-50 border border-emerald-100" : "bg-rose-50 border border-rose-100"}`}
                      >
                        <div>
                          <p
                            className={`text-xs font-black uppercase tracking-widest ${netDiff >= 0 ? "text-emerald-600" : "text-rose-600"}`}
                          >
                            {netDiff >= 0
                              ? t("billing.change_to_return")
                              : (customerPreviousDue > 0 ? "Net Total Due Remaining" : t("billing.balance_due"))}
                          </p>
                          {customerPreviousDue > 0 && netDiff < 0 && (
                            <p className="text-[10px] font-bold text-rose-500 mt-0.5">
                              (Current: ₹{grandTotal.toLocaleString()} + Pichla: ₹{customerPreviousDue.toLocaleString()})
                            </p>
                          )}
                          {customerPreviousDue < 0 && netDiff < 0 && (
                            <p className="text-[10px] font-bold text-rose-500 mt-0.5">
                              (Current: ₹{grandTotal.toLocaleString()} - Jama: ₹{Math.abs(customerPreviousDue).toLocaleString()})
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <p
                            className={`text-xl font-black ${netDiff >= 0 ? "text-emerald-600" : "text-rose-600"}`}
                          >
                            ₹{Math.abs(netDiff).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
              </div>

              {/* Sticky Footer Submit */}
              {!printData && (
                <div className="p-3.5 sm:px-7 sm:py-4 bg-white border-t border-slate-200 shrink-0 shadow-[0_-8px_24px_rgba(11,31,58,0.06)]">
                  <button
                    type="submit"
                    disabled={createSaleMutation.isPending || updateSaleMutation.isPending}
                    className="w-full py-3.5 sm:py-4 bg-accent-600 hover:bg-accent-700 text-white rounded-2xl font-black uppercase tracking-widest text-xs sm:text-sm shadow-[0_12px_24px_-6px_rgba(234,88,12,0.5)] transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed active:scale-[0.99]"
                  >
                    {createSaleMutation.isPending ? (
                      <>
                        <Loader2 size={20} className="animate-spin" />{" "}
                        Processing...
                      </>
                    ) : (
                      <>
                        <Receipt size={18} />{" "}
                        {selectedSaleForEdit
                          ? "Update Sale"
                          : t("billing.complete_sale")}{" "}
                        (₹
                        {grandTotal.toLocaleString()})
                      </>
                    )}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Invoice Preview Modal (Success or Table Action) */}
      {printData && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[100] flex items-center justify-center p-0 md:p-10 animate-in fade-in duration-300 print:static print:bg-white print:p-0 print:m-0 print:h-auto print:w-auto">
          <div className="bg-white w-full max-w-5xl h-full md:h-[90vh] md:rounded-[3rem] shadow-2xl flex flex-col md:flex-row overflow-hidden border border-white/20 relative print:shadow-none print:border-none print:h-auto print:w-auto print:overflow-visible print:block">
            <button
              onClick={() => setPrintData(null)}
              className="absolute top-6 print:hidden right-6 p-3 bg-white/80 backdrop-blur-md rounded-full shadow-xl text-slate-400 hover:text-rose-500 hover:scale-110 transition-all z-[110] hidden md:flex items-center justify-center border border-slate-100"
            >
              <X size={24} />
            </button>

            {/* Preview Area */}
            <div className="flex-1 bg-slate-50 p-4 md:p-8 overflow-y-auto custom-scrollbar flex flex-col items-center print:p-0 print:m-0 print:bg-white print:overflow-visible print:h-auto">
              <div className="md:hidden flex justify-between items-center w-full mb-4 px-2 print:hidden">
                <h3 className="font-black text-slate-800 uppercase tracking-tighter text-lg">
                  Invoice Preview
                </h3>
                <button
                  onClick={() => setPrintData(null)}
                  className="p-2 bg-white rounded-full print:hidden shadow-sm text-slate-400"
                >
                  <X size={20} />
                </button>
              </div>

              <div
                className={`bg-white shadow-2xl transition-all duration-500 overflow-visible print:shadow-none print:p-0 print:m-0 print:scale-100 print:w-auto print:max-w-none print:mb-0 print:origin-top-left ${invoiceFormat === "thermal" ? "rounded-2xl md:rounded-[2rem] p-6 md:p-10 max-w-[85mm] w-full" : "w-[210mm] min-h-[297mm] scale-[0.45] md:scale-[0.55] lg:scale-[0.75] origin-top mb-[-120px] md:mb-[-150px] lg:mb-[-100px]"}`}
              >
                {invoiceFormat === "thermal" ? (
                  <PrintableInvoice
                    sale={printData || {
                      customerName: customerName || "Cash Sale",
                      customerPhone,
                      customerAddress,
                      customerGSTIN,
                      customerState,
                      customerStateCode,
                      items: cart.map(i => ({
                        ...i,
                        taxRate: i.gstRate,
                        taxAmount: i.gstRate ? (i.quantity * i.sellingPrice * i.gstRate) / (100 + i.gstRate) : 0
                      })),
                      additionalItems,
                      customItems: customItems.map(i => {
                        const gst = Number(i.gstRate !== undefined ? i.gstRate : i.taxRate) || 0;
                        const lineTotal = (Number(i.quantity) || 1) * (Number(i.price) || 0);
                        return {
                          ...i,
                          price: Number(i.price) || 0,
                          quantity: Number(i.quantity) || 1,
                          taxRate: gst,
                          gstRate: gst,
                          taxAmount: gst > 0 ? (lineTotal * gst) / (100 + gst) : 0,
                          hsnCode: i.hsnCode || "",
                          isTaxInclusive: i.isTaxInclusive !== false,
                          basePrice: i.basePrice ? Number(i.basePrice) : Number(i.price)
                        };
                      }),
                      totalAmount: grandTotal,
                      amountPaid: Number(amountReceived) || 0,
                      balanceDue: grandTotal - (Number(amountReceived) || 0),
                      previousBalance: printData?.previousBalance ?? customerPreviousDue,
                      roundOffAmount: roundOffAmount,
                      specialDiscount: specialDiscAmt,
                      specialDiscountPercent: Number(specialDiscountPercent) || 0,
                      specialDiscountLabel: specialDiscountLabel.trim(),
                      paymentMode,
                      date: date || new Date().toISOString(),
                      invoiceNumber: "PREVIEW",
                    }}
                    businessName={user?.companyName || "BillScale"}
                    ownerName={user?.name}
                    companyLogo={user?.logoUrl || (user?.tenantId as any)?.logoUrl}
                    companyEmail={user?.billingEmail || (user?.tenantId as any)?.billingEmail}
                    companyAddress={user?.billingAddress || (user?.tenantId as any)?.billingAddress}
                    companyPhone={user?.phone || (user?.tenantId as any)?.phone}
                    signature={user?.signature || (user?.tenantId as any)?.signature}
                    upiId={showQRCode ? (user?.upiId || (user?.tenantId as any)?.upiId) : undefined}
                    changeAmount={changeAmount !== null && changeAmount > 0 ? changeAmount : undefined}
                    roundOffAmount={printData?.roundOffAmount ?? roundOffAmount}
                    isPreview={true}
                  />
                ) : invoiceFormat === "gst" ? (
                  <GSTInvoice
                    sale={printData || {
                      customerName: customerName || "Cash Sale",
                      customerPhone,
                      customerAddress,
                      customerGSTIN,
                      customerState,
                      customerStateCode,
                      items: cart.map(i => ({
                        ...i,
                        taxRate: i.gstRate,
                        taxAmount: i.gstRate ? (i.quantity * i.sellingPrice * i.gstRate) / (100 + i.gstRate) : 0
                      })),
                      additionalItems,
                      customItems: customItems.map(i => {
                        const gst = Number(i.gstRate !== undefined ? i.gstRate : i.taxRate) || 0;
                        const lineTotal = (Number(i.quantity) || 1) * (Number(i.price) || 0);
                        return {
                          ...i,
                          price: Number(i.price) || 0,
                          quantity: Number(i.quantity) || 1,
                          taxRate: gst,
                          gstRate: gst,
                          taxAmount: gst > 0 ? (lineTotal * gst) / (100 + gst) : 0,
                          hsnCode: i.hsnCode || "",
                          isTaxInclusive: i.isTaxInclusive !== false,
                          basePrice: i.basePrice ? Number(i.basePrice) : Number(i.price)
                        };
                      }),
                      totalAmount: grandTotal,
                      amountPaid: Number(amountReceived) || 0,
                      balanceDue: grandTotal - (Number(amountReceived) || 0),
                      previousBalance: printData?.previousBalance ?? customerPreviousDue,
                      roundOffAmount: roundOffAmount,
                      specialDiscount: specialDiscAmt,
                      specialDiscountPercent: Number(specialDiscountPercent) || 0,
                      specialDiscountLabel: specialDiscountLabel.trim(),
                      paymentMode,
                      date: date || new Date().toISOString(),
                      invoiceNumber: "PREVIEW",
                    }}
                    businessName={user?.companyName || "BillScale"}
                    ownerName={user?.name ?? ""}
                    companyLogo={user?.logoUrl || (user?.tenantId as any)?.logoUrl}
                    companyEmail={user?.billingEmail || (user?.tenantId as any)?.billingEmail}
                    companyAddress={user?.billingAddress || (user?.tenantId as any)?.billingAddress}
                    companyPhone={user?.phone || (user?.tenantId as any)?.phone}
                    signature={user?.signature || (user?.tenantId as any)?.signature}
                    upiId={showQRCode ? (user?.upiId || (user?.tenantId as any)?.upiId) : undefined}
                    gstin={user?.gstin || (user?.tenantId as any)?.gstin}
                    pan={user?.pan || (user?.tenantId as any)?.pan}
                    stateName={user?.stateName || (user?.tenantId as any)?.stateName}
                    stateCode={user?.stateCode || (user?.tenantId as any)?.stateCode}
                    isPreview={true}
                  />
                ) : (
                  <A4Invoice
                    sale={printData || {
                      customerName: customerName || "Cash Sale",
                      customerPhone,
                      customerAddress,
                      customerGSTIN,
                      customerState,
                      customerStateCode,
                      items: cart.map(i => ({
                        ...i,
                        taxRate: i.gstRate,
                        taxAmount: i.gstRate ? (i.quantity * i.sellingPrice * i.gstRate) / (100 + i.gstRate) : 0
                      })),
                      additionalItems,
                      customItems: customItems.map(i => {
                        const gst = Number(i.gstRate !== undefined ? i.gstRate : i.taxRate) || 0;
                        const lineTotal = (Number(i.quantity) || 1) * (Number(i.price) || 0);
                        return {
                          ...i,
                          price: Number(i.price) || 0,
                          quantity: Number(i.quantity) || 1,
                          taxRate: gst,
                          gstRate: gst,
                          taxAmount: gst > 0 ? (lineTotal * gst) / (100 + gst) : 0,
                          hsnCode: i.hsnCode || "",
                          isTaxInclusive: i.isTaxInclusive !== false,
                          basePrice: i.basePrice ? Number(i.basePrice) : Number(i.price)
                        };
                      }),
                      totalAmount: grandTotal,
                      amountPaid: Number(amountReceived) || 0,
                      balanceDue: grandTotal - (Number(amountReceived) || 0),
                      previousBalance: printData?.previousBalance ?? customerPreviousDue,
                      roundOffAmount: roundOffAmount,
                      specialDiscount: specialDiscAmt,
                      specialDiscountPercent: Number(specialDiscountPercent) || 0,
                      specialDiscountLabel: specialDiscountLabel.trim(),
                      paymentMode,
                      date: date || new Date().toISOString(),
                      invoiceNumber: "PREVIEW",
                    }}
                    businessName={user?.companyName || "BillScale"}
                    ownerName={user?.name ?? ""}
                    companyLogo={user?.logoUrl || (user?.tenantId as any)?.logoUrl}
                    companyEmail={user?.billingEmail || (user?.tenantId as any)?.billingEmail}
                    companyAddress={user?.billingAddress || (user?.tenantId as any)?.billingAddress}
                    companyPhone={user?.phone || (user?.tenantId as any)?.phone}
                    signature={user?.signature || (user?.tenantId as any)?.signature}
                    upiId={showQRCode ? (user?.upiId || (user?.tenantId as any)?.upiId) : undefined}
                    gstin={user?.gstin || (user?.tenantId as any)?.gstin}
                    pan={user?.pan || (user?.tenantId as any)?.pan}
                    stateName={user?.stateName || (user?.tenantId as any)?.stateName}
                    stateCode={user?.stateCode || (user?.tenantId as any)?.stateCode}
                    isPreview={true}
                  />
                )}
              </div>
              <style>{`
                @media print {
                    @page { 
                      ${invoiceFormat === "thermal" ? "margin: 0 !important;" : "size: A4; margin: 0 !important;"}
                    }
                    html, body {
                      height: auto !important;
                      overflow: visible !important;
                      margin: 0 !important;
                      padding: 0 !important;
                      background: white !important;
                    }
                    body { 
                      -webkit-print-color-adjust: exact !important; 
                      print-color-adjust: exact !important;
                      image-rendering: crisp-edges;
                      text-rendering: optimizeLegibility;
                    }
                    .no-print { display: none !important; }
                }
              `}</style>
            </div>

            {/* Actions Side/Bottom Panel */}
            <div className="w-full md:w-[400px] bg-white p-8 md:p-12 flex flex-col justify-between border-t md:border-t-0 md:border-l border-slate-100 print:hidden">
              <div className="hidden md:block">
                <div className="w-16 h-16 bg-primary-50 text-primary-600 rounded-3xl flex items-center justify-center mb-6 shadow-inner">
                  <Receipt size={32} />
                </div>
                <h3 className="text-2xl font-black text-slate-800 tracking-tight mb-1">
                  {t("billing.invoice_actions")}
                </h3>
                <p className="text-slate-400 font-medium mb-8 text-sm">
                  Managing Invoice #{printData.invoiceNumber}
                </p>
              </div>

              <div className="space-y-6">
                {/* Format Switcher */}
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3 ml-1">
                    Print Format
                  </label>
                  <div className="bg-slate-50 p-1.5 rounded-2xl flex gap-1.5">
                    <button
                      onClick={() => setInvoiceFormat("thermal")}
                      className={`flex-1 py-3 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${invoiceFormat === "thermal" ? "bg-white text-primary-600 shadow-md" : "text-slate-400 hover:text-slate-600"}`}
                    >
                      {t("billing.thermal_format")}
                    </button>
                    <button
                      onClick={() => setInvoiceFormat("modern")}
                      className={`flex-1 py-3 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${invoiceFormat === "modern" ? "bg-white text-primary-600 shadow-md" : "text-slate-400 hover:text-slate-600"}`}
                    >
                      {t("billing.a4_format")}
                    </button>
                    <button
                      onClick={() => setInvoiceFormat("gst")}
                      className={`flex-1 py-3 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${invoiceFormat === "gst" ? "bg-white text-primary-600 shadow-md" : "text-slate-400 hover:text-slate-600"}`}
                    >
                      GST (A4)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  {can('sales', 'edit') &&
                    printData.status !== 'returned' &&
                    printData.returnStatus !== 'full' &&
                    ((printData.items?.length || 0) > 0 || (printData.customItems?.length || 0) > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = printData;
                          setPrintData(null);
                          openReturnModal(target);
                        }}
                        className="w-full py-4 bg-purple-50 text-purple-700 rounded-[1.5rem] font-black uppercase tracking-widest text-xs hover:bg-purple-100 transition-all flex items-center justify-center gap-3 border border-purple-200 shadow-sm"
                      >
                        <RotateCcw size={18} /> Return Items / Credit Note
                      </button>
                    )}
                  {can('sales', 'edit') && (!printData.returnStatus || printData.returnStatus === 'none') && (
                    <button
                      type="button"
                      onClick={() => {
                        handleEdit(printData);
                        setPrintData(null);
                      }}
                      className="w-full py-4 bg-amber-50 text-amber-600 rounded-[1.5rem] font-black uppercase tracking-widest text-xs hover:bg-amber-100 transition-all flex items-center justify-center gap-3 border border-amber-200 shadow-sm"
                    >
                      <Edit size={18} /> {t("common.edit")} Bill
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      const btn = e.currentTarget;
                      btn.disabled = true;
                      window.print();
                      setTimeout(() => btn.disabled = false, 2000);
                    }}
                    className="w-full py-4 bg-accent-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-accent-600/30 hover:bg-accent-700 transition-all flex items-center justify-center gap-3 active:scale-95 disabled:opacity-50"
                  >
                    <Printer size={18} /> {t("billing.print_now")}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWhatsAppShare(printData)}
                    className="w-full py-4 bg-emerald-500 text-white rounded-[1.5rem] font-black uppercase tracking-widest text-xs shadow-xl shadow-emerald-100 hover:bg-emerald-600 transition-all flex items-center justify-center gap-3 active:scale-95"
                  >
                    <MessageCircle size={18} fill="currentColor" />{" "}
                    {t("billing.whatsapp_share")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      generateInvoice(
                        printData,
                        user?.companyName || "Business",
                        user?.name || "Admin",
                        user?.logoUrl || (user?.tenantId as any)?.logoUrl,
                        user?.billingAddress || (user?.tenantId as any)?.billingAddress,
                        user?.phone || (user?.tenantId as any)?.phone,
                        user?.billingEmail || (user?.tenantId as any)?.billingEmail,
                        user?.signature || (user?.tenantId as any)?.signature,
                        showQRCode ? (user?.upiId || (user?.tenantId as any)?.upiId) : undefined,
                        user?.gstin || (user?.tenantId as any)?.gstin,
                        user?.pan || (user?.tenantId as any)?.pan,
                        user?.stateName || (user?.tenantId as any)?.stateName,
                        user?.stateCode || (user?.tenantId as any)?.stateCode
                      )
                    }
                    className="w-full py-4 bg-slate-50 text-slate-600 rounded-[1.5rem] font-black uppercase tracking-widest text-xs hover:bg-slate-100 transition-all flex items-center justify-center gap-3 border border-slate-200 shadow-sm"
                  >
                    <Download size={18} /> Download PDF
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPrintData(null);
                }}
                className="w-full py-4 text-slate-400 hover:text-rose-500 font-black uppercase tracking-[0.2em] text-[10px] transition-all mt-8"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Items Add Modal */}
      {itemsModalMode !== null && (
        <div className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="bg-white w-full max-w-6xl rounded-none sm:rounded-3xl shadow-2xl animate-in fade-in zoom-in duration-200 flex flex-col h-[100dvh] sm:h-auto sm:max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 sm:py-5 bg-navy-900 text-white shrink-0">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={tryCloseItemsModal}
                  className="p-2 bg-navy-800 hover:bg-navy-700 rounded-xl text-white transition-all"
                >
                  <ArrowLeft size={18} />
                </button>
                <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                  Add Items to Bill
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsScannerOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-accent-600 hover:bg-accent-700 text-white rounded-xl text-xs font-black uppercase tracking-widest shadow-md shadow-accent-600/25"
              >
                <Scan size={14} /> Scan
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 shrink-0">
              <div className="relative">
                <Search
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  size={18}
                />
                <input
                  data-barcode-input="true"
                  type="text"
                  placeholder="Search by Item / Barcode..."
                  className="w-full bg-slate-50 border-none rounded-2xl py-3 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-primary-500 transition-all"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const q = itemSearch.trim();
                      if (!q) return;

                      // If matching items found, immediately add/increment the top matching item
                      if (displayItems.length > 0 && matchingCount > 0 && displayItems[0]) {
                        const topMatch = displayItems[0];
                        const pid = topMatch._id!;
                        const isSub = Boolean(topMatch.hasSubUnit && topMatch.subUnitBarcode?.trim() === q);
                        if (topMatch.barcode && topMatch.barcode.trim()) {
                          barcodeLocalMap.current.set(topMatch.barcode.trim(), topMatch);
                        }
                        if (topMatch.subUnitBarcode && topMatch.subUnitBarcode.trim()) {
                          barcodeLocalMap.current.set(topMatch.subUnitBarcode.trim(), topMatch);
                        }
                        setScannedProducts((prev) => {
                          const others = prev.filter((p) => p._id !== pid);
                          return [topMatch, ...others];
                        });
                        setItemQtyMap((prev) => ({
                          ...prev,
                          [pid]: (Number(prev[pid] || 0) + 1).toString(),
                        }));
                        setItemUnitMap((prev) => ({
                          ...prev,
                          [pid]: isSub ? 'subunit' : 'unit',
                        }));
                        setItemPriceMap((prev) => ({
                          ...prev,
                          [pid]: isSub ? (topMatch.subUnitSalePrice || topMatch.pricePerUnit).toString() : topMatch.pricePerUnit.toString(),
                        }));
                        setSelectedProducts((prev) => ({
                          ...prev,
                          [pid]: topMatch,
                        }));
                        setItemSearch("");
                        showToast(`${topMatch.name} added (+1)`, "success");
                      } else {
                        handleScan(q);
                      }
                    }
                  }}
                  autoFocus
                />
                {itemSearch && (
                  <button
                    onClick={() => setItemSearch("")}
                    className="absolute right-4 top-1/2 -translate-y-1/2 p-1.5 bg-slate-200 text-slate-600 rounded-full hover:bg-slate-300 transition-all z-20"
                    type="button"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar">
              <table className="w-full text-left">
                <thead className="sticky top-0 z-10 bg-white border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4 text-[10px] font-black uppercase text-slate-400 tracking-widest w-[400px]">
                      Item Name
                    </th>
                    <th className="px-4 py-3 text-[10px] font-black uppercase text-slate-400 tracking-widest">
                      Stock
                    </th>
                    <th className="px-4 py-3 text-[10px] font-black uppercase text-slate-400 tracking-widest">
                      MRP
                    </th>
                    <th className="px-4 py-3 text-[10px] font-black uppercase text-slate-400 tracking-widest w-[110px]">
                      Unit
                    </th>
                    <th className="px-4 py-3 text-[10px] font-black uppercase text-slate-400 tracking-widest">
                      Sale Price
                    </th>
                    <th className="px-4 py-3 text-[10px] font-black uppercase text-slate-400 tracking-widest w-28">
                      Qty
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {displayItems.map((p, index) => {
                    const isLastProduct = index === displayItems.length - 1;
                    const hasActiveSearch = Boolean(itemSearch.trim());
                    const showSearchResultsHeader = hasActiveSearch && index === 0 && matchingCount > 0;
                    const showAddedSectionHeader = hasActiveSearch && index === matchingCount && addedCount > 0;

                    return (
                      <React.Fragment key={p._id}>
                        {showSearchResultsHeader && (
                          <tr className="bg-primary-50/80 border-y border-primary-200">
                            <td colSpan={6} className="px-6 py-2 text-[10px] font-black uppercase tracking-wider text-primary-700">
                              🔍 Search Results ({matchingCount})
                            </td>
                          </tr>
                        )}
                        {showAddedSectionHeader && (
                          <tr className="bg-slate-100/90 border-y border-slate-200">
                            <td colSpan={6} className="px-6 py-2 text-[10px] font-black uppercase tracking-wider text-slate-500">
                              ✓ Already Added to Bill ({addedCount})
                            </td>
                          </tr>
                        )}
                        <tr
                          ref={isLastProduct ? lastProductElementRef : null}
                          className={`hover:bg-primary-50/30 transition-colors ${itemQtyMap[p._id!] && Number(itemQtyMap[p._id!]) > 0 ? "bg-emerald-50/30" : ""}`}
                        >
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-800 text-sm">
                            {p.name}
                          </p>
                          <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">
                            {p.unit} · {p.batchNumber || "Default"}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-sm font-black text-slate-600">
                          {p.hasSubUnit && p.subUnitValue ? (
                            <>
                              {Math.floor(Number(p.stock))} <span className="text-[10px] font-bold text-slate-400">{p.unit}</span>
                              {Math.round((Number(p.stock) - Math.floor(Number(p.stock))) * p.subUnitValue) > 0 && (
                                <>
                                  <br/>
                                  {Math.round((Number(p.stock) - Math.floor(Number(p.stock))) * p.subUnitValue)} <span className="text-[10px] font-bold text-slate-400">{p.subUnitName}</span>
                                </>
                              )}
                              <br/>
                              <span className="text-[9px] font-bold text-indigo-400 opacity-80 uppercase tracking-wider">
                                (1 {p.unit} = {p.subUnitValue} {p.subUnitName})
                              </span>
                            </>
                          ) : (
                            Number(p.stock).toFixed(2)
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm font-bold text-slate-500">
                          ₹{itemUnitMap[p._id!] === 'subunit' ? getSubUnitMrp(p) : (p.mrp || 0)}
                        </td>
                        <td className="px-4 py-3">
                          {p.hasSubUnit && p.subUnitValue ? (
                            <select
                              value={itemUnitMap[p._id!] || 'unit'}
                              onChange={(e) => {
                                const val = e.target.value as 'unit' | 'subunit';
                                setItemUnitMap(prev => ({ ...prev, [p._id!]: val }));
                                // Clear custom price so it defaults to the selected unit's price
                                setItemPriceMap(prev => {
                                  const next = { ...prev };
                                  delete next[p._id!];
                                  return next;
                                });
                              }}
                              className="text-[10px] text-indigo-600 font-black uppercase tracking-widest bg-indigo-50 border-none rounded-lg focus:ring-0 px-2 py-1.5 cursor-pointer w-full"
                            >
                              <option value="unit">{p.unit}</option>
                              <option value="subunit">{p.subUnitName}</option>
                            </select>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest">{p.unit}</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            className="w-24 bg-white border border-slate-200 rounded-xl p-2 text-sm font-bold focus:ring-2 focus:ring-primary-500"
                            placeholder={itemUnitMap[p._id!] === 'subunit' ? (p.subUnitSalePrice || (p.pricePerUnit / (p.subUnitValue || 1))).toString() : p.pricePerUnit.toString()}
                            value={itemPriceMap[p._id!] || ""}
                            onChange={(e) =>
                              setItemPriceMap((prev) => ({
                                ...prev,
                                [p._id!]: e.target.value,
                              }))
                            }
                            onWheel={(e) => e.currentTarget.blur()}
                          />
                        </td>
                        <td className="px-4 py-3">
                          {!itemQtyMap[p._id!] ||
                          Number(itemQtyMap[p._id!]) === 0 ? (
                            <button
                              onClick={() => {
                                setItemQtyMap((prev) => ({
                                  ...prev,
                                  [p._id!]: "1",
                                }));
                                const isSub = itemUnitMap[p._id!] === 'subunit';
                                setItemPriceMap((prev) => ({
                                  ...prev,
                                  [p._id!]: isSub ? (p.subUnitSalePrice || p.pricePerUnit).toString() : p.pricePerUnit.toString(),
                                }));
                                setSelectedProducts((prev) => ({
                                  ...prev,
                                  [p._id!]: p,
                                }));
                              }}
                              className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-primary-700 shadow-lg shadow-primary-100 transition-all active:scale-95"
                            >
                              <Plus size={14} /> Add
                            </button>
                          ) : (
                            <div className="flex items-center bg-emerald-50 rounded-xl p-1 border border-emerald-100 w-fit">
                              <button
                                onClick={() =>
                                  setItemQtyMap((prev) => ({
                                    ...prev,
                                    [p._id!]: Math.max(
                                      0,
                                      Number(prev[p._id!]) - 1,
                                    ).toString(),
                                  }))
                                }
                                className="w-8 h-8 flex items-center justify-center bg-white text-emerald-600 rounded-lg shadow-sm hover:bg-emerald-100 transition-all"
                              >
                                -
                              </button>
                              <input
                                  type="number"
                                  step="any"
                                  value={itemQtyMap[p._id!]}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setItemQtyMap((prev) => ({
                                      ...prev,
                                      [p._id!]: val,
                                    }));
                                  }}
                                  onWheel={(e) => e.currentTarget.blur()}
                                  className="w-12 text-center font-black text-emerald-700 text-sm bg-transparent border-none focus:ring-0 p-0"
                                />
                              <button
                                onClick={() => {
                                  const current = Number(itemQtyMap[p._id!]);
                                  if (current < p.stock) {
                                    setItemQtyMap((prev) => ({
                                      ...prev,
                                      [p._id!]: (current + 1).toString(),
                                    }));
                                  } else {
                                    showToast(
                                      `Max stock reached: ${p.stock}`,
                                      "error",
                                    );
                                  }
                                }}
                                className="w-8 h-8 flex items-center justify-center bg-primary-600 text-white rounded-lg shadow-sm hover:bg-primary-700 transition-all"
                              >
                                +
                              </button>
                            </div>
                          )}
                          {Number(itemQtyMap[p._id!] || 0) > p.stock && (
                            <p className="text-[10px] font-black text-rose-600 uppercase tracking-tight mt-1 ml-1">
                              Exceeds Stock
                            </p>
                          )}
                        </td>
                      </tr>
                    </React.Fragment>
                  );
                })}
                </tbody>
              </table>
              {isFetchingNextProductsPage && (
                <div className="flex justify-center p-6">
                  <Loader2
                    className="animate-spin text-primary-600"
                    size={24}
                  />
                </div>
              )}
              {products.length === 0 && !productsLoading && (
                <div className="text-center py-16">
                  <ShoppingCart
                    className="text-slate-200 mx-auto mb-3"
                    size={40}
                  />
                  <p className="text-slate-400 font-medium">No items found</p>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 flex items-center justify-between gap-4 shrink-0">
              <p className="text-xs font-black text-slate-400 uppercase tracking-widest">
                {Object.values(itemQtyMap).filter((q) => Number(q) > 0).length}{" "}
                item(s) selected
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={tryCloseItemsModal}
                  className="px-6 py-3 bg-slate-100 text-slate-600 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-200 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={products.some(
                    (p) => Number(itemQtyMap[p._id!] || 0) > p.stock,
                  )}
                  onClick={addItemsFromModal}
                  className="px-8 py-3 bg-accent-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-accent-700 transition-all shadow-lg shadow-accent-600/30 active:scale-[0.98] disabled:bg-slate-300 disabled:shadow-none"
                >
                  Add Items to Bill
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Customer Modal */}
      {isNewCustomerModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[110] flex items-end justify-center sm:items-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-[3rem] sm:rounded-[3rem] shadow-2xl p-8 animate-in slide-in-from-bottom duration-300">
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-primary-50 text-primary-600 rounded-2xl flex items-center justify-center">
                  <UserPlus size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-800 tracking-tight">
                    New Customer
                  </h3>
                  <p className="text-slate-500 text-xs font-medium">
                    Add to your business contacts
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsNewCustomerModalOpen(false)}
                className="p-3 bg-slate-50 text-slate-400 rounded-2xl hover:bg-rose-50 hover:text-rose-600 transition-all"
              >
                <X size={20} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 px-1">
                  Full Name
                </label>
                <div className="relative">
                  <User
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300"
                    size={18}
                  />
                  <input
                    type="text"
                    className="w-full bg-slate-50 border-none rounded-[1.5rem] py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-primary-500 transition-all"
                    placeholder="Enter customer name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 px-1">
                  Mobile Number (Optional)
                </label>
                <div className="relative">
                  <Phone
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300"
                    size={18}
                  />
                  <input
                    type="text"
                    className="w-full bg-slate-50 border-none rounded-[1.5rem] py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-primary-500 transition-all"
                    placeholder="10-digit mobile number"
                    value={customerPhone}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomerPhone(val);
                      activeCustomerIdRef.current = null;
                      setCustomerId(null);
                      setCustomerPreviousDue(0);
                    }}
                    maxLength={10}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 px-1">
                  Address (Optional)
                </label>
                <div className="relative">
                  <MapPin
                    className="absolute left-4 top-4 text-slate-300"
                    size={18}
                  />
                  <textarea
                    className="w-full bg-slate-50 border-none rounded-[1.5rem] py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-primary-500 transition-all min-h-[100px]"
                    placeholder="Customer location/address"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                  />
                </div>
              </div>
              <button
                onClick={() => {
                  if (!customerName) {
                    showToast("Customer name is required", "error");
                    return;
                  }

                  // Set local state is already done via inputs
                  // Close modal immediately like before
                  setIsNewCustomerModalOpen(false);

                  // Save to DB in background
                  createCustomerMutation.mutate({
                    name: customerName,
                    phone: customerPhone.trim() || "",
                    address: customerAddress.trim() || "",
                  });
                }}
                className="w-full py-4 bg-accent-600 text-white rounded-2xl font-black uppercase tracking-widest text-sm shadow-xl shadow-accent-600/30 hover:bg-accent-700 transition-all mt-4 flex items-center justify-center gap-2"
              >
                Done & Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {isScannerOpen && (
        <BarcodeScanner
          onScan={handleScan}
          onClose={() => setIsScannerOpen(false)}
        />
      )}

      {/* Batch Selection Modal */}
      {matchingProducts.length > 0 && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[115] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl p-8 animate-in zoom-in duration-200 border border-white/20">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-3xl flex items-center justify-center mx-auto mb-4">
                <Filter size={32} />
              </div>
              <h3 className="text-xl font-black text-slate-800 tracking-tight">
                Select Batch
              </h3>
              <p className="text-slate-500 text-sm font-medium">
                Multiple batches found for this barcode
              </p>
            </div>
            <div className="space-y-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
              {matchingProducts.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => {
                    const isSubUnitScan = Boolean(p.hasSubUnit && p.subUnitBarcode === hwScannerInput);
                    
                    const mrp = isSubUnitScan ? getSubUnitMrp(p) : (p.mrp || 0);
                    const sale = isSubUnitScan ? getSubUnitSalePrice(p) : (p.pricePerUnit || 0);
                    const cost = isSubUnitScan ? getSubUnitPurchasePrice(p) : (p.purchasePrice || 0);

                    setCart((prev) => [
                      ...prev,
                      {
                        productId: p._id!,
                        name: p.name,
                        quantity: 1,
                        sellingPrice: sale,
                        originalSellingPrice: sale,
                        discountPercent: (mrp > 0 && sale > 0 && mrp >= sale) ? parseFloat(((1 - sale / mrp) * 100).toFixed(2)) : 0,
                        purchasePrice: cost,
                        mrp: mrp,
                        unit: isSubUnitScan ? (p.subUnitName || 'SubUnit') : p.unit,
                        conversionFactor: isSubUnitScan ? (p.subUnitValue || 1) : 1,
                        hsnCode: p.hsnCode,
                        gstRate: p.gstRate,
                      },
                    ]);
                    showToast(`${p.name} added to bill`, "success");
                    setMatchingProducts([]);
                    setHwScannerInput("");
                  }}
                  className="w-full flex items-center justify-between p-4 rounded-2xl bg-surface hover:bg-accent-50 hover:border-accent-200 border-2 border-transparent transition-all group"
                >
                  <div className="text-left">
                    <p className="font-bold text-navy-900 group-hover:text-accent-700">
                      {p.name}
                    </p>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Batch: {p.batchNumber || "Default"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-accent-600">
                      ₹{p.pricePerUnit.toLocaleString()}
                    </p>
                    <p className="text-[10px] text-slate-400 font-medium">
                      Stock: {p.hasSubUnit && p.subUnitValue ? (
                        <>
                          {Math.floor(Number(p.stock))} {p.unit}
                          {Math.round((Number(p.stock) - Math.floor(Number(p.stock))) * p.subUnitValue) > 0 && (
                            <>, {Math.round((Number(p.stock) - Math.floor(Number(p.stock))) * p.subUnitValue)} {p.subUnitName}</>
                          )}
                          <span className="ml-1 text-navy-600 opacity-80">
                            (1 {p.unit} = {p.subUnitValue} {p.subUnitName})
                          </span>
                        </>
                      ) : (
                        `${Number(p.stock).toFixed(2)} ${p.unit}`
                      )}
                    </p>
                  </div>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setMatchingProducts([])}
              className="w-full mt-6 py-4 bg-slate-100 text-slate-500 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-200 transition-all"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Return Items / Credit Note Modal */}
      {returnModalSale && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[130] flex items-center justify-center p-4 print:hidden">
          <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl p-6 sm:p-8 max-h-[90vh] flex flex-col animate-in zoom-in duration-200">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-2 bg-purple-100 text-purple-700 rounded-xl">
                    <RotateCcw size={18} />
                  </span>
                  <h3 className="text-xl font-black text-slate-800 tracking-tight">
                    Return Items / Issue Credit Note
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Invoice <span className="font-black text-slate-700">{returnModalSale.invoiceNumber}</span> &bull;{" "}
                  {returnModalSale.customerName}
                  {returnModalSale.customerPhone ? ` (${returnModalSale.customerPhone})` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReturnModalSale(null)}
                className="p-2 hover:bg-slate-100 rounded-xl text-slate-400"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmReturn} className="flex-1 overflow-y-auto space-y-5 py-4 pr-1 custom-scrollbar">
              {/* Bill Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Current Bill</p>
                  <p className="text-base font-black text-slate-800">₹{(returnModalSale.totalAmount || 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Paid</p>
                  <p className="text-base font-black text-emerald-600">₹{(returnModalSale.amountPaid || 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Pending Due</p>
                  <p className="text-base font-black text-rose-600">₹{(returnModalSale.balanceDue || 0).toLocaleString()}</p>
                </div>
              </div>

              {/* Quick Select All / Clear */}
              <div className="flex items-center justify-between">
                <p className="text-xs font-black uppercase tracking-widest text-slate-500">
                  Select Return Quantity
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAllReturnItems}
                    className="px-3 py-1.5 bg-purple-50 text-purple-700 hover:bg-purple-100 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all"
                  >
                    Return Full Bill
                  </button>
                  <button
                    type="button"
                    onClick={handleClearReturnItems}
                    className="px-3 py-1.5 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Items Table */}
              <div className="space-y-2.5">
                {(returnModalSale.items || []).map((item, idx) => {
                  const pName =
                    item.productId && typeof item.productId === "object"
                      ? (item.productId as any).name
                      : "Product";
                  const maxQty = Number(item.quantity) || 0;
                  const retQty = Math.min(maxQty, Math.max(0, Number(returnItemQtys[idx]) || 0));
                  return (
                    <div
                      key={`inv-${idx}`}
                      className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        retQty > 0 ? "bg-purple-50/50 border-purple-200" : "bg-white border-slate-100"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-800 text-sm truncate">{pName}</p>
                        <p className="text-xs text-slate-500 font-medium">
                          Billed: <span className="font-bold text-slate-700">{maxQty} {item.unit}</span> @ ₹{item.sellingPrice}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max={maxQty}
                            step="any"
                            placeholder="0"
                            value={returnItemQtys[idx] ?? ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "" || (Number(val) >= 0 && Number(val) <= maxQty)) {
                                setReturnItemQtys((prev) => ({ ...prev, [idx]: val }));
                              } else if (Number(val) > maxQty) {
                                setReturnItemQtys((prev) => ({ ...prev, [idx]: String(maxQty) }));
                              }
                            }}
                            className="w-24 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-black text-slate-800 text-center focus:ring-2 focus:ring-purple-500"
                          />
                          <button
                            type="button"
                            onClick={() => setReturnItemQtys((prev) => ({ ...prev, [idx]: String(maxQty) }))}
                            className="px-2.5 py-2 bg-slate-100 hover:bg-purple-100 text-slate-600 hover:text-purple-700 rounded-xl text-[10px] font-black uppercase"
                          >
                            Max
                          </button>
                        </div>
                        <div className="w-24 text-right">
                          <p className="text-sm font-black text-purple-700">
                            ₹{(retQty * Number(item.sellingPrice || 0)).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {(returnModalSale.customItems || []).map((ci, idx) => {
                  const maxQty = Number(ci.quantity) || 0;
                  const retQty = Math.min(maxQty, Math.max(0, Number(returnCustomQtys[idx]) || 0));
                  return (
                    <div
                      key={`custom-${idx}`}
                      className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        retQty > 0 ? "bg-purple-50/50 border-purple-200" : "bg-white border-slate-100"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-800 text-sm truncate">
                          {ci.name} <span className="text-[10px] text-blue-600 font-black uppercase">(Direct)</span>
                        </p>
                        <p className="text-xs text-slate-500 font-medium">
                          Billed: <span className="font-bold text-slate-700">{maxQty}</span> @ ₹{ci.price}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max={maxQty}
                            step="any"
                            placeholder="0"
                            value={returnCustomQtys[idx] ?? ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "" || (Number(val) >= 0 && Number(val) <= maxQty)) {
                                setReturnCustomQtys((prev) => ({ ...prev, [idx]: val }));
                              } else if (Number(val) > maxQty) {
                                setReturnCustomQtys((prev) => ({ ...prev, [idx]: String(maxQty) }));
                              }
                            }}
                            className="w-24 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-black text-slate-800 text-center focus:ring-2 focus:ring-purple-500"
                          />
                          <button
                            type="button"
                            onClick={() => setReturnCustomQtys((prev) => ({ ...prev, [idx]: String(maxQty) }))}
                            className="px-2.5 py-2 bg-slate-100 hover:bg-purple-100 text-slate-600 hover:text-purple-700 rounded-xl text-[10px] font-black uppercase"
                          >
                            Max
                          </button>
                        </div>
                        <div className="w-24 text-right">
                          <p className="text-sm font-black text-purple-700">
                            ₹{(retQty * Number(ci.price || 0)).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Refund Summary & Mode */}
              <div className="bg-purple-50/70 border border-purple-100 rounded-2xl p-4 space-y-3">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span>Returned Items Value</span>
                  <span>₹{returnCalc.grossReturn.toLocaleString()}</span>
                </div>
                {returnCalc.discountAdj > 0 && (
                  <div className="flex justify-between text-xs font-bold text-amber-700">
                    <span>Proportional Special Discount Adjusted</span>
                    <span>-₹{returnCalc.discountAdj.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-black text-purple-900 pt-2 border-t border-purple-200">
                  <span>Net Return Value</span>
                  <span>₹{returnCalc.netReturn.toLocaleString()}</span>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="bg-white rounded-xl p-3 border border-purple-100">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Pending Due Reduced
                    </p>
                    <p className="text-base font-black text-rose-600">
                      ₹{returnCalc.dueReduced.toLocaleString()}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-purple-100">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      {returnRefundMode === "credit_adjustment" ? "Customer Credit (Jama)" : "Refund to Customer"}
                    </p>
                    <p className="text-base font-black text-emerald-600">
                      ₹{returnCalc.excessAfterDue.toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>

              {returnCalc.excessAfterDue > 0 && (
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                    Refund Mode
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {[
                      { id: "cash", label: "Cash" },
                      { id: "upi", label: "UPI" },
                      { id: "card", label: "Card" },
                      { id: "bank_transfer", label: "Bank" },
                      { id: "credit_adjustment", label: "Jama (Credit)", disabled: !returnModalSale.customerId },
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        disabled={mode.disabled}
                        onClick={() => setReturnRefundMode(mode.id as any)}
                        title={mode.disabled ? "Customer account needed for Jama credit" : ""}
                        className={`py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider border transition-all ${
                          returnRefundMode === mode.id
                            ? "bg-purple-600 text-white border-purple-600 shadow-sm"
                            : mode.disabled
                            ? "bg-slate-100 text-slate-300 border-slate-100 cursor-not-allowed"
                            : "bg-white text-slate-600 border-slate-200 hover:border-purple-300"
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                  Return Reason (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Damaged item, wrong size, customer changed mind..."
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 focus:ring-2 focus:ring-purple-500"
                />
              </div>

              {/* Previous Returns on this bill */}
              {saleReturnsList.filter((r) => r.saleId === returnModalSale._id).length > 0 && (
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                    Previous Returns on {returnModalSale.invoiceNumber}
                  </p>
                  {saleReturnsList
                    .filter((r) => r.saleId === returnModalSale._id)
                    .map((r) => (
                      <div key={r._id} className="flex items-center justify-between text-xs bg-white p-2.5 rounded-xl border border-slate-100">
                        <div>
                          <span className="font-black text-purple-700">{r.creditNoteNumber}</span>
                          <span className="text-slate-400 ml-2">
                            {format(new Date(r.returnDate || r.createdAt), "dd MMM yy")}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-black text-slate-800">₹{r.totalReturnAmount.toLocaleString()}</span>
                          <button
                            type="button"
                            onClick={() => downloadCreditNotePDF(r)}
                            className="text-purple-600 hover:underline font-bold"
                          >
                            PDF
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReturnModalSale(null)}
                  className="flex-1 py-3.5 bg-slate-100 text-slate-600 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-200 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!returnCalc.hasSelection || processReturnMutation.isPending}
                  className="flex-1 py-3.5 bg-purple-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-purple-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-purple-100"
                >
                  {processReturnMutation.isPending ? (
                    <Loader2 className="animate-spin" size={16} />
                  ) : (
                    <RotateCcw size={16} />
                  )}
                  Confirm Return (₹{returnCalc.netReturn.toLocaleString()})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Credit Notes History Modal */}
      {isCreditNotesModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[130] flex items-center justify-center p-4 print:hidden">
          <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl p-6 sm:p-8 max-h-[90vh] flex flex-col animate-in zoom-in duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <span className="p-2.5 bg-purple-100 text-purple-700 rounded-xl">
                  <FileText size={20} />
                </span>
                <div>
                  <h3 className="text-xl font-black text-slate-800 tracking-tight">
                    Credit Notes &amp; Sales Returns
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    All full and partial item returns with stock &amp; profit adjustments
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreditNotesModalOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-xl text-slate-400"
              >
                <X size={20} />
              </button>
            </div>

            <div className="py-4">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                <input
                  type="text"
                  placeholder="Search by Credit Note #, Invoice #, Customer name or phone..."
                  value={creditNoteSearch}
                  onChange={(e) => setCreditNoteSearch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1 custom-scrollbar">
              {isLoadingReturns ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="animate-spin text-purple-600" size={28} />
                </div>
              ) : saleReturnsList.length === 0 ? (
                <div className="text-center py-16 text-slate-400">
                  <RotateCcw className="mx-auto mb-3 opacity-40" size={36} />
                  <p className="font-bold text-sm">No sales returns / credit notes found</p>
                </div>
              ) : (
                saleReturnsList.map((cn) => (
                  <div
                    key={cn._id}
                    className="p-4 rounded-2xl border border-slate-100 bg-slate-50/60 hover:bg-white hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 bg-purple-100 text-purple-700 rounded-lg text-xs font-black">
                          {cn.creditNoteNumber}
                        </span>
                        <span className="text-xs font-bold text-slate-500">
                          against {cn.invoiceNumber}
                        </span>
                        <span className="text-xs text-slate-400">
                          &bull; {format(new Date(cn.returnDate || cn.createdAt), "dd MMM yyyy, hh:mm a")}
                        </span>
                      </div>
                      <p className="font-bold text-slate-800 text-sm">
                        {cn.customerName}
                        {cn.customerPhone ? ` (${cn.customerPhone})` : ""}
                      </p>
                      <p className="text-xs text-slate-500">
                        {(cn.items || []).map((i) => `${i.productName || "Item"} (${i.quantity} ${i.unit})`).concat(
                          (cn.customItems || []).map((ci) => `${ci.name} (${ci.quantity})`)
                        ).join(", ")}
                      </p>
                      {cn.reason && (
                        <p className="text-[11px] text-slate-400 italic">Reason: {cn.reason}</p>
                      )}
                    </div>
                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="text-right">
                        <p className="text-base font-black text-purple-700">
                          ₹{cn.totalReturnAmount.toLocaleString()}
                        </p>
                        <p className="text-[10px] font-bold text-slate-500 uppercase">
                          {cn.dueReduced > 0 ? `Due -₹${cn.dueReduced.toLocaleString()} ` : ""}
                          {cn.cashRefunded > 0 ? `Refund (${cn.refundMode}) ₹${cn.cashRefunded.toLocaleString()}` : ""}
                          {cn.refundMode === "credit_adjustment" && cn.totalReturnAmount - cn.dueReduced > 0
                            ? `Jama ₹${(cn.totalReturnAmount - cn.dueReduced).toLocaleString()}`
                            : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadCreditNotePDF(cn)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-purple-200 text-purple-700 hover:bg-purple-600 hover:text-white rounded-xl text-xs font-black uppercase transition-all"
                      >
                        <Download size={14} /> PDF
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Credit Note Issued Confirmation Modal */}
      {activeCreditNote && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[140] flex items-center justify-center p-4 print:hidden">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl p-6 sm:p-8 text-center animate-in zoom-in duration-200 space-y-4">
            <div className="w-14 h-14 bg-purple-100 text-purple-700 rounded-2xl flex items-center justify-center mx-auto">
              <CheckCircle2 size={28} />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-purple-600">
                Credit Note Issued
              </p>
              <h3 className="text-2xl font-black text-slate-800 mt-1">
                {activeCreditNote.creditNoteNumber}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Against {activeCreditNote.invoiceNumber} &bull; Stock, Sales &amp; Profit updated
              </p>
            </div>
            <div className="bg-slate-50 rounded-2xl p-4 space-y-2 text-left text-xs font-bold">
              <div className="flex justify-between text-slate-700">
                <span>Total Return Value</span>
                <span className="font-black text-purple-700">₹{activeCreditNote.totalReturnAmount.toLocaleString()}</span>
              </div>
              {activeCreditNote.dueReduced > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Pending Due Reduced</span>
                  <span className="text-rose-600">₹{activeCreditNote.dueReduced.toLocaleString()}</span>
                </div>
              )}
              {activeCreditNote.cashRefunded > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Refunded ({activeCreditNote.refundMode.toUpperCase()})</span>
                  <span className="text-emerald-600">₹{activeCreditNote.cashRefunded.toLocaleString()}</span>
                </div>
              )}
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => downloadCreditNotePDF(activeCreditNote)}
                className="flex-1 py-3 bg-purple-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-purple-700 flex items-center justify-center gap-2"
              >
                <Download size={15} /> Credit Note PDF
              </button>
              <button
                type="button"
                onClick={() => setActiveCreditNote(null)}
                className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-200"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Sales;
