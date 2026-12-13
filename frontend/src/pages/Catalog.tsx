import React, { useState, useEffect } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ShoppingCart, MessageCircle, Phone, MapPin, Search, Package, IndianRupee, Loader2, Plus, Minus, Trash2, X, Share2, Check, CreditCard, CheckCircle2, Sparkles, Truck, Instagram, Facebook, Twitter, Youtube, Globe, Star } from "lucide-react";
import { createPortal } from "react-dom";
import { Helmet } from "react-helmet-async";
import { formatWhatsAppPhone, getWhatsAppShareUrl, formatSocialUrl, buildCatalogItemShareMessage, type SocialLinks } from "../utils/whatsapp";

interface CatalogProduct {
  _id: string;
  name: string;
  pricePerUnit: number;
  mrp: number;
  unit: string;
  imageUrl?: string;
  category?: string;
  stock: number;
  description?: string;
}

interface CartItem extends CatalogProduct {
  quantity: number;
}

interface CatalogData {
  tenantId?: string;
  slug?: string;
  shopName: string;
  address?: string;
  phone?: string;
  logoUrl?: string;
  socialLinks?: SocialLinks;
  products: CatalogProduct[];
  paymentGateway?: {
    provider: string;
    keyId: string;
    isActive: boolean;
  };
}

interface CatalogProps {
  customDomainMode?: boolean;
}

