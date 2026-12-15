import Tenant from '../models/Tenant';
import Customer from '../models/Customer';
import { calculateCustomersDuesBatch } from '../utils/dueCalculator';
import { sendCustomerDueReminders } from '../utils/whatsappService';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 15 * 60 * 1000; // Check every 15 minutes
const INITIAL_DELAY_MS = 30 * 1000; // Wait 30s after server boot

let isSweepRunning = false;
let schedulerTimer: NodeJS.Timeout | null = null;
let initialTimer: NodeJS.Timeout | null = null;

/**
 * Computes current IST hour (0-23) and UTC timestamp for 00:00:00 IST today.
 */
const getIstWindow = (now = new Date()): { istHour: number; startOfTodayIstUtc: Date } => {
    const istDate = new Date(now.getTime() + IST_OFFSET_MS);
    const istHour = istDate.getUTCHours();
    const startOfTodayIstUtc = new Date(
        Date.UTC(istDate.getUTCFullYear(), istDate.getUTCMonth(), istDate.getUTCDate(), 0, 0, 0, 0) -
        IST_OFFSET_MS
    );
    return { istHour, startOfTodayIstUtc };
};

export const runWhatsAppReminderSweep = async (): Promise<void> => {
    if (isSweepRunning) return;
    isSweepRunning = true;

    try {
        const now = new Date();
        const { istHour, startOfTodayIstUtc } = getIstWindow(now);

        // Find tenants eligible for today's reminder sweep
        const candidateTenants = await Tenant.find({
            'whatsappReminder.enabled': true,
            planType: { $in: ['basic', 'business'] },
            subscriptionStatus: { $in: ['active', 'trial'] },
            'whatsappReminder.sendHourIst': { $lte: istHour },
            $or: [
                { 'whatsappReminder.lastCronRunAt': { $exists: false } },
                { 'whatsappReminder.lastCronRunAt': null },
                { 'whatsappReminder.lastCronRunAt': { $lt: startOfTodayIstUtc } }
            ]
        })
            .select('+whatsappReminder.accessToken')
            .lean();

        for (const candidate of candidateTenants) {
            if (
                candidate.subscriptionExpiryDate &&
                new Date(candidate.subscriptionExpiryDate) < now
            ) {
                continue;
            }

            // Atomic claim prevents duplicate sends across restarts or multi-worker setups
            const claimed = await Tenant.findOneAndUpdate(
                {
                    _id: candidate._id,
                    'whatsappReminder.enabled': true,
                    $or: [
                        { 'whatsappReminder.lastCronRunAt': { $exists: false } },
                        { 'whatsappReminder.lastCronRunAt': null },
                        { 'whatsappReminder.lastCronRunAt': { $lt: startOfTodayIstUtc } }
                    ]
                },
                { $set: { 'whatsappReminder.lastCronRunAt': now } },
                { new: true }
            )
                .select('_id')
                .lean();

            if (!claimed) continue;

            try {
                const customers = await Customer.find({
                    tenantId: candidate._id,
                    phone: { $exists: true, $nin: ['', null] }
                })
                    .select('_id name phone lastWhatsAppReminderAt')
                    .lean();

                if (customers.length === 0) continue;

                const dueMap = await calculateCustomersDuesBatch(candidate._id, customers as any[]);
                const targets = customers
                    .map((c) => ({
                        _id: c._id,
                        name: c.name,
                        phone: c.phone,
                        dueAmount: dueMap.get(c._id.toString()) ?? 0,
                        lastWhatsAppReminderAt: c.lastWhatsAppReminderAt
                    }))
                    .filter((c) => c.dueAmount > 0);

                if (targets.length === 0) continue;

                const summary = await sendCustomerDueReminders({
                    tenant: candidate as any,
                    customers: targets,
                    triggerType: 'auto',
                    respectCooldown: true
                });

                if (summary.attempted > 0) {
                    console.log(
                        `[WhatsAppCron] Tenant ${candidate.companyName}: sent=${summary.sent}, failed=${summary.failed}, skipped=${summary.skipped}`
                    );
                }
            } catch (tenantErr: any) {
                console.error(
                    `[WhatsAppCron] Error processing tenant ${candidate._id}:`,
                    tenantErr?.message || tenantErr
                );
            }
        }
    } catch (err: any) {
        console.error('[WhatsAppCron] Sweep failed:', err?.message || err);
    } finally {
        isSweepRunning = false;
    }
};

export const startWhatsAppReminderScheduler = (): void => {
    if (schedulerTimer || initialTimer) return;

    initialTimer = setTimeout(() => {
        runWhatsAppReminderSweep().catch(() => {});
    }, INITIAL_DELAY_MS);
    initialTimer.unref?.();

    schedulerTimer = setInterval(() => {
        runWhatsAppReminderSweep().catch(() => {});
    }, SWEEP_INTERVAL_MS);
    schedulerTimer.unref?.();

    console.log('[WhatsAppCron] In-process Udhaar reminder scheduler initialized (15m interval)');
};
