import { Request, Response } from "express";
import { AuthRequest } from "../middleware/auth";
import Sale from "../models/Sale";
import SaleReturn from "../models/SaleReturn";
import Purchase from "../models/Purchase";
import Product from "../models/Product";
import Customer from "../models/Customer";
import CustomerPayment from "../models/CustomerPayment";
import Tenant from "../models/Tenant";
import mongoose from "mongoose";
import { hasUserPermission } from "../middleware/permission";
import { calculateCustomerDue, isDummyPhone, escapeRegex, buildPhoneSearchRegex } from "./customerController";

// @desc    Get all sales
// @route   GET /api/transactions/sales
// @desc    Get all sales (Paginated)
// @route   GET /api/transactions/sales
export const getSales = async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const skip = (page - 1) * limit;

    const rawSearch = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const status = req.query.status as string;
    const saleType = req.query.saleType as string;

    const tenantId = new mongoose.Types.ObjectId(req.tenantId as string);
    let query: any = { tenantId };

    if (status && status !== "all") {
      if (status === "unpaid") {
        query.status = { $in: ["pending", "partial"] };
      } else {
        query.status = status;
      }
    }

    let matchedCustomers: { _id: any; name: string; phone?: string }[] = [];
    if (rawSearch) {
      const escaped = escapeRegex(rawSearch);
      const phoneRegex = buildPhoneSearchRegex(rawSearch);

      const customerSearchOr: any[] = [
        { name: { $regex: escaped, $options: "i" } },
        { phone: { $regex: escaped, $options: "i" } },
      ];
      if (phoneRegex) {
        customerSearchOr.push({ phone: phoneRegex });
      }

      matchedCustomers = await Customer.find({
        tenantId,
        $or: customerSearchOr,
      })
        .select("_id name phone")
        .lean();

      const searchOr: any[] = [
        { customerName: { $regex: escaped, $options: "i" } },
        { invoiceNumber: { $regex: escaped, $options: "i" } },
        { customerPhone: { $regex: escaped, $options: "i" } },
      ];
      if (phoneRegex) {
        searchOr.push({ customerPhone: phoneRegex });
      }
      if (matchedCustomers.length > 0) {
        const matchedCustomerIds = matchedCustomers.map((c) => c._id);
        searchOr.push({ customerId: { $in: matchedCustomerIds } });

        const matchedPhones = matchedCustomers
          .map((c) => c.phone)
          .filter((p): p is string => Boolean(p && !isDummyPhone(p)));
        if (matchedPhones.length > 0) {
          searchOr.push({
            customerPhone: { $in: matchedPhones },
            customerId: { $in: [null, undefined] },
          });
        }
      }

      query.$or = searchOr;
    }

    if (saleType === "direct") {
      const directCondition = {
        $or: [
          { "customItems.0": { $exists: true } },
          { "additionalItems.0": { $exists: true } },
        ],
      };
      if (query.$or) {
        query.$and = [{ $or: query.$or }, directCondition];
        delete query.$or;
      } else {
        query.$or = directCondition.$or;
      }
    } else if (saleType === "inventory") {
      query["items.0"] = { $exists: true };
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        query.date.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.date.$lte = end;
      }
    }

    const summaryQuery = { ...query };
    delete summaryQuery.status;

    const effectiveDueExpr = {
      $max: [
        0,
        {
          $ifNull: [
            "$balanceDue",
            {
              $subtract: [
                { $ifNull: ["$totalAmount", 0] },
                { $ifNull: ["$downPayment", { $ifNull: ["$amountPaid", 0] }] },
              ],
            },
          ],
        },
      ],
    };

    const [rawSales, totalCount, totals] = await Promise.all([
      Sale.find(query)
        .populate("items.productId", "name unit mrp purchasePrice hasSubUnit subUnitName subUnitValue subUnitMrp subUnitPurchasePrice subUnitSalePrice")
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Sale.countDocuments(query),
      Sale.aggregate([
        { $match: summaryQuery },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: "$totalAmount" },
            totalPaid: { $sum: "$amountPaid" },
            totalUnpaid: { $sum: effectiveDueExpr },
            totalProfit: { $sum: "$totalProfit" },
            totalAdditionalCharges: {
              $sum: { $sum: "$additionalItems.price" },
            },
            totalRoundOff: { $sum: "$roundOffAmount" },
            paidCount: {
              $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] },
            },
            pendingCount: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $in: ["$status", ["pending", "partial"]] },
                      { $gt: [effectiveDueExpr, 0] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            returnedCount: {
              $sum: { $cond: [{ $eq: ["$status", "returned"] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    // Fill missing customerPhone from linked Customer and normalize legacy balanceDue
    const customerPhoneMap = new Map<string, string>();
    matchedCustomers.forEach((c) => {
      if (c._id && c.phone) customerPhoneMap.set(c._id.toString(), c.phone);
    });
    const missingPhoneCustIds = Array.from(
      new Set(
        rawSales
          .filter((s: any) => !s.customerPhone && s.customerId && !customerPhoneMap.has(s.customerId.toString()))
          .map((s: any) => s.customerId.toString())
      )
    );
    if (missingPhoneCustIds.length > 0) {
      const linkedCustomers = await Customer.find({
        _id: { $in: missingPhoneCustIds },
        tenantId,
      })
        .select("_id phone")
        .lean();
      linkedCustomers.forEach((c: any) => {
        if (c._id && c.phone) customerPhoneMap.set(c._id.toString(), c.phone);
      });
    }

    const sales = rawSales.map((s: any) => {
      const resolvedPhone = s.customerPhone || (s.customerId ? customerPhoneMap.get(s.customerId.toString()) : undefined) || "";
      const resolvedBalanceDue =
        s.balanceDue !== undefined && s.balanceDue !== null
          ? Number(s.balanceDue)
          : Math.max(0, (Number(s.totalAmount) || 0) - (Number(s.downPayment ?? s.amountPaid) || 0));
      return {
        ...s,
        customerPhone: resolvedPhone,
        balanceDue: resolvedBalanceDue,
      };
    });

    let matchedCustomerDues: { _id: any; name: string; phone?: string; totalDue: number }[] = [];
    if (rawSearch && page === 1 && matchedCustomers.length > 0 && matchedCustomers.length <= 5) {
      matchedCustomerDues = await Promise.all(
        matchedCustomers.map(async (c) => ({
          _id: c._id,
          name: c.name,
          phone: c.phone,
          totalDue: await calculateCustomerDue(req.tenantId, c),
        }))
      );
    }

    res.status(200).json({
      sales,
      pagination: {
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
        currentPage: page,
        limit,
      },
      summary: totals[0] || {
        totalAmount: 0,
        totalPaid: 0,
        totalUnpaid: 0,
        totalProfit: 0,
        totalAdditionalCharges: 0,
        totalRoundOff: 0,
      },
      matchedCustomerDues,
    });
  } catch (err: any) {
    res.status(500).json({ message: err.message });
  }
};

// @desc    Process a new sale (decreases stock)
// @route   POST /api/transactions/sales
export const processSale = async (req: AuthRequest, res: Response) => {
  const startTime = Date.now();
  const {
    customerName,
    customerPhone,
    customerAddress,
    items,
    additionalItems,
    customItems,
    paymentMode,
    status,
    date,
    amountPaid,
    roundOffAmount,
    showQRCode,
    customerGSTIN,
    customerState,
    customerStateCode,
    previousBalance,
    specialDiscount,
    specialDiscountPercent,
    specialDiscountLabel,
  } = req.body;

  // 0. Pre-transaction validation: Check Tenant and Free Plan Limits
  const tenant = req.tenant || await Tenant.findById(req.tenantId);
  if (!tenant) return res.status(401).json({ message: "Unauthorized or Business not found" });

  if (tenant.planType === "free") {
    const startOfMonth = new Date();
    startOfMonth.setHours(0, 0, 0, 0);
    startOfMonth.setDate(1);

    const billsCount = await Sale.countDocuments({
      tenantId: req.tenantId,
      date: { $gte: startOfMonth },
    });

    if (billsCount >= 50) {
      return res.status(403).json({
        message:
          "Monthly bill limit (50) reached for Free Starter plan. Please upgrade to create more bills.",
      });
    }
  }

  let session: any;
  try {
    const itemsList = Array.isArray(items) ? items : [];
    const productIds = itemsList.map((i: any) => i.productId).filter(Boolean);

    // 1. Handle Customer Auto-Creation/Linking preparation
    let finalCustomerId = req.body.customerId || null;
    if (finalCustomerId) {
      const validCust = await Customer.findOne({ _id: finalCustomerId, tenantId: req.tenantId }).select('_id').lean();
      if (!validCust) finalCustomerId = null;
    }
    const isGenericWalkIn = !customerPhone && (!customerName || customerName.trim().toLowerCase() === "cash sale");
    const shouldLookupCustomer = !finalCustomerId && !isGenericWalkIn && (customerPhone || customerName);

    // Fetch read queries in parallel OUTSIDE the transaction session (Fast & standard, avoiding concurrent txn operations)
    const [existingCustomer, products] = await Promise.all([
      shouldLookupCustomer
        ? (customerPhone
            ? Customer.findOne({ tenantId: req.tenantId, phone: customerPhone }).lean()
            : Customer.findOne({
                tenantId: req.tenantId,
                name: customerName,
                $or: [{ phone: "" }, { phone: { $exists: false } }, { phone: null }],
              }).lean()
          )
        : Promise.resolve(null),
      Product.find({
        _id: { $in: productIds },
        tenantId: req.tenantId,
      }),
    ]);
    const tRead = Date.now();

    let totalAmount = 0;
    let totalProfit = 0;
    let totalTaxAmount = 0;
    const processedItems = [];

    const productMap = new Map();
    products.forEach((p) => productMap.set(p._id.toString(), p));

    const bulkOperations = [];

    for (const item of itemsList) {
      if (Number(item.quantity) <= 0)
        throw new Error(`Invalid quantity for item`);
      if (Number(item.sellingPrice) < 0)
        throw new Error(`Invalid selling price for item`);

      const product = productMap.get(item.productId.toString());
      if (!product) throw new Error(`Product ${item.productId} not found`);

      const conversionFactor = Number(item.conversionFactor) || 1;
      const baseQtyToDeduct = Number(item.quantity) / conversionFactor;

      if (product.stock < baseQtyToDeduct)
        throw new Error(`Insufficient stock for ${product.name}`);

      const itemTotal = Number(item.quantity) * Number(item.sellingPrice);
      const itemProfit = itemTotal - product.purchasePrice * baseQtyToDeduct;

      const itemTaxRate = Number(item.taxRate) || 0;
      const itemTaxAmount = Number(item.taxAmount) || 0;

      totalAmount += itemTotal;
      totalProfit += itemProfit;
      totalTaxAmount += itemTaxAmount;

      processedItems.push({
        productId: item.productId,
        quantity: Number(item.quantity),
        unit: item.unit || product.unit,
        conversionFactor: conversionFactor,
        sellingPrice: Number(item.sellingPrice),
        purchasePriceAtTime: item.purchasePriceAtTime !== undefined ? item.purchasePriceAtTime : product.purchasePrice,
        mrpAtTime: item.mrpAtTime !== undefined ? item.mrpAtTime : (product.mrp || 0),
        taxRate: itemTaxRate,
        taxAmount: itemTaxAmount,
        hsnCode: item.hsnCode || product.hsnCode || "",
      });

      // Update in-memory stock for any duplicate item validation
      product.stock -= baseQtyToDeduct;

      bulkOperations.push({
        updateOne: {
          filter: { _id: product._id },
          update: { $inc: { stock: -baseQtyToDeduct } },
        },
      });
    }

    // Add additional items to totalAmount & calculate Profit contribution
    if (additionalItems && Array.isArray(additionalItems)) {
      for (const item of additionalItems) {
        const chargePrice = Number(item.price) || 0;
        const profitPercent = Number(item.profitPercent) || 0;
        const purchasePrice = Number(item.purchasePrice) || 0;
        const profitAmount = Number(item.profitAmount) || 0;
        
        totalAmount += chargePrice;
        if (purchasePrice > 0) {
          totalProfit += (chargePrice - purchasePrice);
        } else if (profitAmount > 0) {
          totalProfit += profitAmount;
        } else {
          totalProfit += (chargePrice * profitPercent) / 100;
        }
      }
    }

    // Add custom direct-sale items to totalAmount & totalProfit
    const processedCustomItems = [];
    if (customItems && Array.isArray(customItems)) {
      for (const item of customItems) {
        const customPrice = Number(item.price) || 0;
        const customQuantity = Number(item.quantity) || 1;
        const lineTotal = customPrice * customQuantity;
        const profitPercent = Number(item.profitPercent) || 0;
        const purchasePrice = Number(item.purchasePrice) || 0;
        const profitAmount = Number(item.profitAmount) || 0;
        const itemTaxRate = Number(item.taxRate !== undefined ? item.taxRate : (item.gstRate !== undefined ? item.gstRate : 0)) || 0;
        const itemTaxAmount = Number(item.taxAmount) || (itemTaxRate > 0 ? (lineTotal * itemTaxRate) / (100 + itemTaxRate) : 0);

        totalAmount += lineTotal;
        totalTaxAmount += itemTaxAmount;
        if (purchasePrice > 0) {
          totalProfit += (customPrice - purchasePrice) * customQuantity;
        } else if (profitAmount > 0) {
          totalProfit += profitAmount * customQuantity;
        } else {
          totalProfit += (lineTotal * profitPercent) / 100;
        }

        processedCustomItems.push({
          name: item.name,
          price: customPrice,
          quantity: customQuantity,
          profitPercent: profitPercent,
          mrp: Number(item.mrp) || customPrice,
          purchasePrice: purchasePrice,
          profitAmount: profitAmount,
          taxRate: itemTaxRate,
          taxAmount: itemTaxAmount,
          gstRate: itemTaxRate,
          hsnCode: item.hsnCode || "",
          isTaxInclusive: item.isTaxInclusive !== false,
          basePrice: item.basePrice !== undefined ? Number(item.basePrice) : undefined
        });
      }
    }

    // Apply Round Off if provided
    const finalRoundOff = Number(roundOffAmount) || 0;
    totalAmount += finalRoundOff;

    // Apply Special Discount if provided
    const finalSpecialDiscount = Number(specialDiscount) || 0;
    totalAmount -= finalSpecialDiscount;
    totalAmount = Math.max(0, Math.round(totalAmount * 100) / 100);

    const finalAmountPaid = Number(amountPaid) || 0;
    // Cap bill down payment to totalAmount; any surplus goes towards clearing previous dues
    const amountAppliedToSale = Math.min(totalAmount, Math.max(0, finalAmountPaid));
    const balanceDue = Math.max(0, Math.round((totalAmount - amountAppliedToSale) * 100) / 100);
    const overpayment = Math.max(0, Math.round((finalAmountPaid - amountAppliedToSale) * 100) / 100);

    // Auto-calculate status based on balance
    let calculatedStatus = status;
    if (balanceDue <= 0) {
      calculatedStatus = "paid";
    } else if (amountAppliedToSale > 0) {
      calculatedStatus = "partial";
    } else {
      calculatedStatus = "pending";
    }

    // Resolve customer previous dues directly from database ledger OUTSIDE transaction session
    let resolvedPreviousBalance = 0;
    const targetCustId = finalCustomerId || existingCustomer?._id;
    if (targetCustId || customerPhone) {
      try {
        resolvedPreviousBalance = await calculateCustomerDue(req.tenantId, {
          _id: targetCustId,
          phone: customerPhone,
          name: customerName,
        });
      } catch (e) {
        console.error("Error calculating customer previous due in processSale:", e);
        if (previousBalance !== undefined && previousBalance !== null && previousBalance !== "") {
          const parsed = Number(previousBalance);
          if (!isNaN(parsed)) {
            resolvedPreviousBalance = Math.max(0, parsed);
          }
        }
      }
    }

    // Start MongoDB ACID Transaction for writes only (strictly sequential on session)
    session = await mongoose.startSession();
    session.startTransaction();

    // 1. Save new customer if needed inside session
    if (shouldLookupCustomer) {
      if (!existingCustomer && customerName) {
        try {
          const newCustomer = new Customer({
            tenantId: req.tenantId,
            name: customerName,
            phone: customerPhone || undefined,
            address: customerAddress,
            gstin: customerGSTIN,
            state: customerState,
            stateCode: customerStateCode,
          });
          await newCustomer.save({ session });
          finalCustomerId = newCustomer._id;
        } catch (custErr: any) {
          if (custErr.code === 11000 && customerPhone) {
            const fallback = await Customer.findOne({ tenantId: req.tenantId, phone: customerPhone }).session(session);
            if (fallback) finalCustomerId = fallback._id;
          } else {
            throw custErr;
          }
        }
      } else if (existingCustomer) {
        finalCustomerId = existingCustomer._id;
      }
    }

    // 2. Atomically increment invoice number inside session
    const updatedTenant = await Tenant.findByIdAndUpdate(
      req.tenantId,
      { $inc: { nextInvoiceNumber: 1 } },
      { session, new: false }
    );
    if (!updatedTenant) throw new Error("Unauthorized or Business not found");

    let currentInvoiceNum = updatedTenant.nextInvoiceNumber || 1;
    let invoiceNumber = `INV-${currentInvoiceNum}`;

    // Verify invoice number is truly unique for this tenant before saving to avoid duplicate key errors
    let existingSale: any = await Sale.findOne({ tenantId: req.tenantId, invoiceNumber }).session(session).select("_id").lean();
    while (existingSale) {
      currentInvoiceNum++;
      invoiceNumber = `INV-${currentInvoiceNum}`;
      existingSale = await Sale.findOne({ tenantId: req.tenantId, invoiceNumber }).session(session).select("_id").lean();
    }

    if (currentInvoiceNum > (updatedTenant.nextInvoiceNumber || 1)) {
      await Tenant.findByIdAndUpdate(
        req.tenantId,
        { nextInvoiceNumber: currentInvoiceNum + 1 },
        { session }
      );
    }

    // 3. Deduct stock sequentially inside session
    if (bulkOperations.length > 0) {
      await Product.bulkWrite(bulkOperations, { session });
    }
    const tBulk = Date.now();

    // 4. Save sale record inside session
    const canEditInvoiceDate = hasUserPermission(req.user, 'sales', 'editInvoiceDate');
    const finalSaleDate = (canEditInvoiceDate && date && !isNaN(new Date(date).getTime())) ? new Date(date) : new Date();

    const sale = new Sale({
      tenantId: req.tenantId,
      customerId: finalCustomerId,
      customerName,
      customerPhone,
      customerAddress,
      customerGSTIN: customerGSTIN || "",
      customerState: customerState || "",
      customerStateCode: customerStateCode || "",
      invoiceNumber,
      items: processedItems,
      additionalItems: additionalItems || [],
      customItems: processedCustomItems,
      totalAmount,
      totalProfit,
      taxAmount: totalTaxAmount,
      amountPaid: amountAppliedToSale,
      downPayment: amountAppliedToSale,
      amountReceivedAtBilling: finalAmountPaid,
      balanceDue: balanceDue,
      previousBalance: resolvedPreviousBalance,
      roundOffAmount: finalRoundOff,
      paymentMode,
      status: calculatedStatus,
      date: finalSaleDate,
      showQRCode: !!showQRCode,
      specialDiscount: finalSpecialDiscount,
      specialDiscountPercent: Number(specialDiscountPercent) || 0,
      specialDiscountLabel: specialDiscountLabel || '',
      createdBy: req.user?._id,
    });

    await sale.save({ session });

    // If customer paid extra amount towards previous dues / advance, record it as a CustomerPayment and clear pending sales
    if (overpayment > 0 && finalCustomerId) {
      const overpaymentRecord = new CustomerPayment({
        tenantId: req.tenantId,
        customerId: finalCustomerId,
        amount: overpayment,
        paymentDate: finalSaleDate,
        paymentMode: paymentMode || "cash",
        notes: `Payment towards previous dues received at checkout (${invoiceNumber})`,
      });
      await overpaymentRecord.save({ session });

      // Distribute overpayment to oldest pending sales of this customer (by customerId or legacy customerPhone)
      const pendingOr: any[] = [{ customerId: finalCustomerId }];
      if (customerPhone && !isDummyPhone(customerPhone)) {
        pendingOr.push({ customerPhone, customerId: { $in: [null, undefined, finalCustomerId] } });
      }
      const pendingSales = await Sale.find({
        tenantId: req.tenantId,
        _id: { $ne: sale._id },
        status: { $in: ["pending", "partial"] },
        $or: pendingOr,
      })
        .sort({ date: 1 })
        .session(session);

      let remainingOverpayment = overpayment;
      for (const pendingSale of pendingSales) {
        if (remainingOverpayment <= 0) break;
        const pendingDue = Math.round((Number(pendingSale.balanceDue) || 0) * 100) / 100;
        if (pendingDue > 0) {
          // Lock in down payment for legacy records before mutating amountPaid
          if (pendingSale.downPayment === undefined || pendingSale.downPayment === null) {
            pendingSale.downPayment = Math.max(0, Number(pendingSale.amountPaid) || 0);
          }
          const payAmt = Math.min(pendingDue, remainingOverpayment);
          pendingSale.amountPaid = Math.round(((Number(pendingSale.amountPaid) || 0) + payAmt) * 100) / 100;
          pendingSale.balanceDue = Math.max(0, Math.round((pendingDue - payAmt) * 100) / 100);
          remainingOverpayment = Math.round((remainingOverpayment - payAmt) * 100) / 100;
          pendingSale.status = pendingSale.balanceDue <= 0 ? "paid" : "partial";
          await pendingSale.save({ session });
        }
      }
    }
    const tSave = Date.now();

    // Commit transaction immediately to release DB locks
    await session.commitTransaction();
    const tCommit = Date.now();
    session.endSession();
    session = null;

    console.log(`⏱️ [SALE_TIMING] Invoice: ${invoiceNumber} | Total: ${tCommit - startTime}ms (ReadFetch: ${tRead - startTime}ms, BulkWrite: ${tBulk - tRead}ms, SaleSave: ${tSave - tBulk}ms, CommitTx: ${tCommit - tSave}ms)`);

    // Attach in-memory populated product details for instant response without extra network trip
    const saleObj: any = sale.toObject();
    saleObj.items = saleObj.items.map((item: any) => {
      const p = productMap.get(item.productId?.toString());
      return {
        ...item,
        productId: p ? {
          _id: p._id,
          name: p.name,
          unit: p.unit,
          mrp: p.mrp,
          purchasePrice: p.purchasePrice,
          hasSubUnit: p.hasSubUnit,
          subUnitName: p.subUnitName,
          subUnitValue: p.subUnitValue,
          subUnitMrp: p.subUnitMrp,
          subUnitPurchasePrice: p.subUnitPurchasePrice,
          subUnitSalePrice: p.subUnitSalePrice,
          barcode: p.barcode,
          subUnitBarcode: p.subUnitBarcode,
          hsnCode: p.hsnCode,
          gstRate: p.gstRate
        } : item.productId
      };
    });

    res.status(201).json(saleObj);
  } catch (err: any) {
    if (session) {
      await session.abortTransaction();
    }
    console.error("❌ [SALE_ERROR] Failed to process sale:", err.message);
    res.status(400).json({ message: err.message });
  } finally {
    if (session) {
      session.endSession();
    }
  }
};

// @desc    Update a sale (syncs stock)
// @route   PUT /api/transactions/sales/:id
export const updateSale = async (req: AuthRequest, res: Response) => {
  const {
    customerName,
    customerPhone,
    customerAddress,
    items,
    additionalItems,
    customItems,
    paymentMode,
    status,
    date,
    amountPaid,
    roundOffAmount,
    showQRCode,
    customerGSTIN,
    customerState,
    customerStateCode,
    previousBalance,
    specialDiscount,
    specialDiscountPercent,
    specialDiscountLabel,
  } = req.body;

  let session: any = await mongoose.startSession();
  session.startTransaction();

  try {
    const oldSale = await Sale.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
    }).session(session);
    if (!oldSale) throw new Error("Sale not found");
    if (oldSale.returnStatus && oldSale.returnStatus !== "none") {
      throw new Error("Cannot edit a bill that already has returned items. Process a new return instead.");
    }

    // Fetch all relevant products (from old sale and new items)
    const oldProductIds = oldSale.items.map((i: any) => i.productId.toString());
    const newProductIds = items.map((i: any) => i.productId.toString());
    const allProductIds = [...new Set([...oldProductIds, ...newProductIds])];

    const products = await Product.find({
      _id: { $in: allProductIds },
      tenantId: req.tenantId,
    }).session(session);

    const productMap = new Map();
    products.forEach((p) => productMap.set(p._id.toString(), p));

    const bulkOperations = [];

    // 1. Revert Old Stock
    for (const item of oldSale.items) {
      const product = productMap.get(item.productId.toString());
      if (product) {
        const factor = item.conversionFactor || 1;
        const qtyToAdd = item.quantity / factor;
        product.stock += qtyToAdd;

        bulkOperations.push({
          updateOne: {
            filter: { _id: product._id },
            update: { $inc: { stock: qtyToAdd } },
          },
        });
      }
    }

    let totalAmount = 0;
    let totalProfit = 0;
    let totalTaxAmount = 0;
    const processedItems = [];

    // 2. Handle Customer
    let finalCustomerId = req.body.customerId || null;
    if (finalCustomerId) {
      const validCust = await Customer.findOne({ _id: finalCustomerId, tenantId: req.tenantId }).session(session).select('_id').lean();
      if (!validCust) finalCustomerId = null;
    }

    if (!finalCustomerId && (customerPhone || customerName)) {
      let existingCustomer;
      if (customerPhone) {
        existingCustomer = await Customer.findOne({
          tenantId: req.tenantId,
          phone: customerPhone,
        }).session(session);
      } else {
        existingCustomer = await Customer.findOne({
          tenantId: req.tenantId,
          name: customerName,
          $or: [{ phone: "" }, { phone: { $exists: false } }, { phone: null }],
        }).session(session);
      }

      if (!existingCustomer && customerName) {
        const newCustomer = new Customer({
          tenantId: req.tenantId,
          name: customerName,
          phone: customerPhone || undefined,
          address: customerAddress,
        });
        await newCustomer.save({ session });
        finalCustomerId = newCustomer._id;
      } else if (existingCustomer) {
        finalCustomerId = existingCustomer._id;
      }
    }

    // 3. Process New Items & Deduct Stock
    for (const item of items) {
      if (Number(item.quantity) <= 0)
        throw new Error(`Invalid quantity for item`);

      const product = productMap.get(item.productId.toString());
      if (!product) throw new Error(`Product ${item.productId} not found`);

      const conversionFactor = Number(item.conversionFactor) || 1;
      const baseQtyToDeduct = Number(item.quantity) / conversionFactor;

      if (product.stock < baseQtyToDeduct)
        throw new Error(`Insufficient stock for ${product.name}`);

      const itemTotal = Number(item.quantity) * Number(item.sellingPrice);
      const itemProfit = itemTotal - product.purchasePrice * baseQtyToDeduct;

      const itemTaxRate = Number(item.taxRate) || 0;
      const itemTaxAmount = Number(item.taxAmount) || 0;

      totalAmount += itemTotal;
      totalProfit += itemProfit;
      totalTaxAmount += itemTaxAmount;

      processedItems.push({
        productId: item.productId,
        quantity: Number(item.quantity),
        unit: item.unit || product.unit,
        conversionFactor: conversionFactor,
        sellingPrice: Number(item.sellingPrice),
        purchasePriceAtTime: item.purchasePriceAtTime !== undefined ? item.purchasePriceAtTime : product.purchasePrice,
        mrpAtTime: item.mrpAtTime !== undefined ? item.mrpAtTime : (product.mrp || 0),
        taxRate: itemTaxRate,
        taxAmount: itemTaxAmount,
        hsnCode: item.hsnCode || product.hsnCode || "",
      });

      product.stock -= baseQtyToDeduct;
      bulkOperations.push({
        updateOne: {
          filter: { _id: product._id },
          update: { $inc: { stock: -baseQtyToDeduct } },
        },
      });
    }

    if (bulkOperations.length > 0) {
      await Product.bulkWrite(bulkOperations, { session });
    }

    if (additionalItems && Array.isArray(additionalItems)) {
      for (const item of additionalItems) {
        const chargePrice = Number(item.price) || 0;
        const profitPercent = Number(item.profitPercent) || 0;
        const purchasePrice = Number(item.purchasePrice) || 0;
        const profitAmount = Number(item.profitAmount) || 0;

        totalAmount += chargePrice;
        if (purchasePrice > 0) {
          totalProfit += (chargePrice - purchasePrice);
        } else if (profitAmount > 0) {
          totalProfit += profitAmount;
        } else {
          totalProfit += (chargePrice * profitPercent) / 100;
        }
      }
    }

    const processedCustomItems = [];
    if (customItems && Array.isArray(customItems)) {
      for (const item of customItems) {
        const customPrice = Number(item.price) || 0;
        const customQuantity = Number(item.quantity) || 1;
        const lineTotal = customPrice * customQuantity;
        const profitPercent = Number(item.profitPercent) || 0;
        const purchasePrice = Number(item.purchasePrice) || 0;
        const profitAmount = Number(item.profitAmount) || 0;
        const itemTaxRate = Number(item.taxRate !== undefined ? item.taxRate : (item.gstRate !== undefined ? item.gstRate : 0)) || 0;
        const itemTaxAmount = Number(item.taxAmount) || (itemTaxRate > 0 ? (lineTotal * itemTaxRate) / (100 + itemTaxRate) : 0);

        totalAmount += lineTotal;
        totalTaxAmount += itemTaxAmount;
        if (purchasePrice > 0) {
          totalProfit += (customPrice - purchasePrice) * customQuantity;
        } else if (profitAmount > 0) {
          totalProfit += profitAmount * customQuantity;
        } else {
          totalProfit += (lineTotal * profitPercent) / 100;
        }

        processedCustomItems.push({
          name: item.name,
          price: customPrice,
          quantity: customQuantity,
          profitPercent: profitPercent,
          mrp: Number(item.mrp) || customPrice,
          purchasePrice: purchasePrice,
          profitAmount: profitAmount,
          taxRate: itemTaxRate,
          taxAmount: itemTaxAmount,
          gstRate: itemTaxRate,
          hsnCode: item.hsnCode || "",
          isTaxInclusive: item.isTaxInclusive !== false,
          basePrice: item.basePrice !== undefined ? Number(item.basePrice) : undefined
        });
      }
    }

    const finalRoundOff = Number(roundOffAmount) || 0;
    totalAmount += finalRoundOff;

    // Apply Special Discount if provided
    const finalSpecialDiscount = Number(specialDiscount) || 0;
    totalAmount -= finalSpecialDiscount;
    totalAmount = Math.max(0, Math.round(totalAmount * 100) / 100);

    const finalAmountPaid = Number(amountPaid) || 0;
    // Cap bill down payment to totalAmount; surplus goes towards clearing previous dues
    const amountAppliedToSale = Math.min(totalAmount, Math.max(0, finalAmountPaid));
    const balanceDue = Math.max(0, Math.round((totalAmount - amountAppliedToSale) * 100) / 100);
    const overpayment = Math.max(0, Math.round((finalAmountPaid - amountAppliedToSale) * 100) / 100);

    let calculatedStatus = status;
    if (balanceDue <= 0) calculatedStatus = "paid";
    else if (amountAppliedToSale > 0) calculatedStatus = "partial";
    else calculatedStatus = "pending";

    // Update Sale
    if (finalCustomerId) oldSale.customerId = finalCustomerId;
    oldSale.customerName = customerName;
    oldSale.customerPhone = customerPhone;
    oldSale.customerAddress = customerAddress;
    oldSale.customerGSTIN = customerGSTIN || oldSale.customerGSTIN;
    oldSale.customerState = customerState || oldSale.customerState;
    oldSale.customerStateCode = customerStateCode || oldSale.customerStateCode;
    oldSale.items = processedItems;
    oldSale.additionalItems = additionalItems || [];
    oldSale.customItems = processedCustomItems;
    oldSale.totalAmount = totalAmount;
    oldSale.totalProfit = totalProfit;
    oldSale.taxAmount = totalTaxAmount;
    oldSale.amountPaid = amountAppliedToSale;
    // Preserve initial down payment on edit so subsequent payments aren't destroyed or double counted
    if (oldSale.downPayment === undefined || oldSale.downPayment === null) {
      oldSale.downPayment = amountAppliedToSale;
    } else if (amountAppliedToSale < oldSale.downPayment) {
      oldSale.downPayment = amountAppliedToSale;
    }
    (oldSale as any).amountReceivedAtBilling = finalAmountPaid;
    oldSale.balanceDue = balanceDue;
    oldSale.roundOffAmount = finalRoundOff;
    oldSale.paymentMode = paymentMode;
    oldSale.status = calculatedStatus;
    
    // Preserve historical previous balance snapshot unless customer was reassigned or missing
    let updatedPreviousBalance = Number(oldSale.previousBalance) || 0;
    const oldCustIdStr = oldSale.customerId ? oldSale.customerId.toString() : "";
    const newCustIdStr = finalCustomerId ? finalCustomerId.toString() : "";
    const customerChanged = oldCustIdStr !== newCustIdStr;
    if (customerChanged || oldSale.previousBalance === undefined || oldSale.previousBalance === null) {
      if (finalCustomerId || customerPhone) {
        try {
          updatedPreviousBalance = await calculateCustomerDue(
            req.tenantId,
            { _id: finalCustomerId, phone: customerPhone, name: customerName },
            oldSale._id,
            oldSale.date ? new Date(oldSale.date) : undefined
          );
        } catch (e) {
          if (previousBalance !== undefined && previousBalance !== null && previousBalance !== "") {
            const parsedPrevBal = Number(previousBalance);
            if (!isNaN(parsedPrevBal)) {
              updatedPreviousBalance = parsedPrevBal;
            }
          }
        }
      } else {
        updatedPreviousBalance = 0;
      }
    }
    (oldSale as any).previousBalance = updatedPreviousBalance;

    const canEditInvoiceDate = hasUserPermission(req.user, 'sales', 'editInvoiceDate');
    if (canEditInvoiceDate && date && !isNaN(new Date(date).getTime())) {
      oldSale.date = new Date(date);
    }
    oldSale.showQRCode = !!showQRCode;
    (oldSale as any).specialDiscount = finalSpecialDiscount;
    (oldSale as any).specialDiscountPercent = Number(specialDiscountPercent) || 0;
    (oldSale as any).specialDiscountLabel = specialDiscountLabel || '';
    if (!oldSale.createdBy) oldSale.createdBy = req.user?._id;

    await oldSale.save({ session });

    // Handle checkout overpayment (extra amount paid towards previous dues / advance)
    if (finalCustomerId) {
      const existingOverpayment = await CustomerPayment.findOne({
        tenantId: req.tenantId,
        customerId: finalCustomerId,
        notes: { $regex: new RegExp(`Payment towards previous dues received at checkout \\(${escapeRegex(oldSale.invoiceNumber)}\\)`, 'i') },
      }).session(session);

      if (overpayment > 0) {
        const prevOverpaymentAmount = existingOverpayment ? Number(existingOverpayment.amount) || 0 : 0;
        if (existingOverpayment) {
          existingOverpayment.amount = overpayment;
          existingOverpayment.paymentDate = oldSale.date || new Date();
          existingOverpayment.paymentMode = paymentMode || "cash";
          await existingOverpayment.save({ session });
        } else {
          const overpaymentRecord = new CustomerPayment({
            tenantId: req.tenantId,
            customerId: finalCustomerId,
            amount: overpayment,
            paymentDate: oldSale.date || new Date(),
            paymentMode: paymentMode || "cash",
            notes: `Payment towards previous dues received at checkout (${oldSale.invoiceNumber})`,
          });
          await overpaymentRecord.save({ session });
        }

        // Only distribute the incremental new overpayment if amount increased beyond what was already distributed
        const incrementalOverpayment = Math.round(Math.max(0, overpayment - prevOverpaymentAmount) * 100) / 100;
        if (incrementalOverpayment > 0) {
          const pendingOr: any[] = [{ customerId: finalCustomerId }];
          if (customerPhone && !isDummyPhone(customerPhone)) {
            pendingOr.push({ customerPhone, customerId: { $in: [null, undefined, finalCustomerId] } });
          }
          const pendingSales = await Sale.find({
            tenantId: req.tenantId,
            _id: { $ne: oldSale._id },
            status: { $in: ["pending", "partial"] },
            $or: pendingOr,
          })
            .sort({ date: 1 })
            .session(session);

          let remainingOverpayment = incrementalOverpayment;
          for (const pendingSale of pendingSales) {
            if (remainingOverpayment <= 0) break;
            const pendingDue = Math.round((Number(pendingSale.balanceDue) || 0) * 100) / 100;
            if (pendingDue > 0) {
              // Lock in down payment for legacy records before mutating amountPaid
              if (pendingSale.downPayment === undefined || pendingSale.downPayment === null) {
                pendingSale.downPayment = Math.max(0, Number(pendingSale.amountPaid) || 0);
              }
              const payAmt = Math.min(pendingDue, remainingOverpayment);
              pendingSale.amountPaid = Math.round(((Number(pendingSale.amountPaid) || 0) + payAmt) * 100) / 100;
              pendingSale.balanceDue = Math.max(0, Math.round((pendingDue - payAmt) * 100) / 100);
              remainingOverpayment = Math.round((remainingOverpayment - payAmt) * 100) / 100;
              pendingSale.status = pendingSale.balanceDue <= 0 ? "paid" : "partial";
              await pendingSale.save({ session });
            }
          }
        }
      } else if (existingOverpayment) {
        // Overpayment was reduced to 0 in this edit — remove the payment record
        await CustomerPayment.deleteOne({ _id: existingOverpayment._id }).session(session);
      }
    }

    // Commit transaction immediately to release DB locks
    await session.commitTransaction();
    session.endSession();
    session = null;

    // Attach in-memory populated product details for instant response without extra network trip
    const saleObj: any = oldSale.toObject();
    saleObj.items = saleObj.items.map((item: any) => {
      const p = productMap.get(item.productId?.toString());
      return {
        ...item,
        productId: p ? {
          _id: p._id,
          name: p.name,
          unit: p.unit,
          mrp: p.mrp,
          purchasePrice: p.purchasePrice,
          hasSubUnit: p.hasSubUnit,
          subUnitName: p.subUnitName,
          subUnitValue: p.subUnitValue,
          subUnitMrp: p.subUnitMrp,
          subUnitPurchasePrice: p.subUnitPurchasePrice,
          subUnitSalePrice: p.subUnitSalePrice,
          barcode: p.barcode,
          subUnitBarcode: p.subUnitBarcode,
          hsnCode: p.hsnCode,
          gstRate: p.gstRate
        } : item.productId
      };
    });

    res.json(saleObj);
  } catch (err: any) {
    if (session) {
      await session.abortTransaction();
    }
    console.error("❌ [SALE_ERROR] Failed to process sale:", err.message);
    res.status(400).json({ message: err.message });
  } finally {
    if (session) {
      session.endSession();
    }
  }
};

// @desc    Delete a sale (reverts stock)
// @route   DELETE /api/transactions/sales/:id
export const deleteSale = async (req: AuthRequest, res: Response) => {
  let session: any = await mongoose.startSession();
  session.startTransaction();

  try {
    const sale = await Sale.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
    }).session(session);
    if (!sale) throw new Error("Sale not found");

    const hasReturns =
      (sale.returnStatus && sale.returnStatus !== "none") ||
      sale.status === "returned" ||
      (await SaleReturn.exists({ saleId: sale._id, tenantId: req.tenantId }).session(session));
    if (hasReturns) {
      throw new Error("Cannot delete a bill that has Credit Notes / returned items.");
    }

    // Revert Stock
    const productIds = sale.items.map((i: any) => i.productId.toString());
    const products = await Product.find({
      _id: { $in: productIds },
      tenantId: req.tenantId,
    }).session(session);

    const productMap = new Map();
    products.forEach((p) => productMap.set(p._id.toString(), p));

    const bulkOperations = [];

    for (const item of sale.items) {
      const product = productMap.get(item.productId.toString());
      if (product) {
        const factor = item.conversionFactor || 1;
        const qtyToAdd = item.quantity / factor;
        bulkOperations.push({
          updateOne: {
            filter: { _id: product._id },
            update: { $inc: { stock: qtyToAdd } },
          },
        });
      }
    }

    if (bulkOperations.length > 0) {
      await Product.bulkWrite(bulkOperations, { session });
    }

    await SaleReturn.deleteMany({
      saleId: req.params.id,
      tenantId: req.tenantId,
    }).session(session);

    await Sale.deleteOne({
      _id: req.params.id,
      tenantId: req.tenantId,
    }).session(session);

    await session.commitTransaction();
    res.json({ message: "Sale deleted and stock reverted" });
  } catch (err: any) {
    await session.abortTransaction();
    res.status(400).json({ message: err.message });
  } finally {
    session.endSession();
  }
};

