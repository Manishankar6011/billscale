import mongoose from 'mongoose';
import Sale from '../models/Sale';
import Customer from '../models/Customer';
import CustomerPayment from '../models/CustomerPayment';

export const escapeRegex = (text: string): string =>
    text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');

export const isDummyPhone = (phone?: string | null): boolean => {
    if (!phone) return true;
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length < 10) return true;
    if (/^0+$/.test(cleaned) || /^9+$/.test(cleaned) || /^1+$/.test(cleaned) || cleaned === '1234567890') return true;
    return false;
};

export const round2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

export interface CustomerIdentity {
    _id?: any;
    phone?: string | null;
    name?: string | null;
}

export interface CustomerDuesSummary {
    totalAmount: number;
    totalSalesDue: number;
    totalPaymentsReceived: number;
    totalPaymentsAbsorbed: number;
    unallocatedAdvance: number;
    netDue: number;
    totalPaid: number;
}

/**
 * Builds the MongoDB filter matching all sales belonging to a customer
 * (primary customerId match + backward-compatible phone/name fallback).
 */
export const buildCustomerSalesQuery = (
    tenantIdInput: any,
    customer: CustomerIdentity,
    options?: { excludeSaleId?: any; beforeDate?: Date }
): any | null => {
    const tenantId = typeof tenantIdInput === 'string'
        ? new mongoose.Types.ObjectId(tenantIdInput)
        : tenantIdInput;

    const orConditions: any[] = [];
    const custId = customer._id;
    const custPhone = customer.phone;
    const custName = customer.name;

    if (custId) {
        const objId = typeof custId === 'string' ? new mongoose.Types.ObjectId(custId) : custId;
        orConditions.push({ customerId: objId });
        if (custPhone && !isDummyPhone(custPhone)) {
            orConditions.push({
                customerPhone: custPhone,
                customerId: { $in: [null, undefined, objId] }
            });
        } else if (custName && custName.trim().toLowerCase() !== 'cash sale') {
            const escaped = escapeRegex(custName.trim());
            orConditions.push({
                customerName: { $regex: new RegExp(`^${escaped}$`, 'i') },
                customerId: { $in: [null, undefined] },
                customerPhone: { $in: ['', null, undefined] }
            });
        }
    } else if (custPhone && !isDummyPhone(custPhone)) {
        orConditions.push({ customerPhone: custPhone });
    } else if (custName && custName.trim().toLowerCase() !== 'cash sale') {
        const escaped = escapeRegex(custName.trim());
        orConditions.push({
            customerName: { $regex: new RegExp(`^${escaped}$`, 'i') },
            customerPhone: { $in: ['', null, undefined] }
        });
    }

    if (orConditions.length === 0) {
        return null;
    }

    const query: any = { tenantId, $or: orConditions };
    if (options?.excludeSaleId) {
        const excludeObjId = typeof options.excludeSaleId === 'string'
            ? new mongoose.Types.ObjectId(options.excludeSaleId)
            : options.excludeSaleId;
        query._id = { $ne: excludeObjId };
    }
    if (options?.beforeDate && !isNaN(options.beforeDate.getTime())) {
        query.date = { $lt: options.beforeDate };
    }

    return query;
};

/**
 * Resolves the counter down payment on a sale without double-counting CustomerPayments,
 * including backward-compatible handling for legacy sales without `downPayment`.
 */
export const resolveSaleDownPayment = (
    sale: any,
    legacyPoolRef?: { remaining: number }
): number => {
    if (sale.returnStatus === 'full' || sale.status === 'returned') {
        return 0;
    }
    const total = Math.max(0, Number(sale.totalAmount) || 0);
    if (sale.downPayment !== undefined && sale.downPayment !== null) {
        return Math.min(total, Math.max(0, Number(sale.downPayment) || 0));
    }
    const curBal = sale.balanceDue !== undefined && sale.balanceDue !== null
        ? Math.max(0, Number(sale.balanceDue) || 0)
        : Math.max(0, total - (Number(sale.amountPaid) || 0));

    if (!legacyPoolRef || legacyPoolRef.remaining <= 0) {
        return Math.min(total, Math.max(0, Number(sale.amountPaid) || 0));
    }
    if (curBal === 0 && (sale.paymentMode === 'cash' || !sale.paymentMode)) {
        return total;
    }
    const totalPaidSoFar = Math.max(0, total - curBal);
    const creditedFromPayments = Math.min(legacyPoolRef.remaining, totalPaidSoFar);
    legacyPoolRef.remaining = round2(Math.max(0, legacyPoolRef.remaining - creditedFromPayments));
    return Math.min(total, Math.max(0, round2(totalPaidSoFar - creditedFromPayments)));
};

