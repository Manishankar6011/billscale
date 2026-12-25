import crypto from 'crypto';
import { decryptSecret } from './encryption';
import { isDummyPhone } from '../controllers/customerController';
import { ITenant } from '../types';

const DEFAULT_API_VERSION = process.env.META_WA_API_VERSION || 'v21.0';
const DEFAULT_DUE_TEMPLATE = process.env.META_WA_DUE_TEMPLATE_NAME || 'billscale_due_reminder';
const DEFAULT_SUMMARY_TEMPLATE = process.env.META_WA_DAILY_SUMMARY_TEMPLATE_NAME || 'billscale_daily_summary';
const DEFAULT_TEMPLATE_LANG = process.env.META_WA_TEMPLATE_LANGUAGE || 'en';

export interface ResolvedMetaCredentials {
    providerMode: 'platform' | 'custom';
    phoneNumberId: string;
    accessToken: string;
    wabaId?: string;
    apiVersion: string;
}

export interface MetaSendResult {
    success: boolean;
    metaMessageId?: string;
    errorCode?: string;
    errorMessage?: string;
    providerMode: 'platform' | 'custom';
    phoneNumberId?: string;
    templateName: string;
    templateLanguage: string;
    messagePreview: string;
    httpStatus?: number;
}

export interface MetaConnectionStatus {
    valid: boolean;
    displayPhoneNumber?: string;
    verifiedName?: string;
    qualityRating?: string;
    errorMessage?: string;
}

/**
 * Normalizes a phone number into Meta Cloud API E.164 digits-only format (e.g. 919876543210).
 * Returns null if missing, dummy, or invalid.
 */
export function normalizePhoneForMeta(phone?: string | null): string | null {
    if (!phone) return null;
    if (isDummyPhone(phone)) return null;

    const raw = phone.toString().trim();
    let cleaned = raw.replace(/\D/g, '');
    if (!cleaned) return null;

    if (raw.startsWith('+')) {
        // Explicit international prefix
        return cleaned.length >= 10 && cleaned.length <= 15 ? cleaned : null;
    }

    // 10-digit Indian mobile number -> prepend 91
    if (cleaned.length === 10) {
        cleaned = `91${cleaned}`;
    } else if (cleaned.length === 11 && cleaned.startsWith('0')) {
        cleaned = `91${cleaned.slice(1)}`;
    }

    if (cleaned.length < 10 || cleaned.length > 15) return null;
    return cleaned;
}

/**
 * Returns whether the platform-level Meta Cloud API credentials are present in environment variables.
 */
export function isPlatformMetaConfigured(): boolean {
    return Boolean(
        process.env.META_WHATSAPP_ACCESS_TOKEN?.trim() &&
        process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim()
    );
}

/**
 * Resolves which Meta WABA credentials should be used for a tenant (Custom WABA vs BillScale Platform WABA).
 */
export function resolveMetaCredentialsForTenant(tenant: Partial<ITenant> | any): ResolvedMetaCredentials | null {
    const wa = tenant?.whatsappAutomation;
    const apiVersion = DEFAULT_API_VERSION;

    if (wa?.providerMode === 'custom') {
        if (!wa?.customWaba?.phoneNumberId || !wa?.customWaba?.accessTokenEncrypted) {
            return null;
        }
        try {
            const decrypted = decryptSecret(wa.customWaba.accessTokenEncrypted);
            if (!decrypted) return null;
            return {
                providerMode: 'custom',
                phoneNumberId: wa.customWaba.phoneNumberId.trim(),
                accessToken: decrypted.trim(),
                wabaId: wa.customWaba.wabaId?.trim() || '',
                apiVersion
            };
        } catch (err: any) {
            console.error(
                `[WhatsAppCloudService] Failed to decrypt custom WABA token for tenant ${tenant?._id}:`,
                err?.message || err
            );
            return null;
        }
    }

    const platformPhoneId = process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim();
    const platformToken = process.env.META_WHATSAPP_ACCESS_TOKEN?.trim();

    if (platformPhoneId && platformToken) {
        return {
            providerMode: 'platform',
            phoneNumberId: platformPhoneId,
            accessToken: platformToken,
            wabaId: process.env.META_WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || '',
            apiVersion
        };
    }

    return null;
}

/**
 * Verifies Meta webhook X-Hub-Signature-256 header using META_APP_SECRET.
 */