// @desc    Process a partial or full sales return (creates Credit Note, reverts stock, adjusts sale & customer ledger)
// @route   POST /api/transactions/sales/:id/return
export const processSaleReturn = async (req: AuthRequest, res: Response) => {
  let session: any = await mongoose.startSession();
  session.startTransaction();

  try {
    const {
      items: returnItemsInput,
      customItems: returnCustomItemsInput,
      refundMode = "cash",
      reason = "",
      returnDate,
    } = req.body;

    const validRefundModes = ["cash", "upi", "card", "bank_transfer", "credit_adjustment"];
    if (!validRefundModes.includes(refundMode)) {
      throw new Error("Invalid refund mode");
    }

    const sale = await Sale.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
    }).session(session);

    if (!sale) throw new Error("Sale not found");
    if (sale.returnStatus === "full" || sale.status === "returned") {
      throw new Error("This bill has already been fully returned");
    }

    const reqItems = (Array.isArray(returnItemsInput) ? returnItemsInput : []).filter(
      (i: any) => Number(i.quantity) > 0
    );
    const reqCustomItems = (Array.isArray(returnCustomItemsInput) ? returnCustomItemsInput : []).filter(
      (i: any) => Number(i.quantity) > 0
    );

    if (reqItems.length === 0 && reqCustomItems.length === 0) {
      throw new Error("Please select at least one item with quantity greater than 0 to return");
    }

    const productIds = sale.items.map((i: any) => i.productId.toString());
    const products = await Product.find({
      _id: { $in: productIds },
      tenantId: req.tenantId,
    }).session(session);

    const productMap = new Map<string, any>();
    products.forEach((p) => productMap.set(p._id.toString(), p));

    // Calculate current gross items total before return (for proportional special discount if partial)
    const currentGrossItemsTotal =
      sale.items.reduce((sum: number, i: any) => sum + Number(i.quantity) * Number(i.sellingPrice), 0) +
      (sale.customItems || []).reduce((sum: number, ci: any) => sum + Number(ci.quantity || 1) * Number(ci.price), 0);

    const bulkOperations: any[] = [];
    const returnedItemsPayload: any[] = [];
    const returnedCustomItemsPayload: any[] = [];

    let returnedGrossTotal = 0;
    let sumProfitReversed = 0;
    let sumTaxReversed = 0;

    // 1. Process Inventory Item Returns
    for (const reqItem of reqItems) {
      const retQty = Number(reqItem.quantity);
      if (isNaN(retQty) || retQty <= 0) continue;

      let saleItemIndex = -1;
      if (typeof reqItem.index === "number" && sale.items[reqItem.index]) {
        const candidate = sale.items[reqItem.index];
        if (!reqItem.productId || candidate.productId.toString() === reqItem.productId.toString()) {
          saleItemIndex = reqItem.index;
        }
      }
      if (saleItemIndex === -1 && reqItem.productId) {
        saleItemIndex = sale.items.findIndex(
          (i: any) =>
            i.productId.toString() === reqItem.productId.toString() &&
            (!reqItem.unit || i.unit === reqItem.unit) &&
            Number(i.quantity) > 0
        );
      }

      if (saleItemIndex === -1) {
        throw new Error("Returned product not found in original bill");
      }

      const saleItem: any = sale.items[saleItemIndex];
      const availQty = Number(saleItem.quantity) || 0;
      if (retQty > availQty + 1e-6) {
        throw new Error(`Return quantity (${retQty}) exceeds available bill quantity (${availQty})`);
      }
      const cleanRetQty = Math.min(retQty, availQty);

      const factor = Number(saleItem.conversionFactor) || 1;
      const baseQtyToRestore = cleanRetQty / factor;
      const product = productMap.get(saleItem.productId.toString());

      const lineReturnGross = Math.round(cleanRetQty * Number(saleItem.sellingPrice) * 100) / 100;
      const itemTaxReversed =
        availQty > 0
          ? Math.round((Number(saleItem.taxAmount || 0) * (cleanRetQty / availQty)) * 100) / 100
          : 0;

      let itemCostReversed = 0;
      const hasRecordedCost =
        saleItem.purchasePriceAtTime !== undefined && saleItem.purchasePriceAtTime !== null;
      if (hasRecordedCost) {
        const recordedCost = Number(saleItem.purchasePriceAtTime) || 0;
        const isBoxCostStoredOnSubUnit =
          factor > 1 &&
          product &&
          Number(product.purchasePrice || 0) > 0 &&
          Math.abs(recordedCost - Number(product.purchasePrice)) < 0.01 &&
          !(
            Number(product.subUnitPurchasePrice || 0) > 0 &&
            Math.abs(recordedCost - Number(product.subUnitPurchasePrice)) < 0.01
          );
        itemCostReversed = isBoxCostStoredOnSubUnit
          ? (recordedCost / factor) * cleanRetQty
          : recordedCost * cleanRetQty;
      } else {
        const baseCostPerUnit = product ? Number(product.purchasePrice || 0) : 0;
        itemCostReversed = baseCostPerUnit * baseQtyToRestore;
      }
      const itemProfitReversed = Math.round((lineReturnGross - itemCostReversed) * 100) / 100;

      returnedGrossTotal += lineReturnGross;
      sumProfitReversed += itemProfitReversed;
      sumTaxReversed += itemTaxReversed;

      saleItem.quantity = Math.max(0, Math.round((availQty - cleanRetQty) * 10000) / 10000);
      saleItem.taxAmount = Math.max(0, Math.round((Number(saleItem.taxAmount || 0) - itemTaxReversed) * 100) / 100);

      if (product) {
        bulkOperations.push({
          updateOne: {
            filter: { _id: product._id },
            update: { $inc: { stock: baseQtyToRestore } },
          },
        });
      }

      returnedItemsPayload.push({
        productId: saleItem.productId,
        productName: product?.name || reqItem.productName || "Product",
        quantity: cleanRetQty,
        unit: saleItem.unit,
        conversionFactor: factor,
        sellingPrice: Number(saleItem.sellingPrice),
        purchasePriceAtTime: Number(saleItem.purchasePriceAtTime || 0),
        mrpAtTime: Number(saleItem.mrpAtTime || 0),
        taxRate: Number(saleItem.taxRate || 0),
        taxAmount: itemTaxReversed,
        refundAmount: lineReturnGross,
        profitReversed: itemProfitReversed,
      });
    }

    // 2. Process Custom / Direct Item Returns
    const saleCustomItems = sale.customItems || [];
    for (const reqCustom of reqCustomItems) {
      const retQty = Number(reqCustom.quantity);
      if (isNaN(retQty) || retQty <= 0) continue;

      let customIndex = -1;
      if (typeof reqCustom.index === "number" && saleCustomItems[reqCustom.index]) {
        customIndex = reqCustom.index;
      } else if (reqCustom.name) {
        customIndex = saleCustomItems.findIndex(
          (ci: any) => ci.name === reqCustom.name && Number(ci.quantity || 0) > 0
        );
      }

      if (customIndex === -1) {
        throw new Error(`Custom item "${reqCustom.name || ""}" not found in original bill`);
      }

      const customItem: any = saleCustomItems[customIndex];
      const availQty = Number(customItem.quantity) || 0;
      if (retQty > availQty + 1e-6) {
        throw new Error(`Return quantity (${retQty}) exceeds available quantity (${availQty}) for ${customItem.name}`);
      }
      const cleanRetQty = Math.min(retQty, availQty);

      const unitPrice = Number(customItem.price) || 0;
      const lineReturnGross = Math.round(cleanRetQty * unitPrice * 100) / 100;
      const itemTaxReversed =
        availQty > 0
          ? Math.round((Number(customItem.taxAmount || 0) * (cleanRetQty / availQty)) * 100) / 100
          : 0;

      const purchasePrice = Number(customItem.purchasePrice) || 0;
      const profitAmount = Number(customItem.profitAmount) || 0;
      const profitPercent = Number(customItem.profitPercent) || 0;

      let itemProfitReversed = 0;
      if (purchasePrice > 0) {
        itemProfitReversed = (unitPrice - purchasePrice) * cleanRetQty;
      } else if (profitAmount > 0) {
        itemProfitReversed = profitAmount * cleanRetQty;
      } else {
        itemProfitReversed = (lineReturnGross * profitPercent) / 100;
      }
      itemProfitReversed = Math.round(itemProfitReversed * 100) / 100;

      returnedGrossTotal += lineReturnGross;
      sumProfitReversed += itemProfitReversed;
      sumTaxReversed += itemTaxReversed;

      customItem.quantity = Math.max(0, Math.round((availQty - cleanRetQty) * 10000) / 10000);
      customItem.taxAmount = Math.max(0, Math.round((Number(customItem.taxAmount || 0) - itemTaxReversed) * 100) / 100);

      returnedCustomItemsPayload.push({
        name: customItem.name,
        quantity: cleanRetQty,
        price: unitPrice,
        purchasePrice,
        profitPercent,
        profitAmount,
        taxRate: Number(customItem.taxRate || customItem.gstRate || 0),
        taxAmount: itemTaxReversed,
        refundAmount: lineReturnGross,
        profitReversed: itemProfitReversed,
      });
    }

    // Remove fully returned items from active bill arrays
    sale.items = sale.items.filter((i: any) => Number(i.quantity) > 0);
    sale.customItems = saleCustomItems.filter((ci: any) => Number(ci.quantity) > 0);

    const noItemsLeft = sale.items.length === 0 && sale.customItems.length === 0;
    const hasAdditionalItems = Array.isArray(sale.additionalItems) && sale.additionalItems.length > 0;

    if (sale.originalTotalAmount === undefined || sale.originalTotalAmount === null) {
      sale.originalTotalAmount = Number(sale.totalAmount) || 0;
    }

    let totalReturnAmount = 0;
    let totalProfitReversed = 0;
    let totalTaxReversed = 0;
    let discountAdj = 0;
    let roundOffAdj = 0;

    if (noItemsLeft && !hasAdditionalItems) {
      // Exact full bill return — zeroes out residual round-off and special discount cleanly
      totalReturnAmount = Number(sale.totalAmount) || 0;
      totalProfitReversed = Number(sale.totalProfit) || 0;
      totalTaxReversed = Number(sale.taxAmount) || 0;
      discountAdj = Number(sale.specialDiscount) || 0;
      roundOffAdj = Math.round((totalReturnAmount - returnedGrossTotal + discountAdj) * 100) / 100;

      sale.totalAmount = 0;
      sale.totalProfit = 0;
      sale.taxAmount = 0;
      sale.specialDiscount = 0;
      sale.specialDiscountPercent = 0;
      sale.roundOffAmount = 0;
    } else {
      const curSpecialDisc = Number(sale.specialDiscount) || 0;
      if (curSpecialDisc > 0 && currentGrossItemsTotal > 0) {
        discountAdj = noItemsLeft
          ? curSpecialDisc
          : Math.round((returnedGrossTotal / currentGrossItemsTotal) * curSpecialDisc * 100) / 100;
        sale.specialDiscount = Math.max(0, Math.round((curSpecialDisc - discountAdj) * 100) / 100);
      }

      totalReturnAmount = Math.max(0, Math.round((returnedGrossTotal - discountAdj) * 100) / 100);
      totalReturnAmount = Math.min(totalReturnAmount, Number(sale.totalAmount) || 0);
      totalProfitReversed = Math.round(sumProfitReversed * 100) / 100;
      totalTaxReversed = Math.round(sumTaxReversed * 100) / 100;

      sale.totalAmount = Math.max(0, Math.round((Number(sale.totalAmount) - totalReturnAmount) * 100) / 100);
      sale.totalProfit = Math.round((Number(sale.totalProfit) - totalProfitReversed) * 100) / 100;
      sale.taxAmount = Math.max(0, Math.round((Number(sale.taxAmount || 0) - totalTaxReversed) * 100) / 100);
    }

    // 3. Generate unique Credit Note Number atomically
    const updatedTenant = await Tenant.findByIdAndUpdate(
      req.tenantId,
      { $inc: { nextCreditNoteNumber: 1 } },
      { session, new: true }
    );
    if (!updatedTenant) throw new Error("Unauthorized or Business not found");

    let currentCNNum = updatedTenant.nextCreditNoteNumber || 1;
    let creditNoteNumber = `CN-${currentCNNum}`;
    let existingCN: any = await SaleReturn.findOne({ tenantId: req.tenantId, creditNoteNumber })
      .session(session)
      .select("_id")
      .lean();

    while (existingCN) {
      currentCNNum++;
      creditNoteNumber = `CN-${currentCNNum}`;
      existingCN = await SaleReturn.findOne({ tenantId: req.tenantId, creditNoteNumber })
        .session(session)
        .select("_id")
        .lean();
    }

    if (currentCNNum > (updatedTenant.nextCreditNoteNumber || 1)) {
      await Tenant.findByIdAndUpdate(
        req.tenantId,
        { nextCreditNoteNumber: currentCNNum },
        { session }
      );
    }

    // Resolve customerId even on legacy phone/name-matched bills so ledger & refunds stay synced
    let resolvedCustomerId: any = sale.customerId || null;
    if (!resolvedCustomerId && sale.customerPhone && !isDummyPhone(sale.customerPhone)) {
      const matchedCust = await Customer.findOne({
        tenantId: req.tenantId,
        phone: sale.customerPhone,
      })
        .session(session)
        .select("_id")
        .lean();
      if (matchedCust) {
        resolvedCustomerId = matchedCust._id;
        sale.customerId = resolvedCustomerId;
      }
    } else if (
      !resolvedCustomerId &&
      sale.customerName &&
      sale.customerName.trim().toLowerCase() !== "cash sale"
    ) {
      const matchedCust = await Customer.findOne({
        tenantId: req.tenantId,
        name: { $regex: new RegExp(`^${escapeRegex(sale.customerName.trim())}$`, "i") },
        $or: [{ phone: "" }, { phone: { $exists: false } }, { phone: null }],
      })
        .session(session)
        .select("_id")
        .lean();
      if (matchedCust) {
        resolvedCustomerId = matchedCust._id;
        sale.customerId = resolvedCustomerId;
      }
    }

    // 4. Reconcile Payment, Balance Due & Customer Ledger
    const prevBalanceDue = Math.max(0, Number(sale.balanceDue) || 0);
    const prevAmountPaid = Math.max(0, Number(sale.amountPaid) || 0);
    const prevDownPayment =
      sale.downPayment !== undefined && sale.downPayment !== null
        ? Math.max(0, Number(sale.downPayment))
        : prevAmountPaid;

    const dueReduced = Math.min(prevBalanceDue, totalReturnAmount);
    const excessAfterDue = Math.max(0, Math.round((totalReturnAmount - dueReduced) * 100) / 100);

    const newBalanceDue = Math.max(0, Math.round((prevBalanceDue - dueReduced) * 100) / 100);
    const newAmountPaid = Math.max(0, Math.round((prevAmountPaid - excessAfterDue) * 100) / 100);
    const newDownPayment = Math.min(prevDownPayment, newAmountPaid);

    const postBillingPaid = Math.max(0, Math.round((prevAmountPaid - prevDownPayment) * 100) / 100);
    const refundFromPostBilling = Math.min(excessAfterDue, postBillingPaid);
    const refundFromDownPayment = Math.max(0, Math.round((excessAfterDue - refundFromPostBilling) * 100) / 100);

    const finalReturnDate =
      returnDate && !isNaN(new Date(returnDate).getTime()) ? new Date(returnDate) : new Date();

    let cashRefunded = 0;
    if (excessAfterDue > 0) {
      if (refundMode === "credit_adjustment") {
        if (!resolvedCustomerId) {
          throw new Error(
            "Customer account is required to keep refund as Advance Credit (Jama). Please choose Cash/UPI/Card refund."
          );
        }
        if (refundFromDownPayment > 0) {
          const creditRecord = new CustomerPayment({
            tenantId: req.tenantId,
            customerId: resolvedCustomerId,
            amount: refundFromDownPayment,
            paymentDate: finalReturnDate,
            paymentMode: "cash",
            notes: `Return credit (${creditNoteNumber}) against ${sale.invoiceNumber}`,
          });
          await creditRecord.save({ session });
        }

        // Apply freed/credited Jama towards any other oldest pending bills so To Collect & bill dues stay synced
        const pendingOr: any[] = [{ customerId: resolvedCustomerId }];
        if (sale.customerPhone && !isDummyPhone(sale.customerPhone)) {
          pendingOr.push({
            customerPhone: sale.customerPhone,
            customerId: { $in: [null, undefined, resolvedCustomerId] },
          });
        } else if (sale.customerName && sale.customerName.trim().toLowerCase() !== "cash sale") {
          pendingOr.push({
            customerName: { $regex: new RegExp(`^${escapeRegex(sale.customerName.trim())}$`, "i") },
            customerId: { $exists: false },
            customerPhone: { $in: ["", null, undefined] },
          });
        }
        const pendingSales = await Sale.find({
          tenantId: req.tenantId,
          _id: { $ne: sale._id },
          status: { $in: ["pending", "partial"] },
          $or: pendingOr,
        })
          .sort({ date: 1 })
          .session(session);

        let remainingCredit = excessAfterDue;
        for (const pendingSale of pendingSales) {
          if (remainingCredit <= 0) break;
          const pendingDue = Math.round((Number(pendingSale.balanceDue) || 0) * 100) / 100;
          if (pendingDue > 0) {
            if (pendingSale.downPayment === undefined || pendingSale.downPayment === null) {
              pendingSale.downPayment = Math.max(0, Number(pendingSale.amountPaid) || 0);
            }
            const applyAmt = Math.min(pendingDue, remainingCredit);
            pendingSale.amountPaid = Math.round(((Number(pendingSale.amountPaid) || 0) + applyAmt) * 100) / 100;
            pendingSale.balanceDue = Math.max(0, Math.round((pendingDue - applyAmt) * 100) / 100);
            remainingCredit = Math.round((remainingCredit - applyAmt) * 100) / 100;
            pendingSale.status = pendingSale.balanceDue <= 0 ? "paid" : "partial";
            await pendingSale.save({ session });
          }
        }
      } else {
        cashRefunded = excessAfterDue;
        if (refundFromPostBilling > 0 && resolvedCustomerId) {
          const refundAdjustmentRecord = new CustomerPayment({
            tenantId: req.tenantId,
            customerId: resolvedCustomerId,
            amount: -refundFromPostBilling,
            paymentDate: finalReturnDate,
            paymentMode: refundMode,
            notes: `Refund paid for Return ${creditNoteNumber} (${sale.invoiceNumber})`,
          });
          await refundAdjustmentRecord.save({ session });
        }
      }
    }

    sale.balanceDue = newBalanceDue;
    sale.amountPaid = newAmountPaid;
    sale.downPayment = newDownPayment;
    sale.returnedAmount = Math.round(((Number(sale.returnedAmount) || 0) + totalReturnAmount) * 100) / 100;

    if (noItemsLeft && !hasAdditionalItems) {
      sale.returnStatus = "full";
      sale.status = "returned";
    } else {
      sale.returnStatus = "partial";
      if (newBalanceDue <= 0) {
        sale.status = "paid";
      } else if (newAmountPaid > 0) {
        sale.status = "partial";
      } else {
        sale.status = "pending";
      }
    }

    if (bulkOperations.length > 0) {
      await Product.bulkWrite(bulkOperations, { session });
    }

    const saleReturn = new SaleReturn({
      tenantId: req.tenantId,
      saleId: sale._id,
      invoiceNumber: sale.invoiceNumber,
      creditNoteNumber,
      customerId: resolvedCustomerId || undefined,
      customerName: sale.customerName,
      customerPhone: sale.customerPhone,
      createdBy: req.user?._id,
      items: returnedItemsPayload,
      customItems: returnedCustomItemsPayload,
      totalReturnAmount,
      discountAdjustment: discountAdj,
      roundOffAdjustment: roundOffAdj,
      totalProfitReversed,
      totalTaxReversed,
      dueReduced,
      cashRefunded,
      refundMode,
      reason,
      returnDate: finalReturnDate,
    });

    await sale.save({ session });
    await saleReturn.save({ session });

    await session.commitTransaction();

    const populatedSale = await Sale.findById(sale._id)
      .populate("items.productId", "name unit mrp purchasePrice hasSubUnit subUnitName subUnitValue subUnitMrp subUnitPurchasePrice subUnitSalePrice")
      .populate("createdBy", "name role");

    res.status(201).json({
      message: `Return processed successfully (${creditNoteNumber})`,
      saleReturn,
      sale: populatedSale,
    });
  } catch (err: any) {
    await session.abortTransaction();
    res.status(400).json({ message: err.message });
  } finally {
    session.endSession();
  }
};

