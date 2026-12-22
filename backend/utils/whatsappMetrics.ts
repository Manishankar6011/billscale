import mongoose from 'mongoose';
import Sale from '../models/Sale';
import Customer from '../models/Customer';
import CustomerPayment from '../models/CustomerPayment';
import { isDummyPhone } from '../controllers/customerController';

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export interface IstDayBounds {
    istDateKey: string;
    istHour: number;
    displayDate: string;
    startOfTodayIstUtc: Date;
    endOfTodayIstUtc: Date;
}

/**
 * Computes accurate IST day boundaries and formatted date strings.
 */
export function getIstDayBounds(now: Date = new Date()): IstDayBounds {
    const istDate = new Date(now.getTime() + IST_OFFSET_MS);
    const year = istDate.getUTCFullYear();
    const month = istDate.getUTCMonth();
    const day = istDate.getUTCDate();
    const istHour = istDate.getUTCHours();

    const startOfTodayIstUtc = new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS);
    const endOfTodayIstUtc = new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS);

    const istDateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const displayDate = new Date(Date.UTC(year, month, day)).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
    });

    return {
        istDateKey,
        istHour,
        displayDate,
        startOfTodayIstUtc,
        endOfTodayIstUtc
    };
}

/**
 * Batch-calculates exact net due per customer using the same zero-double-counting logic
 * as calculateCustomerDue / searchCustomers in customerController.
 */
export async function calculateCustomersDuesBatch(
    tenantIdInput: mongoose.Types.ObjectId | string,
    customers: Array<{ _id: any; phone?: string | null; name?: string }>
): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    if (!customers || customers.length === 0) return result;

    const tenantId =
        typeof tenantIdInput === 'string'
            ? new mongoose.Types.ObjectId(tenantIdInput)
            : tenantIdInput;

    const customerIds = customers.map((c) => c._id);
    const customerPhones = customers
        .map((c) => c.phone)
        .filter((p): p is string => Boolean(p && !isDummyPhone(p)));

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
        })
            .select('customerId customerPhone totalAmount downPayment amountPaid balanceDue paymentMode')
            .lean(),
        CustomerPayment.find({
            tenantId,
            customerId: { $in: customerIds }
        })
            .select('customerId amount')
            .lean()
    ]);

    const paymentsMap = new Map<string, number>();
    payments.forEach((p: any) => {
        const cid = p.customerId?.toString();
        if (cid) {
            paymentsMap.set(cid, (paymentsMap.get(cid) || 0) + (Number(p.amount) || 0));
        }
    });

    const salesByCustomerId = new Map<string, any[]>();
    const salesByPhone = new Map<string, any[]>();

    sales.forEach((s: any) => {
        if (s.customerId) {
            const cid = s.customerId.toString();
            if (!salesByCustomerId.has(cid)) salesByCustomerId.set(cid, []);
            salesByCustomerId.get(cid)!.push(s);
        } else if (s.customerPhone && !isDummyPhone(s.customerPhone)) {
            if (!salesByPhone.has(s.customerPhone)) salesByPhone.set(s.customerPhone, []);
            salesByPhone.get(s.customerPhone)!.push(s);
        }
    });

    customers.forEach((c) => {
        const cid = c._id.toString();
        const matchedSalesSet = new Set<any>();

        (salesByCustomerId.get(cid) || []).forEach((s) => matchedSalesSet.add(s));
        if (c.phone && !isDummyPhone(c.phone) && salesByPhone.has(c.phone)) {
            salesByPhone.get(c.phone)!.forEach((s) => matchedSalesSet.add(s));
        }

        const matchedSales = Array.from(matchedSalesSet);
        const totalSalesDue = matchedSales.reduce((sum, s) => {
            const due =
                s.balanceDue !== undefined && s.balanceDue !== null
                    ? Number(s.balanceDue)
                    : Math.max(0, (Number(s.totalAmount) || 0) - (Number(s.downPayment ?? s.amountPaid) || 0));
            return sum + Math.max(0, due);
        }, 0);

        const totalPaymentsReceived = paymentsMap.get(cid) || 0;
        let totalPaymentsAbsorbed = 0;
        matchedSales.forEach((s) => {
            const total = Number(s.totalAmount) || 0;
            const curBal = s.balanceDue !== undefined && s.balanceDue !== null ? Number(s.balanceDue) : 0;
            if (s.downPayment !== undefined && s.downPayment !== null) {
                const initialPaid = Number(s.downPayment);
                const credited = Math.max(0, (total - initialPaid) - curBal);
                totalPaymentsAbsorbed += credited;
            } else if (curBal === 0 && (s.paymentMode === 'cash' || !s.paymentMode)) {
                // Legacy cash bill fully paid at counter
            } else {
                const totalPaidOnSale = Math.max(0, total - curBal);
                totalPaymentsAbsorbed += totalPaidOnSale;
            }
        });
        totalPaymentsAbsorbed = Math.min(totalPaymentsReceived, totalPaymentsAbsorbed);

        const unallocatedAdvance = Math.max(0, totalPaymentsReceived - totalPaymentsAbsorbed);
        const netDue = Math.round((totalSalesDue - unallocatedAdvance) * 100) / 100;
        result.set(cid, netDue);
    });

    return result;
}