export function verifyMetaWebhookSignature(rawBody: string | undefined, signatureHeader: string | undefined): boolean {
    const appSecret = process.env.META_APP_SECRET?.trim();
    if (!appSecret) {
        // Fail closed in production; allow unsigned test payloads only in non-production environments
        return process.env.NODE_ENV !== 'production';
    }
    if (!rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
        return false;
    }

    const expectedHash = crypto
        .createHmac('sha256', appSecret)
        .update(rawBody, 'utf8')
        .digest('hex');

    const receivedHash = signatureHeader.slice('sha256='.length);
    const expectedBuf = Buffer.from(expectedHash, 'utf8');
    const receivedBuf = Buffer.from(receivedHash, 'utf8');

    if (expectedBuf.length !== receivedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Calls Meta Graph API with automatic retry + exponential backoff on 429 / 5xx / transient network errors.
 */
async function callMetaGraphWithRetry(
    url: string,
    accessToken: string,
    payload: Record<string, any>,
    maxRetries = 2
): Promise<{ ok: boolean; status: number; data: any }> {
    let lastError: any = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(15000)
            });

            const data: any = await response.json().catch(() => ({}));

            if (response.ok) {
                return { ok: true, status: response.status, data };
            }

            // Retry only on rate limit (429) or transient 5xx server errors
            const shouldRetry = (response.status === 429 || response.status >= 500) && attempt < maxRetries;
            if (!shouldRetry) {
                return { ok: false, status: response.status, data };
            }

            const delayMs = 600 * Math.pow(2, attempt);
            await new Promise((r) => setTimeout(r, delayMs));
        } catch (err: any) {
            lastError = err;
            if (attempt < maxRetries) {
                const delayMs = 600 * Math.pow(2, attempt);
                await new Promise((r) => setTimeout(r, delayMs));
            }
        }
    }

    return {
        ok: false,
        status: 0,
        data: {
            error: {
                code: 'NETWORK_ERROR',
                message: lastError?.message || 'Network timeout contacting Meta WhatsApp Cloud API'
            }
        }
    };
}

/**
 * Verifies a Phone Number ID + Access Token against Meta Graph API.
 */
