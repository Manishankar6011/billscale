import Tenant from '../models/Tenant';
import Customer from '../models/Customer';
import { calculateCustomersDuesBatch, getIstDayBounds } from '../utils/whatsappMetrics';
import { resolveMetaCredentialsForTenant } from '../utils/whatsappCloudService';
import {
    dispatchDailySummaryForTenant,
    dispatchDueRemindersForTenant
} from '../controllers/whatsappController';

const SWEEP_INTERVAL_MS = 10 * 60 * 1000; // Check every 10 minutes
const INITIAL_DELAY_MS = 20 * 1000; // Wait 20s after boot

let isSweepRunning = false;
let schedulerTimer: NodeJS.Timeout | null = null;
let initialTimer: NodeJS.Timeout | null = null;

/**
 * Sweeps eligible tenants for Automated Customer Due Reminders (IST hour matched).
 */
async function sweepDueReminders(now: Date, istHour: number, startOfTodayIstUtc: Date) {
    const candidateTenants = await Tenant.find({
        'whatsappAutomation.dueReminders.enabled': true,
        subscriptionStatus: { $in: ['active', 'trial'] },
        'whatsappAutomation.dueReminders.sendHourIst': { $lte: istHour },
        $or: [
            { 'whatsappAutomation.dueReminders.lastRunAt': { $exists: false } },
            { 'whatsappAutomation.dueReminders.lastRunAt': null },
            { 'whatsappAutomation.dueReminders.lastRunAt': { $lt: startOfTodayIstUtc } }
        ]
    })
        .select('+whatsappAutomation.customWaba.accessTokenEncrypted')
        .lean();

    for (const candidate of candidateTenants) {
        // Skip expired paid/trial accounts that have not downgraded cleanly yet
        if (
            candidate.planType !== 'free' &&
            candidate.subscriptionExpiryDate &&
            new Date(candidate.subscriptionExpiryDate) < now
        ) {
            continue;
        }

        // Skip early if Meta credentials are not configured yet (avoids flooding logs)
        try {
            if (!resolveMetaCredentialsForTenant(candidate)) {
                continue;
            }
        } catch {
            continue;
        }

        const prevLastRunAt = candidate.whatsappAutomation?.dueReminders?.lastRunAt ?? null;

        // Atomic claim to prevent duplicate execution across instances or restarts
        const claimed = await Tenant.findOneAndUpdate(
            {
                _id: candidate._id,
                'whatsappAutomation.dueReminders.enabled': true,
                $or: [
                    { 'whatsappAutomation.dueReminders.lastRunAt': { $exists: false } },
                    { 'whatsappAutomation.dueReminders.lastRunAt': null },
                    { 'whatsappAutomation.dueReminders.lastRunAt': { $lt: startOfTodayIstUtc } }
                ]
            },
            { $set: { 'whatsappAutomation.dueReminders.lastRunAt': now } },
            { new: true }
        )
            .select('_id')
            .lean();

        if (!claimed) continue;

        try {
            const customers = await Customer.find({
                tenantId: candidate._id,
                phone: { $exists: true, $nin: ['', null] },
                whatsappOptOut: { $ne: true }
            })
                .select('_id name phone lastWhatsAppReminderAt whatsappOptOut')
                .lean();

            if (customers.length === 0) continue;

            const dueMap = await calculateCustomersDuesBatch(candidate._id as any, customers as any[]);
            const targets = customers
                .map((c: any) => ({
                    _id: c._id,
                    name: c.name,
                    phone: c.phone,
                    dueAmount: dueMap.get(c._id.toString()) ?? 0,
                    lastWhatsAppReminderAt: c.lastWhatsAppReminderAt,
                    whatsappOptOut: Boolean(c.whatsappOptOut)
                }))
                .filter((c) => c.dueAmount > 0);

            if (targets.length === 0) continue;

            const summary = await dispatchDueRemindersForTenant({
                tenant: candidate,
                customers: targets,
                triggerType: 'auto',
                respectCooldown: true
            });

            const hadTransientFailure =
                summary.sent === 0 &&
                summary.failed > 0 &&
                summary.results.some((r) => {
                    const codeNum = Number(r.errorCode);
                    return (
                        r.errorCode === 'NETWORK_ERROR' ||
                        r.errorCode === '429' ||
                        (!Number.isNaN(codeNum) && codeNum >= 500) ||
                        /network|timeout/i.test(r.reason || '')
                    );
                });
            if (hadTransientFailure) {
                await Tenant.updateOne(
                    { _id: candidate._id },
                    { $set: { 'whatsappAutomation.dueReminders.lastRunAt': prevLastRunAt } }
                ).catch(() => {});
            }

            if (summary.attempted > 0) {
                console.log(
                    `[WhatsAppScheduler:DueReminders] ${candidate.companyName}: sent=${summary.sent}, failed=${summary.failed}, skipped=${summary.skipped}`
                );
            }
        } catch (err: any) {
            await Tenant.updateOne(
                { _id: candidate._id },
                { $set: { 'whatsappAutomation.dueReminders.lastRunAt': prevLastRunAt } }
            ).catch(() => {});
            console.error(
                `[WhatsAppScheduler:DueReminders] Error for tenant ${candidate._id}:`,
                err?.message || err
            );
        }
    }
}