/**
 * Computes consistent customer dues summary from sales and CustomerPayment records.
 */
export const computeCustomerDuesSummary = (
    sales: any[],
    payments: any[]
): CustomerDuesSummary => {
    const sortedSales = [...sales].sort((a, b) => {
        const da = new Date(a.date || a.createdAt || 0).getTime();
        const db = new Date(b.date || b.createdAt || 0).getTime();
        if (da !== db) return da - db;
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
    });

    const totalPaymentsReceived = round2(
        (payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
    );

    let totalAmount = 0;
    let totalSalesDue = 0;
    let totalPaymentsAbsorbed = 0;
    const legacyPoolRef = { remaining: Math.max(0, totalPaymentsReceived) };

    for (const s of sortedSales) {
        if (s.returnStatus === 'full' || s.status === 'returned') {
            continue;
        }
        const total = Math.max(0, Number(s.totalAmount) || 0);
        totalAmount = round2(totalAmount + total);

        const dp = resolveSaleDownPayment(s, legacyPoolRef);
        const curBal = s.balanceDue !== undefined && s.balanceDue !== null
            ? Math.max(0, Number(s.balanceDue) || 0)
            : Math.max(0, round2(total - dp));

        totalSalesDue = round2(totalSalesDue + curBal);

        if (s.downPayment !== undefined && s.downPayment !== null) {
            const credited = Math.max(0, round2((total - dp) - curBal));
            totalPaymentsAbsorbed = round2(totalPaymentsAbsorbed + credited);
        } else if (curBal === 0 && (s.paymentMode === 'cash' || !s.paymentMode)) {
            // Legacy counter cash sale absorbed 0 from CustomerPayment
        } else {
            const paidOnSale = Math.max(0, round2(total - curBal - dp));
            totalPaymentsAbsorbed = round2(totalPaymentsAbsorbed + paidOnSale);
        }
    }

    totalPaymentsAbsorbed = Math.min(Math.max(0, totalPaymentsReceived), totalPaymentsAbsorbed);
    const unallocatedAdvance = Math.max(0, round2(totalPaymentsReceived - totalPaymentsAbsorbed));
    const netDue = round2(totalSalesDue - unallocatedAdvance);
    const totalPaid = round2(totalAmount - netDue);

    return {
        totalAmount,
        totalSalesDue,
        totalPaymentsReceived,
        totalPaymentsAbsorbed,
        unallocatedAdvance,
        netDue,
        totalPaid
    };
};

/**
 * Reconciles all sales of a customer in chronological FIFO order against their CustomerPayment pool.
 * Ensures `downPayment`, `amountPaid`, `balanceDue`, and `status` are always consistent across
 * creates, edits, deletes, payments, and returns.
 */
export const reconcileCustomerSales = async (
    tenantIdInput: any,
    customer: CustomerIdentity,
    session?: mongoose.ClientSession | null
): Promise<void> => {
    if (!tenantIdInput) return;
    const tenantId = typeof tenantIdInput === 'string'
        ? new mongoose.Types.ObjectId(tenantIdInput)
        : tenantIdInput;

    let resolvedCustomer: CustomerIdentity = { ...customer };
    if (!resolvedCustomer._id && resolvedCustomer.phone && !isDummyPhone(resolvedCustomer.phone)) {
        const query = Customer.findOne({ tenantId, phone: resolvedCustomer.phone }).select('_id phone name').lean();
        if (session) query.session(session);
        const found = await query;
        if (found) {
            resolvedCustomer = { _id: found._id, phone: found.phone, name: found.name };
        }
    }

    const salesQuery = buildCustomerSalesQuery(tenantId, resolvedCustomer);
    if (!salesQuery) return;

    const custObjId = resolvedCustomer._id
        ? (typeof resolvedCustomer._id === 'string' ? new mongoose.Types.ObjectId(resolvedCustomer._id) : resolvedCustomer._id)
        : null;

    const salesFind = Sale.find(salesQuery)
        .select('_id totalAmount downPayment amountPaid balanceDue paymentMode status returnStatus date createdAt')
        .sort({ date: 1, createdAt: 1 })
        .lean();
    if (session) salesFind.session(session);

    const paymentsFind = custObjId
        ? CustomerPayment.find({ tenantId, customerId: custObjId }).select('amount').lean()
        : null;
    if (paymentsFind && session) paymentsFind.session(session);

    const [sales, payments] = await Promise.all([
        salesFind,
        paymentsFind || Promise.resolve([])
    ]);

    if (sales.length === 0) return;

    const totalPaymentsPool = round2(
        (payments || []).reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0)
    );
    let remainingPool = Math.max(0, totalPaymentsPool);
    const legacyPoolRef = { remaining: remainingPool };

    const bulkOps: any[] = [];

    for (const s of sales as any[]) {
        if (s.returnStatus === 'full' || s.status === 'returned') {
            if (Number(s.balanceDue) !== 0 || Number(s.amountPaid) !== 0 || Number(s.downPayment) !== 0 || s.status !== 'returned') {
                bulkOps.push({
                    updateOne: {
                        filter: { _id: s._id },
                        update: { $set: { downPayment: 0, amountPaid: 0, balanceDue: 0, status: 'returned' } }
                    }
                });
            }
            continue;
        }

        const total = Math.max(0, Number(s.totalAmount) || 0);
        const dp = resolveSaleDownPayment(s, legacyPoolRef);
        const unpaid = Math.max(0, round2(total - dp));
        const appliedFromPool = Math.min(unpaid, remainingPool);
        remainingPool = Math.max(0, round2(remainingPool - appliedFromPool));

        const newAmountPaid = round2(dp + appliedFromPool);
        const newBalanceDue = Math.max(0, round2(total - newAmountPaid));
        const newStatus = newBalanceDue <= 0 ? 'paid' : (newAmountPaid > 0 ? 'partial' : 'pending');

        const changed =
            s.downPayment === undefined ||
            s.downPayment === null ||
            Math.abs(Number(s.downPayment) - dp) > 0.001 ||
            Math.abs((Number(s.amountPaid) || 0) - newAmountPaid) > 0.001 ||
            Math.abs((Number(s.balanceDue) || 0) - newBalanceDue) > 0.001 ||
            s.status !== newStatus;

        if (changed) {
            bulkOps.push({
                updateOne: {
                    filter: { _id: s._id },
                    update: {
                        $set: {
                            downPayment: dp,
                            amountPaid: newAmountPaid,
                            balanceDue: newBalanceDue,
                            status: newStatus
                        }
                    }
                }
            });
        }
    }

    if (bulkOps.length > 0) {
        await Sale.bulkWrite(bulkOps, session ? { session } : undefined);
    }
};