export async function verifyMetaConnection(
    phoneNumberId: string,
    accessToken: string
): Promise<MetaConnectionStatus> {
    if (!phoneNumberId?.trim() || !accessToken?.trim()) {
        return { valid: false, errorMessage: 'Phone Number ID and Access Token are required' };
    }

    try {
        const url = `https://graph.facebook.com/${DEFAULT_API_VERSION}/${encodeURIComponent(
            phoneNumberId.trim()
        )}?fields=display_phone_number,verified_name,quality_rating`;

        const res = await fetch(url, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${accessToken.trim()}`
            },
            signal: AbortSignal.timeout(12000)
        });

        const data: any = await res.json().catch(() => ({}));

        if (!res.ok) {
            return {
                valid: false,
                errorMessage: data?.error?.message || `Meta API returned status ${res.status}`
            };
        }

        return {
            valid: true,
            displayPhoneNumber: data.display_phone_number || '',
            verifiedName: data.verified_name || '',
            qualityRating: data.quality_rating || 'UNKNOWN'
        };
    } catch (err: any) {
        return {
            valid: false,
            errorMessage: err?.message || 'Failed to connect to Meta Graph API'
        };
    }
}

/**
 * Formats INR currency cleanly for WhatsApp template parameters (e.g., "₹1,450").
 */
export function formatInrForWhatsApp(amount: number): string {
    const rounded = Math.round((Number(amount) || 0) * 100) / 100;
    return `₹${rounded.toLocaleString('en-IN')}`;
}

/**
 * Sanitizes template variable text (Meta prohibits newlines, tabs, or >4 consecutive spaces in template params).
 */
function sanitizeTemplateParam(val: string, maxLen = 200): string {
    return String(val || '-')
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/ {5,}/g, '    ')
        .trim()
        .slice(0, maxLen) || '-';
}

/**
 * Dispatches a Meta Official WhatsApp Template (or optional 24h session text fallback) message.
 */
async function dispatchMetaMessage(params: {
    credentials: ResolvedMetaCredentials | null;
    toPhone: string;
    templateName: string;
    templateLanguage: string;
    bodyParameters: string[];
    messagePreview: string;
}): Promise<MetaSendResult> {
    const { credentials, toPhone, templateName, templateLanguage, bodyParameters, messagePreview } = params;

    if (!credentials) {
        return {
            success: false,
            errorCode: 'META_NOT_CONFIGURED',
            errorMessage:
                'Meta WhatsApp Cloud API credentials are not configured. Set META_WHATSAPP_ACCESS_TOKEN & META_WHATSAPP_PHONE_NUMBER_ID on the server or connect your own Meta WABA in Settings.',
            providerMode: 'platform',
            templateName,
            templateLanguage,
            messagePreview
        };
    }

    const url = `https://graph.facebook.com/${credentials.apiVersion}/${encodeURIComponent(
        credentials.phoneNumberId
    )}/messages`;

    const isHelloWorld = templateName === 'hello_world';
    const effectiveLanguage = isHelloWorld ? 'en_US' : templateLanguage || DEFAULT_TEMPLATE_LANG;
    const templatePayload: Record<string, any> = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: toPhone,
        type: 'template',
        template: {
            name: templateName,
            language: { code: effectiveLanguage }
        }
    };

    if (!isHelloWorld && bodyParameters.length > 0) {
        templatePayload.template.components = [
            {
                type: 'body',
                parameters: bodyParameters.map((text) => ({
                    type: 'text',
                    text: sanitizeTemplateParam(text)
                }))
            }
        ];
    }

    let result = await callMetaGraphWithRetry(url, credentials.accessToken, templatePayload);

    // Optional sandbox fallback inside 24h window ONLY when explicitly enabled via env
    if (
        !result.ok &&
        process.env.META_WA_ALLOW_TEXT_FALLBACK === 'true' &&
        (result.data?.error?.code === 132001 || result.data?.error?.code === 132000)
    ) {
        const textPayload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: toPhone,
            type: 'text',
            text: {
                preview_url: false,
                body: messagePreview
            }
        };
        result = await callMetaGraphWithRetry(url, credentials.accessToken, textPayload);
    }

    if (result.ok) {
        const metaMessageId = result.data?.messages?.[0]?.id || '';
        return {
            success: true,
            metaMessageId,
            providerMode: credentials.providerMode,
            phoneNumberId: credentials.phoneNumberId,
            templateName,
            templateLanguage: effectiveLanguage,
            messagePreview,
            httpStatus: result.status
        };
    }

    const metaErr = result.data?.error || {};
    return {
        success: false,
        errorCode: String(metaErr.code || result.status || 'META_API_ERROR'),
        errorMessage: metaErr.error_user_msg || metaErr.message || 'Failed to send WhatsApp message via Meta Cloud API',
        providerMode: credentials.providerMode,
        phoneNumberId: credentials.phoneNumberId,
        templateName,
        templateLanguage: effectiveLanguage,
        messagePreview,
        httpStatus: result.status
    };
}

/**
 * Builds and sends a Customer Dues / Udhaar Reminder via Meta Official Cloud API.
 */
export async function sendCustomerDueReminderViaMeta(options: {
    tenant: Partial<ITenant> | any;
    customerName: string;
    customerPhone: string;
    dueAmount: number;
}): Promise<MetaSendResult> {
    const { tenant, customerName, customerPhone, dueAmount } = options;
    const credentials = resolveMetaCredentialsForTenant(tenant);
    const dueCfg = tenant?.whatsappAutomation?.dueReminders || {};

    const templateName = dueCfg.templateName?.trim() || DEFAULT_DUE_TEMPLATE;
    const templateLanguage = dueCfg.templateLanguage?.trim() || DEFAULT_TEMPLATE_LANG;

    const shopName = tenant?.companyName || 'Our Store';
    const formattedDue = formatInrForWhatsApp(dueAmount);

    const paymentHints: string[] = [];
    if (dueCfg.includePaymentLink !== false && tenant?.upiId?.trim()) {
        paymentHints.push(`UPI: ${tenant.upiId.trim()}`);
    }
    if (tenant?.phone?.trim()) {
        paymentHints.push(`Ph: ${tenant.phone.trim()}`);
    }
    const paymentInfo = paymentHints.length > 0 ? paymentHints.join(' | ') : 'Pay at store counter';

    const storeLink = tenant?.slug
        ? `${process.env.FRONTEND_URL || 'https://billscale.in'}/catalog/${tenant.slug}`
        : 'Thank you for your continued business!';

    const messagePreview =
        `Hello ${customerName},\n` +
        `This is a gentle payment reminder from *${shopName}*.\n` +
        `Your total outstanding balance (Udhaar) is *${formattedDue}*.\n` +
        `Payment details: ${paymentInfo}\n` +
        `${storeLink}\n` +
        `Reply STOP to opt out of reminders.`;

    return dispatchMetaMessage({
        credentials,
        toPhone: customerPhone,
        templateName,
        templateLanguage,
        bodyParameters: [customerName, shopName, formattedDue, paymentInfo, storeLink],
        messagePreview
    });
}

/**
 * Builds and sends the Daily Business Summary (Bills, Sales, Profit, Collection, Udhaar) to the Tenant Owner.
 */
export async function sendDailySummaryViaMeta(options: {
    tenant: Partial<ITenant> | any;
    ownerPhone: string;
    metrics: {
        displayDate: string;
        billCount: number;
        totalSales: number;
        totalProfit: number;
        totalCollectedToday: number;
        creditGivenToday: number;
        totalMarketDues: number;
    };
}): Promise<MetaSendResult> {
    const { tenant, ownerPhone, metrics } = options;
    const credentials = resolveMetaCredentialsForTenant(tenant);
    const sumCfg = tenant?.whatsappAutomation?.dailySummary || {};

    const templateName = sumCfg.templateName?.trim() || DEFAULT_SUMMARY_TEMPLATE;
    const templateLanguage = sumCfg.templateLanguage?.trim() || DEFAULT_TEMPLATE_LANG;

    const shopName = tenant?.companyName || 'Your Business';
    const billsText = String(metrics.billCount);
    const salesText = formatInrForWhatsApp(metrics.totalSales);
    const profitText =
        sumCfg.includeProfit !== false
            ? formatInrForWhatsApp(metrics.totalProfit)
            : 'Hidden by preference';

    const extraParts: string[] = [
        `Collected: ${formatInrForWhatsApp(metrics.totalCollectedToday)}`,
        `Today Udhaar: ${formatInrForWhatsApp(metrics.creditGivenToday)}`
    ];
    if (sumCfg.includePendingDues !== false) {
        extraParts.push(`Total Market Dues: ${formatInrForWhatsApp(metrics.totalMarketDues)}`);
    }
    const extraSummaryText = extraParts.join(' | ');

    const messagePreview =
        `📊 *Daily Business Overview — ${shopName}*\n` +
        `📅 Date: ${metrics.displayDate}\n` +
        `🧾 Total Bills Created: *${billsText}*\n` +
        `💰 Total Sales: *${salesText}*\n` +
        (sumCfg.includeProfit !== false ? `📈 Net Profit: *${profitText}*\n` : '') +
        `💵 Collected Today: *${formatInrForWhatsApp(metrics.totalCollectedToday)}*\n` +
        `📝 Today Udhaar Given: *${formatInrForWhatsApp(metrics.creditGivenToday)}*\n` +
        (sumCfg.includePendingDues !== false
            ? `🏦 Total Market Dues: *${formatInrForWhatsApp(metrics.totalMarketDues)}*\n`
            : '') +
        `\nPowered by BillScale • TechMani System`;

    return dispatchMetaMessage({
        credentials,
        toPhone: ownerPhone,
        templateName,
        templateLanguage,
        bodyParameters: [
            shopName,
            metrics.displayDate,
            billsText,
            salesText,
            profitText,
            extraSummaryText
        ],
        messagePreview
    });
}

/**
 * Sends a quick Meta template test message (defaults to Meta's built-in 'hello_world').
 */
export async function sendTestWhatsAppViaMeta(options: {
    tenant: Partial<ITenant> | any;
    toPhone: string;
    templateName?: string;
    templateLanguage?: string;
}): Promise<MetaSendResult> {
    const credentials = resolveMetaCredentialsForTenant(options.tenant);
    const templateName = options.templateName?.trim() || 'hello_world';
    const templateLanguage = options.templateLanguage?.trim() || 'en_US';

    return dispatchMetaMessage({
        credentials,
        toPhone: options.toPhone,
        templateName,
        templateLanguage,
        bodyParameters: [],
        messagePreview: `[Meta Test Message] Template: ${templateName} (${templateLanguage})`
    });
}

export const META_TEMPLATE_BLUEPRINTS = {
    dueReminder: {
        name: DEFAULT_DUE_TEMPLATE,
        category: 'UTILITY',
        language: DEFAULT_TEMPLATE_LANG,
        body:
            'Hello {{1}}, this is a gentle payment reminder from {{2}}. Your total outstanding balance is {{3}}. Payment details: {{4}}. View store: {{5}}. Reply STOP to opt out.',
        variables: [
            '{{1}} Customer Name',
            '{{2}} Shop / Business Name',
            '{{3}} Outstanding Due Amount (₹)',
            '{{4}} UPI ID & Contact Phone',
            '{{5}} Store Catalog Link / Note'
        ]
    },
    dailySummary: {
        name: DEFAULT_SUMMARY_TEMPLATE,
        category: 'UTILITY',
        language: DEFAULT_TEMPLATE_LANG,
        body:
            'Daily Business Summary for {{1}} ({{2}}): Total Bills: {{3}} | Total Sales: {{4}} | Net Profit: {{5}} | Breakdown: {{6}}. Powered by BillScale (TechMani System).',
        variables: [
            '{{1}} Shop / Business Name',
            '{{2}} Date (IST)',
            '{{3}} Total Bills Created Today',
            '{{4}} Total Sales Amount (₹)',
            '{{5}} Net Profit Today (₹)',
            '{{6}} Collected, Today Udhaar & Total Market Dues'
        ]
    }
};

export interface MetaPhoneNumberInfo {
    id: string;
    verified_name?: string;
    display_phone_number?: string;
    quality_rating?: string;
    code_verification_status?: string;
    messaging_limit_tier?: string;
    name_status?: string;
    status?: string;
    platform_type?: string;
}

export async function exchangeEmbeddedSignupCode(
    code: string,
    appId: string,
    appSecret: string
): Promise<{ success: boolean; accessToken?: string; expiresIn?: number; error?: string }> {
    try {
        const tokenUrl = new URL(`https://graph.facebook.com/${DEFAULT_API_VERSION}/oauth/access_token`);
        tokenUrl.searchParams.set('client_id', appId);
        tokenUrl.searchParams.set('client_secret', appSecret);
        tokenUrl.searchParams.set('code', code);

        const res = await fetch(tokenUrl.toString(), {
            method: 'GET',
            signal: AbortSignal.timeout(15000)
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok || !data?.access_token) {
            return {
                success: false,
                error: data?.error?.error_user_msg || data?.error?.message || 'Invalid or expired Meta OAuth code'
            };
        }
        return {
            success: true,
            accessToken: data.access_token as string,
            expiresIn: typeof data.expires_in === 'number' ? data.expires_in : undefined
        };
    } catch (err: any) {
        return {
            success: false,
            error: err?.message || 'Network error exchanging Meta code'
        };
    }
}

