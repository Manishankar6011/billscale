import { Document, Types } from "mongoose";

export interface ITenant extends Document {
  companyName: string;
  businessType?: string;
  planType: "free" | "basic" | "business";
  address?: string;
  phone?: string;
  email: string;
  subscriptionStatus: "active" | "inactive" | "trial";
  subscriptionExpiryDate: Date;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  logoUrl?: string;
  billingEmail?: string;
  billingAddress?: string;
  signature?: string;
  aiUsageCount: number;
  referralCode: string;
  referredBy?: Types.ObjectId;
  referralRewardClaimed: boolean;
  nextInvoiceNumber: number;
  nextCreditNoteNumber?: number;
  upiId?: string;
  slug: string;
  gstin?: string;
  pan?: string;
  stateName?: string;
  stateCode?: string;
  invoiceFormat?: 'thermal' | 'modern' | 'gst';
  customDomain?: string;
  customDomainStatus?: 'pending' | 'active' | 'failed';
  customDomainVerifiedAt?: Date;
  enableInventoryImageUpload?: boolean;
  paymentGateway?: {
    provider: 'razorpay' | 'none';
    keyId?: string;
    keySecret?: string;
    isActive: boolean;
  };
  customCategories?: string[];
  onboardingCompleted?: boolean;
  socialLinks?: {
    whatsapp?: string;
    instagram?: string;
    facebook?: string;
    twitter?: string;
    youtube?: string;
    website?: string;
    googleReview?: string;
  };
  whatsappAutomation?: {
    providerMode: 'platform' | 'custom';
    customWaba?: {
      wabaId?: string;
      phoneNumberId?: string;
      accessTokenEncrypted?: string;
      displayPhoneNumber?: string;
      verifiedName?: string;
      qualityRating?: string;
      isVerified?: boolean;
    };
    dueReminders?: {
      enabled: boolean;
      sendHourIst: number;
      cooldownDays: number;
      minDueAmount: number;
      templateName?: string;
      templateLanguage?: string;
      includePaymentLink?: boolean;
      lastRunAt?: Date | null;
    };
    dailySummary?: {
      enabled: boolean;
      ownerPhone?: string;
      sendHourIst: number;
      templateName?: string;
      templateLanguage?: string;
      includeProfit?: boolean;
      includePendingDues?: boolean;
      lastRunAt?: Date | null;
    };
  };
  createdAt: Date;
}

export interface IUser extends Document {
  name: string;
  email: string;
  password?: string;
  googleId?: string;
  avatar?: string;
  authProvider?: "local" | "google";
  role: "super-admin" | "owner" | "accountant" | "staff";
  tenantId: Types.ObjectId | null;
  permissions?: Record<string, Record<string, boolean>>;
  resetPasswordToken?: string;
  resetPasswordExpire?: Date;
  createdAt: Date;
  comparePassword(candidatePassword: string): Promise<boolean>;
}

export interface IProduct extends Document {
  tenantId: Types.ObjectId;
  name: string;
  category?: string;
  unit: string;
  stock: number;
  minStockAlert: number;
  pricePerUnit: number;
  purchasePrice: number;
  mrp: number;
  barcode?: string;
  batchNumber?: string;
  imageUrl?: string;
  hsnCode?: string;
  description?: string;
  gstRate?: number;
  // Medical specific fields
  genericName?: string;
  manufacturer?: string;
  drugSchedule?: string;
  rackLocation?: string;
  expiryDate?: Date;
  
  // Subunit fields
  hasSubUnit?: boolean;
  subUnitName?: string;
  subUnitValue?: number;
  subUnitMrp?: number;
  subUnitSalePrice?: number;
  subUnitPurchasePrice?: number;
  subUnitBarcode?: string;
  subUnitDiscount?: number;

  createdAt: Date;
}

export interface ICustomer extends Document {
  tenantId: Types.ObjectId;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  gstin?: string;
  state?: string;
  stateCode?: string;
  lastWhatsAppReminderAt?: Date;
  whatsappReminderCount?: number;
  whatsappOptOut?: boolean;
  whatsappOptOutAt?: Date;
  createdAt: Date;
}

export interface IPurchase extends Document {
  tenantId: Types.ObjectId;
  supplierName: string;
  supplierGSTIN?: string;
  supplierPhone?: string;
  supplierAddress?: string;
  billNumber?: string;
  items: {
    productId: Types.ObjectId;
    name: string;
    quantity: number;
    unit: string;
    conversionFactor?: number;
    purchasePrice: number;
    taxRate?: number;
    taxAmount?: number;
    hsnCode?: string;
  }[];
  totalAmount: number;
  taxAmount?: number;
  discount?: number;
  paymentMode?: "cash" | "credit" | "upi" | "card" | "bank_transfer";
  paymentStatus: "paid" | "pending";
  date: Date;
  createdAt: Date;
}