/**
 * Sweeps eligible tenants for Automated Daily Owner Business Summary (IST hour matched).
 */
async function sweepDailySummaries(now: Date, istHour: number, startOfTodayIstUtc: Date) {
    const candidateTenants = await Tenant.find({
        'whatsappAutomation.dailySummary.enabled': true,
        subscriptionStatus: { $in: ['active', 'trial'] },
        'whatsappAutomation.dailySummary.sendHourIst': { $lte: istHour },
        $or: [
            { 'whatsappAutomation.dailySummary.lastRunAt': { $exists: false } },
            { 'whatsappAutomation.dailySummary.lastRunAt': null },
            { 'whatsappAutomation.dailySummary.lastRunAt': { $lt: startOfTodayIstUtc } }
        ]
    })
        .select('+whatsappAutomation.customWaba.accessTokenEncrypted')
        .lean();

    for (const candidate of candidateTenants) {
        if (
            candidate.planType !== 'free' &&
            candidate.subscriptionExpiryDate &&
            new Date(candidate.subscriptionExpiryDate) < now
        ) {
            continue;
        }

        // Skip early if Meta credentials are not configured yet (avoids flooding logs)
        try {
            if (!resolveMetaCredentialsForTenant(candidate)) {
                continue;
            }
        } catch {
            continue;
        }

        const prevLastRunAt = candidate.whatsappAutomation?.dailySummary?.lastRunAt ?? null;

        const claimed = await Tenant.findOneAndUpdate(
            {
                _id: candidate._id,
                'whatsappAutomation.dailySummary.enabled': true,
                $or: [
                    { 'whatsappAutomation.dailySummary.lastRunAt': { $exists: false } },
                    { 'whatsappAutomation.dailySummary.lastRunAt': null },
                    { 'whatsappAutomation.dailySummary.lastRunAt': { $lt: startOfTodayIstUtc } }
                ]
            },
            { $set: { 'whatsappAutomation.dailySummary.lastRunAt': now } },
            { new: true }
        )
            .select('_id')
            .lean();

        if (!claimed) continue;

        try {
            const result = await dispatchDailySummaryForTenant({
                tenant: candidate,
                triggerType: 'auto'
            });

            const codeNum = Number(result.errorCode);
            const isTransientSummaryErr =
                result.errorCode === 'NETWORK_ERROR' ||
                result.errorCode === '429' ||
                (!Number.isNaN(codeNum) && codeNum >= 500);
            if (!result.success && !result.skipped && isTransientSummaryErr) {
                await Tenant.updateOne(
                    { _id: candidate._id },
                    { $set: { 'whatsappAutomation.dailySummary.lastRunAt': prevLastRunAt } }
                ).catch(() => {});
            }

            if (!result.skipped) {
                console.log(
                    `[WhatsAppScheduler:DailySummary] ${candidate.companyName}: success=${result.success} (${result.recipientPhone})`
                );
            }
        } catch (err: any) {
            await Tenant.updateOne(
                { _id: candidate._id },
                { $set: { 'whatsappAutomation.dailySummary.lastRunAt': prevLastRunAt } }
            ).catch(() => {});
            console.error(
                `[WhatsAppScheduler:DailySummary] Error for tenant ${candidate._id}:`,
                err?.message || err
            );
        }
    }
}

export async function runWhatsAppAutomationSweep(): Promise<void> {
    if (isSweepRunning) return;
    isSweepRunning = true;

    try {
        const now = new Date();
        const { istHour, startOfTodayIstUtc } = getIstDayBounds(now);

        await sweepDueReminders(now, istHour, startOfTodayIstUtc);
        await sweepDailySummaries(now, istHour, startOfTodayIstUtc);
    } catch (err: any) {
        console.error('[WhatsAppScheduler] Sweep failed:', err?.message || err);
    } finally {
        isSweepRunning = false;
    }
}

export function startWhatsAppScheduler(): void {
    if (schedulerTimer || initialTimer) return;

    initialTimer = setTimeout(() => {
        runWhatsAppAutomationSweep().catch(() => {});
    }, INITIAL_DELAY_MS);
    initialTimer.unref?.();

    schedulerTimer = setInterval(() => {
        runWhatsAppAutomationSweep().catch(() => {});
    }, SWEEP_INTERVAL_MS);
    schedulerTimer.unref?.();

    console.log('[WhatsAppScheduler] Initialized (10m IST sweep for Due Reminders & Daily Business Summary)');
}