export async function tryExchangeLongLivedToken(
    token: string,
    appId: string,
    appSecret: string
): Promise<{ accessToken: string; expiresIn?: number }> {
    try {
        const url = new URL(`https://graph.facebook.com/${DEFAULT_API_VERSION}/oauth/access_token`);
        url.searchParams.set('grant_type', 'fb_exchange_token');
        url.searchParams.set('client_id', appId);
        url.searchParams.set('client_secret', appSecret);
        url.searchParams.set('fb_exchange_token', token);

        const res = await fetch(url.toString(), {
            method: 'GET',
            signal: AbortSignal.timeout(12000)
        });
        const data: any = await res.json().catch(() => ({}));
        if (res.ok && data?.access_token) {
            return {
                accessToken: data.access_token as string,
                expiresIn: typeof data.expires_in === 'number' ? data.expires_in : undefined
            };
        }
    } catch {
        // Non-fatal for Business Integration System User tokens
    }
    return { accessToken: token };
}

export async function debugMetaToken(
    inputToken: string,
    appId: string,
    appSecret: string
): Promise<{
    isValid: boolean;
    expiresAt?: number;
    scopes: string[];
    wabaIds: string[];
    businessIds: string[];
}> {
    try {
        const url = `https://graph.facebook.com/${DEFAULT_API_VERSION}/debug_token?input_token=${encodeURIComponent(
            inputToken
        )}&access_token=${encodeURIComponent(`${appId}|${appSecret}`)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
        const json: any = await res.json().catch(() => ({}));
        const d = json?.data || {};
        const granular: Array<{ scope?: string; target_ids?: string[] }> = Array.isArray(d.granular_scopes)
            ? d.granular_scopes
            : [];

        const wabaSet = new Set<string>();
        const bizSet = new Set<string>();
        for (const g of granular) {
            if (
                (g.scope === 'whatsapp_business_management' || g.scope === 'whatsapp_business_messaging') &&
                Array.isArray(g.target_ids)
            ) {
                g.target_ids.forEach((id) => wabaSet.add(id));
            }
            if (g.scope === 'business_management' && Array.isArray(g.target_ids)) {
                g.target_ids.forEach((id) => bizSet.add(id));
            }
        }

        return {
            isValid: Boolean(d.is_valid),
            expiresAt: typeof d.expires_at === 'number' && d.expires_at > 0 ? d.expires_at : undefined,
            scopes: Array.isArray(d.scopes) ? d.scopes : [],
            wabaIds: Array.from(wabaSet),
            businessIds: Array.from(bizSet)
        };
    } catch {
        return { isValid: false, scopes: [], wabaIds: [], businessIds: [] };
    }
}

export async function fetchMetaBusinessesWabas(accessToken: string): Promise<string[]> {
    try {
        const res = await fetch(
            `https://graph.facebook.com/${DEFAULT_API_VERSION}/me/businesses?fields=id,name,owned_whatsapp_business_accounts{id},client_whatsapp_business_accounts{id}`,
            {
                headers: { Authorization: `Bearer ${accessToken}` },
                signal: AbortSignal.timeout(12000)
            }
        );
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok || !Array.isArray(data?.data)) return [];
        const wabaIds = new Set<string>();
        for (const biz of data.data) {
            for (const w of biz.owned_whatsapp_business_accounts?.data || []) {
                if (w?.id) wabaIds.add(w.id);
            }
            for (const w of biz.client_whatsapp_business_accounts?.data || []) {
                if (w?.id) wabaIds.add(w.id);
            }
        }
        return Array.from(wabaIds);
    } catch {
        return [];
    }
}