// @desc    Get all sales returns (Credit Notes)
// @route   GET /api/transactions/returns
export const getSaleReturns = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = new mongoose.Types.ObjectId(req.tenantId as string);
    const { saleId, search } = req.query;

    const query: any = { tenantId };
    if (saleId) {
      if (!mongoose.Types.ObjectId.isValid(saleId as string)) {
        return res.status(400).json({ message: "Invalid sale ID" });
      }
      query.saleId = new mongoose.Types.ObjectId(saleId as string);
    }
    if (search && typeof search === "string" && search.trim()) {
      const escaped = escapeRegex(search.trim());
      query.$or = [
        { creditNoteNumber: { $regex: escaped, $options: "i" } },
        { invoiceNumber: { $regex: escaped, $options: "i" } },
        { customerName: { $regex: escaped, $options: "i" } },
        { customerPhone: { $regex: escaped, $options: "i" } },
      ];
    }

    const returns = await SaleReturn.find(query)
      .populate("createdBy", "name role")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    res.status(200).json(returns);
  } catch (err: any) {
    res.status(500).json({ message: err.message });
  }
};

// @desc    Get all purchases
// @route   GET /api/transactions/purchases
// @desc    Get all purchases (Paginated)
// @route   GET /api/transactions/purchases
export const getPurchases = async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const skip = (page - 1) * limit;

    const { startDate, endDate, search } = req.query;
    const tenantId = new mongoose.Types.ObjectId(req.tenantId as string);
    let query: any = { tenantId };

    if (search) {
      query.supplierName = { $regex: search as string, $options: "i" };
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) {
        const start = new Date(startDate as string);
        start.setHours(0, 0, 0, 0);
        query.date.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate as string);
        end.setHours(23, 59, 59, 999);
        query.date.$lte = end;
      }
    }

    const [purchases, totalCount] = await Promise.all([
      Purchase.find(query)
        .populate("items.productId", "name unit mrp purchasePrice hasSubUnit subUnitName subUnitValue subUnitMrp subUnitPurchasePrice subUnitSalePrice")
        .sort({ date: -1 })
        .skip(skip)
        .limit(limit),
      Purchase.countDocuments(query),
    ]);

    res.status(200).json({
      purchases,
      pagination: {
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
        currentPage: page,
        limit,
      },
    });
  } catch (err: any) {
    res.status(500).json({ message: err.message });
  }
};

