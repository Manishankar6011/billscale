import mongoose from 'mongoose';
import Customer from '../models/Customer';
import ReminderLog from '../models/ReminderLog';
import { ITenant, WhatsAppTemplateVariable } from '../types';
import { isDummyPhone } from './dueCalculator';

const ALLOWED_VARIABLES: ReadonlySet<WhatsAppTemplateVariable> = new Set([
    'customerName',
    'dueAmount',
    'shopName',
    'shopPhone',
    'upiId'
]);

const DEFAULT_TEMPLATE_VARIABLES: WhatsAppTemplateVariable[] = [
    'customerName',
    'dueAmount',
    'shopName'
];

export interface ResolvedWhatsAppConfig {
    senderMode: 'billscale' | 'custom';
    phoneNumberId: string;
    accessToken: string;
    templateName: string;
    templateLanguage: string;
    templateVariables: WhatsAppTemplateVariable[];
    apiVersion: string;
}

export interface DueCustomerTarget {
    _id: mongoose.Types.ObjectId | string;
    name: string;
    phone?: string;
    dueAmount: number;
    lastWhatsAppReminderAt?: Date;
}

export interface BatchSendSummary {
    attempted: number;
    sent: number;
    failed: number;
    skipped: number;
    errors: string[];
}

/**
 * Normalizes an Indian/international phone number to digits-only E.164 (without '+') for Meta Cloud API.
 */
export const normalizeWhatsAppPhone = (phone?: string | null): string | null => {
    if (!phone || isDummyPhone(phone)) return null;
    const raw = phone.toString().trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) return null;

    if (raw.startsWith('+')) {
        return digits;
    }
    if (digits.length === 10) {
        return `91${digits}`;
    }
    if (digits.length === 11 && digits.startsWith('0')) {
        return `91${digits.slice(1)}`;
    }
    return digits;
};

/**
 * Parses comma-separated env template params safely.
 */
const parseEnvTemplateParams = (): WhatsAppTemplateVariable[] => {
    const raw = process.env.META_WA_TEMPLATE_PARAMS;
    if (!raw) return DEFAULT_TEMPLATE_VARIABLES;
    const parsed = raw
        .split(',')
        .map((s) => s.trim() as WhatsAppTemplateVariable)
        .filter((v) => ALLOWED_VARIABLES.has(v));
    return parsed.length > 0 ? parsed : DEFAULT_TEMPLATE_VARIABLES;
};

/**
 * Resolves either BillScale central Meta credentials or the shopkeeper's custom Meta credentials.
 */
export const resolveWhatsAppConfig = (tenant: Partial<ITenant>): {
    config: ResolvedWhatsAppConfig | null;
    error?: string;
} => {
    const settings = tenant.whatsappReminder;
    const senderMode: 'billscale' | 'custom' = settings?.senderMode === 'custom' ? 'custom' : 'billscale';
    const apiVersion = (process.env.META_WA_API_VERSION || 'v21.0').trim();

    if (senderMode === 'custom') {
        const phoneNumberId = (settings?.phoneNumberId || '').trim();
        const accessToken = (settings?.accessToken || '').trim();
        const templateName = (settings?.templateName || '').trim();
        const templateLanguage = (settings?.templateLanguage || 'en').trim() || 'en';
        const templateVariables = (settings?.templateVariables && settings.templateVariables.length > 0
            ? settings.templateVariables.filter((v) => ALLOWED_VARIABLES.has(v))
            : DEFAULT_TEMPLATE_VARIABLES);

        if (!phoneNumberId || !accessToken || !templateName) {
            return {
                config: null,
                error: 'Custom WhatsApp API credentials (Phone Number ID, Access Token, and Template Name) are incomplete in Settings.'
            };
        }

        return {
            config: {
                senderMode: 'custom',
                phoneNumberId,
                accessToken,
                templateName,
                templateLanguage,
                templateVariables,
                apiVersion
            }
        };
    }

    const phoneNumberId = (process.env.META_WA_PHONE_NUMBER_ID || '').trim();
    const accessToken = (process.env.META_WA_ACCESS_TOKEN || '').trim();
    const templateName = (process.env.META_WA_TEMPLATE_NAME || 'udhaar_payment_reminder').trim();
    const templateLanguage = (process.env.META_WA_TEMPLATE_LANG || 'en').trim() || 'en';
    const templateVariables = parseEnvTemplateParams();

    if (!phoneNumberId || !accessToken || !templateName) {
        return {
            config: null,
            error: 'BillScale central WhatsApp Meta API is not configured on the server yet.'
        };
    }

    return {
        config: {
            senderMode: 'billscale',
            phoneNumberId,
            accessToken,
            templateName,
            templateLanguage,
            templateVariables,
            apiVersion
        }
    };
};

/**
 * Meta Cloud API forbids empty strings, newlines, tabs, or >4 consecutive spaces in template parameters.
 */
const sanitizeTemplateParam = (value: string): string => {
    const cleaned = value.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    return cleaned || 'N/A';
};

export const buildTemplateParameters = (
    variables: WhatsAppTemplateVariable[],
    context: {
        customerName: string;
        dueAmount: number;
        shopName: string;
        shopPhone?: string;
        upiId?: string;
    }
): { type: 'text'; text: string }[] => {
    const formattedAmount = `₹${Math.round(context.dueAmount).toLocaleString('en-IN')}`;

    return variables.map((key) => {
        let val = '';
        switch (key) {
            case 'customerName':
                val = context.customerName || 'Customer';
                break;
            case 'dueAmount':
                val = formattedAmount;
                break;
            case 'shopName':
                val = context.shopName || 'Store';
                break;
            case 'shopPhone':
                val = context.shopPhone || 'N/A';
                break;
            case 'upiId':
                val = context.upiId || 'N/A';
                break;
        }
        return { type: 'text', text: sanitizeTemplateParam(val) };
    });
};