export async function fetchWabaPhoneNumbers(
    wabaId: string,
    accessToken: string
): Promise<{ phoneNumbers: MetaPhoneNumberInfo[]; error?: string }> {
    try {
        const res = await fetch(
            `https://graph.facebook.com/${DEFAULT_API_VERSION}/${encodeURIComponent(
                wabaId
            )}/phone_numbers?fields=id,verified_name,display_phone_number,quality_rating,code_verification_status,messaging_limit_tier,name_status,status,platform_type`,
            {
                headers: { Authorization: `Bearer ${accessToken}` },
                signal: AbortSignal.timeout(12000)
            }
        );
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
            return {
                phoneNumbers: [],
                error: data?.error?.message || `Failed to fetch WABA phone numbers (${res.status})`
            };
        }
        return { phoneNumbers: Array.isArray(data?.data) ? data.data : [] };
    } catch (err: any) {
        return {
            phoneNumbers: [],
            error: err?.message || 'Failed to fetch WABA phone numbers'
        };
    }
}

export async function getMetaPhoneNumberDetails(
    phoneNumberId: string,
    accessToken: string
): Promise<MetaPhoneNumberInfo | null> {
    try {
        const res = await fetch(
            `https://graph.facebook.com/${DEFAULT_API_VERSION}/${encodeURIComponent(
                phoneNumberId
            )}?fields=id,verified_name,display_phone_number,quality_rating,code_verification_status,messaging_limit_tier,name_status,status,platform_type`,
            {
                headers: { Authorization: `Bearer ${accessToken}` },
                signal: AbortSignal.timeout(12000)
            }
        );
        if (!res.ok) return null;
        return (await res.json()) as MetaPhoneNumberInfo;
    } catch {
        return null;
    }
}