// @desc    Process a new purchase (increases stock)
// @route   POST /api/transactions/purchases
export const processPurchase = async (req: AuthRequest, res: Response) => {
  const {
    supplierName,
    supplierGSTIN,
    supplierPhone,
    supplierAddress,
    billNumber,
    items,
    totalAmount,
    taxAmount,
    discount,
    paymentMode,
    paymentStatus,
    date,
  } = req.body;
  let session: any = await mongoose.startSession();
  session.startTransaction();

  try {
    if (!items || !Array.isArray(items) || items.length === 0) {
      throw new Error("At least one item is required");
    }

    const processedItems = [];
    
    // Pre-fetch all original products
    const productIds = items.map((i: any) => i.productId.toString());
    const originalProducts = await Product.find({
      _id: { $in: productIds },
      tenantId: req.tenantId,
    }).session(session);

    const originalProductMap = new Map();
    originalProducts.forEach((p) => originalProductMap.set(p._id.toString(), p));

    const bulkOperations = [];

    for (const item of items) {
      const { productId, quantity, purchasePrice, sellingPrice, mrp, name, unit, conversionFactor = 1, taxRate, taxAmount: itemTaxAmount, hsnCode } = item;

      if (Number(quantity) <= 0)
        throw new Error(`Quantity for ${name || 'item'} must be greater than 0`);
      if (Number(purchasePrice) < 0)
        throw new Error(`Purchase price for ${name || 'item'} cannot be negative`);

      // 1. Find the selected product from memory
      const originalProduct = originalProductMap.get(productId.toString());
      if (!originalProduct) throw new Error(`Product not found: ${productId}`);

      let targetProduct = originalProduct;
      let isNewBatch = false;

      // 2. If price/mrp/sellingPrice differs, find or create a new batch
      const numPurchasePrice = Number(purchasePrice);
      const numSellingPrice = sellingPrice !== undefined ? Number(sellingPrice) : originalProduct.pricePerUnit;
      const numMRP = mrp !== undefined ? Number(mrp) : originalProduct.mrp;
      const numConversionFactor = Number(conversionFactor) || 1;

      if (
        numPurchasePrice !== originalProduct.purchasePrice ||
        (sellingPrice !== undefined && numSellingPrice !== originalProduct.pricePerUnit) ||
        (mrp !== undefined && numMRP !== originalProduct.mrp)
      ) {
        const existingBatch = await Product.findOne({
          tenantId: req.tenantId,
          name: originalProduct.name,
          purchasePrice: numPurchasePrice,
          pricePerUnit: numSellingPrice,
          mrp: numMRP,
        }).session(session);

        if (existingBatch) {
          targetProduct = existingBatch;
        } else {
          // Create a new batch/product entry
          const count = await Product.countDocuments({
            tenantId: req.tenantId,
            name: originalProduct.name,
          }).session(session);

          targetProduct = new Product({
            tenantId: req.tenantId,
            name: originalProduct.name,
            category: originalProduct.category,
            unit: originalProduct.unit || unit,
            barcode: originalProduct.barcode,
            pricePerUnit: numSellingPrice,
            mrp: numMRP,
            purchasePrice: numPurchasePrice,
            stock: 0, // Will be updated below
            batchNumber: `Batch ${count + 1}`,
            minStockAlert: originalProduct.minStockAlert,
            hsnCode: hsnCode || originalProduct.hsnCode,
            gstRate: taxRate !== undefined ? taxRate : originalProduct.gstRate
          });
          await targetProduct.save({ session });
          isNewBatch = true;
        }
      }

      // Update Target Product Stock in memory
      targetProduct.stock += Number(quantity) / numConversionFactor;
      targetProduct.purchasePrice = numPurchasePrice;
      
      if (isNewBatch) {
        await targetProduct.save({ session });
      } else {
        bulkOperations.push({
          updateOne: {
            filter: { _id: targetProduct._id },
            update: {
              $inc: { stock: Number(quantity) / numConversionFactor },
              $set: { purchasePrice: numPurchasePrice }
            }
          }
        });
      }

      processedItems.push({
        productId: targetProduct._id,
        name: name || targetProduct.name,
        quantity: Number(quantity),
        unit: unit || targetProduct.unit,
        conversionFactor: numConversionFactor,
        purchasePrice: numPurchasePrice,
        taxRate: taxRate || 0,
        taxAmount: itemTaxAmount || 0,
        hsnCode: hsnCode || targetProduct.hsnCode || ""
      });
    }

    if (bulkOperations.length > 0) {
      await Product.bulkWrite(bulkOperations, { session });
    }

    // 3. Create Purchase Record
    const purchase = new Purchase({
      tenantId: req.tenantId,
      supplierName,
      supplierGSTIN,
      supplierPhone,
      supplierAddress,
      billNumber,
      items: processedItems,
      totalAmount: totalAmount || processedItems.reduce((acc, item) => acc + (item.quantity * item.purchasePrice), 0),
      taxAmount: taxAmount || 0,
      discount: discount || 0,
      paymentMode: paymentMode || "cash",
      paymentStatus: paymentStatus || "paid",
      date: date || new Date(),
    });

    await purchase.save({ session });

    await session.commitTransaction();
    res.status(201).json(purchase);
  } catch (err: any) {
    await session.abortTransaction();
    res.status(400).json({ message: err.message });
  } finally {
    session.endSession();
  }
};

