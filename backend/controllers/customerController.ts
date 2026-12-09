import mongoose from 'mongoose';
import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import Customer from '../models/Customer';
import CustomerPayment from '../models/CustomerPayment';
import Sale from '../models/Sale';
import SaleReturn from '../models/SaleReturn';

export const escapeRegex = (text: string) => text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');

export const buildPhoneSearchRegex = (rawSearch?: string | null): RegExp | null => {
    if (!rawSearch) return null;
    const digits = rawSearch.replace(/\D/g, '');
    if (digits.length < 4) return null;
    const coreDigits = digits.length > 10 ? digits.slice(-10) : digits;
    const pattern = coreDigits
        .split('')
        .map((d) => escapeRegex(d))
        .join('[\\s\\-()+.]*');
    return new RegExp(pattern, 'i');
};

export const isDummyPhone = (phone?: string | null): boolean => {
    if (!phone) return true;
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length < 10) return true;
    if (/^0+$/.test(cleaned) || /^9+$/.test(cleaned) || /^1+$/.test(cleaned) || cleaned === '1234567890') return true;
    return false;
};

// Calculate customer's outstanding dues across all sales and payments with zero double-counting
export const calculateCustomerDue = async (
    tenantIdInput: any, 
    customer: { _id?: any; phone?: string; name?: string },
    excludeSaleId?: any,
    beforeDate?: Date
): Promise<number> => {
    if (!tenantIdInput) return 0;
    const tenantId = typeof tenantIdInput === 'string' ? new mongoose.Types.ObjectId(tenantIdInput) : tenantIdInput;
    
    let custId = customer._id;
    let custPhone = customer.phone;
    let custName = customer.name;

    if (!custId && custPhone && !isDummyPhone(custPhone)) {
        const found = await Customer.findOne({ tenantId, phone: custPhone }).select('_id phone name').lean();
        if (found) {
            custId = found._id;
            custName = found.name;
        }
    }

    const salesQuery: any = {
        tenantId,
        $or: []
    };
    if (excludeSaleId) {
        const excludeObjId = typeof excludeSaleId === 'string' ? new mongoose.Types.ObjectId(excludeSaleId) : excludeSaleId;
        salesQuery._id = { $ne: excludeObjId };
    }
    if (beforeDate && !isNaN(beforeDate.getTime())) {
        salesQuery.date = { $lt: beforeDate };
    }
    if (custId) {
        const objId = typeof custId === 'string' ? new mongoose.Types.ObjectId(custId) : custId;
        salesQuery.$or.push({ customerId: objId });
        if (custPhone && !isDummyPhone(custPhone)) {
            salesQuery.$or.push({ customerPhone: custPhone, customerId: { $in: [null, undefined, objId] } });
        }
    } else if (custPhone && !isDummyPhone(custPhone)) {
        salesQuery.$or.push({ customerPhone: custPhone });
    }
    // Only match by name if customer has neither _id nor valid phone, and ensure regex is escaped
    if (salesQuery.$or.length === 0 && custName && custName.trim().toLowerCase() !== 'cash sale') {
        const escaped = escapeRegex(custName.trim());
        salesQuery.$or.push({
            customerName: { $regex: new RegExp(`^${escaped}$`, 'i') },
            customerPhone: { $in: ["", null, undefined] }
        });
    }

    if (salesQuery.$or.length === 0) {
        return 0;
    }

    const custObjId = custId ? (typeof custId === 'string' ? new mongoose.Types.ObjectId(custId) : custId) : null;
    const paymentsQuery: any = custObjId ? { tenantId, customerId: custObjId } : null;
    if (paymentsQuery && beforeDate && !isNaN(beforeDate.getTime())) {
        paymentsQuery.paymentDate = { $lt: beforeDate };
    }

    const [sales, payments] = await Promise.all([
        Sale.find(salesQuery).select('totalAmount downPayment amountPaid balanceDue paymentMode').lean(),
        paymentsQuery ? CustomerPayment.find(paymentsQuery).select('amount').lean() : []
    ]);

    // Outstanding balance on invoices (s.balanceDue accurately reflects unpaid portion of each bill)
    const totalSalesDue = sales.reduce((sum, s) => {
        const due = s.balanceDue !== undefined && s.balanceDue !== null 
            ? Number(s.balanceDue) 
            : Math.max(0, (Number(s.totalAmount) || 0) - (Number(s.downPayment ?? s.amountPaid) || 0));
        return sum + Math.max(0, due);
    }, 0);

    // Total payments received in CustomerPayment
    const totalPaymentsReceived = (payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    
    // Amount absorbed by sales: difference between initial unpaid at checkout and current balanceDue
    let totalPaymentsAbsorbed = 0;
    sales.forEach(s => {
        const total = Number(s.totalAmount) || 0;
        const curBal = s.balanceDue !== undefined && s.balanceDue !== null ? Number(s.balanceDue) : 0;
        if (s.downPayment !== undefined && s.downPayment !== null) {
            const initialPaid = Number(s.downPayment);
            const credited = Math.max(0, (total - initialPaid) - curBal);
            totalPaymentsAbsorbed += credited;
        } else if (curBal === 0 && (s.paymentMode === 'cash' || !s.paymentMode)) {
            // Legacy cash bill fully paid at counter — absorbed 0 from CustomerPayment
        } else {
            // For legacy records without downPayment, credit is difference between total and remaining due
            const totalPaidOnSale = Math.max(0, total - curBal);
            totalPaymentsAbsorbed += totalPaidOnSale;
        }
    });
    // Absorbed payments cannot exceed total payments received
    totalPaymentsAbsorbed = Math.min(totalPaymentsReceived, totalPaymentsAbsorbed);

    const unallocatedAdvance = Math.max(0, totalPaymentsReceived - totalPaymentsAbsorbed);
    // Return signed net due: positive means outstanding dues, negative means advance credit (Jama)
    const netDue = Math.round((totalSalesDue - unallocatedAdvance) * 100) / 100;
    return netDue;
};

// @desc    Search customers by name or phone
// @route   GET /api/customers/search
// @access  Private
export const searchCustomers = async (req: AuthRequest, res: Response) => {
    try {
        const { query } = req.query;
        const tenantIdStr = req.tenantId as string;
        const tenantId = new mongoose.Types.ObjectId(tenantIdStr);
        
        let filter: any = { tenantId };
        if (query && typeof query === 'string' && query.trim()) {
            const trimmed = query.trim();
            const escaped = escapeRegex(trimmed);
            const phoneRegex = buildPhoneSearchRegex(trimmed);
            filter.$or = [
                { name: { $regex: escaped, $options: 'i' } },
                { phone: { $regex: escaped, $options: 'i' } },
                ...(phoneRegex ? [{ phone: phoneRegex }] : [])
            ];
        }

        const customers = await Customer.find(filter).sort({ createdAt: -1 }).limit(10).lean();

        if (customers.length === 0) {
            return res.status(200).json([]);
        }

        const customerIds = customers.map(c => c._id);
        const customerPhones = customers.map(c => c.phone).filter(p => !isDummyPhone(p));

        // Batch fetch sales and customer payments for all customers in 2 queries instead of 2 * N queries
        const salesOrConditions: any[] = [{ customerId: { $in: customerIds } }];
        if (customerPhones.length > 0) {
            salesOrConditions.push({ 
                customerPhone: { $in: customerPhones },
                customerId: { $in: [null, undefined, ...customerIds] }
            });
        }

        const [sales, payments] = await Promise.all([
            Sale.find({
                tenantId,
                $or: salesOrConditions
            }).select('customerId customerPhone totalAmount downPayment amountPaid balanceDue paymentMode').lean(),
            CustomerPayment.find({
                tenantId,
                customerId: { $in: customerIds }
            }).select('customerId amount').lean()
        ]);

        // Build in-memory lookup maps
        const paymentsMap = new Map<string, number>();
        payments.forEach(p => {
            const cid = p.customerId?.toString();
            if (cid) {
                paymentsMap.set(cid, (paymentsMap.get(cid) || 0) + (Number(p.amount) || 0));
            }
        });

        // Group sales by customer ID and phone
        const salesByCustomerId = new Map<string, any[]>();
        const salesByPhone = new Map<string, any[]>();
        sales.forEach(s => {
            if (s.customerId) {
                const cid = s.customerId.toString();
                if (!salesByCustomerId.has(cid)) salesByCustomerId.set(cid, []);
                salesByCustomerId.get(cid)!.push(s);
            } else if (s.customerPhone && !isDummyPhone(s.customerPhone)) {
                if (!salesByPhone.has(s.customerPhone)) salesByPhone.set(s.customerPhone, []);
                salesByPhone.get(s.customerPhone)!.push(s);
            }
        });

        const customersWithDues = customers.map(c => {
            const cid = c._id.toString();
            const matchedSalesSet = new Set<any>();

            // Add sales matched by customerId
            (salesByCustomerId.get(cid) || []).forEach(s => matchedSalesSet.add(s));

            // Add legacy sales matched by phone without customerId
            if (c.phone && !isDummyPhone(c.phone) && salesByPhone.has(c.phone)) {
                salesByPhone.get(c.phone)!.forEach(s => matchedSalesSet.add(s));
            }

            const matchedSales = Array.from(matchedSalesSet);
            const totalSalesDue = matchedSales.reduce((sum, s) => {
                const due = s.balanceDue !== undefined && s.balanceDue !== null 
                    ? Number(s.balanceDue) 
                    : Math.max(0, (Number(s.totalAmount) || 0) - (Number(s.downPayment ?? s.amountPaid) || 0));
                return sum + Math.max(0, due);
            }, 0);

            const totalPaymentsReceived = paymentsMap.get(cid) || 0;
            let totalPaymentsAbsorbed = 0;
            matchedSales.forEach(s => {
                const total = Number(s.totalAmount) || 0;
                const curBal = s.balanceDue !== undefined && s.balanceDue !== null ? Number(s.balanceDue) : 0;
                if (s.downPayment !== undefined && s.downPayment !== null) {
                    const initialPaid = Number(s.downPayment);
                    const credited = Math.max(0, (total - initialPaid) - curBal);
                    totalPaymentsAbsorbed += credited;
                } else if (curBal === 0 && (s.paymentMode === 'cash' || !s.paymentMode)) {
                    // Legacy cash bill fully paid at counter — absorbed 0 from CustomerPayment
                } else {
                    const totalPaidOnSale = Math.max(0, total - curBal);
                    totalPaymentsAbsorbed += totalPaidOnSale;
                }
            });
            totalPaymentsAbsorbed = Math.min(totalPaymentsReceived, totalPaymentsAbsorbed);

            const unallocatedAdvance = Math.max(0, totalPaymentsReceived - totalPaymentsAbsorbed);
            const totalDue = Math.max(0, Math.round((totalSalesDue - unallocatedAdvance) * 100) / 100);

            return {
                ...c,
                totalDue
            };
        });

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

        const customer = await Customer.findOne({ _id: customerId, tenantId }).lean();
        if (!customer) {
            return res.status(404).json({ message: 'Customer not found' });
        }

        const totalDue = await calculateCustomerDue(tenantId, customer);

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
        
        // Use aggregation to get customers and their stats from Sales
        const customersWithStats = await Customer.aggregate([
            { $match: { tenantId } },
            {
                $lookup: {
                    from: 'sales',
                    let: { custId: '$_id', custPhone: '$phone', custName: '$name' },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ['$tenantId', tenantId] },
                                        {
                                            $or: [
                                                { $eq: ['$customerId', '$$custId'] },
                                                { 
                                                    $and: [
                                                        { $eq: [{ $ifNull: ['$customerId', null] }, null] },
                                                        { $ne: [{ $ifNull: ['$$custPhone', ""] }, ""] }, 
                                                        { $gt: [{ $strLenCP: { $ifNull: ['$$custPhone', ""] } }, 9] },
                                                        { $not: { $in: ['$$custPhone', ['0000000000', '1234567890', '9999999999', '1111111111']] } },
                                                        { $eq: ['$customerPhone', '$$custPhone'] }
                                                    ] 
                                                },
                                                { 
                                                    $and: [
                                                        { $eq: [{ $ifNull: ['$customerId', null] }, null] },
                                                        { $eq: [{ $ifNull: ['$$custPhone', ""] }, ""] }, 
                                                        { $ne: [{ $toLower: { $ifNull: ['$$custName', ""] } }, "cash sale"] },
                                                        { $eq: [{ $toLower: { $ifNull: ['$customerName', ""] } }, { $toLower: { $ifNull: ['$$custName', ""] } }] }
                                                    ] 
                                                }
                                            ]
                                        }
                                    ]
                                }
                            }
                        }
                    ],
                    as: 'sales'
                }
            },
            {
                $lookup: {
                    from: 'customerpayments',
                    localField: '_id',
                    foreignField: 'customerId',
                    as: 'payments'
                }
            },
            {
                $project: {
                    name: 1,
                    phone: 1,
                    address: 1,
                    totalSales: { $size: '$sales' },
                    totalAmount: { $sum: '$sales.totalAmount' },
                    totalPaidFromSales: {
                        $sum: {
                            $map: {
                                input: '$sales',
                                as: 'sale',
                                in: { $ifNull: ['$$sale.downPayment', '$$sale.amountPaid'] }
                            }
                        }
                    },
                    totalPaidFromPayments: { $sum: '$payments.amount' },
                    lastSaleDate: { $max: '$sales.date' },
                    invoiceCount: { $size: '$sales' }
                }
            },
            {
                $addFields: {
                    totalPaid: { $add: ['$totalPaidFromSales', '$totalPaidFromPayments'] },
                    totalDue: { $subtract: ['$totalAmount', { $add: ['$totalPaidFromSales', '$totalPaidFromPayments'] }] }
                }
            },
            { $sort: { totalAmount: -1 } }
        ]);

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
        if (phone !== undefined) customer.phone = phone ? phone.trim() : undefined;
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
        let unallocatedPaymentsPool = totalCustomerPayments;
        const ledgerSales = sales.map(s => {
            let dp = 0;
            if (s.downPayment != null) {
                dp = Number(s.downPayment);
            } else if (unallocatedPaymentsPool <= 0) {
                dp = Number(s.amountPaid || 0);
            } else if (Number(s.balanceDue || 0) === 0 && (s.paymentMode === 'cash' || !s.paymentMode)) {
                // Legacy cash bill paid in full at checkout — counter payment was the full bill
                dp = Number(s.totalAmount || s.amountPaid || 0);
            } else {
                const total = Number(s.totalAmount) || 0;
                const curBal = s.balanceDue != null ? Number(s.balanceDue) : Math.max(0, total - (Number(s.amountPaid) || 0));
                const totalPaidSoFar = Math.max(0, total - curBal);
                const creditedFromPayments = Math.min(unallocatedPaymentsPool, totalPaidSoFar);
                unallocatedPaymentsPool = Math.max(0, unallocatedPaymentsPool - creditedFromPayments);
                dp = Math.max(0, totalPaidSoFar - creditedFromPayments);
            }
            const due = Math.max(0, Math.round(((Number(s.totalAmount) || 0) - dp) * 100) / 100);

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

        // Distribute payment to oldest pending sales
        const salesQuery: any = {
            tenantId,
            status: { $in: ['pending', 'partial'] },
            $or: [
                { customerId: customer._id }
            ]
        };

        // For backward compatibility
        if (customer.phone && !isDummyPhone(customer.phone)) {
            salesQuery.$or.push({ customerPhone: customer.phone, customerId: { $in: [null, undefined, customer._id] } });
        } else if (customer.name && customer.name.trim().toLowerCase() !== 'cash sale') {
            salesQuery.$or.push({ 
                customerName: { $regex: new RegExp(`^${escapeRegex(customer.name.trim())}$`, 'i') },
                customerId: { $exists: false },
                customerPhone: { $in: ["", null, undefined] }
            });
        }

        const pendingSales = await Sale.find(salesQuery).sort({ date: 1 }).session(session);

        let remainingPayment = numAmount;
        for (const sale of pendingSales) {
            if (remainingPayment <= 0) break;

            const due = Math.round((Number(sale.balanceDue) || 0) * 100) / 100;
            if (due > 0) {
                // Lock in down payment for legacy records before mutating amountPaid
                if (sale.downPayment === undefined || sale.downPayment === null) {
                    sale.downPayment = Math.max(0, Number(sale.amountPaid) || 0);
                }
                const payAmount = Math.min(due, remainingPayment);
                sale.amountPaid = Math.round(((Number(sale.amountPaid) || 0) + payAmount) * 100) / 100;
                sale.balanceDue = Math.max(0, Math.round((due - payAmount) * 100) / 100);
                remainingPayment = Math.round((remainingPayment - payAmount) * 100) / 100;
                
                sale.status = sale.balanceDue <= 0 ? 'paid' : 'partial';
                await sale.save({ session });
            }
        }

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
                const priorSales = await Sale.find(priorSalesQuery).select('totalAmount downPayment amountPaid balanceDue paymentMode').lean();
                
                const priorPaymentsQuery = { ...paymentsQuery, paymentDate: { $lt: start } };
                const priorPayments = await CustomerPayment.find(priorPaymentsQuery).select('amount').lean();

                const priorSalesTotal = priorSales.reduce((acc, s) => acc + (Number(s.totalAmount) || 0), 0);
                const priorPaymentsTotal = priorPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);

                let priorPaymentsPool = priorPaymentsTotal;
                const priorSalesPaid = priorSales.reduce((acc, s) => {
                    let paid = 0;
                    if (s.downPayment != null) {
                        paid = Number(s.downPayment);
                    } else if (priorPaymentsPool <= 0) {
                        paid = Number(s.amountPaid || 0);
                    } else if (Number(s.balanceDue || 0) === 0 && (s.paymentMode === 'cash' || !s.paymentMode)) {
                        paid = Number(s.totalAmount || s.amountPaid || 0);
                    } else {
                        const total = Number(s.totalAmount) || 0;
                        const curBal = s.balanceDue != null ? Number(s.balanceDue) : Math.max(0, total - (Number(s.amountPaid) || 0));
                        const totalPaidSoFar = Math.max(0, total - curBal);
                        const creditedFromPayments = Math.min(priorPaymentsPool, totalPaidSoFar);
                        priorPaymentsPool = Math.max(0, priorPaymentsPool - creditedFromPayments);
                        paid = Math.max(0, totalPaidSoFar - creditedFromPayments);
                    }
                    return acc + paid;
                }, 0);

                openingBalance = Math.round((priorSalesTotal - priorSalesPaid - priorPaymentsTotal) * 100) / 100;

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
        let paymentsPoolInReport = totalCustomerPaymentsInReport;
        const transactions = [
            ...sales.map(s => {
                let dp = 0;
                if (s.downPayment != null) {
                    dp = Number(s.downPayment);
                } else if (paymentsPoolInReport <= 0) {
                    dp = Number(s.amountPaid || 0);
                } else if (Number(s.balanceDue || 0) === 0 && (s.paymentMode === 'cash' || !s.paymentMode)) {
                    dp = Number(s.totalAmount || s.amountPaid || 0);
                } else {
                    const total = Number(s.totalAmount) || 0;
                    const curBal = s.balanceDue != null ? Number(s.balanceDue) : Math.max(0, total - (Number(s.amountPaid) || 0));
                    const totalPaidSoFar = Math.max(0, total - curBal);
                    const creditedFromPayments = Math.min(paymentsPoolInReport, totalPaidSoFar);
                    paymentsPoolInReport = Math.max(0, paymentsPoolInReport - creditedFromPayments);
                    dp = Math.max(0, totalPaidSoFar - creditedFromPayments);
                }
                return {
                    id: s._id,
                    type: 'sale',
                    date: s.date,
                    amount: s.totalAmount,
                    paid: dp,
                    due: s.totalAmount - dp,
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
            }),
            ...payments.map(p => ({
                id: p._id,
                type: 'payment',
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
            return { ...entry, runningBalance };
        });

        // Summary
        const periodSalesTotal = sales.reduce((acc, s) => acc + s.totalAmount, 0);
        const periodSalesPaid = sales.reduce((acc, s) => acc + (s.downPayment != null ? Number(s.downPayment) : Number(s.amountPaid || 0)), 0);
        const periodPaymentsTotal = payments.reduce((acc, p) => acc + p.amount, 0);
        
        const summary = {
            openingBalance,
            totalSales: periodSalesTotal,
            totalPaid: periodSalesPaid + periodPaymentsTotal,
            closingBalance: runningBalance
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