/**
 * Calculates a single customer's signed net due (positive = due, negative = Jama advance).
 */
export const calculateCustomerDue = async (
    tenantIdInput: any,
    customer: CustomerIdentity,
    excludeSaleId?: any,
    beforeDate?: Date
): Promise<number> => {
    if (!tenantIdInput) return 0;
    const tenantId = typeof tenantIdInput === 'string'
        ? new mongoose.Types.ObjectId(tenantIdInput)
        : tenantIdInput;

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

    const salesQuery = buildCustomerSalesQuery(
        tenantId,
        { _id: custId, phone: custPhone ?? null, name: custName ?? null },
        {
            ...(excludeSaleId ? { excludeSaleId } : {}),
            ...(beforeDate ? { beforeDate } : {})
        }
    );

    const custObjId = custId
        ? (typeof custId === 'string' ? new mongoose.Types.ObjectId(custId) : custId)
        : null;

    if (!salesQuery && !custObjId) {
        return 0;
    }

    const paymentsQuery: any = custObjId ? { tenantId, customerId: custObjId } : null;
    if (paymentsQuery && beforeDate && !isNaN(beforeDate.getTime())) {
        paymentsQuery.paymentDate = { $lt: beforeDate };
    }

    const [sales, payments] = await Promise.all([
        salesQuery
            ? Sale.find(salesQuery).select('totalAmount downPayment amountPaid balanceDue paymentMode status returnStatus date createdAt').lean()
            : Promise.resolve([]),
        paymentsQuery
            ? CustomerPayment.find(paymentsQuery).select('amount').lean()
            : Promise.resolve([])
    ]);

    return computeCustomerDuesSummary(sales, payments).netDue;
};

/**
 * Batch computes dues summary for a list of customers in 2 queries, plus optional
 * total unlinked pending dues (walk-in/unlinked sales) for tenant-wide To Collect.
 */