// @desc    Update a purchase (syncs stock)
// @route   PUT /api/transactions/purchases/:id
export const updatePurchase = async (req: AuthRequest, res: Response) => {
  const {
    supplierName,
    supplierGSTIN,
    supplierPhone,
    supplierAddress,
    billNumber,
    items,
    totalAmount,
    taxAmount,
    discount,
    paymentMode,
    paymentStatus,
    date,
  } = req.body;
  let session: any = await mongoose.startSession();
  session.startTransaction();

  try {
    const oldPurchase = await Purchase.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
    }).session(session);
    if (!oldPurchase) throw new Error("Purchase not found");

    // 1. Fetch all products from old and new items
    const oldProductIds = oldPurchase.items.map((i: any) => i.productId.toString());
    const newProductIds = items.map((i: any) => i.productId.toString());
    const allProductIds = [...new Set([...oldProductIds, ...newProductIds])];

    const products = await Product.find({
      _id: { $in: allProductIds },
      tenantId: req.tenantId,
    }).session(session);

    const productMap = new Map();
    products.forEach((p) => productMap.set(p._id.toString(), p));

    const bulkOperations = [];

    // 2. Revert Old Stock from all items
    for (const oldItem of oldPurchase.items) {
      const oldProduct = productMap.get(oldItem.productId.toString());
      if (oldProduct) {
        oldProduct.stock -= Number(oldItem.quantity);
        bulkOperations.push({
          updateOne: {
            filter: { _id: oldProduct._id },
            update: { $inc: { stock: -Number(oldItem.quantity) } },
          },
        });
      }
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      throw new Error("At least one item is required");
    }

    const processedItems = [];

    // 3. Process New Items
    for (const item of items) {
      const { productId, quantity, purchasePrice, sellingPrice, mrp, name, unit, taxRate, taxAmount: itemTaxAmount, hsnCode } = item;

      const selectedProduct = productMap.get(productId.toString());
      if (!selectedProduct) throw new Error(`Selected product not found: ${productId}`);

      let targetProduct = selectedProduct;
      let isNewBatch = false;

      const numPurchasePrice = Number(purchasePrice);
      const numSellingPrice = sellingPrice !== undefined ? Number(sellingPrice) : selectedProduct.pricePerUnit;
      const numMRP = mrp !== undefined ? Number(mrp) : selectedProduct.mrp;

      if (
        numPurchasePrice !== selectedProduct.purchasePrice ||
        (sellingPrice !== undefined && numSellingPrice !== selectedProduct.pricePerUnit) ||
        (mrp !== undefined && numMRP !== selectedProduct.mrp)
      ) {
        const existingBatch = await Product.findOne({
          tenantId: req.tenantId,
          name: selectedProduct.name,
          purchasePrice: numPurchasePrice,
          pricePerUnit: numSellingPrice,
          mrp: numMRP,
        }).session(session);

        if (existingBatch) {
          targetProduct = existingBatch;
        } else {
          const count = await Product.countDocuments({
            tenantId: req.tenantId,
            name: selectedProduct.name,
          }).session(session);

          targetProduct = new Product({
            tenantId: req.tenantId,
            name: selectedProduct.name,
            category: selectedProduct.category,
            unit: selectedProduct.unit || unit,
            barcode: selectedProduct.barcode,
            pricePerUnit: numSellingPrice,
            mrp: numMRP,
            purchasePrice: numPurchasePrice,
            stock: 0,
            batchNumber: `Batch ${count + 1}`,
            minStockAlert: selectedProduct.minStockAlert,
            hsnCode: hsnCode || selectedProduct.hsnCode,
            gstRate: taxRate !== undefined ? taxRate : selectedProduct.gstRate
          });
          await targetProduct.save({ session });
          isNewBatch = true;
        }
      }

      // Apply New Stock in memory
      targetProduct.stock += Number(quantity);
      targetProduct.purchasePrice = numPurchasePrice;

      if (isNewBatch) {
        await targetProduct.save({ session });
      } else {
        bulkOperations.push({
          updateOne: {
            filter: { _id: targetProduct._id },
            update: {
              $inc: { stock: Number(quantity) },
              $set: { purchasePrice: numPurchasePrice }
            },
          },
        });
      }

      processedItems.push({
        productId: targetProduct._id,
        name: name || targetProduct.name,
        quantity: Number(quantity),
        unit: unit || targetProduct.unit,
        purchasePrice: numPurchasePrice,
        taxRate: taxRate || 0,
        taxAmount: itemTaxAmount || 0,
        hsnCode: hsnCode || targetProduct.hsnCode || ""
      });
    }

    if (bulkOperations.length > 0) {
      await Product.bulkWrite(bulkOperations, { session });
    }

    // 4. Update Purchase Record
    oldPurchase.supplierName = supplierName;
    oldPurchase.supplierGSTIN = supplierGSTIN || oldPurchase.supplierGSTIN;
    oldPurchase.supplierPhone = supplierPhone || oldPurchase.supplierPhone;
    oldPurchase.supplierAddress = supplierAddress || oldPurchase.supplierAddress;
    oldPurchase.billNumber = billNumber || oldPurchase.billNumber;
    oldPurchase.items = processedItems;
    oldPurchase.totalAmount = totalAmount || processedItems.reduce((acc, item) => acc + (item.quantity * item.purchasePrice), 0);
    oldPurchase.taxAmount = taxAmount !== undefined ? taxAmount : oldPurchase.taxAmount;
    oldPurchase.discount = discount !== undefined ? discount : oldPurchase.discount;
    oldPurchase.paymentMode = paymentMode || oldPurchase.paymentMode;
    oldPurchase.paymentStatus = paymentStatus || oldPurchase.paymentStatus;
    oldPurchase.date = date || oldPurchase.date;

    await oldPurchase.save({ session });

    await session.commitTransaction();
    res.json(oldPurchase);
  } catch (err: any) {
    await session.abortTransaction();
    res.status(400).json({ message: err.message });
  } finally {
    session.endSession();
  }
};