export async function subscribeAppToWaba(
    wabaId: string,
    accessToken: string
): Promise<{ success: boolean; error?: string }> {
    try {
        const res = await fetch(
            `https://graph.facebook.com/${DEFAULT_API_VERSION}/${encodeURIComponent(wabaId)}/subscribed_apps`,
            {
                method: 'POST',
                headers: { Authorization: `Bearer ${accessToken}` },
                signal: AbortSignal.timeout(12000)
            }
        );
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
            return {
                success: false,
                error: data?.error?.message || 'Failed to subscribe Meta App to WABA webhooks'
            };
        }
        return { success: true };
    } catch (err: any) {
        return {
            success: false,
            error: err?.message || 'Failed to subscribe Meta App to WABA webhooks'
        };
    }
}

export async function registerMetaPhoneNumber(
    phoneNumberId: string,
    accessToken: string,
    pin: string
): Promise<{ success: boolean; error?: any }> {
    try {
        const res = await fetch(
            `https://graph.facebook.com/${DEFAULT_API_VERSION}/${encodeURIComponent(phoneNumberId)}/register`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    messaging_product: 'whatsapp',
                    pin
                }),
                signal: AbortSignal.timeout(15000)
            }
        );
        return (await res.json().catch(() => ({ success: false }))) as any;
    } catch (err: any) {
        return { success: false, error: { message: err?.message || 'Phone registration failed' } };
    }
}
