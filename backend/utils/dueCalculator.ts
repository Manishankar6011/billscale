import mongoose from 'mongoose';
import Sale from '../models/Sale';
import CustomerPayment from '../models/CustomerPayment';

export const escapeRegex = (text: string): string =>
    text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');

export const isDummyPhone = (phone?: string | null): boolean => {
    if (!phone) return true;
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length < 10) return true;
    if (/^0+$/.test(cleaned) || /^9+$/.test(cleaned) || /^1+$/.test(cleaned) || cleaned === '1234567890') {
        return true;
    }
    return false;
};

export interface CustomerDueInput {
    _id: mongoose.Types.ObjectId | string;
    name: string;
    phone?: string;
    lastWhatsAppReminderAt?: Date;
}

/**
 * Computes net outstanding dues for a list of customers of a tenant using only 2 batch queries.
 * Returns a Map keyed by customerId string -> netDue (>= 0).
 */
export const calculateCustomersDuesBatch = async (
    tenantIdInput: mongoose.Types.ObjectId | string,
    customers: CustomerDueInput[]
): Promise<Map<string, number>> => {
    const dueMap = new Map<string, number>();
    if (!tenantIdInput || customers.length === 0) return dueMap;

    const tenantId = typeof tenantIdInput === 'string'
        ? new mongoose.Types.ObjectId(tenantIdInput)
        : tenantIdInput;

    const customerIds = customers.map((c) =>
        typeof c._id === 'string' ? new mongoose.Types.ObjectId(c._id) : c._id
    );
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
    for (const p of payments) {
        const cid = p.customerId?.toString();
        if (cid) {
            paymentsMap.set(cid, (paymentsMap.get(cid) || 0) + (Number(p.amount) || 0));
        }
    }

    const salesByCustomerId = new Map<string, any[]>();
    const salesByPhone = new Map<string, any[]>();
    for (const s of sales) {
        if (s.customerId) {
            const cid = s.customerId.toString();
            const list = salesByCustomerId.get(cid);
            if (list) list.push(s);
            else salesByCustomerId.set(cid, [s]);
        } else if (s.customerPhone && !isDummyPhone(s.customerPhone)) {
            const list = salesByPhone.get(s.customerPhone);
            if (list) list.push(s);
            else salesByPhone.set(s.customerPhone, [s]);
        }
    }

    for (const c of customers) {
        const cid = c._id.toString();
        const matchedSalesSet = new Set<any>();

        const byId = salesByCustomerId.get(cid);
        if (byId) {
            for (const s of byId) matchedSalesSet.add(s);
        }
        if (c.phone && !isDummyPhone(c.phone)) {
            const byPhone = salesByPhone.get(c.phone);
            if (byPhone) {
                for (const s of byPhone) matchedSalesSet.add(s);
            }
        }

        let totalSalesDue = 0;
        let totalPaymentsAbsorbed = 0;

        for (const s of matchedSalesSet) {
            const total = Number(s.totalAmount) || 0;
            const curBal = s.balanceDue !== undefined && s.balanceDue !== null
                ? Number(s.balanceDue)
                : Math.max(0, total - (Number(s.downPayment ?? s.amountPaid) || 0));
            totalSalesDue += Math.max(0, curBal);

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
        }

        const totalPaymentsReceived = paymentsMap.get(cid) || 0;
        totalPaymentsAbsorbed = Math.min(totalPaymentsReceived, totalPaymentsAbsorbed);

        const unallocatedAdvance = Math.max(0, totalPaymentsReceived - totalPaymentsAbsorbed);
        const totalDue = Math.max(0, Math.round((totalSalesDue - unallocatedAdvance) * 100) / 100);
        dueMap.set(cid, totalDue);
    }

    return dueMap;
};