// @desc    Delete a purchase (reverts stock)
// @route   DELETE /api/transactions/purchases/:id
export const deletePurchase = async (req: AuthRequest, res: Response) => {
  let session: any = await mongoose.startSession();
  session.startTransaction();

  try {
    const purchase = await Purchase.findOne({
      _id: req.params.id,
      tenantId: req.tenantId,
    }).session(session);
    if (!purchase) throw new Error("Purchase not found");

    // Revert Stock for all items
    const productIds = purchase.items.map((i: any) => i.productId.toString());
    const products = await Product.find({
      _id: { $in: productIds },
      tenantId: req.tenantId,
    }).session(session);

    const productMap = new Map();
    products.forEach((p) => productMap.set(p._id.toString(), p));

    const bulkOperations = [];

    for (const item of purchase.items) {
      const product = productMap.get(item.productId.toString());
      if (product) {
        bulkOperations.push({
          updateOne: {
            filter: { _id: product._id },
            update: { $inc: { stock: -Number(item.quantity) } },
          },
        });
      }
    }

    if (bulkOperations.length > 0) {
      await Product.bulkWrite(bulkOperations, { session });
    }

    await Purchase.deleteOne({
      _id: req.params.id,
      tenantId: req.tenantId,
    }).session(session);

    await session.commitTransaction();
    res.json({ message: "Purchase deleted and stock reverted" });
  } catch (err: any) {
    await session.abortTransaction();
    res.status(400).json({ message: err.message });
  } finally {
    session.endSession();
  }
};
// @desc    Get sale by ID for public invoice viewing (No Auth)
// @route   GET /api/transactions/public-sale/:id
export const getPublicSale = async (req: Request, res: Response) => {
  try {
    const sale = await Sale.findById(req.params.id)
      .populate("items.productId", "name unit mrp hasSubUnit subUnitName subUnitValue subUnitMrp subUnitSalePrice")
      .populate(
        "tenantId",
        "companyName phone address email logoUrl signature upiId billingEmail billingAddress name socialLinks",
      );

    if (!sale) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    // Sanitize public payload: strictly protect merchant's internal purchase costs and profit margins
    const saleObj: any = sale.toObject();
    delete saleObj.totalProfit;
    if (Array.isArray(saleObj.items)) {
      saleObj.items = saleObj.items.map((it: any) => {
        delete it.purchasePriceAtTime;
        delete it.profitPercent;
        delete it.profitAmount;
        if (it.productId && typeof it.productId === 'object') {
          delete it.productId.purchasePrice;
          delete it.productId.subUnitPurchasePrice;
        }
        return it;
      });
    }
    if (Array.isArray(saleObj.customItems)) {
      saleObj.customItems = saleObj.customItems.map((ci: any) => {
        delete ci.purchasePrice;
        delete ci.profitPercent;
        delete ci.profitAmount;
        return ci;
      });
    }
    if (Array.isArray(saleObj.additionalItems)) {
      saleObj.additionalItems = saleObj.additionalItems.map((ai: any) => {
        delete ai.purchasePrice;
        delete ai.profitPercent;
        delete ai.profitAmount;
        return ai;
      });
    }

    res.status(200).json(saleObj);
  } catch (err: any) {
    res.status(500).json({ message: err.message });
  }
};