const Catalog: React.FC<CatalogProps> = ({ customDomainMode = false }) => {
  const { slug, productId: routeProductId } = useParams<{ slug: string; productId?: string }>();
  const [data, setData] = useState<CatalogData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const directItemId = routeProductId || searchParams.get("item") || searchParams.get("product") || searchParams.get("productId");
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("category") || "All");
  const [isCopied, setIsCopied] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<{ orderNumber: string; totalAmount: number; isPaid: boolean; paymentMethod: 'online' | 'cod'; paymentId?: string } | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'online' | 'cod'>('online');
  const [spotlightProduct, setSpotlightProduct] = useState<CatalogProduct | null>(null);
  const [shareModalProduct, setShareModalProduct] = useState<CatalogProduct | null>(null);
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);

  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      if ((window as any).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  useEffect(() => {
    const fetchCatalog = async () => {
      try {
        let res;
        if (customDomainMode) {
          const currentHost = window.location.hostname;
          res = await axios.get('/api/catalog/by-domain/lookup', {
            params: { domain: currentHost },
            headers: { 'x-custom-domain': currentHost }
          });
        } else {
          res = await axios.get(`/api/catalog/${slug}`);
        }
        setData(res.data);
        if (res.data?.paymentGateway?.isActive) {
          setSelectedPaymentMethod('online');
        } else {
          setSelectedPaymentMethod('cod');
        }
      } catch (err: any) {
        setError(err.response?.data?.message || "Catalog not found");
      } finally {
        setLoading(false);
      }
    };
    fetchCatalog();
  }, [slug, customDomainMode]);

  useEffect(() => {
    // Load cart from localStorage
    const cartKey = customDomainMode ? `cart_${window.location.hostname}` : `cart_${slug}`;
    const savedCart = localStorage.getItem(cartKey);
    if (savedCart) {
      try {
        setCart(JSON.parse(savedCart));
      } catch (e) {
        console.error("Failed to parse cart", e);
      }
    }
  }, [slug, customDomainMode]);

  useEffect(() => {
    // Save cart to localStorage
    if (data) {
      const cartKey = customDomainMode ? `cart_${window.location.hostname}` : `cart_${slug}`;
      localStorage.setItem(cartKey, JSON.stringify(cart));
    }
  }, [cart, slug, data, customDomainMode]);

  const getProductShareUrl = (productId: string) => {
    const origin = window.location.origin;
    if (customDomainMode) {
      return `${origin}/?item=${productId}`;
    }
    return `${origin}/catalog/${slug || data?.slug}?item=${productId}`;
  };

  const handleShareProduct = async (product: CatalogProduct) => {
    const itemUrl = getProductShareUrl(product._id);
    const shop = data?.shopName || "Our Store";
    const shareText = buildCatalogItemShareMessage(product, shop, itemUrl);

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${product.name} - ${shop}`,
          text: shareText,
          url: itemUrl,
        });
        return;
      } catch (err: any) {
        if (err.name === 'AbortError') return;
      }
    }

    setShareModalProduct(product);
  };

  useEffect(() => {
    if (data && directItemId) {
      const found = data.products.find(p => p._id === directItemId);
      if (found) {
        setSpotlightProduct(found);
        if (found.category && selectedCategory !== "All" && selectedCategory !== found.category) {
          setSelectedCategory(found.category);
        }
        setTimeout(() => {
          const el = document.getElementById(`product-${directItemId}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 400);
      }
    }
  }, [data, directItemId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-12 h-12 text-accent-600 animate-spin" />
          <p className="text-navy-700 font-bold uppercase tracking-widest text-xs animate-pulse">Loading Catalog...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-6 text-center">
        <div className="max-w-md bg-white p-10 rounded-3xl border border-slate-200/80 shadow-sm">
          <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-3xl flex items-center justify-center mx-auto mb-6">
             <Package size={40} />
          </div>
          <h1 className="text-2xl font-black text-navy-900 mb-2">{error || "Catalog Not Found"}</h1>
          <p className="text-slate-500 mb-4">{ "The shop link you followed might be incorrect or the shop is currently offline." }</p>
        </div>
      </div>
    );
  }

  const categories = ["All", ...Array.from(new Set(data.products.map(p => p.category || "General")))];
  
  const searchLower = (search || "").toLowerCase().trim();
  const filteredProducts = data.products.filter(p => {
    if (!p) return false;
    const matchesSearch = (p.name || "").toLowerCase().includes(searchLower);
    const matchesCategory = selectedCategory === "All" || (p.category || "General") === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const addToCart = (product: CatalogProduct) => {
    setCart(prev => {
      const existing = prev.find(item => item._id === product._id);
      if (existing) {
        return prev.map(item => item._id === product._id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(item => item._id !== productId));
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item._id === productId) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const cartTotal = cart.reduce((sum, item) => sum + (item.pricePerUnit * item.quantity), 0);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handlePlaceOrderWhatsApp = async () => {
    if (cart.length === 0) return;
    if (!customerName.trim()) {
      alert("Please enter your name");
      return;
    }
    if (!customerPhone.trim()) {
      alert("Please enter your phone number");
      return;
    }

    setIsPlacingOrder(true);
    let createdOrder: any = null;
    try {
      const orderPayload = {
        tenantId: data?.tenantId,
        slug: slug || data?.slug,
        domain: customDomainMode ? window.location.hostname : undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        items: cart.map(i => ({ productId: i._id, quantity: i.quantity, name: i.name })),
        paymentMethod: 'online'
      };
      const res = await axios.post('/api/catalog/orders', orderPayload);
      createdOrder = res.data?.order;
    } catch (e) {
      console.error('Order creation in backend failed, continuing to WhatsApp:', e);
    } finally {
      setIsPlacingOrder(false);
    }

    let message = `*NEW ORDER FROM CATALOG*\n`;
    message += `--------------------------\n`;
    if (createdOrder?.orderNumber) {
      message += `*Order #:* ${createdOrder.orderNumber}\n`;
    }
    message += `*Customer:* ${customerName.trim()} (${customerPhone.trim()})\n`;
    if (customerAddress.trim()) {
      message += `*Address:* ${customerAddress.trim()}\n`;
    }
    message += `*Shop:* ${data?.shopName}\n\n`;
    
    cart.forEach((item, index) => {
      message += `${index + 1}. *${item.name}*\n`;
      message += `   Qty: ${item.quantity} ${item.unit}\n`;
      message += `   Price: ₹${item.pricePerUnit} | Total: ₹${item.pricePerUnit * item.quantity}\n\n`;
    });

    message += `--------------------------\n`;
    message += `*GRAND TOTAL: ₹${cartTotal}*\n`;
    message += `--------------------------\n\n`;
    message += `Please confirm my order. Thank you!`;

    const whatsappUrl = getWhatsAppShareUrl(data?.phone, message);
    window.open(whatsappUrl, "_blank");

    if (createdOrder) {
      setOrderSuccess({
        orderNumber: createdOrder.orderNumber,
        totalAmount: cartTotal,
        isPaid: false,
        paymentMethod: 'cod'
      });
      setCart([]);
      setIsCartOpen(false);
    }
  };

  const handlePlaceOrderCOD = async () => {
    if (cart.length === 0) return;
    if (!customerName.trim()) {
      alert("Please enter your name");
      return;
    }
    if (!customerPhone.trim()) {
      alert("Please enter your phone number");
      return;
    }

    setIsPlacingOrder(true);
    try {
      const orderPayload = {
        tenantId: data?.tenantId,
        slug: slug || data?.slug,
        domain: customDomainMode ? window.location.hostname : undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        items: cart.map(i => ({ productId: i._id, quantity: i.quantity, name: i.name })),
        paymentMethod: 'cod'
      };
      const res = await axios.post('/api/catalog/orders', orderPayload);
      const createdOrder = res.data?.order;

      setOrderSuccess({
        orderNumber: createdOrder?.orderNumber || 'ORD',
        totalAmount: cartTotal,
        isPaid: false,
        paymentMethod: 'cod'
      });
      setCart([]);
      setIsCartOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.message || "Failed to place order. Please try again.");
    } finally {
      setIsPlacingOrder(false);
    }
  };

  const handlePayOnline = async () => {
    if (cart.length === 0) return;
    if (!customerName.trim()) {
      alert("Please enter your name");
      return;
    }
    if (!customerPhone.trim()) {
      alert("Please enter your phone number");
      return;
    }

    setIsPlacingOrder(true);
    try {
      const orderPayload = {
        tenantId: data?.tenantId,
        slug: slug || data?.slug,
        domain: customDomainMode ? window.location.hostname : undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        items: cart.map(i => ({ productId: i._id, quantity: i.quantity, name: i.name }))
      };
      const orderRes = await axios.post('/api/catalog/orders', orderPayload);
      const newOrder = orderRes.data.order;

      const isLoaded = await loadRazorpayScript();
      if (!isLoaded) {
        alert("Failed to load Razorpay SDK. Please check your internet connection.");
        setIsPlacingOrder(false);
        return;
      }

      const payRes = await axios.post(`/api/catalog/payment/orders/${newOrder._id}/create`);
      const { razorpayOrderId, amount, keyId } = payRes.data;

      const options = {
        key: keyId,
        amount: amount,
        currency: "INR",
        name: data?.shopName || "Digital Catalog",
        description: `Order #${newOrder.orderNumber}`,
        order_id: razorpayOrderId,
        prefill: {
          name: customerName,
          contact: customerPhone,
        },
        theme: {
          color: "#4f46e5",
        },
        handler: async (response: any) => {
          try {
            await axios.post(`/api/catalog/payment/orders/${newOrder._id}/verify`, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });

            setOrderSuccess({
              orderNumber: newOrder.orderNumber,
              totalAmount: cartTotal,
              isPaid: true,
              paymentMethod: 'online',
              paymentId: response.razorpay_payment_id
            });
            setCart([]);
            setIsCartOpen(false);
          } catch (verErr: any) {
            alert("Payment verification failed. Please contact the store.");
          }
        },
        modal: {
          ondismiss: () => {
            setIsPlacingOrder(false);
          }
        }
      };

      const rzpInstance = new (window as any).Razorpay(options);
      rzpInstance.open();
    } catch (err: any) {
      alert(err.response?.data?.message || "Failed to initiate online payment");
    } finally {
      setIsPlacingOrder(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface pb-20">
      <Helmet>
        <title>
          {spotlightProduct 
            ? `${spotlightProduct.name} (₹${spotlightProduct.pricePerUnit}) - ${data.shopName}` 
            : `${data.shopName} - Digital Catalog`}
        </title>
        <meta 
          name="description" 
          content={spotlightProduct 
            ? `Buy ${spotlightProduct.name} for ₹${spotlightProduct.pricePerUnit} at ${data.shopName}. Order online or via WhatsApp!`
            : `Browse products from ${data.shopName} and place your orders online.`} 
        />
        <meta 
          property="og:title" 
          content={spotlightProduct 
            ? `${spotlightProduct.name} - ₹${spotlightProduct.pricePerUnit} | ${data.shopName}`
            : `${data.shopName} - Digital Catalog`} 
        />
        {spotlightProduct?.imageUrl && (
          <meta property="og:image" content={spotlightProduct.imageUrl} />
        )}
      </Helmet>

      {/* Header */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {data.logoUrl ? (
                <img src={data.logoUrl} alt={data.shopName} className="w-12 h-12 rounded-2xl object-cover shadow-md border border-slate-100" />
              ) : (
                <div className="w-12 h-12 bg-navy-900 rounded-2xl flex items-center justify-center text-accent-400 text-xl font-black shadow-lg">
                  {data.shopName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-lg font-black text-navy-900 truncate leading-tight">{data.shopName}</h1>
                <div className="flex items-center gap-3 text-slate-500 text-[10px] font-bold uppercase tracking-widest mt-0.5">
                  <span className="flex items-center gap-1"><Phone size={10} className="text-accent-600" /> {data.phone || "No Phone"}</span>
                  {data.address && <span className="hidden sm:flex items-center gap-1 truncate"><MapPin size={10} /> {data.address}</span>}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setIsCartOpen(true)}
                className="p-3 bg-navy-900 text-white rounded-2xl hover:bg-accent-600 transition-all shadow-sm active:scale-95 relative"
              >
                <ShoppingCart size={20} />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-accent-600 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white animate-in zoom-in duration-300">
                    {cartCount}
                  </span>
                )}
              </button>
              <a 
                href={`tel:${data.phone}`}
                className="p-3 bg-navy-50 text-navy-900 border border-navy-100 rounded-2xl hover:bg-navy-900 hover:text-white transition-all shadow-sm active:scale-95"
              >
                <Phone size={20} />
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* Hero / Info */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        <div className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 rounded-3xl p-8 md:p-10 text-white shadow-xl shadow-navy-950/20 relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-10 text-accent-500/15 -rotate-12 transform transition-transform group-hover:scale-110 duration-700 pointer-events-none">
             <ShoppingCart size={200} />
          </div>
          <div className="relative z-10">
            <span className="bg-white/10 border border-white/15 text-accent-400 backdrop-blur-md px-3.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest mb-4 inline-block">Welcome to our Catalog</span>
            <h2 className="text-3xl font-black mb-2 leading-tight">Explore Our Digital Showroom</h2>
            <p className="text-navy-200 max-w-lg text-sm font-medium leading-relaxed">
              Browse our latest stock and place orders directly via WhatsApp or online checkout. High quality products at best prices.
            </p>
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 sticky top-[81px] z-20 bg-surface/90 backdrop-blur-md py-2">
        <div className="flex flex-col gap-4">
          <div className="relative group">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-accent-600 transition-colors" size={20} />
            <input
              type="text"
              placeholder="Search products..."
              className="w-full bg-white border border-slate-200/80 rounded-2xl py-4 pl-14 pr-6 text-sm font-bold text-navy-900 shadow-sm focus:border-navy-700 focus:ring-4 focus:ring-navy-900/10 transition-all outline-none"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          
          <div className="flex overflow-x-auto gap-2 pb-2 no-scrollbar items-center">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => {
                  setSelectedCategory(cat);
                  const newParams = new URLSearchParams(searchParams);
                  if (cat === "All") newParams.delete("category");
                  else newParams.set("category", cat);
                  setSearchParams(newParams);
                }}
                className={`px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all ${
                  selectedCategory === cat
                    ? "bg-navy-900 text-white shadow-md"
                    : "bg-white border border-slate-200/80 text-slate-600 hover:bg-navy-50 hover:text-navy-900"
                }`}
              >
                {cat}
              </button>
            ))}
            <div className="w-px h-6 bg-slate-200 mx-1 shrink-0"></div>
            <button
              onClick={() => {
                const url = new URL(window.location.href);
                if (selectedCategory !== "All") {
                  url.searchParams.set("category", selectedCategory);
                } else {
                  url.searchParams.delete("category");
                }
                navigator.clipboard.writeText(url.toString());
                setIsCopied(true);
                setTimeout(() => setIsCopied(false), 2000);
              }}
              className="px-4 py-2.5 rounded-xl bg-accent-50 text-accent-700 border border-accent-100 hover:bg-accent-600 hover:text-white transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ml-1"
              title="Copy link for selected category"
            >
              {isCopied ? <Check size={14} /> : <Share2 size={14} />}
              <span className="text-[10px] font-black uppercase tracking-widest">
                {isCopied ? "Link Copied!" : "Share Category"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Products Grid */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        {filteredProducts.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-200">
             <Package size={48} className="mx-auto text-slate-200 mb-4" />
             <p className="text-slate-400 font-black uppercase tracking-widest text-xs">No products found matching your criteria</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredProducts.map(product => {
              const isHighlighted = spotlightProduct?._id === product._id || directItemId === product._id;
              return (
              <div 
                key={product._id} 
                id={`product-${product._id}`}
                className={`bg-white rounded-3xl border overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 group flex flex-col h-full relative ${
                  isHighlighted ? 'border-accent-500 ring-4 ring-accent-500/20 shadow-xl' : 'border-slate-200/80'
                }`}
              >
                {/* Image Placeholder or Image */}
                <div 
                  onClick={() => setSpotlightProduct(product)}
                  className="aspect-square bg-slate-100 relative overflow-hidden cursor-pointer"
                >
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-300">
                      <Package size={48} strokeWidth={1.5} />
                      <span className="text-[10px] font-black uppercase tracking-widest mt-2">No Image</span>
                    </div>
                  )}
                  <div className="absolute top-4 left-4">
                    <span className="bg-navy-900/90 text-white backdrop-blur-md px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest shadow-sm">
                      {product.category || "General"}
                    </span>
                  </div>
                  {/* Share Direct Item Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleShareProduct(product);
                    }}
                    className="absolute top-4 right-4 w-9 h-9 bg-white/95 backdrop-blur-md text-navy-800 hover:text-accent-600 hover:bg-white rounded-full flex items-center justify-center shadow-md transition-all active:scale-90 z-10"
                    title="Share direct product"
                  >
                    <Share2 size={15} />
                  </button>
                </div>

                <div className="p-6 flex flex-col flex-grow">
                  <div className="mb-4 flex-grow cursor-pointer" onClick={() => setSpotlightProduct(product)}>
                    <h3 className="text-lg font-black text-navy-900 leading-snug mb-1 group-hover:text-accent-600 transition-colors">{product.name}</h3>
                    {product.description && (
                      <p className="text-slate-500 text-xs font-medium line-clamp-2 mb-2 leading-relaxed">{product.description}</p>
                    )}
                    <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest">Available in {product.unit}</p>
                  </div>
                               <div className="flex items-center justify-between mb-6">
                    <div className="flex flex-col">
                      <span className="text-slate-400 text-[10px] line-through font-bold decoration-rose-500/50 decoration-2">₹{product.mrp}</span>
                      <div className="flex items-center gap-1 text-2xl font-black text-navy-900">
                         <IndianRupee size={18} className="text-emerald-600" />
                         {product.pricePerUnit}
                      </div>
                    </div>
                    {product.mrp > product.pricePerUnit && (
                      <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest">
                        {Math.round(((product.mrp - product.pricePerUnit) / product.mrp) * 100)}% Off
                      </div>
                    )}
                  </div>

                  {cart.find(item => item._id === product._id) ? (
                    <div className="flex items-center gap-2 bg-navy-50/70 p-1.5 rounded-2xl border border-navy-100">
                      <button 
                        onClick={() => {
                          const item = cart.find(i => i._id === product._id);
                          if (item?.quantity === 1) removeFromCart(product._id);
                          else updateQuantity(product._id, -1);
                        }}
                        className="w-10 h-10 bg-white text-navy-800 rounded-xl flex items-center justify-center hover:bg-rose-50 hover:text-rose-500 transition-all shadow-sm"
                      >
                        <Minus size={16} />
                      </button>
                      <div className="flex-grow text-center font-black text-navy-900">
                        {cart.find(item => item._id === product._id)?.quantity}
                      </div>
                      <button 
                        onClick={() => updateQuantity(product._id, 1)}
                        className="w-10 h-10 bg-accent-600 text-white rounded-xl flex items-center justify-center hover:bg-accent-700 transition-all shadow-md shadow-accent-600/20"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  ) : product.stock <= 0 ? (
                    <div className="w-full bg-slate-100 text-slate-400 py-4 rounded-2xl flex items-center justify-center gap-2 font-black text-xs uppercase tracking-widest border border-slate-200">
                      Out of Stock
                    </div>
                  ) : (
                    <button
                      onClick={() => addToCart(product)}
                      className="w-full bg-navy-900 hover:bg-accent-600 text-white py-4 rounded-2xl flex items-center justify-center gap-3 font-black text-xs uppercase tracking-widest shadow-sm transition-all active:scale-95"
                    >
                      <ShoppingCart size={18} />
                      Add to Cart
                    </button>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Floating Cart Button (Mobile) */}
      {cartCount > 0 && (
        <div className="fixed bottom-6 right-6 z-40 sm:hidden">
          <button 
            onClick={() => setIsCartOpen(true)}
            className="w-16 h-16 bg-accent-600 text-white rounded-full flex items-center justify-center shadow-2xl shadow-accent-600/30 animate-in slide-in-from-bottom-20 duration-500"
          >
            <ShoppingCart size={24} />
            <span className="absolute -top-1 -right-1 w-6 h-6 bg-navy-900 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white">
              {cartCount}
            </span>
          </button>
        </div>
      )}

      {/* Footer Branding & Social Links */}
      <footer className="mt-20 py-12 bg-white border-t border-slate-100 text-center">
        {data.socialLinks && Object.values(data.socialLinks).some(Boolean) && (
          <div className="mb-6 flex flex-wrap items-center justify-center gap-2.5 max-w-xl mx-auto px-4">
            {data.socialLinks.whatsapp && (
              <a
                href={formatSocialUrl(data.socialLinks.whatsapp, 'whatsapp')}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold transition-all shadow-sm"
              >
                <MessageCircle size={14} /> WhatsApp
              </a>
            )}
            {data.socialLinks.instagram && (
              <a
                href={formatSocialUrl(data.socialLinks.instagram, 'instagram')}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-pink-50 text-pink-600 hover:bg-pink-100 text-xs font-bold transition-all shadow-sm"
              >
                <Instagram size={14} /> Instagram
              </a>
            )}
            {data.socialLinks.facebook && (
              <a
                href={formatSocialUrl(data.socialLinks.facebook, 'facebook')}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-bold transition-all shadow-sm"
              >
                <Facebook size={14} /> Facebook
              </a>
            )}
            {data.socialLinks.website && (
              <a
                href={formatSocialUrl(data.socialLinks.website, 'website')}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-50 text-teal-600 hover:bg-teal-100 text-xs font-bold transition-all shadow-sm"
              >
                <Globe size={14} /> Website
              </a>
            )}
            {data.socialLinks.googleReview && (
              <a
                href={formatSocialUrl(data.socialLinks.googleReview, 'googleReview')}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-bold transition-all shadow-sm"
              >
                <Star size={14} className="fill-amber-500 text-amber-500" /> Google Review
              </a>
            )}
            {data.socialLinks.youtube && (
              <a
                href={formatSocialUrl(data.socialLinks.youtube, 'youtube')}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold transition-all shadow-sm"
              >
                <Youtube size={14} /> YouTube
              </a>
            )}
            {data.socialLinks.twitter && (
              <a
                href={formatSocialUrl(data.socialLinks.twitter, 'twitter')}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 text-xs font-bold transition-all shadow-sm"
              >
                <Twitter size={14} /> Twitter / X
              </a>
            )}
          </div>
        )}
        <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mb-2">Powered by</p>
        <div className="flex items-center justify-center gap-2">
           <div className="w-8 h-8 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center font-black text-sm">B</div>
           <span className="text-navy-900 font-black tracking-tight">BillScale</span>
        </div>
      </footer>

      {/* Order Success Modal */}
      {orderSuccess && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-[2.5rem] p-8 max-w-md w-full shadow-2xl text-center space-y-4 animate-in zoom-in-95 duration-300">
            <div className={`w-16 h-16 rounded-3xl flex items-center justify-center mx-auto shadow-lg ${
              orderSuccess.isPaid
                ? 'bg-emerald-100 text-emerald-600 shadow-emerald-100'
                : 'bg-blue-100 text-blue-600 shadow-blue-100'
            }`}>
              {orderSuccess.isPaid ? <CheckCircle2 size={36} /> : <Truck size={36} />}
            </div>
            <div>
              <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest inline-block mb-2 ${
                orderSuccess.isPaid
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-100 text-amber-800 border border-amber-200'
              }`}>
                {orderSuccess.isPaid ? '💳 Paid Online (Confirmed)' : '🚚 Cash on Delivery'}
              </span>
              <h3 className="text-2xl font-black text-slate-800">
                {orderSuccess.isPaid ? 'Payment Confirmed!' : 'Order Placed!'}
              </h3>
              <p className="text-slate-500 text-xs font-medium mt-1">
                Your order <span className="font-bold text-slate-800">#{orderSuccess.orderNumber}</span> for ₹{orderSuccess.totalAmount} has been received by <span className="font-bold text-slate-800">{data?.shopName}</span>.
              </p>
            </div>
            <div className="p-4 bg-slate-50 rounded-2xl text-xs font-bold text-slate-700 space-y-1 border border-slate-100 text-left">
              <div className="flex justify-between">
                <span className="text-slate-400 font-medium">Payment Mode:</span>
                <span className="text-slate-900">{orderSuccess.isPaid ? 'Online via Razorpay' : 'Cash on Delivery (COD)'}</span>
              </div>
              {orderSuccess.paymentId && (
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">Txn ID:</span>
                  <span className="text-slate-900 font-mono text-[11px]">{orderSuccess.paymentId}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400 font-medium">Total Amount:</span>
                <span className="text-emerald-700 font-black">₹{orderSuccess.totalAmount}</span>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const msg = `Hello ${data?.shopName}, I have placed order #${orderSuccess.orderNumber} for ₹${orderSuccess.totalAmount} (${orderSuccess.isPaid ? 'Paid Online' : 'Cash on Delivery'}). Please confirm delivery.`;
                  window.open(getWhatsAppShareUrl(data?.phone, msg), '_blank');
                }}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-emerald-100 transition-all flex items-center justify-center gap-2 active:scale-95"
              >
                <MessageCircle size={16} />
                Send Receipt on WhatsApp
              </button>

              <button
                onClick={() => setOrderSuccess(null)}
                className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-black text-xs uppercase tracking-widest transition-all active:scale-95"
              >
                Continue Browsing
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Share Catalog Item Modal */}
      {shareModalProduct && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-[2.5rem] p-6 max-w-md w-full shadow-2xl space-y-5 animate-in zoom-in-95 duration-200 relative">
            <button
              onClick={() => setShareModalProduct(null)}
              className="absolute top-5 right-5 w-8 h-8 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-full flex items-center justify-center transition-all"
            >
              <X size={16} />
            </button>
            <div className="flex items-center gap-3">
              {shareModalProduct.imageUrl ? (
                <img src={shareModalProduct.imageUrl} alt={shareModalProduct.name} className="w-16 h-16 rounded-2xl object-cover border border-slate-100 shrink-0" />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                  <Package size={24} />
                </div>
              )}
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-wider text-accent-600 bg-accent-50 border border-accent-100 px-2 py-0.5 rounded-full inline-block mb-1">
                  {shareModalProduct.category || "General"}
                </span>
                <h3 className="font-black text-slate-800 text-base leading-snug truncate">{shareModalProduct.name}</h3>
                <p className="text-xs font-black text-slate-900 mt-0.5">₹{shareModalProduct.pricePerUnit}</p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  const url = getProductShareUrl(shareModalProduct._id);
                  const msg = buildCatalogItemShareMessage(shareModalProduct, data?.shopName || 'Our Store', url);
                  window.open(getWhatsAppShareUrl(null, msg), '_blank');
                  setShareModalProduct(null);
                }}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-100 active:scale-95"
              >
                <MessageCircle size={16} /> Share on WhatsApp
              </button>

              <button
                type="button"
                onClick={() => {
                  const url = getProductShareUrl(shareModalProduct._id);
                  navigator.clipboard.writeText(url);
                  setCopiedItemId(shareModalProduct._id);
                  setTimeout(() => setCopiedItemId(null), 2000);
                }}
                className="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                {copiedItemId === shareModalProduct._id ? <Check size={16} className="text-emerald-600" /> : <Share2 size={16} />}
                {copiedItemId === shareModalProduct._id ? "Direct Link Copied!" : "Copy Direct Item Link"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Spotlight / Quick View Modal for Direct Catalog Item */}
      {spotlightProduct && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-white rounded-[2.5rem] p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-6 animate-in zoom-in-95 duration-200 relative my-8">
            <button
              onClick={() => {
                setSpotlightProduct(null);
                const newParams = new URLSearchParams(searchParams);
                newParams.delete("item");
                newParams.delete("product");
                newParams.delete("productId");
                setSearchParams(newParams, { replace: true });
              }}
              className="absolute top-5 right-5 w-9 h-9 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-full flex items-center justify-center transition-all z-10"
              title="Close"
            >
              <X size={18} />
            </button>

            {/* Product Image */}
            <div className="aspect-square bg-slate-50 rounded-3xl overflow-hidden relative border border-slate-100">
              {spotlightProduct.imageUrl ? (
                <img src={spotlightProduct.imageUrl} alt={spotlightProduct.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-300">
                  <Package size={64} strokeWidth={1.5} />
                  <span className="text-xs font-black uppercase tracking-widest mt-2">No Image</span>
                </div>
              )}
              <div className="absolute top-4 left-4">
                <span className="bg-white/95 backdrop-blur-md px-3.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest text-slate-700 shadow-sm border border-slate-100">
                  {spotlightProduct.category || "General"}
                </span>
              </div>
            </div>

            <div>
              <h2 className="text-2xl font-black text-slate-800 leading-tight mb-2">{spotlightProduct.name}</h2>
              {spotlightProduct.description && (
                <p className="text-slate-500 text-sm font-medium leading-relaxed mb-4">{spotlightProduct.description}</p>
              )}
              <div className="flex items-center justify-between">
                <div>
                  {spotlightProduct.mrp > spotlightProduct.pricePerUnit && (
                    <span className="text-slate-400 text-xs line-through font-bold decoration-rose-500/50 decoration-2">
                      ₹{spotlightProduct.mrp}
                    </span>
                  )}
                  <div className="flex items-center gap-1 text-3xl font-black text-slate-800">
                    <IndianRupee size={22} className="text-emerald-500" />
                    {spotlightProduct.pricePerUnit}
                    <span className="text-xs text-slate-400 font-bold ml-1">/ {spotlightProduct.unit}</span>
                  </div>
                </div>
                {spotlightProduct.mrp > spotlightProduct.pricePerUnit && (
                  <div className="bg-emerald-50 text-emerald-600 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-widest">
                    {Math.round(((spotlightProduct.mrp - spotlightProduct.pricePerUnit) / spotlightProduct.mrp) * 100)}% Off
                  </div>
                )}
              </div>
            </div>

            {/* Cart or Quantity */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              {cart.find(item => item._id === spotlightProduct._id) ? (
                <div className="flex items-center gap-3 bg-slate-50 p-2 rounded-2xl border border-slate-100">
                  <button 
                    onClick={() => {
                      const item = cart.find(i => i._id === spotlightProduct._id);
                      if (item?.quantity === 1) removeFromCart(spotlightProduct._id);
                      else updateQuantity(spotlightProduct._id, -1);
                    }}
                    className="w-12 h-12 bg-white text-slate-600 rounded-xl flex items-center justify-center hover:bg-rose-50 hover:text-rose-500 transition-all shadow-sm"
                  >
                    <Minus size={18} />
                  </button>
                  <div className="flex-grow text-center font-black text-slate-800 text-lg">
                    {cart.find(item => item._id === spotlightProduct._id)?.quantity} in Cart
                  </div>
                  <button 
                    onClick={() => updateQuantity(spotlightProduct._id, 1)}
                    className="w-12 h-12 bg-accent-600 text-white rounded-xl flex items-center justify-center hover:bg-accent-700 transition-all shadow-md shadow-accent-600/20"
                  >
                    <Plus size={18} />
                  </button>
                </div>
              ) : spotlightProduct.stock <= 0 ? (
                <div className="w-full bg-slate-100 text-slate-400 py-4 rounded-2xl flex items-center justify-center gap-2 font-black text-xs uppercase tracking-widest border border-slate-200">
                  <Package size={16} /> Currently Out of Stock
                </div>
              ) : (
                <button
                  onClick={() => addToCart(spotlightProduct)}
                  className="w-full bg-navy-900 hover:bg-accent-600 text-white py-4 rounded-2xl flex items-center justify-center gap-3 font-black text-xs uppercase tracking-widest shadow-sm transition-all active:scale-95"
                >
                  <ShoppingCart size={18} />
                  Add to Cart
                </button>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const itemUrl = getProductShareUrl(spotlightProduct._id);
                    const msg = buildCatalogItemShareMessage(spotlightProduct, data?.shopName || 'Store', itemUrl);
                    window.open(getWhatsAppShareUrl(data?.phone, msg), '_blank');
                  }}
                  className="py-3 px-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-2xl font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95"
                >
                  <MessageCircle size={15} /> Order on WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const itemUrl = getProductShareUrl(spotlightProduct._id);
                    navigator.clipboard.writeText(itemUrl);
                    setCopiedItemId(spotlightProduct._id);
                    setTimeout(() => setCopiedItemId(null), 2000);
                  }}
                  className="py-3 px-4 bg-navy-50 hover:bg-navy-100 text-navy-800 border border-navy-100 rounded-2xl font-black text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95"
                >
                  {copiedItemId === spotlightProduct._id ? <Check size={15} className="text-emerald-600" /> : <Share2 size={15} />}
                  {copiedItemId === spotlightProduct._id ? "Copied!" : "Share Link"}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Cart Drawer / Modal */}
      {isCartOpen && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-300" onClick={() => setIsCartOpen(false)} />
          <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 ease-out">
            {/* Cart Header */}
            <div className="p-6 bg-navy-900 text-white flex items-center justify-between sticky top-0 z-10">
              <div>
                <h2 className="text-xl font-black uppercase tracking-tight">Your Cart</h2>
                <p className="text-[10px] text-accent-400 font-black uppercase tracking-widest">{cartCount} Items Selected</p>
              </div>
              <button onClick={() => setIsCartOpen(false)} className="p-2 bg-white/10 hover:bg-accent-600 rounded-xl transition-all">
                <X size={20} className="text-white" />
              </button>
            </div>

            {/* Cart Items */}
            <div className="flex-grow overflow-y-auto p-6 space-y-6">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <div className="w-20 h-20 bg-navy-50 rounded-3xl flex items-center justify-center text-navy-300 mb-4">
                    <ShoppingCart size={40} />
                  </div>
                  <p className="text-slate-400 font-black uppercase tracking-widest text-xs">Your cart is empty</p>
                  <button 
                    onClick={() => setIsCartOpen(false)}
                    className="mt-4 text-accent-600 font-black uppercase tracking-widest text-[10px] hover:underline"
                  >
                    Start Shopping
                  </button>
                </div>
              ) : (
                cart.map(item => (
                  <div key={item._id} className="flex gap-4 group/item">
                    <div className="w-20 h-20 bg-slate-50 rounded-2xl overflow-hidden flex-shrink-0 border border-slate-100">
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-200">
                          <Package size={24} />
                        </div>
                      )}
                    </div>
                    <div className="flex-grow">
                      <div className="flex justify-between items-start mb-1">
                        <h4 className="font-black text-navy-900 text-sm leading-tight">{item.name}</h4>
                        <button onClick={() => removeFromCart(item._id)} className="text-slate-300 hover:text-rose-500 transition-colors">
                          <Trash2 size={16} />
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-3">₹{item.pricePerUnit} / {item.unit}</p>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3 bg-navy-50 rounded-xl p-1 border border-navy-100">
                          <button 
                            onClick={() => updateQuantity(item._id, -1)}
                            className="w-7 h-7 bg-white text-navy-700 rounded-lg flex items-center justify-center hover:text-accent-600 shadow-sm transition-all"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="text-xs font-black text-navy-900 w-4 text-center">{item.quantity}</span>
                          <button 
                            onClick={() => updateQuantity(item._id, 1)}
                            className="w-7 h-7 bg-white text-navy-700 rounded-lg flex items-center justify-center hover:text-accent-600 shadow-sm transition-all"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                        <div className="font-black text-navy-900">
                          ₹{item.pricePerUnit * item.quantity}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Cart Footer */}
            {cart.length > 0 && (
              <div className="p-6 bg-surface border-t border-slate-200 space-y-4 max-h-[50vh] overflow-y-auto">
                {/* Customer Details Form */}
                <div className="space-y-2.5 bg-white p-4 rounded-2xl border border-slate-200">
                  <p className="text-[10px] font-black uppercase tracking-widest text-navy-700">Your Contact Details</p>
                  <input
                    type="text"
                    placeholder="Your Name *"
                    className="w-full bg-surface border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-navy-900 placeholder:text-slate-400 focus:border-navy-700 outline-none"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                  <input
                    type="tel"
                    placeholder="Phone Number (10 digits) *"
                    className="w-full bg-surface border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-navy-900 placeholder:text-slate-400 focus:border-navy-700 outline-none"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="Delivery Address / Note (Optional)"
                    className="w-full bg-surface border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-navy-900 placeholder:text-slate-400 focus:border-navy-700 outline-none"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-500 font-black uppercase tracking-widest text-[10px]">Total Amount</span>
                  <span className="text-2xl font-black text-navy-900">₹{cartTotal}</span>
                </div>

                {/* Payment Option Selection */}
                <div className="space-y-2 pt-1">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Choose Payment Method</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {/* Pay Online Option */}
                    <button
                      type="button"
                      onClick={() => {
                        if (data?.paymentGateway?.isActive) {
                          setSelectedPaymentMethod('online');
                        } else {
                          alert("Online payment is currently not enabled by the store.");
                        }
                      }}
                      className={`p-3 rounded-2xl border-2 text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                        selectedPaymentMethod === 'online'
                          ? 'border-navy-900 bg-navy-50/70 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300 opacity-90'
                      }`}
                    >
                      <div className={`p-1.5 rounded-xl shrink-0 ${selectedPaymentMethod === 'online' ? 'bg-navy-900 text-accent-400' : 'bg-slate-100 text-slate-500'}`}>
                        <CreditCard size={16} />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-black text-navy-900">Pay Online</p>
                          {data?.paymentGateway?.isActive && (
                            <span className="text-[8px] font-bold px-1.5 py-0.2 bg-navy-100 text-navy-800 rounded-full">Instant</span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 leading-tight mt-0.5">UPI, QR, Cards, NetBanking</p>
                      </div>
                    </button>

                    {/* Cash on Delivery Option */}
                    <button
                      type="button"
                      onClick={() => setSelectedPaymentMethod('cod')}
                      className={`p-3 rounded-2xl border-2 text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                        selectedPaymentMethod === 'cod'
                          ? 'border-accent-600 bg-accent-50/60 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300 opacity-90'
                      }`}
                    >
                      <div className={`p-1.5 rounded-xl shrink-0 ${selectedPaymentMethod === 'cod' ? 'bg-accent-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                        <Truck size={16} />
                      </div>
                      <div>
                        <p className="text-xs font-black text-navy-900">Cash on Delivery</p>
                        <p className="text-[10px] text-slate-500 leading-tight mt-0.5">Pay when order arrives</p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Primary Action Button */}
                {selectedPaymentMethod === 'online' ? (
                  <button 
                    type="button"
                    onClick={handlePayOnline}
                    disabled={isPlacingOrder}
                    className="w-full bg-accent-600 hover:bg-accent-700 text-white py-4 rounded-2xl flex items-center justify-center gap-2 font-black text-xs uppercase tracking-wider shadow-lg shadow-accent-600/25 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <CreditCard size={18} />
                    {isPlacingOrder ? 'Processing Payment...' : `Pay Online (₹${cartTotal})`}
                  </button>
                ) : (
                  <button 
                    type="button"
                    onClick={handlePlaceOrderCOD}
                    disabled={isPlacingOrder}
                    className="w-full bg-accent-600 hover:bg-accent-700 text-white py-4 rounded-2xl flex items-center justify-center gap-2 font-black text-xs uppercase tracking-wider shadow-lg shadow-accent-600/25 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <Truck size={18} />
                    {isPlacingOrder ? 'Placing Order...' : `Place Order (COD - ₹${cartTotal})`}
                  </button>
                )}

                <button 
                  type="button"
                  onClick={handlePlaceOrderWhatsApp}
                  disabled={isPlacingOrder}
                  className="w-full py-2.5 text-slate-500 hover:text-emerald-700 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                >
                  <MessageCircle size={14} />
                  Or order directly via WhatsApp
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default Catalog;