export interface ISale extends Document {
  tenantId: Types.ObjectId;
  customerId?: Types.ObjectId;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  customerGSTIN?: string;
  customerState?: string;
  customerStateCode?: string;
  createdBy?: Types.ObjectId;
  items: {
    productId: Types.ObjectId;
    quantity: number;
    unit: string;
    conversionFactor: number;
    sellingPrice: number;
    purchasePriceAtTime: number; // For historic profit tracking
    mrpAtTime: number;
    taxRate?: number;
    taxAmount?: number;
    hsnCode?: string;
    batchNumber?: string;
    expiryDate?: Date;
  }[];
  doctorName?: string;
  totalAmount: number;
  totalProfit: number;
  amountPaid: number;
  downPayment?: number;
  amountReceivedAtBilling?: number;
  balanceDue: number;
  previousBalance?: number;
  roundOffAmount: number;
  taxAmount?: number;
  discount?: number;
  specialDiscount?: number;
  specialDiscountPercent?: number;
  specialDiscountLabel?: string;
  paymentMode: "cash" | "credit" | "upi" | "card" | "bank_transfer";
  status: "paid" | "pending" | "partial" | "returned";
  returnStatus?: "none" | "partial" | "full";
  returnedAmount?: number;
  originalTotalAmount?: number;
  additionalItems?: { name: string, price: number, profitPercent?: number, mrp?: number, purchasePrice?: number, profitAmount?: number }[];
  customItems?: { name: string, price: number, quantity: number, profitPercent?: number, mrp?: number, purchasePrice?: number, profitAmount?: number, taxRate?: number, taxAmount?: number, gstRate?: number, hsnCode?: string, isTaxInclusive?: boolean, basePrice?: number }[];
  invoiceNumber: string;
  date: Date;
  showQRCode?: boolean;
  createdAt: Date;
}

export interface ISaleReturn extends Document {
  tenantId: Types.ObjectId;
  saleId: Types.ObjectId;
  invoiceNumber: string;
  creditNoteNumber: string;
  customerId?: Types.ObjectId;
  customerName: string;
  customerPhone?: string;
  createdBy?: Types.ObjectId;
  items: {
    productId: Types.ObjectId;
    productName?: string;
    quantity: number;
    unit: string;
    conversionFactor: number;
    sellingPrice: number;
    purchasePriceAtTime: number;
    mrpAtTime: number;
    taxRate?: number;
    taxAmount?: number;
    refundAmount: number;
    profitReversed: number;
  }[];
  customItems?: {
    name: string;
    quantity: number;
    price: number;
    purchasePrice?: number;
    profitPercent?: number;
    profitAmount?: number;
    taxRate?: number;
    taxAmount?: number;
    refundAmount: number;
    profitReversed: number;
  }[];
  totalReturnAmount: number;
  discountAdjustment?: number;
  roundOffAdjustment?: number;
  totalProfitReversed: number;
  totalTaxReversed: number;
  dueReduced: number;
  cashRefunded: number;
  refundMode: 'cash' | 'upi' | 'card' | 'bank_transfer' | 'credit_adjustment';
  reason?: string;
  returnDate: Date;
  createdAt: Date;
}

export interface IStaff extends Document {
  tenantId: Types.ObjectId;
  name: string;
  phone?: string;
  role: string;
  salaryType: "monthly" | "daily";
  salaryAmount: number;
  status: "active" | "inactive";
  createdAt: Date;
}

export interface IAttendance extends Document {
  tenantId: Types.ObjectId;
  staffId: Types.ObjectId;
  date: Date;
  status: "full-day" | "half-day" | "absent";
  createdAt: Date;
}

export interface ISalaryPayment extends Document {
  tenantId: Types.ObjectId;
  staffId: Types.ObjectId;
  amount: number;
  date: Date;
  note?: string;
  createdAt: Date;
}

export interface IPayment extends Document {
  tenantId: Types.ObjectId;
  labourId: Types.ObjectId;
  amount: number;
  paymentDate: Date;
  type: 'advance' | 'full-settlement' | 'partial';
  note?: string;
  method: 'cash' | 'bank-transfer' | 'upi';
  createdAt: Date;
}

export interface ICustomerPayment extends Document {
  tenantId: Types.ObjectId;
  customerId: Types.ObjectId;
  amount: number;
  paymentDate: Date;
  paymentMode: 'cash' | 'upi' | 'bank_transfer' | 'card';
  notes?: string;
  createdAt: Date;
}

export interface IOrder extends Document {
  tenantId: Types.ObjectId;
  orderNumber: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  items: {
    productId: Types.ObjectId;
    name: string;
    quantity: number;
    price: number;
    unit?: string;
    mrp?: number;
    imageUrl?: string;
  }[];
  totalAmount: number;
  status: 'pending' | 'billed' | 'cancelled';
  paymentStatus: 'unpaid' | 'paid';
  paymentMethod?: 'cod' | 'online';
  paymentGatewayOrderId?: string;
  paymentGatewayPaymentId?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}