export const sendMetaTemplateMessage = async (
    config: ResolvedWhatsAppConfig,
    toPhone: string,
    parameters: { type: 'text'; text: string }[]
): Promise<{ ok: boolean; messageId?: string; error?: string }> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
        const url = `https://graph.facebook.com/${config.apiVersion}/${encodeURIComponent(config.phoneNumberId)}/messages`;
        const payload: any = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: toPhone,
            type: 'template',
            template: {
                name: config.templateName,
                language: { code: config.templateLanguage }
            }
        };

        if (parameters.length > 0) {
            payload.template.components = [
                {
                    type: 'body',
                    parameters
                }
            ];
        }

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${config.accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        const data: any = await response.json().catch(() => ({}));
        if (!response.ok) {
            const msg = data?.error?.message || `Meta API HTTP ${response.status}`;
            return { ok: false, error: msg };
        }

        return {
            ok: true,
            messageId: data?.messages?.[0]?.id
        };
    } catch (err: any) {
        const msg = err?.name === 'AbortError'
            ? 'Meta API request timed out after 15s'
            : (err?.message || 'Network error calling Meta API');
        return { ok: false, error: msg };
    } finally {
        clearTimeout(timeout);
    }
};

/**
 * Runs async tasks with bounded concurrency so memory & Meta rate-limits stay safe.
 */
async function runWithConcurrency<T, R>(
    items: T[],
    concurrency: number,
    worker: (item: T) => Promise<R>
): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let nextIndex = 0;

    const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
        while (nextIndex < items.length) {
            const current = nextIndex++;
            results[current] = await worker(items[current]);
        }
    });

    await Promise.all(runners);
    return results;
}

/**
 * Sends due reminders to eligible customers for a tenant, writes logs in bulk,
 * and updates Customer.lastWhatsAppReminderAt in a single bulkWrite.
 */
export const sendCustomerDueReminders = async ({
    tenant,
    customers,
    triggerType,
    respectCooldown
}: {
    tenant: Partial<ITenant> & { _id: mongoose.Types.ObjectId | string };
    customers: DueCustomerTarget[];
    triggerType: 'auto' | 'manual' | 'bulk';
    respectCooldown: boolean;
}): Promise<BatchSendSummary> => {
    const { config, error } = resolveWhatsAppConfig(tenant);
    if (!config) {
        return {
            attempted: 0,
            sent: 0,
            failed: 0,
            skipped: customers.length,
            errors: [error || 'WhatsApp API not configured']
        };
    }

    const settings = tenant.whatsappReminder;
    const minDue = Math.max(1, Number(settings?.minDueAmount) || 1);
    const cooldownMs = Math.max(1, Number(settings?.frequencyDays) || 7) * 24 * 60 * 60 * 1000;
    const now = Date.now();

    const eligible: Array<DueCustomerTarget & { normalizedPhone: string }> = [];
    let skipped = 0;

    for (const c of customers) {
        const normalizedPhone = normalizeWhatsAppPhone(c.phone);
        if (!normalizedPhone || c.dueAmount < minDue) {
            skipped++;
            continue;
        }
        if (respectCooldown && c.lastWhatsAppReminderAt) {
            const lastMs = new Date(c.lastWhatsAppReminderAt).getTime();
            if (!isNaN(lastMs) && now - lastMs < cooldownMs) {
                skipped++;
                continue;
            }
        }
        eligible.push({ ...c, normalizedPhone });
    }

    if (eligible.length === 0) {
        return { attempted: 0, sent: 0, failed: 0, skipped, errors: [] };
    }

    const shopName = tenant.companyName || 'Store';
    const shopPhone = tenant.phone || '';
    const upiId = tenant.upiId || '';

    const outcomes = await runWithConcurrency(eligible, 5, async (cust) => {
        const params = buildTemplateParameters(config.templateVariables, {
            customerName: cust.name,
            dueAmount: cust.dueAmount,
            shopName,
            shopPhone,
            upiId
        });

        const result = await sendMetaTemplateMessage(config, cust.normalizedPhone, params);
        return { cust, result };
    });

    const sentAt = new Date();
    const logDocs: any[] = [];
    const customerBulkOps: any[] = [];
    const errors: string[] = [];
    let sent = 0;
    let failed = 0;

    for (const { cust, result } of outcomes) {
        logDocs.push({
            tenantId: tenant._id,
            customerId: cust._id,
            customerName: cust.name,
            customerPhone: cust.normalizedPhone,
            dueAmount: cust.dueAmount,
            senderMode: config.senderMode,
            triggerType,
            templateName: config.templateName,
            status: result.ok ? 'sent' : 'failed',
            messageId: result.messageId,
            errorMessage: result.error,
            createdAt: sentAt
        });

        if (result.ok) {
            sent++;
            customerBulkOps.push({
                updateOne: {
                    filter: { _id: cust._id, tenantId: tenant._id },
                    update: { $set: { lastWhatsAppReminderAt: sentAt } }
                }
            });
        } else {
            failed++;
            if (result.error && errors.length < 5) {
                errors.push(`${cust.name}: ${result.error}`);
            }
        }
    }

    await Promise.all([
        logDocs.length > 0 ? ReminderLog.insertMany(logDocs, { ordered: false }) : Promise.resolve(),
        customerBulkOps.length > 0 ? Customer.bulkWrite(customerBulkOps, { ordered: false }) : Promise.resolve()
    ]);

    return {
        attempted: eligible.length,
        sent,
        failed,
        skipped,
        errors
    };
};