export interface DailyBusinessSummaryMetrics {
    istDateKey: string;
    displayDate: string;
    billCount: number;
    returnedBillCount: number;
    totalSales: number;
    totalProfit: number;
    collectedAtBilling: number;
    duesRecoveredToday: number;
    totalCollectedToday: number;
    creditGivenToday: number;
    totalMarketDues: number;
    paymentBreakdown: {
        cash: number;
        upi: number;
        card: number;
        bank_transfer: number;
        credit: number;
    };
}

/**
 * Computes today's (IST) complete sales, bill count, profit, collections, and market udhaar metrics.
 */
export async function getTenantDailySummaryMetrics(
    tenantIdInput: mongoose.Types.ObjectId | string,
    now: Date = new Date()
): Promise<DailyBusinessSummaryMetrics> {
    const tenantId =
        typeof tenantIdInput === 'string'
            ? new mongoose.Types.ObjectId(tenantIdInput)
            : tenantIdInput;

    const { istDateKey, displayDate, startOfTodayIstUtc, endOfTodayIstUtc } = getIstDayBounds(now);

    const [todaySalesAgg, todayPaymentsAgg, allCustomers] = await Promise.all([
        Sale.aggregate([
            {
                $match: {
                    tenantId,
                    date: { $gte: startOfTodayIstUtc, $lte: endOfTodayIstUtc }
                }
            },
            {
                $group: {
                    _id: null,
                    billCount: {
                        $sum: { $cond: [{ $ne: ['$status', 'returned'] }, 1, 0] }
                    },
                    returnedBillCount: {
                        $sum: { $cond: [{ $eq: ['$status', 'returned'] }, 1, 0] }
                    },
                    totalSales: { $sum: { $ifNull: ['$totalAmount', 0] } },
                    totalProfit: { $sum: { $ifNull: ['$totalProfit', 0] } },
                    collectedAtBilling: {
                        $sum: { $ifNull: ['$downPayment', { $ifNull: ['$amountPaid', 0] }] }
                    },
                    creditGivenToday: {
                        $sum: { $max: [0, { $ifNull: ['$balanceDue', 0] }] }
                    },
                    cashSales: {
                        $sum: {
                            $cond: [
                                { $eq: ['$paymentMode', 'cash'] },
                                { $ifNull: ['$downPayment', { $ifNull: ['$amountPaid', 0] }] },
                                0
                            ]
                        }
                    },
                    upiSales: {
                        $sum: {
                            $cond: [
                                { $eq: ['$paymentMode', 'upi'] },
                                { $ifNull: ['$downPayment', { $ifNull: ['$amountPaid', 0] }] },
                                0
                            ]
                        }
                    },
                    cardSales: {
                        $sum: {
                            $cond: [
                                { $eq: ['$paymentMode', 'card'] },
                                { $ifNull: ['$downPayment', { $ifNull: ['$amountPaid', 0] }] },
                                0
                            ]
                        }
                    },
                    bankSales: {
                        $sum: {
                            $cond: [
                                { $eq: ['$paymentMode', 'bank_transfer'] },
                                { $ifNull: ['$downPayment', { $ifNull: ['$amountPaid', 0] }] },
                                0
                            ]
                        }
                    }
                }
            }
        ]),
        CustomerPayment.aggregate([
            {
                $match: {
                    tenantId,
                    paymentDate: { $gte: startOfTodayIstUtc, $lte: endOfTodayIstUtc }
                }
            },
            {
                $group: {
                    _id: null,
                    total: { $sum: { $ifNull: ['$amount', 0] } }
                }
            }
        ]),
        Customer.find({ tenantId }).select('_id name phone').lean()
    ]);

    const customerPhonesList = allCustomers
        .map((c: any) => c.phone)
        .filter((p): p is string => Boolean(p && !isDummyPhone(p)));

    const unlinkedMatch: any = {
        tenantId,
        customerId: { $in: [null, undefined] },
        balanceDue: { $gt: 0 }
    };
    if (customerPhonesList.length > 0) {
        // Sales whose customerPhone matches a known customer are already counted in calculateCustomersDuesBatch
        unlinkedMatch.customerPhone = { $nin: customerPhonesList };
    }

    const [dueMap, unlinkedSalesDuesAgg] = await Promise.all([
        calculateCustomersDuesBatch(tenantId, allCustomers as any[]),
        Sale.aggregate([
            { $match: unlinkedMatch },
            {
                $group: {
                    _id: null,
                    total: { $sum: '$balanceDue' }
                }
            }
        ])
    ]);

    const salesRow = todaySalesAgg[0] || {};
    const duesRecoveredToday = Math.round((Number(todayPaymentsAgg[0]?.total) || 0) * 100) / 100;
    const collectedAtBilling = Math.round((Number(salesRow.collectedAtBilling) || 0) * 100) / 100;
    const creditGivenToday = Math.round((Number(salesRow.creditGivenToday) || 0) * 100) / 100;

    // Total market dues using batch customer due calculation + strictly unlinked walk-in dues
    let customerDuesSum = 0;
    dueMap.forEach((due) => {
        if (due > 0) customerDuesSum += due;
    });
    const unlinkedDues = Number(unlinkedSalesDuesAgg[0]?.total) || 0;
    const totalMarketDues = Math.round((customerDuesSum + unlinkedDues) * 100) / 100;

    return {
        istDateKey,
        displayDate,
        billCount: Number(salesRow.billCount) || 0,
        returnedBillCount: Number(salesRow.returnedBillCount) || 0,
        totalSales: Math.round((Number(salesRow.totalSales) || 0) * 100) / 100,
        totalProfit: Math.round((Number(salesRow.totalProfit) || 0) * 100) / 100,
        collectedAtBilling,
        duesRecoveredToday,
        totalCollectedToday: Math.round((collectedAtBilling + duesRecoveredToday) * 100) / 100,
        creditGivenToday,
        totalMarketDues,
        paymentBreakdown: {
            cash: Math.round((Number(salesRow.cashSales) || 0) * 100) / 100,
            upi: Math.round((Number(salesRow.upiSales) || 0) * 100) / 100,
            card: Math.round((Number(salesRow.cardSales) || 0) * 100) / 100,
            bank_transfer: Math.round((Number(salesRow.bankSales) || 0) * 100) / 100,
            credit: creditGivenToday
        }
    };
}
