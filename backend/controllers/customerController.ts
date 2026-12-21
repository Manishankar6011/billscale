import mongoose from 'mongoose';
import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import Customer from '../models/Customer';
import CustomerPayment from '../models/CustomerPayment';
import Sale from '../models/Sale';
import SaleReturn from '../models/SaleReturn';

import {
    escapeRegex,
    isDummyPhone,
    round2,
    calculateCustomerDue,
    calculateCustomersDuesBatch,
    reconcileCustomerSales,
    resolveSaleDownPayment
} from '../utils/dueCalculator';

export { escapeRegex, isDummyPhone, calculateCustomerDue };

// @desc    Search customers by name or phone
// @route   GET /api/customers/search
// @access  Private
export const searchCustomers = async (req: AuthRequest, res: Response) => {
    try {
        const { query } = req.query;
        const tenantIdStr = req.tenantId as string;
        const tenantId = new mongoose.Types.ObjectId(tenantIdStr);
        
        let filter: any = { tenantId };
        if (query) {
            const escaped = escapeRegex((query as string).trim());
            filter.$or = [
                { name: { $regex: escaped, $options: 'i' } },
                { phone: { $regex: escaped, $options: 'i' } }
            ];
        }

        const customers = await Customer.find(filter).sort({ createdAt: -1 }).limit(10).lean();

        if (customers.length === 0) {
            return res.status(200).json([]);
        }

        const { statsMap } = await calculateCustomersDuesBatch(tenantId, customers);
        const customersWithDues = customers.map(c => ({
            ...c,
            totalDue: statsMap.get(c._id.toString())?.netDue ?? 0
        }));

        res.status(200).json(customersWithDues);
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Get single customer balance / dues
// @route   GET /api/customers/:id/dues
// @access  Private
export const getCustomerBalance = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = req.tenantId;
        const customerId = req.params.id;
        const excludeSaleIdRaw = req.query.excludeSaleId as string | undefined;
        const excludeSaleId = excludeSaleIdRaw && mongoose.Types.ObjectId.isValid(excludeSaleIdRaw)
            ? excludeSaleIdRaw
            : undefined;

        const customer = await Customer.findOne({ _id: customerId, tenantId }).lean();
        if (!customer) {
            return res.status(404).json({ message: 'Customer not found' });
        }

        const totalDue = await calculateCustomerDue(tenantId, customer, excludeSaleId);

        res.status(200).json({
            customerId: customer._id,
            name: customer.name,
            phone: customer.phone,
            totalDue
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Get all customers with stats
// @route   GET /api/customers
// @access  Private
export const getCustomers = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = new mongoose.Types.ObjectId(req.tenantId as string);
        const customers = await Customer.find({ tenantId })
            .select('name phone address gstin state stateCode')
            .lean();

        const { statsMap } = await calculateCustomersDuesBatch(tenantId, customers);

        const customersWithStats = customers
            .map(c => {
                const stats = statsMap.get(c._id.toString());
                return {
                    _id: c._id,
                    name: c.name,
                    phone: c.phone,
                    address: c.address,
                    gstin: c.gstin,
                    totalSales: stats?.invoiceCount || 0,
                    totalAmount: stats?.totalAmount || 0,
                    totalPaid: stats?.totalPaid || 0,
                    totalDue: stats?.netDue || 0,
                    lastSaleDate: stats?.lastSaleDate || null,
                    invoiceCount: stats?.invoiceCount || 0
                };
            })
            .sort((a, b) => b.totalAmount - a.totalAmount);

        res.status(200).json(customersWithStats);
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Create new customer
// @route   POST /api/customers
// @access  Private
export const createCustomer = async (req: AuthRequest, res: Response) => {
    try {
        const { name, phone, email, address, gstin, state, stateCode } = req.body;
        const tenantId = req.tenantId;

        // Check if phone already exists for this tenant
        if (phone) {
            const existingCustomer = await Customer.findOne({ tenantId, phone });
            if (existingCustomer) {
                return res.status(400).json({ message: 'Customer with this phone number already exists' });
            }
        }

        const customer = new Customer({
            tenantId,
            name,
            phone: phone || undefined,
            email,
            address,
            gstin,
            state,
            stateCode
        });

        await customer.save();
        res.status(201).json(customer);
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Update customer
// @route   PUT /api/customers/:id
// @access  Private
export const updateCustomer = async (req: AuthRequest, res: Response) => {
    try {
        const { name, phone, email, address, gstin, state, stateCode } = req.body;
        const tenantId = req.tenantId;

        const customer = await Customer.findOne({ _id: req.params.id, tenantId });
        if (!customer) {
            return res.status(404).json({ message: 'Customer not found' });
        }

        if (name) customer.name = name;
        if (phone !== undefined) customer.phone = phone;
        if (email !== undefined) customer.email = email;
        if (address !== undefined) customer.address = address;
        if (gstin !== undefined) customer.gstin = gstin;
        if (state !== undefined) customer.state = state;
        if (stateCode !== undefined) customer.stateCode = stateCode;

        await customer.save();
        res.status(200).json(customer);
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Get customer ledger (sales & payments)
// @route   GET /api/customers/:id/ledger
// @access  Private
export const getCustomerLedger = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = req.tenantId;
        const customerId = req.params.id;
        
        const customer = await Customer.findOne({ _id: customerId, tenantId });
        if (!customer) {
            return res.status(404).json({ message: 'Customer not found' });
        }

        // Fetch sales
        const salesQuery: any = {
            tenantId,
            $or: [
                { customerId: customer._id }
            ]
        };

        // For backward compatibility with older records before customerId was added
        if (customer.phone && !isDummyPhone(customer.phone)) {
            salesQuery.$or.push({ customerPhone: customer.phone, customerId: { $in: [null, undefined, customer._id] } });
        } else if (customer.name && customer.name.trim().toLowerCase() !== 'cash sale') {
            salesQuery.$or.push({ 
                customerName: { $regex: new RegExp(`^${escapeRegex(customer.name.trim())}$`, 'i') },
                customerId: { $exists: false },
                customerPhone: { $in: ["", null, undefined] }
            });
        }

        const sales = await Sale.find(salesQuery)
            .populate('items.productId', 'name unit mrp')
            .sort({ date: 1 })
            .lean();

        const saleIds = sales.map(s => s._id);
        const saleReturns = saleIds.length > 0
            ? await SaleReturn.find({ tenantId, saleId: { $in: saleIds } })
                .select('saleId creditNoteNumber totalReturnAmount dueReduced cashRefunded refundMode reason returnDate items customItems')
                .sort({ returnDate: 1 })
                .lean()
            : [];
        const returnsBySaleId = new Map<string, any[]>();
        saleReturns.forEach(sr => {
            const sid = sr.saleId.toString();
            if (!returnsBySaleId.has(sid)) returnsBySaleId.set(sid, []);
            returnsBySaleId.get(sid)!.push(sr);
        });

        // Fetch payments
        const payments = await CustomerPayment.find({ tenantId, customerId }).sort({ paymentDate: 1 }).lean();

        // Calculate total payments received for this customer
        const totalCustomerPayments = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

        // Track sequential payment pool to resolve down payments for legacy records without double counting
        const legacyPoolRef = { remaining: Math.max(0, totalCustomerPayments) };
        const ledgerSales = sales.map(s => {
            const dp = resolveSaleDownPayment(s, legacyPoolRef);
            const total = s.returnStatus === 'full' || s.status === 'returned' ? 0 : Math.max(0, Number(s.totalAmount) || 0);
            const due = Math.max(0, round2(total - dp));

            // Detailed item list for this bill
            const billItems = [
                ...(s.items || []).map((item: any) => ({
                    name: item.productId?.name || item.name || 'Product',
                    quantity: item.quantity,
                    unit: item.unit || item.productId?.unit || '',
                    price: item.sellingPrice,
                    mrp: item.mrpAtTime || item.productId?.mrp || item.sellingPrice,
                    total: Number(item.quantity || 1) * Number(item.sellingPrice || 0)
                })),
                ...(s.customItems || []).map((ci: any) => ({
                    name: ci.name || 'Direct Item',
                    quantity: ci.quantity || 1,
                    unit: '',
                    price: ci.price,
                    mrp: ci.mrp || ci.price,
                    total: Number(ci.quantity || 1) * Number(ci.price || 0)
                })),
                ...(s.additionalItems || []).map((ai: any) => ({
                    name: ai.name || 'Additional Charge',
                    quantity: 1,
                    unit: '',
                    price: ai.price,
                    mrp: ai.price,
                    total: Number(ai.price || 0)
                }))
            ];

            return {
                id: s._id,
                type: 'sale' as const,
                date: s.date || s.createdAt,
                amount: s.totalAmount,
                paid: dp,
                due: due,
                invoiceNumber: s.invoiceNumber,
                paymentMode: s.paymentMode,
                items: billItems,
                status: s.status,
                returnStatus: (s as any).returnStatus,
                returnedAmount: (s as any).returnedAmount,
                originalTotalAmount: (s as any).originalTotalAmount,
                returns: returnsBySaleId.get(s._id.toString()) || []
            };
        });

        // Merge and sort
        const ledger = [
            ...ledgerSales,
            ...payments.map(p => ({
                id: p._id,
                type: 'payment' as const,
                date: p.paymentDate || p.createdAt,
                amount: p.amount,
                paid: p.amount,
                due: 0,
                invoiceNumber: undefined,
                paymentMode: p.paymentMode,
                notes: p.notes,
                items: []
            }))
        ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        // Calculate running balance
        let runningBalance = 0;
        const ledgerWithBalance = ledger.map(entry => {
            if (entry.type === 'sale') {
                runningBalance += entry.due;
            } else {
                runningBalance -= entry.amount;
            }
            return {
                ...entry,
                runningBalance: Math.round(runningBalance * 100) / 100
            };
        });

        // Return latest first so user sees recent purchases and dues first
        res.status(200).json([...ledgerWithBalance].reverse());
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Add customer payment
// @route   POST /api/customers/:id/payments
// @access  Private
export const addCustomerPayment = async (req: AuthRequest, res: Response) => {
    let session: mongoose.ClientSession | null = null;
    try {
        const tenantId = req.tenantId;
        const customerId = req.params.id;
        const { amount, paymentDate, paymentMode, notes } = req.body;

        const numAmount = Math.round(Number(amount) * 100) / 100;
        if (isNaN(numAmount) || numAmount <= 0) {
            return res.status(400).json({ message: 'Invalid payment amount' });
        }

        session = await mongoose.startSession();
        session.startTransaction();

        const customer = await Customer.findOne({ _id: customerId, tenantId }).session(session);
        if (!customer) {
            await session.abortTransaction();
            return res.status(404).json({ message: 'Customer not found' });
        }

        const payment = new CustomerPayment({
            tenantId,
            customerId,
            amount: numAmount,
            paymentDate: paymentDate || new Date(),
            paymentMode: paymentMode || 'cash',
            notes
        });

        await payment.save({ session });

        // Reconcile all bills for this customer in chronological FIFO order
        await reconcileCustomerSales(
            tenantId,
            { _id: customer._id, phone: customer.phone, name: customer.name },
            session
        );

        await session.commitTransaction();
        res.status(201).json(payment);
    } catch (err: any) {
        if (session) {
            await session.abortTransaction();
        }
        res.status(500).json({ message: err.message });
    } finally {
        if (session) {
            session.endSession();
        }
    }
};

// @desc    Delete customer
// @route   DELETE /api/customers/:id
// @access  Private
export const deleteCustomer = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = req.tenantId;
        const customerId = req.params.id;

        const customer = await Customer.findOne({ _id: customerId, tenantId });
        if (!customer) {
            return res.status(404).json({ message: 'Customer not found' });
        }

        // Check if customer has sales or payments
        const salesOr: any[] = [{ customerId }];
        if (customer.phone && !isDummyPhone(customer.phone)) {
            salesOr.push({ customerPhone: customer.phone, customerId: { $in: [null, undefined, customerId] } });
        }
        const salesCount = await Sale.countDocuments({ 
            tenantId, 
            $or: salesOr
        });
        
        const paymentsCount = await CustomerPayment.countDocuments({ tenantId, customerId });

        if (salesCount > 0 || paymentsCount > 0) {
            return res.status(400).json({ 
                message: 'Cannot delete customer with existing sales or payment records. Please delete associated records first.' 
            });
        }

        await Customer.deleteOne({ _id: customerId, tenantId });
        res.status(200).json({ message: 'Customer deleted successfully' });
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Get customer report (sales with items & payments)
// @route   GET /api/customers/:id/report
// @access  Private
export const getCustomerReport = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = req.tenantId;
        const customerId = req.params.id;
        const { startDate, endDate } = req.query;
        
        const customer = await Customer.findOne({ _id: customerId, tenantId });
        if (!customer) {
            return res.status(404).json({ message: 'Customer not found' });
        }

        const salesQuery: any = {
            tenantId,
            $or: [
                { customerId: customer._id }
            ]
        };

        if (customer.phone && !isDummyPhone(customer.phone)) {
            salesQuery.$or.push({ customerPhone: customer.phone, customerId: { $in: [null, undefined, customer._id] } });
        } else if (customer.name && customer.name.trim().toLowerCase() !== 'cash sale') {
            salesQuery.$or.push({ 
                customerName: { $regex: new RegExp(`^${escapeRegex(customer.name.trim())}$`, 'i') },
                customerId: { $exists: false },
                customerPhone: { $in: ["", null, undefined] }
            });
        }

        const paymentsQuery: any = { tenantId, customerId };

        let openingBalance = 0;

        if (startDate || endDate) {
            const start = startDate ? new Date(startDate as string) : null;
            if (start) start.setHours(0, 0, 0, 0);
            
            const end = endDate ? new Date(endDate as string) : null;
            if (end) end.setHours(23, 59, 59, 999);

            if (start) {
                // Calculate opening balance from sales and payments before start date
                const priorSalesQuery = { ...salesQuery, date: { $lt: start } };
                const priorSales = await Sale.find(priorSalesQuery).select('totalAmount downPayment amountPaid balanceDue paymentMode status returnStatus').lean();
                
                const priorPaymentsQuery = { ...paymentsQuery, paymentDate: { $lt: start } };
                const priorPayments = await CustomerPayment.find(priorPaymentsQuery).select('amount').lean();

                const priorSalesTotal = priorSales.reduce((acc, s) => {
                    if (s.returnStatus === 'full' || s.status === 'returned') return acc;
                    return acc + (Number(s.totalAmount) || 0);
                }, 0);
                const priorPaymentsTotal = priorPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);

                const priorLegacyPoolRef = { remaining: Math.max(0, priorPaymentsTotal) };
                const priorSalesPaid = priorSales.reduce((acc, s) => acc + resolveSaleDownPayment(s, priorLegacyPoolRef), 0);

                openingBalance = round2(priorSalesTotal - priorSalesPaid - priorPaymentsTotal);

                salesQuery.date = { $gte: start };
                paymentsQuery.paymentDate = { $gte: start };
            }

            if (end) {
                salesQuery.date = salesQuery.date || {};
                salesQuery.date.$lte = end;
                
                paymentsQuery.paymentDate = paymentsQuery.paymentDate || {};
                paymentsQuery.paymentDate.$lte = end;
            }
        }

        // Fetch sales with items populated
        const sales = await Sale.find(salesQuery)
            .populate('items.productId', 'name')
            .sort({ date: 1 })
            .lean();

        // Fetch payments
        const payments = await CustomerPayment.find(paymentsQuery)
            .sort({ paymentDate: 1 })
            .lean();

        // Combine and sort with zero double-counting
        const totalCustomerPaymentsInReport = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        const reportLegacyPoolRef = { remaining: Math.max(0, totalCustomerPaymentsInReport) };
        const saleTransactions = sales.map(s => {
            const dp = resolveSaleDownPayment(s, reportLegacyPoolRef);
            const total = s.returnStatus === 'full' || s.status === 'returned' ? 0 : (Number(s.totalAmount) || 0);
            return {
                id: s._id,
                type: 'sale' as const,
                date: s.date,
                amount: total,
                paid: dp,
                due: Math.max(0, round2(total - dp)),
                invoiceNumber: s.invoiceNumber,
                status: s.status,
                returnStatus: (s as any).returnStatus,
                returnedAmount: (s as any).returnedAmount,
                originalTotalAmount: (s as any).originalTotalAmount,
                items: (s.items || []).map((i: any) => ({
                    name: i.productId?.name || i.name || 'Unknown Item',
                    quantity: i.quantity,
                    unit: i.unit,
                    price: i.sellingPrice,
                    total: i.quantity * i.sellingPrice
                }))
            };
        });
        const transactions = [
            ...saleTransactions,
            ...payments.map(p => ({
                id: p._id,
                type: 'payment' as const,
                date: p.paymentDate,
                amount: p.amount,
                paymentMode: p.paymentMode,
                notes: p.notes
            }))
        ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        // Calculate running balance
        let runningBalance = openingBalance;
        const ledgerWithBalance = transactions.map(entry => {
            if (entry.type === 'sale') {
                runningBalance += (entry.amount - ((entry as any).paid || 0));
            } else {
                runningBalance -= entry.amount;
            }
            return { ...entry, runningBalance: round2(runningBalance) };
        });

        // Summary (uses deduplicated `paid` from saleTransactions so legacy CustomerPayments are never double-counted)
        const periodSalesTotal = saleTransactions.reduce((acc, s) => acc + s.amount, 0);
        const periodSalesPaid = saleTransactions.reduce((acc, s) => acc + s.paid, 0);
        const periodPaymentsTotal = payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
        
        const summary = {
            openingBalance,
            totalSales: round2(periodSalesTotal),
            totalPaid: round2(periodSalesPaid + periodPaymentsTotal),
            closingBalance: round2(runningBalance)
        };

        res.status(200).json({ customer, summary, transactions: ledgerWithBalance });
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Get items purchased by a customer
// @route   GET /api/customers/:id/items
// @access  Private
export const getCustomerItems = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = new mongoose.Types.ObjectId(req.tenantId as string);
        const customerId = new mongoose.Types.ObjectId(req.params.id);

        const items = await Sale.aggregate([
            {
                $match: {
                    tenantId,
                    customerId
                }
            },
            { $unwind: "$items" },
            {
                $group: {
                    _id: "$items.productId",
                    totalQuantity: { $sum: "$items.quantity" },
                    totalAmount: { $sum: { $multiply: ["$items.quantity", "$items.sellingPrice"] } },
                    firstPurchaseDate: { $min: "$date" },
                    lastPurchaseDate: { $max: "$date" }
                }
            },
            {
                $lookup: {
                    from: "products",
                    localField: "_id",
                    foreignField: "_id",
                    as: "product"
                }
            },
            { $unwind: { path: "$product", preserveNullAndEmptyArrays: true } },
            {
                $project: {
                    _id: 1,
                    name: { $ifNull: ["$product.name", "Unknown Product"] },
                    unit: { $ifNull: ["$product.unit", "-"] },
                    totalQuantity: 1,
                    totalAmount: 1,
                    firstPurchaseDate: 1,
                    lastPurchaseDate: 1
                }
            },
            { $sort: { totalQuantity: -1 } }
        ]);

        res.status(200).json(items);
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};
