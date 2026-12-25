import { Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Tenant from '../models/Tenant';
import Customer from '../models/Customer';
import WhatsAppMessageLog from '../models/WhatsAppMessageLog';
import { AuthRequest } from '../middleware/auth';
import { decryptSecret, encryptSecret, maskSecret } from '../utils/encryption';
import { escapeRegex } from './customerController';
import {
    META_TEMPLATE_BLUEPRINTS,
    MetaPhoneNumberInfo,
    debugMetaToken,
    exchangeEmbeddedSignupCode,
    fetchMetaBusinessesWabas,
    fetchWabaPhoneNumbers,
    formatInrForWhatsApp,
    getMetaPhoneNumberDetails,
    isPlatformMetaConfigured,
    normalizePhoneForMeta,
    registerMetaPhoneNumber,
    sendCustomerDueReminderViaMeta,
    sendDailySummaryViaMeta,
    sendTestWhatsAppViaMeta,
    subscribeAppToWaba,
    tryExchangeLongLivedToken,
    verifyMetaConnection,
    verifyMetaWebhookSignature
} from '../utils/whatsappCloudService';
import {
    calculateCustomersDuesBatch,
    getIstDayBounds,
    getTenantDailySummaryMetrics
} from '../utils/whatsappMetrics';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const STOP_KEYWORDS = new Set(['stop', 'unsubscribe', 'optout', 'opt out', 'cancel', 'quit', 'band']);
const START_KEYWORDS = new Set(['start', 'subscribe', 'optin', 'opt in', 'resume', 'yes']);

export interface DueReminderDispatchSummary {
    attempted: number;
    sent: number;
    failed: number;
    skipped: number;
    results: Array<{
        customerId: string;
        customerName: string;
        phone?: string;
        dueAmount: number;
        status: 'sent' | 'failed' | 'skipped';
        reason?: string;
        errorCode?: string;
        metaMessageId?: string;
    }>;
}

/**
 * Shared engine for sending customer due reminders (used by both manual/bulk triggers and automated cron).
 */
export async function dispatchDueRemindersForTenant(options: {
    tenant: any;
    customers: Array<{
        _id: any;
        name: string;
        phone?: string | null;
        dueAmount: number;
        lastWhatsAppReminderAt?: Date | null;
        whatsappOptOut?: boolean;
    }>;
    triggerType: 'auto' | 'manual' | 'bulk';
    respectCooldown: boolean;
    minDueAmount?: number;
}): Promise<DueReminderDispatchSummary> {
    const { tenant, customers, triggerType, respectCooldown } = options;
    const dueCfg = tenant?.whatsappAutomation?.dueReminders || {};
    const cooldownDays = Number(dueCfg.cooldownDays) || 3;
    const minDue =
        options.minDueAmount !== undefined
            ? Number(options.minDueAmount)
            : Number(dueCfg.minDueAmount ?? 100);

    const now = new Date();
    const { istDateKey } = getIstDayBounds(now);
    const cooldownMs = cooldownDays * 24 * 60 * 60 * 1000;

    const summary: DueReminderDispatchSummary = {
        attempted: 0,
        sent: 0,
        failed: 0,
        skipped: 0,
        results: []
    };

    for (const c of customers) {
        const dueAmount = Math.round((Number(c.dueAmount) || 0) * 100) / 100;
        const cid = c._id.toString();

        if (dueAmount <= 0 || dueAmount < minDue) {
            summary.skipped++;
            summary.results.push({
                customerId: cid,
                customerName: c.name,
                phone: c.phone || undefined,
                dueAmount,
                status: 'skipped',
                reason: dueAmount <= 0 ? 'No pending dues' : `Due below minimum threshold (₹${minDue})`
            });
            continue;
        }

        if (c.whatsappOptOut) {
            summary.skipped++;
            summary.results.push({
                customerId: cid,
                customerName: c.name,
                phone: c.phone || undefined,
                dueAmount,
                status: 'skipped',
                reason: 'Customer opted out of WhatsApp reminders'
            });
            continue;
        }

        const normalizedPhone = normalizePhoneForMeta(c.phone);
        if (!normalizedPhone) {
            summary.skipped++;
            summary.results.push({
                customerId: cid,
                customerName: c.name,
                phone: c.phone || undefined,
                dueAmount,
                status: 'skipped',
                reason: 'Missing or invalid phone number'
            });
            continue;
        }

        if (respectCooldown && c.lastWhatsAppReminderAt) {
            const elapsed = now.getTime() - new Date(c.lastWhatsAppReminderAt).getTime();
            if (elapsed < cooldownMs) {
                summary.skipped++;
                summary.results.push({
                    customerId: cid,
                    customerName: c.name,
                    phone: normalizedPhone,
                    dueAmount,
                    status: 'skipped',
                    reason: `Cooldown active (${cooldownDays}d)`
                });
                continue;
            }
        }

        // Idempotency guard for automated runs: never send 2 auto reminders to same customer on same IST day
        const idempotencyKey =
            triggerType === 'auto' ? `auto_due:${tenant._id}:${cid}:${istDateKey}` : undefined;

        if (idempotencyKey) {
            const existing = await WhatsAppMessageLog.findOne({
                idempotencyKey,
                status: { $in: ['sent', 'delivered', 'read'] }
            })
                .select('_id')
                .lean();
            if (existing) {
                summary.skipped++;
                summary.results.push({
                    customerId: cid,
                    customerName: c.name,
                    phone: normalizedPhone,
                    dueAmount,
                    status: 'skipped',
                    reason: 'Already sent today'
                });
                continue;
            }
        }

        summary.attempted++;
        const sendResult = await sendCustomerDueReminderViaMeta({
            tenant,
            customerName: c.name,
            customerPhone: normalizedPhone,
            dueAmount
        });

        await WhatsAppMessageLog.create({
            tenantId: tenant._id,
            customerId: c._id,
            recipientPhone: normalizedPhone,
            recipientName: c.name,
            messageType: 'due_reminder',
            triggerType,
            providerMode: sendResult.providerMode,
            phoneNumberId: sendResult.phoneNumberId || '',
            templateName: sendResult.templateName,
            templateLanguage: sendResult.templateLanguage,
            messagePreview: sendResult.messagePreview,
            idempotencyKey: sendResult.success ? idempotencyKey : undefined,
            metaMessageId: sendResult.metaMessageId || '',
            status: sendResult.success ? 'sent' : 'failed',
            errorCode: sendResult.errorCode || '',
            errorMessage: sendResult.errorMessage || '',
            metadata: { dueAmount, istDateKey },
            sentAt: sendResult.success ? now : undefined,
            failedAt: sendResult.success ? undefined : now
        }).catch((logErr) => {
            console.error('[WhatsAppLog] Failed to record due reminder log:', logErr?.message);
        });

        if (sendResult.success) {
            summary.sent++;
            await Customer.updateOne(
                { _id: c._id, tenantId: tenant._id },
                {
                    $set: { lastWhatsAppReminderAt: now },
                    $inc: { whatsappReminderCount: 1 }
                }
            );
            summary.results.push({
                customerId: cid,
                customerName: c.name,
                phone: normalizedPhone,
                dueAmount,
                status: 'sent',
                metaMessageId: sendResult.metaMessageId
            });
        } else {
            summary.failed++;
            summary.results.push({
                customerId: cid,
                customerName: c.name,
                phone: normalizedPhone,
                dueAmount,
                status: 'failed',
                reason: sendResult.errorMessage || 'Meta API error',
                errorCode: sendResult.errorCode
            });
        }

        // Gentle pacing to respect Meta throughput & avoid spikes
        if (customers.length > 1) {
            await sleep(120);
        }
    }

    return summary;
}

/**
 * Shared engine for sending the daily owner business summary (used by manual trigger and cron).
 */
export async function dispatchDailySummaryForTenant(options: {
    tenant: any;
    triggerType: 'auto' | 'manual';
    overridePhone?: string;
}) {
    const { tenant, triggerType, overridePhone } = options;
    const sumCfg = tenant?.whatsappAutomation?.dailySummary || {};
    const rawPhone = overridePhone?.trim() || sumCfg.ownerPhone?.trim() || tenant?.phone?.trim() || '';
    const normalizedPhone = normalizePhoneForMeta(rawPhone);

    if (!normalizedPhone) {
        return {
            success: false,
            skipped: true,
            reason: 'Owner WhatsApp phone number is missing or invalid. Please configure it in Business Summary settings.'
        };
    }

    const now = new Date();
    const metrics = await getTenantDailySummaryMetrics(tenant._id, now);
    const idempotencyKey =
        triggerType === 'auto' ? `daily_summary:${tenant._id}:${metrics.istDateKey}` : undefined;

    if (idempotencyKey) {
        const existing = await WhatsAppMessageLog.findOne({
            idempotencyKey,
            status: { $in: ['sent', 'delivered', 'read'] }
        })
            .select('_id')
            .lean();
        if (existing) {
            return {
                success: false,
                skipped: true,
                reason: 'Daily summary already sent for today'
            };
        }
    }

    const sendResult = await sendDailySummaryViaMeta({
        tenant,
        ownerPhone: normalizedPhone,
        metrics
    });

    await WhatsAppMessageLog.create({
        tenantId: tenant._id,
        recipientPhone: normalizedPhone,
        recipientName: `${tenant.companyName} (Owner)`,
        messageType: 'daily_summary',
        triggerType,
        providerMode: sendResult.providerMode,
        phoneNumberId: sendResult.phoneNumberId || '',
        templateName: sendResult.templateName,
        templateLanguage: sendResult.templateLanguage,
        messagePreview: sendResult.messagePreview,
        idempotencyKey: sendResult.success ? idempotencyKey : undefined,
        metaMessageId: sendResult.metaMessageId || '',
        status: sendResult.success ? 'sent' : 'failed',
        errorCode: sendResult.errorCode || '',
        errorMessage: sendResult.errorMessage || '',
        metadata: metrics,
        sentAt: sendResult.success ? now : undefined,
        failedAt: sendResult.success ? undefined : now
    }).catch((err) => {
        console.error('[WhatsAppLog] Failed to save daily summary log:', err?.message);
    });

    return {
        success: sendResult.success,
        skipped: false,
        metaMessageId: sendResult.metaMessageId,
        errorCode: sendResult.errorCode,
        errorMessage: sendResult.errorMessage,
        messagePreview: sendResult.messagePreview,
        recipientPhone: normalizedPhone,
        metrics
    };
}

// @desc    Get WhatsApp Automation Config, Platform Status & Template Blueprints
// @route   GET /api/whatsapp/config
// @access  Private (Owner / Settings)
export const getWhatsAppConfig = async (req: AuthRequest, res: Response) => {
    try {
        const tenant = await Tenant.findById(req.tenantId)
            .select('+whatsappAutomation.customWaba.accessTokenEncrypted')
            .lean();

        if (!tenant) {
            return res.status(404).json({ message: 'Business account not found' });
        }

        const wa: any = (tenant as any).whatsappAutomation || {};
        const customWaba = wa.customWaba || {};
        const hasCustomToken = Boolean(customWaba.accessTokenEncrypted);

        const baseUrl =
            process.env.BACKEND_PUBLIC_URL ||
            `${req.protocol}://${req.get('host')}`;

        res.status(200).json({
            platformConfigured: isPlatformMetaConfigured(),
            platformPhoneNumberIdHint: process.env.META_WHATSAPP_PHONE_NUMBER_ID
                ? maskSecret(process.env.META_WHATSAPP_PHONE_NUMBER_ID)
                : '',
            webhookUrl: `${baseUrl}/api/whatsapp/webhook`,
            primaryWebhookHubUrl: process.env.PRIMARY_META_WEBHOOK_URL?.trim() || '',
            webhookVerifyTokenConfigured: Boolean(process.env.META_WA_WEBHOOK_VERIFY_TOKEN),
            embeddedSignup: {
                appId: process.env.META_APP_ID?.trim() || '',
                configId: process.env.META_WA_CONFIG_ID?.trim() || '',
                ready: Boolean(
                    process.env.META_APP_ID?.trim() &&
                    process.env.META_APP_SECRET?.trim() &&
                    process.env.META_WA_CONFIG_ID?.trim()
                )
            },
            templateBlueprints: META_TEMPLATE_BLUEPRINTS,
            config: {
                providerMode: wa.providerMode || 'platform',
                customWaba: {
                    wabaId: customWaba.wabaId || '',
                    phoneNumberId: customWaba.phoneNumberId || '',
                    hasAccessToken: hasCustomToken,
                    accessTokenMasked: hasCustomToken ? maskSecret(customWaba.accessTokenEncrypted) : '',
                    displayPhoneNumber: customWaba.displayPhoneNumber || '',
                    verifiedName: customWaba.verifiedName || '',
                    qualityRating: customWaba.qualityRating || '',
                    isVerified: Boolean(customWaba.isVerified)
                },
                dueReminders: {
                    enabled: Boolean(wa.dueReminders?.enabled),
                    sendHourIst: wa.dueReminders?.sendHourIst ?? 10,
                    cooldownDays: wa.dueReminders?.cooldownDays ?? 3,
                    minDueAmount: wa.dueReminders?.minDueAmount ?? 100,
                    templateName: wa.dueReminders?.templateName || '',
                    templateLanguage: wa.dueReminders?.templateLanguage || 'en',
                    includePaymentLink: wa.dueReminders?.includePaymentLink !== false,
                    lastRunAt: wa.dueReminders?.lastRunAt || null
                },
                dailySummary: {
                    enabled: Boolean(wa.dailySummary?.enabled),
                    ownerPhone: wa.dailySummary?.ownerPhone || tenant.phone || '',
                    sendHourIst: wa.dailySummary?.sendHourIst ?? 21,
                    templateName: wa.dailySummary?.templateName || '',
                    templateLanguage: wa.dailySummary?.templateLanguage || 'en',
                    includeProfit: wa.dailySummary?.includeProfit !== false,
                    includePendingDues: wa.dailySummary?.includePendingDues !== false,
                    lastRunAt: wa.dailySummary?.lastRunAt || null
                }
            }
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message || 'Failed to load WhatsApp configuration' });
    }
};

// @desc    Save WhatsApp Automation Config & Optional Custom Meta WABA Credentials
// @route   PUT /api/whatsapp/config
// @access  Private (Owner)
export const updateWhatsAppConfig = async (req: AuthRequest, res: Response) => {
    try {
        const tenant = await Tenant.findById(req.tenantId).select(
            '+whatsappAutomation.customWaba.accessTokenEncrypted'
        );
        if (!tenant) {
            return res.status(404).json({ message: 'Business account not found' });
        }

        const { providerMode, customWaba, dueReminders, dailySummary } = req.body;

        if (!tenant.whatsappAutomation) {
            (tenant as any).whatsappAutomation = {};
        }

        if (providerMode === 'platform' || providerMode === 'custom') {
            tenant.whatsappAutomation!.providerMode = providerMode;
        }

        if (customWaba && typeof customWaba === 'object') {
            const existingCustom = tenant.whatsappAutomation!.customWaba || {};
            const nextPhoneId =
                customWaba.phoneNumberId !== undefined
                    ? String(customWaba.phoneNumberId).trim()
                    : existingCustom.phoneNumberId || '';

            const nextWabaId =
                customWaba.wabaId !== undefined
                    ? String(customWaba.wabaId).trim()
                    : existingCustom.wabaId || '';

            let nextEncryptedToken = existingCustom.accessTokenEncrypted || '';
            let resetVerification = false;

            if (typeof customWaba.accessToken === 'string' && customWaba.accessToken.trim()) {
                nextEncryptedToken = encryptSecret(customWaba.accessToken.trim());
                resetVerification = true;
            } else if (customWaba.clearToken === true) {
                nextEncryptedToken = '';
                resetVerification = true;
            }

            if (nextPhoneId !== existingCustom.phoneNumberId) {
                resetVerification = true;
            }

            tenant.whatsappAutomation!.customWaba = {
                wabaId: nextWabaId,
                phoneNumberId: nextPhoneId,
                accessTokenEncrypted: nextEncryptedToken,
                displayPhoneNumber: resetVerification ? '' : existingCustom.displayPhoneNumber || '',
                verifiedName: resetVerification ? '' : existingCustom.verifiedName || '',
                qualityRating: resetVerification ? '' : existingCustom.qualityRating || '',
                isVerified: resetVerification ? false : Boolean(existingCustom.isVerified)
            };
        }

        if (dueReminders && typeof dueReminders === 'object') {
            const existingDue: any =
                typeof (tenant.whatsappAutomation!.dueReminders as any)?.toObject === 'function'
                    ? (tenant.whatsappAutomation!.dueReminders as any).toObject()
                    : tenant.whatsappAutomation!.dueReminders || {};

            const hour = Number(dueReminders.sendHourIst ?? existingDue.sendHourIst ?? 10);
            const cooldown = Number(dueReminders.cooldownDays ?? existingDue.cooldownDays ?? 3);
            const minDue = Number(dueReminders.minDueAmount ?? existingDue.minDueAmount ?? 100);

            tenant.whatsappAutomation!.dueReminders = {
                enabled:
                    dueReminders.enabled !== undefined
                        ? Boolean(dueReminders.enabled)
                        : Boolean(existingDue.enabled),
                sendHourIst: Math.min(22, Math.max(6, isNaN(hour) ? 10 : hour)),
                cooldownDays: Math.min(90, Math.max(1, isNaN(cooldown) ? 3 : cooldown)),
                minDueAmount: Math.max(0, isNaN(minDue) ? 100 : minDue),
                templateName:
                    dueReminders.templateName !== undefined
                        ? String(dueReminders.templateName).trim()
                        : existingDue.templateName || '',
                templateLanguage:
                    dueReminders.templateLanguage !== undefined
                        ? String(dueReminders.templateLanguage).trim() || 'en'
                        : existingDue.templateLanguage || 'en',
                includePaymentLink:
                    dueReminders.includePaymentLink !== undefined
                        ? Boolean(dueReminders.includePaymentLink)
                        : existingDue.includePaymentLink !== false,
                lastRunAt: existingDue.lastRunAt ?? null
            };
        }

        if (dailySummary && typeof dailySummary === 'object') {
            const existingSum: any =
                typeof (tenant.whatsappAutomation!.dailySummary as any)?.toObject === 'function'
                    ? (tenant.whatsappAutomation!.dailySummary as any).toObject()
                    : tenant.whatsappAutomation!.dailySummary || {};

            const hour = Number(dailySummary.sendHourIst ?? existingSum.sendHourIst ?? 21);

            tenant.whatsappAutomation!.dailySummary = {
                enabled:
                    dailySummary.enabled !== undefined
                        ? Boolean(dailySummary.enabled)
                        : Boolean(existingSum.enabled),
                ownerPhone:
                    dailySummary.ownerPhone !== undefined
                        ? String(dailySummary.ownerPhone).trim()
                        : existingSum.ownerPhone || '',
                sendHourIst: Math.min(23, Math.max(17, isNaN(hour) ? 21 : hour)),
                templateName:
                    dailySummary.templateName !== undefined
                        ? String(dailySummary.templateName).trim()
                        : existingSum.templateName || '',
                templateLanguage:
                    dailySummary.templateLanguage !== undefined
                        ? String(dailySummary.templateLanguage).trim() || 'en'
                        : existingSum.templateLanguage || 'en',
                includeProfit:
                    dailySummary.includeProfit !== undefined
                        ? Boolean(dailySummary.includeProfit)
                        : existingSum.includeProfit !== false,
                includePendingDues:
                    dailySummary.includePendingDues !== undefined
                        ? Boolean(dailySummary.includePendingDues)
                        : existingSum.includePendingDues !== false,
                lastRunAt: existingSum.lastRunAt ?? null
            };
        }

        tenant.markModified('whatsappAutomation');
        await tenant.save();

        res.status(200).json({
            success: true,
            message: 'WhatsApp automation settings saved successfully'
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message || 'Failed to save WhatsApp settings' });
    }
};

// @desc    Complete Meta Embedded Signup (OAuth code exchange, WABA & phone resolution, webhook subscription)
// @route   POST /api/whatsapp/embedded-signup
// @access  Private (Owner)
export const completeEmbeddedSignup = async (req: AuthRequest, res: Response) => {
    try {
        const tenant = await Tenant.findById(req.tenantId).select(
            '+whatsappAutomation.customWaba.accessTokenEncrypted'
        );
        if (!tenant) {
            return res.status(404).json({ message: 'Business account not found' });
        }

        const { code, wabaId, phoneNumberId, pin } = req.body || {};
        if (!code || typeof code !== 'string') {
            return res.status(400).json({ message: 'Authorization code from Meta is required' });
        }

        const appId = process.env.META_APP_ID?.trim();
        const appSecret = process.env.META_APP_SECRET?.trim();
        if (!appId || !appSecret) {
            return res.status(500).json({
                message: 'META_APP_ID or META_APP_SECRET is not configured on the server.'
            });
        }

        // 1. Exchange OAuth code for Meta Access Token
        const exchangeRes = await exchangeEmbeddedSignupCode(code, appId, appSecret);
        if (!exchangeRes.success || !exchangeRes.accessToken) {
            return res.status(400).json({
                message: `Failed to exchange Meta code: ${exchangeRes.error || 'Invalid OAuth code'}`
            });
        }

        let accessToken = exchangeRes.accessToken;
        if (exchangeRes.expiresIn && exchangeRes.expiresIn < 86400 * 7) {
            const ll = await tryExchangeLongLivedToken(accessToken, appId, appSecret);
            accessToken = ll.accessToken;
        }

        // 2. Inspect token & resolve WABA ID
        const debugInfo = await debugMetaToken(accessToken, appId, appSecret);
        if (!debugInfo.isValid) {
            return res.status(400).json({
                message: 'Meta returned an invalid or revoked access token. Please retry Embedded Signup.'
            });
        }

        let resolvedWabaId = typeof wabaId === 'string' ? wabaId.trim() : '';
        if (resolvedWabaId && !/^\d+$/.test(resolvedWabaId)) {
            return res.status(400).json({ message: 'Invalid WABA ID format.' });
        }
        if (!resolvedWabaId && debugInfo.wabaIds.length > 0) {
            resolvedWabaId = debugInfo.wabaIds[0];
        }
        if (!resolvedWabaId) {
            const bizWabas = await fetchMetaBusinessesWabas(accessToken);
            if (bizWabas.length > 0) {
                resolvedWabaId = bizWabas[0];
            }
        }
        if (!resolvedWabaId) {
            return res.status(400).json({
                message: 'No WhatsApp Business Account (WABA) was shared during Facebook login. Please retry and grant WhatsApp Business permissions.'
            });
        }

        // 3. Resolve Phone Number ID in WABA
        const { phoneNumbers, error: phonesError } = await fetchWabaPhoneNumbers(resolvedWabaId, accessToken);
        let resolvedPhoneId = typeof phoneNumberId === 'string' ? phoneNumberId.trim() : '';
        if (resolvedPhoneId && !/^\d+$/.test(resolvedPhoneId)) {
            return res.status(400).json({ message: 'Invalid phoneNumberId format.' });
        }

        let selectedPhone: MetaPhoneNumberInfo | null = null;
        if (resolvedPhoneId) {
            const matched = phoneNumbers.find((p) => p.id === resolvedPhoneId);
            if (!matched && phoneNumbers.length > 0) {
                return res.status(400).json({
                    message: 'Selected phone number does not belong to the connected WABA.'
                });
            }
            selectedPhone = matched || (await getMetaPhoneNumberDetails(resolvedPhoneId, accessToken));
        } else if (phoneNumbers.length > 0) {
            selectedPhone = phoneNumbers.find((p) => p.status === 'CONNECTED') || phoneNumbers[0];
            resolvedPhoneId = selectedPhone.id;
        }

        if (!resolvedPhoneId) {
            return res.status(400).json({
                message:
                    phonesError ||
                    'WABA connected, but no phone number was found. Please add a phone number in WhatsApp Manager and retry.'
            });
        }

        // 4. Prevent linking the same active custom number across different BillScale tenants
        const conflict = await Tenant.findOne({
            _id: { $ne: tenant._id },
            'whatsappAutomation.providerMode': 'custom',
            'whatsappAutomation.customWaba.phoneNumberId': resolvedPhoneId
        })
            .select('_id')
            .lean();
        if (conflict) {
            return res.status(409).json({
                message: 'This WhatsApp phone number is already connected to another BillScale store.'
            });
        }

        // 5. Subscribe TechMani Meta App to this WABA's webhooks (delivered via Primary Webhook Hub)
        const subRes = await subscribeAppToWaba(resolvedWabaId, accessToken);
        if (!subRes.success) {
            console.warn('[BillScale Embedded Signup] WABA webhook subscription notice:', subRes.error);
        }

        // 6. Auto-register phone number if pending (non-coexistence Cloud API)
        let registrationWarning: string | undefined;
        const isPending = selectedPhone?.status && selectedPhone.status !== 'CONNECTED';
        if (isPending && selectedPhone?.platform_type !== 'SMB') {
            const pinToUse =
                typeof pin === 'string' && /^\d{6}$/.test(pin.trim())
                    ? pin.trim()
                    : String(crypto.randomInt(100000, 1000000));
            const regRes = await registerMetaPhoneNumber(resolvedPhoneId, accessToken, pinToUse);
            if (!regRes?.success) {
                registrationWarning =
                    regRes?.error?.error_user_msg ||
                    regRes?.error?.message ||
                    'Phone connected, but Cloud API registration may require your existing 6-digit 2FA PIN in Meta WhatsApp Manager.';
            }
        }

        const liveDetails =
            (await getMetaPhoneNumberDetails(resolvedPhoneId, accessToken)) || selectedPhone;

        if (!tenant.whatsappAutomation) {
            (tenant as any).whatsappAutomation = {};
        }
        tenant.whatsappAutomation!.providerMode = 'custom';
        tenant.whatsappAutomation!.customWaba = {
            wabaId: resolvedWabaId,
            phoneNumberId: resolvedPhoneId,
            accessTokenEncrypted: encryptSecret(accessToken),
            displayPhoneNumber: liveDetails?.display_phone_number || '',
            verifiedName: liveDetails?.verified_name || liveDetails?.display_phone_number || '',
            qualityRating: liveDetails?.quality_rating || 'UNKNOWN',
            isVerified: true
        };
        tenant.markModified('whatsappAutomation');
        await tenant.save();

        return res.status(200).json({
            success: true,
            webhookSubscribed: subRes.success,
            registrationWarning,
            customWaba: {
                wabaId: resolvedWabaId,
                phoneNumberId: resolvedPhoneId,
                displayPhoneNumber: liveDetails?.display_phone_number || '',
                verifiedName: liveDetails?.verified_name || '',
                qualityRating: liveDetails?.quality_rating || 'UNKNOWN',
                isVerified: true
            }
        });
    } catch (err: any) {
        console.error('[BillScale Embedded Signup Error]:', err?.message || err);
        return res.status(500).json({ message: err?.message || 'Embedded Signup failed' });
    }
};

// @desc    Verify Meta Graph API Connection (Custom WABA or Platform)
// @route   POST /api/whatsapp/test-connection
// @access  Private (Owner)
export const testMetaConnection = async (req: AuthRequest, res: Response) => {
    try {
        const { phoneNumberId, wabaId, accessToken, mode } = req.body;
        const tenant = await Tenant.findById(req.tenantId).select(
            '+whatsappAutomation.customWaba.accessTokenEncrypted'
        );
        if (!tenant) {
            return res.status(404).json({ message: 'Business account not found' });
        }

        let targetPhoneId = phoneNumberId?.trim();
        let targetToken = accessToken?.trim();

        if (mode === 'platform') {
            targetPhoneId = process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim();
            targetToken = process.env.META_WHATSAPP_ACCESS_TOKEN?.trim();
        } else if (!targetToken && tenant.whatsappAutomation?.customWaba?.accessTokenEncrypted) {
            try {
                targetToken = decryptSecret(tenant.whatsappAutomation.customWaba.accessTokenEncrypted);
            } catch {
                return res.status(400).json({
                    valid: false,
                    message: 'Saved Meta Access Token could not be decrypted. Please re-enter your Access Token and verify again.'
                });
            }
            if (!targetPhoneId) {
                targetPhoneId = tenant.whatsappAutomation.customWaba.phoneNumberId || '';
            }
        }

        if (!targetPhoneId || !targetToken) {
            return res.status(400).json({
                valid: false,
                message: 'Meta Phone Number ID and Access Token are required to test the connection.'
            });
        }

        const status = await verifyMetaConnection(targetPhoneId, targetToken);

        if (status.valid && mode !== 'platform') {
            if (!tenant.whatsappAutomation) (tenant as any).whatsappAutomation = {};
            if (!tenant.whatsappAutomation!.customWaba) tenant.whatsappAutomation!.customWaba = {};
            tenant.whatsappAutomation!.customWaba.phoneNumberId = targetPhoneId;
            if (typeof wabaId === 'string' && wabaId.trim()) {
                tenant.whatsappAutomation!.customWaba.wabaId = wabaId.trim();
            }
            if (typeof accessToken === 'string' && accessToken.trim()) {
                tenant.whatsappAutomation!.customWaba.accessTokenEncrypted = encryptSecret(accessToken.trim());
            }
            tenant.whatsappAutomation!.customWaba.displayPhoneNumber = status.displayPhoneNumber || '';
            tenant.whatsappAutomation!.customWaba.verifiedName = status.verifiedName || '';
            tenant.whatsappAutomation!.customWaba.qualityRating = status.qualityRating || '';
            tenant.whatsappAutomation!.customWaba.isVerified = true;
            tenant.markModified('whatsappAutomation');
            await tenant.save();
        }

        return res.status(status.valid ? 200 : 400).json(status);
    } catch (err: any) {
        res.status(500).json({ valid: false, message: err.message });
    }
};

// @desc    Send a quick Meta WhatsApp test message (e.g. hello_world)
// @route   POST /api/whatsapp/test-message
// @access  Private (Owner)
export const sendTestMessage = async (req: AuthRequest, res: Response) => {
    try {
        const { phone, templateName, templateLanguage } = req.body;
        const normalizedPhone = normalizePhoneForMeta(phone);
        if (!normalizedPhone) {
            return res.status(400).json({ message: 'Please enter a valid 10-digit or international WhatsApp number' });
        }

        const tenant = await Tenant.findById(req.tenantId)
            .select('+whatsappAutomation.customWaba.accessTokenEncrypted')
            .lean();
        if (!tenant) {
            return res.status(404).json({ message: 'Business account not found' });
        }

        const result = await sendTestWhatsAppViaMeta({
            tenant,
            toPhone: normalizedPhone,
            templateName,
            templateLanguage
        });

        await WhatsAppMessageLog.create({
            tenantId: tenant._id,
            recipientPhone: normalizedPhone,
            recipientName: 'Test Recipient',
            messageType: 'test_message',
            triggerType: 'manual',
            providerMode: result.providerMode,
            phoneNumberId: result.phoneNumberId || '',
            templateName: result.templateName,
            templateLanguage: result.templateLanguage,
            messagePreview: result.messagePreview,
            metaMessageId: result.metaMessageId || '',
            status: result.success ? 'sent' : 'failed',
            errorCode: result.errorCode || '',
            errorMessage: result.errorMessage || '',
            sentAt: result.success ? new Date() : undefined,
            failedAt: result.success ? undefined : new Date()
        });

        if (!result.success) {
            return res.status(400).json({
                success: false,
                message: result.errorMessage,
                errorCode: result.errorCode
            });
        }

        res.status(200).json({
            success: true,
            message: `Test message dispatched to +${normalizedPhone}`,
            metaMessageId: result.metaMessageId
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Get all customers with pending dues and their WhatsApp eligibility status
// @route   GET /api/whatsapp/due-candidates
// @access  Private
export const getDueReminderCandidates = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = new mongoose.Types.ObjectId(req.tenantId as string);
        const [tenant, customers] = await Promise.all([
            Tenant.findById(tenantId).lean(),
            Customer.find({ tenantId })
                .select('_id name phone lastWhatsAppReminderAt whatsappReminderCount whatsappOptOut')
                .lean()
        ]);

        if (!tenant) {
            return res.status(404).json({ message: 'Business account not found' });
        }

        const dueCfg = (tenant as any).whatsappAutomation?.dueReminders || {};
        const cooldownDays = Number(dueCfg.cooldownDays ?? 3);
        const minDueAmount = Number(dueCfg.minDueAmount ?? 100);
        const cooldownMs = cooldownDays * 24 * 60 * 60 * 1000;
        const now = Date.now();

        const dueMap = await calculateCustomersDuesBatch(tenantId, customers as any[]);

        const candidates = customers
            .map((c: any) => {
                const dueAmount = dueMap.get(c._id.toString()) ?? 0;
                const normalizedPhone = normalizePhoneForMeta(c.phone);
                const lastRem = c.lastWhatsAppReminderAt ? new Date(c.lastWhatsAppReminderAt).getTime() : 0;
                const cooldownRemainingMs = lastRem ? Math.max(0, cooldownMs - (now - lastRem)) : 0;
                const cooldownRemainingDays = Math.ceil(cooldownRemainingMs / (24 * 60 * 60 * 1000));

                const eligibleForAuto =
                    dueAmount >= minDueAmount &&
                    Boolean(normalizedPhone) &&
                    !c.whatsappOptOut &&
                    cooldownRemainingMs === 0;

                return {
                    _id: c._id,
                    name: c.name,
                    phone: c.phone || '',
                    normalizedPhone: normalizedPhone || '',
                    hasValidPhone: Boolean(normalizedPhone),
                    dueAmount,
                    lastWhatsAppReminderAt: c.lastWhatsAppReminderAt || null,
                    whatsappReminderCount: c.whatsappReminderCount || 0,
                    whatsappOptOut: Boolean(c.whatsappOptOut),
                    cooldownRemainingDays,
                    eligibleForAuto,
                    formattedDue: formatInrForWhatsApp(dueAmount)
                };
            })
            .filter((c) => c.dueAmount > 0)
            .sort((a, b) => b.dueAmount - a.dueAmount);

        const totalOutstandingDues = Math.round(
            candidates.reduce((sum, c) => sum + c.dueAmount, 0) * 100
        ) / 100;

        res.status(200).json({
            totalCustomersWithDues: candidates.length,
            eligibleForAutoCount: candidates.filter((c) => c.eligibleForAuto).length,
            totalOutstandingDues,
            minDueAmount,
            cooldownDays,
            candidates
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Send manual or bulk dues reminders via Meta Official Cloud API
// @route   POST /api/whatsapp/send-reminders
// @access  Private
export const sendManualDueReminders = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = new mongoose.Types.ObjectId(req.tenantId as string);
        const { customerIds, minDueAmount, bypassCooldown = true } = req.body;

        const tenant = await Tenant.findById(tenantId)
            .select('+whatsappAutomation.customWaba.accessTokenEncrypted')
            .lean();
        if (!tenant) {
            return res.status(404).json({ message: 'Business account not found' });
        }

        const filter: any = { tenantId };
        if (Array.isArray(customerIds) && customerIds.length > 0) {
            const validIds = customerIds
                .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
                .map((id: string) => new mongoose.Types.ObjectId(id));
            if (validIds.length === 0) {
                return res.status(400).json({ message: 'No valid customer IDs provided' });
            }
            filter._id = { $in: validIds };
        }

        const customers = await Customer.find(filter)
            .select('_id name phone lastWhatsAppReminderAt whatsappOptOut')
            .lean();

        if (customers.length === 0) {
            return res.status(404).json({ message: 'No matching customers found' });
        }

        const dueMap = await calculateCustomersDuesBatch(tenantId, customers as any[]);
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

        if (targets.length === 0) {
            return res.status(400).json({ message: 'Selected customer(s) have no pending dues.' });
        }

        const triggerType = targets.length > 1 || !customerIds?.length ? 'bulk' : 'manual';
        const effectiveMinDue =
            Array.isArray(customerIds) && customerIds.length > 0 && minDueAmount === undefined
                ? 0.01
                : minDueAmount;

        const summary = await dispatchDueRemindersForTenant({
            tenant,
            customers: targets,
            triggerType,
            respectCooldown: !bypassCooldown,
            minDueAmount: effectiveMinDue
        });

        res.status(200).json({
            success: summary.sent > 0,
            ...summary
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Get live preview of today's Daily Owner Business Summary
// @route   GET /api/whatsapp/daily-summary/preview
// @access  Private (Owner)
export const getDailySummaryPreview = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = new mongoose.Types.ObjectId(req.tenantId as string);
        const [tenant, metrics] = await Promise.all([
            Tenant.findById(tenantId).lean(),
            getTenantDailySummaryMetrics(tenantId)
        ]);

        if (!tenant) {
            return res.status(404).json({ message: 'Business account not found' });
        }

        const sumCfg = (tenant as any).whatsappAutomation?.dailySummary || {};
        const includeProfit = sumCfg.includeProfit !== false;
        const includePendingDues = sumCfg.includePendingDues !== false;

        const previewMessage =
            `📊 *Daily Business Overview — ${tenant.companyName}*\n` +
            `📅 Date: ${metrics.displayDate}\n` +
            `🧾 Total Bills Created: *${metrics.billCount}*\n` +
            `💰 Total Sales: *${formatInrForWhatsApp(metrics.totalSales)}*\n` +
            (includeProfit ? `📈 Net Profit: *${formatInrForWhatsApp(metrics.totalProfit)}*\n` : '') +
            `💵 Collected Today: *${formatInrForWhatsApp(metrics.totalCollectedToday)}*\n` +
            `📝 Today Udhaar Given: *${formatInrForWhatsApp(metrics.creditGivenToday)}*\n` +
            (includePendingDues
                ? `🏦 Total Market Dues: *${formatInrForWhatsApp(metrics.totalMarketDues)}*\n`
                : '') +
            `\nPowered by BillScale • TechMani System`;

        res.status(200).json({
            metrics,
            ownerPhone: sumCfg.ownerPhone || tenant.phone || '',
            previewMessage
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Send Today's Daily Business Summary immediately to Owner WhatsApp
// @route   POST /api/whatsapp/daily-summary/send-now
// @access  Private (Owner)
export const sendDailySummaryNow = async (req: AuthRequest, res: Response) => {
    try {
        const tenant = await Tenant.findById(req.tenantId)
            .select('+whatsappAutomation.customWaba.accessTokenEncrypted')
            .lean();
        if (!tenant) {
            return res.status(404).json({ message: 'Business account not found' });
        }

        const { phone } = req.body || {};
        const result = await dispatchDailySummaryForTenant({
            tenant,
            triggerType: 'manual',
            overridePhone: phone
        });

        if (!result.success) {
            return res.status(400).json({
                success: false,
                message: result.reason || result.errorMessage || 'Failed to send daily summary',
                errorCode: result.errorCode
            });
        }

        res.status(200).json({
            ...result,
            success: true,
            message: `Daily summary sent to +${result.recipientPhone}`
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Toggle customer WhatsApp opt-out flag
// @route   PATCH /api/whatsapp/customers/:customerId/opt-out
// @access  Private
export const toggleCustomerOptOut = async (req: AuthRequest, res: Response) => {
    try {
        const { optOut } = req.body;
        const customer = await Customer.findOneAndUpdate(
            { _id: req.params.customerId, tenantId: req.tenantId },
            {
                $set: {
                    whatsappOptOut: Boolean(optOut),
                    whatsappOptOutAt: optOut ? new Date() : null
                }
            },
            { new: true }
        ).select('_id name whatsappOptOut');

        if (!customer) {
            return res.status(404).json({ message: 'Customer not found' });
        }

        res.status(200).json(customer);
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Get paginated WhatsApp message audit logs & 30-day delivery KPIs
// @route   GET /api/whatsapp/logs
// @access  Private
export const getWhatsAppLogs = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = new mongoose.Types.ObjectId(req.tenantId as string);
        const page = Math.max(1, parseInt(req.query.page as string) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 25));
        const skip = (page - 1) * limit;

        const messageType = req.query.messageType as string;
        const status = req.query.status as string;
        const search = (req.query.search as string)?.trim();

        const query: any = { tenantId };
        if (messageType && messageType !== 'all') {
            query.messageType = messageType;
        }
        if (status && status !== 'all') {
            query.status = status;
        }
        if (search) {
            const escaped = escapeRegex(search);
            query.$or = [
                { recipientName: { $regex: escaped, $options: 'i' } },
                { recipientPhone: { $regex: escaped, $options: 'i' } }
            ];
        }

        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

        const [logs, totalCount, kpiAgg] = await Promise.all([
            WhatsAppMessageLog.find(query)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            WhatsAppMessageLog.countDocuments(query),
            WhatsAppMessageLog.aggregate([
                {
                    $match: {
                        tenantId,
                        createdAt: { $gte: thirtyDaysAgo }
                    }
                },
                {
                    $group: {
                        _id: null,
                        total: { $sum: 1 },
                        sent: {
                            $sum: { $cond: [{ $in: ['$status', ['sent', 'delivered', 'read']] }, 1, 0] }
                        },
                        delivered: {
                            $sum: { $cond: [{ $in: ['$status', ['delivered', 'read']] }, 1, 0] }
                        },
                        read: {
                            $sum: { $cond: [{ $eq: ['$status', 'read'] }, 1, 0] }
                        },
                        failed: {
                            $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] }
                        },
                        dueRemindersSent: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            { $eq: ['$messageType', 'due_reminder'] },
                                            { $in: ['$status', ['sent', 'delivered', 'read']] }
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        },
                        dailySummariesSent: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            { $eq: ['$messageType', 'daily_summary'] },
                                            { $in: ['$status', ['sent', 'delivered', 'read']] }
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        }
                    }
                }
            ])
        ]);

        const kpi = kpiAgg[0] || {
            total: 0,
            sent: 0,
            delivered: 0,
            read: 0,
            failed: 0,
            dueRemindersSent: 0,
            dailySummariesSent: 0
        };

        res.status(200).json({
            logs,
            pagination: {
                page,
                limit,
                totalCount,
                totalPages: Math.ceil(totalCount / limit)
            },
            stats: kpi
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message });
    }
};

// @desc    Meta Cloud API Webhook Verification (GET)
// @route   GET /api/whatsapp/webhook
// @access  Public (Verified by Meta verify_token)
export const verifyMetaWebhook = (req: Request, res: Response) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const expectedToken =
        process.env.META_WA_WEBHOOK_VERIFY_TOKEN?.trim() ||
        (process.env.NODE_ENV !== 'production' ? 'billscale_wa_verify_secret' : '');

    if (mode === 'subscribe' && expectedToken && token === expectedToken) {
        return res.status(200).send(challenge);
    }

    return res.sendStatus(403);
};

// @desc    Meta Cloud API Webhook Event Receiver (Delivery Statuses + STOP Opt-out)
// @route   POST /api/whatsapp/webhook
// @access  Public (Verified via X-Hub-Signature-256)
export const handleMetaWebhook = async (req: any, res: Response) => {
    try {
        const signature = req.headers['x-hub-signature-256'] as string | undefined;
        if (!verifyMetaWebhookSignature(req.rawBody, signature)) {
            return res.status(401).json({ message: 'Invalid webhook signature' });
        }

        // Acknowledge Meta immediately (Meta retries if response takes >5s)
        res.sendStatus(200);

        const body = req.body;
        if (!body || body.object !== 'whatsapp_business_account' || !Array.isArray(body.entry)) {
            return;
        }

        for (const entry of body.entry) {
            const changes = Array.isArray(entry.changes) ? entry.changes : [];
            for (const change of changes) {
                const value = change?.value || {};

                // 1. Process Delivery Status Updates (sent / delivered / read / failed)
                const statuses = Array.isArray(value.statuses) ? value.statuses : [];
                for (const st of statuses) {
                    const wamid = st.id;
                    const statusVal = st.status;
                    if (!wamid || !statusVal) continue;

                    const updateFields: Record<string, any> = {};
                    const ts = st.timestamp ? new Date(Number(st.timestamp) * 1000) : new Date();
                    let allowedPrevStatuses: string[] | null = null;

                    if (statusVal === 'sent') {
                        updateFields.status = 'sent';
                        updateFields.sentAt = ts;
                        allowedPrevStatuses = ['queued', 'sent'];
                    } else if (statusVal === 'delivered') {
                        updateFields.status = 'delivered';
                        updateFields.deliveredAt = ts;
                        allowedPrevStatuses = ['queued', 'sent', 'delivered'];
                    } else if (statusVal === 'read') {
                        updateFields.status = 'read';
                        updateFields.readAt = ts;
                        allowedPrevStatuses = ['queued', 'sent', 'delivered', 'read'];
                    } else if (statusVal === 'failed') {
                        updateFields.status = 'failed';
                        updateFields.failedAt = ts;
                        allowedPrevStatuses = ['queued', 'sent'];
                        const firstErr = st.errors?.[0];
                        if (firstErr) {
                            updateFields.errorCode = String(firstErr.code || '');
                            updateFields.errorMessage = firstErr.title || firstErr.message || 'Delivery failed';
                        }
                    }

                    if (Object.keys(updateFields).length > 0 && allowedPrevStatuses) {
                        await WhatsAppMessageLog.updateOne(
                            { metaMessageId: wamid, status: { $in: allowedPrevStatuses } },
                            { $set: updateFields }
                        ).catch(() => {});
                    }
                }

                // 2. Process Incoming Replies for Automated Opt-Out / Opt-In Compliance (tenant-scoped)
                const receivingPhoneNumberId = value?.metadata?.phone_number_id
                    ? String(value.metadata.phone_number_id).trim()
                    : '';

                let customWabaTenantIds: mongoose.Types.ObjectId[] = [];
                if (receivingPhoneNumberId) {
                    const customTenants = await Tenant.find({
                        'whatsappAutomation.providerMode': 'custom',
                        'whatsappAutomation.customWaba.phoneNumberId': receivingPhoneNumberId
                    })
                        .select('_id')
                        .lean();
                    customWabaTenantIds = customTenants.map((t: any) => t._id);
                }

                const messages = Array.isArray(value.messages) ? value.messages : [];
                for (const msg of messages) {
                    const fromPhone = msg.from; // E.164 digits e.g. 919876543210
                    const textBody = (msg.text?.body || msg.button?.text || '').trim().toLowerCase();
                    if (!fromPhone || !textBody) continue;

                    const isStop = STOP_KEYWORDS.has(textBody);
                    const isStart = START_KEYWORDS.has(textBody);
                    if (!isStop && !isStart) continue;

                    const digits = String(fromPhone).replace(/\D/g, '');
                    const last10 = digits.slice(-10);
                    if (last10.length < 10) continue;
                    const phoneRegex = new RegExp(`${last10}$`);
                    const customerPhoneRegex = new RegExp(`${last10.split('').join('\\D*')}\\D*$`);

                    let scopedTenantIds = customWabaTenantIds;
                    const platformPhoneId = process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
                    if (
                        scopedTenantIds.length === 0 &&
                        receivingPhoneNumberId &&
                        platformPhoneId &&
                        receivingPhoneNumberId !== platformPhoneId
                    ) {
                        // Event belongs to another product's custom WABA (e.g. forwarded from Feevia hub)
                        continue;
                    }
                    if (scopedTenantIds.length === 0) {
                        // Platform WABA: find the most recent tenant(s) that messaged this number
                        const logQuery: any = { recipientPhone: { $regex: phoneRegex } };
                        if (receivingPhoneNumberId) {
                            logQuery.phoneNumberId = receivingPhoneNumberId;
                        }
                        const recentLog = await WhatsAppMessageLog.findOne(logQuery)
                            .sort({ createdAt: -1 })
                            .select('tenantId')
                            .lean();
                        if (recentLog?.tenantId) {
                            scopedTenantIds = [recentLog.tenantId as mongoose.Types.ObjectId];
                        }
                    }

                    if (scopedTenantIds.length === 0) continue;

                    if (isStop) {
                        await Customer.updateMany(
                            { tenantId: { $in: scopedTenantIds }, phone: { $regex: customerPhoneRegex } },
                            { $set: { whatsappOptOut: true, whatsappOptOutAt: new Date() } }
                        ).catch(() => {});
                    } else if (isStart) {
                        await Customer.updateMany(
                            { tenantId: { $in: scopedTenantIds }, phone: { $regex: customerPhoneRegex } },
                            { $set: { whatsappOptOut: false, whatsappOptOutAt: null } }
                        ).catch(() => {});
                    }
                }
            }
        }
    } catch (err: any) {
        console.error('[WhatsAppWebhook] Error handling event:', err?.message);
    }
};