export const calculateCustomersDuesBatch = async (
    tenantIdInput: any,
    customers: any[],
    options?: { includeUnmatchedPendingTotal?: boolean }
): Promise<{
    statsMap: Map<string, CustomerDuesSummary & { invoiceCount: number; lastSaleDate?: Date }>;
    unmatchedPendingTotal: number;
}> => {
    const tenantId = typeof tenantIdInput === 'string'
        ? new mongoose.Types.ObjectId(tenantIdInput)
        : tenantIdInput;

    const statsMap = new Map<string, CustomerDuesSummary & { invoiceCount: number; lastSaleDate?: Date }>();
    if (!customers.length && !options?.includeUnmatchedPendingTotal) {
        return { statsMap, unmatchedPendingTotal: 0 };
    }

    const customerIds = customers.map(c => c._id);

    const [allSales, allPayments] = await Promise.all([
        Sale.find({ tenantId })
            .select('_id customerId customerPhone customerName totalAmount downPayment amountPaid balanceDue paymentMode status returnStatus date createdAt')
            .lean(),
        CustomerPayment.find({
            tenantId,
            ...(customerIds.length > 0 && !options?.includeUnmatchedPendingTotal ? { customerId: { $in: customerIds } } : {})
        })
            .select('customerId amount')
            .lean()
    ]);

    const paymentsByCustId = new Map<string, any[]>();
    for (const p of allPayments) {
        const cid = p.customerId?.toString();
        if (!cid) continue;
        if (!paymentsByCustId.has(cid)) paymentsByCustId.set(cid, []);
        paymentsByCustId.get(cid)!.push(p);
    }

    const salesByCustId = new Map<string, any[]>();
    const unlinkedByPhone = new Map<string, any[]>();
    const unlinkedByNameLower = new Map<string, any[]>();

    for (const s of allSales) {
        if (s.customerId) {
            const cid = s.customerId.toString();
            if (!salesByCustId.has(cid)) salesByCustId.set(cid, []);
            salesByCustId.get(cid)!.push(s);
        } else if (s.customerPhone && !isDummyPhone(s.customerPhone)) {
            if (!unlinkedByPhone.has(s.customerPhone)) unlinkedByPhone.set(s.customerPhone, []);
            unlinkedByPhone.get(s.customerPhone)!.push(s);
        } else if (s.customerName && s.customerName.trim().toLowerCase() !== 'cash sale') {
            const key = s.customerName.trim().toLowerCase();
            if (!unlinkedByNameLower.has(key)) unlinkedByNameLower.set(key, []);
            unlinkedByNameLower.get(key)!.push(s);
        }
    }

    const matchedSaleIds = new Set<string>();

    for (const c of customers) {
        const cid = c._id.toString();
        const custSalesSet = new Set<any>();

        (salesByCustId.get(cid) || []).forEach(s => custSalesSet.add(s));
        if (c.phone && !isDummyPhone(c.phone)) {
            (unlinkedByPhone.get(c.phone) || []).forEach(s => custSalesSet.add(s));
        } else if (c.name && c.name.trim().toLowerCase() !== 'cash sale') {
            (unlinkedByNameLower.get(c.name.trim().toLowerCase()) || []).forEach(s => custSalesSet.add(s));
        }

        const custSales = Array.from(custSalesSet);
        custSales.forEach(s => matchedSaleIds.add(s._id.toString()));

        const custPayments = paymentsByCustId.get(cid) || [];
        const summary = computeCustomerDuesSummary(custSales, custPayments);

        let lastSaleDate: Date | undefined;
        for (const s of custSales) {
            const d = s.date ? new Date(s.date) : null;
            if (d && !isNaN(d.getTime()) && (!lastSaleDate || d > lastSaleDate)) {
                lastSaleDate = d;
            }
        }

        statsMap.set(cid, {
            ...summary,
            invoiceCount: custSales.length,
            ...(lastSaleDate ? { lastSaleDate } : {})
        });
    }

    let unmatchedPendingTotal = 0;
    if (options?.includeUnmatchedPendingTotal) {
        for (const s of allSales) {
            if (!matchedSaleIds.has(s._id.toString()) && s.returnStatus !== 'full' && s.status !== 'returned') {
                const bal = Number(s.balanceDue) || 0;
                if (bal > 0) {
                    unmatchedPendingTotal = round2(unmatchedPendingTotal + bal);
                }
            }
        }
    }

    return { statsMap, unmatchedPendingTotal };
};
