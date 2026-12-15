import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import Tenant from '../models/Tenant';
import Customer from '../models/Customer';
import ReminderLog from '../models/ReminderLog';
import { WhatsAppTemplateVariable } from '../types';
import { calculateCustomersDuesBatch } from '../utils/dueCalculator';
import {
    buildTemplateParameters,
    normalizeWhatsAppPhone,
    resolveWhatsAppConfig,
    sendCustomerDueReminders,
    sendMetaTemplateMessage
} from '../utils/whatsappService';

const ALLOWED_VARS: WhatsAppTemplateVariable[] = [
    'customerName',
    'dueAmount',
    'shopName',
    'shopPhone',
    'upiId'
];

const sanitizeTemplateVariables = (input: unknown): WhatsAppTemplateVariable[] => {
    if (!Array.isArray(input)) return ['customerName', 'dueAmount', 'shopName'];
    const valid = input.filter((v): v is WhatsAppTemplateVariable =>
        typeof v === 'string' && ALLOWED_VARS.includes(v as WhatsAppTemplateVariable)
    );
    return valid.length > 0 ? valid : ['customerName', 'dueAmount', 'shopName'];
};

// @desc    Get WhatsApp reminder settings for tenant
// @route   GET /api/whatsapp/settings
// @access  Private
export const getWhatsAppSettings = async (req: AuthRequest, res: Response) => {
    try {
        const tenant = await Tenant.findById(req.tenantId)
            .select('whatsappReminder +whatsappReminder.accessToken')
            .lean();

        if (!tenant) {
            return res.status(404).json({ message: 'Tenant not found' });
        }

        const wr = (tenant as any).whatsappReminder || {};
        const billscaleConfigured = Boolean(
            process.env.META_WA_PHONE_NUMBER_ID?.trim() &&
            process.env.META_WA_ACCESS_TOKEN?.trim()
        );

        res.status(200).json({
            enabled: Boolean(wr.enabled),
            senderMode: wr.senderMode === 'custom' ? 'custom' : 'billscale',
            phoneNumberId: wr.phoneNumberId || '',
            hasAccessToken: Boolean(wr.accessToken),
            templateName: wr.templateName || '',
            templateLanguage: wr.templateLanguage || 'en',
            templateVariables: wr.templateVariables?.length
                ? wr.templateVariables
                : ['customerName', 'dueAmount', 'shopName'],
            frequencyDays: wr.frequencyDays ?? 7,
            minDueAmount: wr.minDueAmount ?? 100,
            sendHourIst: wr.sendHourIst ?? 10,
            lastCronRunAt: wr.lastCronRunAt || null,
            billscaleSenderConfigured: billscaleConfigured,
            billscaleTemplateName: process.env.META_WA_TEMPLATE_NAME || 'udhaar_payment_reminder',
            billscaleTemplateLang: process.env.META_WA_TEMPLATE_LANG || 'en'
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message || 'Failed to load WhatsApp settings' });
    }
};

// @desc    Save WhatsApp reminder settings for tenant
// @route   POST /api/whatsapp/settings
// @access  Private (Owner, Basic+)
export const saveWhatsAppSettings = async (req: AuthRequest, res: Response) => {
    try {
        const {
            enabled,
            senderMode,
            phoneNumberId,
            accessToken,
            templateName,
            templateLanguage,
            templateVariables,
            frequencyDays,
            minDueAmount,
            sendHourIst
        } = req.body;

        const tenant = await Tenant.findById(req.tenantId).select('+whatsappReminder.accessToken');
        if (!tenant) {
            return res.status(404).json({ message: 'Tenant not found' });
        }

        const resolvedMode: 'billscale' | 'custom' = senderMode === 'custom' ? 'custom' : 'billscale';
        const existingToken = tenant.whatsappReminder?.accessToken || '';
        const newToken = typeof accessToken === 'string' && accessToken.trim()
            ? accessToken.trim()
            : existingToken;

        if (resolvedMode === 'custom') {
            if (!phoneNumberId || !String(phoneNumberId).trim()) {
                return res.status(400).json({ message: 'Meta Phone Number ID is required for custom sender' });
            }
            if (!newToken) {
                return res.status(400).json({ message: 'Meta Permanent Access Token is required for custom sender' });
            }
            if (!templateName || !String(templateName).trim()) {
                return res.status(400).json({ message: 'Approved Meta Template Name is required for custom sender' });
            }
        }

        const parsedFreq = Math.min(90, Math.max(1, Number(frequencyDays) || 7));
        const parsedMinDue = Math.max(1, Number(minDueAmount) || 100);
        const parsedHour = Math.min(21, Math.max(8, Number(sendHourIst) || 10));

        tenant.whatsappReminder = {
            enabled: Boolean(enabled),
            senderMode: resolvedMode,
            phoneNumberId: typeof phoneNumberId === 'string' ? phoneNumberId.trim() : (tenant.whatsappReminder?.phoneNumberId || ''),
            accessToken: newToken,
            templateName: typeof templateName === 'string' ? templateName.trim() : (tenant.whatsappReminder?.templateName || ''),
            templateLanguage: typeof templateLanguage === 'string' && templateLanguage.trim()
                ? templateLanguage.trim()
                : (tenant.whatsappReminder?.templateLanguage || 'en'),
            templateVariables: sanitizeTemplateVariables(templateVariables),
            frequencyDays: parsedFreq,
            minDueAmount: parsedMinDue,
            sendHourIst: parsedHour,
            lastCronRunAt: tenant.whatsappReminder?.lastCronRunAt
        };

        await tenant.save();

        res.status(200).json({
            success: true,
            message: 'WhatsApp reminder settings saved successfully',
            settings: {
                enabled: tenant.whatsappReminder.enabled,
                senderMode: tenant.whatsappReminder.senderMode,
                phoneNumberId: tenant.whatsappReminder.phoneNumberId || '',
                hasAccessToken: Boolean(tenant.whatsappReminder.accessToken),
                templateName: tenant.whatsappReminder.templateName || '',
                templateLanguage: tenant.whatsappReminder.templateLanguage || 'en',
                templateVariables: tenant.whatsappReminder.templateVariables,
                frequencyDays: tenant.whatsappReminder.frequencyDays,
                minDueAmount: tenant.whatsappReminder.minDueAmount,
                sendHourIst: tenant.whatsappReminder.sendHourIst,
                lastCronRunAt: tenant.whatsappReminder.lastCronRunAt || null
            }
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message || 'Failed to save WhatsApp settings' });
    }
};

// @desc    Send a test WhatsApp template message to verify Meta credentials & template
// @route   POST /api/whatsapp/test
// @access  Private (Owner, Basic+)
export const sendTestWhatsAppReminder = async (req: AuthRequest, res: Response) => {
    try {
        const {
            testPhone,
            senderMode,
            phoneNumberId,
            accessToken,
            templateName,
            templateLanguage,
            templateVariables
        } = req.body;

        const normalizedPhone = normalizeWhatsAppPhone(testPhone);
        if (!normalizedPhone) {
            return res.status(400).json({ message: 'Please enter a valid 10-digit WhatsApp phone number to test' });
        }

        const tenant = await Tenant.findById(req.tenantId).select('+whatsappReminder.accessToken').lean();
        if (!tenant) {
            return res.status(404).json({ message: 'Tenant not found' });
        }

        const mergedTenant: any = {
            ...tenant,
            whatsappReminder: {
                ...(tenant as any).whatsappReminder,
                ...(senderMode ? { senderMode } : {}),
                ...(typeof phoneNumberId === 'string' && phoneNumberId.trim() ? { phoneNumberId: phoneNumberId.trim() } : {}),
                ...(typeof accessToken === 'string' && accessToken.trim() ? { accessToken: accessToken.trim() } : {}),
                ...(typeof templateName === 'string' && templateName.trim() ? { templateName: templateName.trim() } : {}),
                ...(typeof templateLanguage === 'string' && templateLanguage.trim() ? { templateLanguage: templateLanguage.trim() } : {}),
                ...(Array.isArray(templateVariables) ? { templateVariables: sanitizeTemplateVariables(templateVariables) } : {})
            }
        };

        const { config, error } = resolveWhatsAppConfig(mergedTenant);
        if (!config) {
            return res.status(400).json({ message: error || 'WhatsApp configuration is incomplete' });
        }

        const params = buildTemplateParameters(config.templateVariables, {
            customerName: 'Test Customer',
            dueAmount: 500,
            shopName: tenant.companyName || 'BillScale Store',
            shopPhone: tenant.phone || '',
            upiId: tenant.upiId || ''
        });

        const result = await sendMetaTemplateMessage(config, normalizedPhone, params);

        await ReminderLog.create({
            tenantId: tenant._id,
            customerName: 'Test Customer',
            customerPhone: normalizedPhone,
            dueAmount: 500,
            senderMode: config.senderMode,
            triggerType: 'test',
            templateName: config.templateName,
            status: result.ok ? 'sent' : 'failed',
            messageId: result.messageId,
            errorMessage: result.error
        });

        if (!result.ok) {
            return res.status(400).json({
                success: false,
                message: result.error || 'Meta API rejected the test message'
            });
        }

        res.status(200).json({
            success: true,
            message: `Test WhatsApp template sent to +${normalizedPhone}`,
            messageId: result.messageId
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message || 'Failed to send test WhatsApp message' });
    }
};

// @desc    Send WhatsApp due reminder to a single customer via Meta API
// @route   POST /api/whatsapp/remind/:customerId
// @access  Private (Basic+)
export const sendCustomerReminder = async (req: AuthRequest, res: Response) => {
    try {
        const { customerId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(customerId)) {
            return res.status(400).json({ message: 'Invalid customer ID' });
        }

        const [tenant, customer] = await Promise.all([
            Tenant.findById(req.tenantId).select('+whatsappReminder.accessToken').lean(),
            Customer.findOne({ _id: customerId, tenantId: req.tenantId })
                .select('_id name phone lastWhatsAppReminderAt')
                .lean()
        ]);

        if (!tenant) return res.status(404).json({ message: 'Tenant not found' });
        if (!customer) return res.status(404).json({ message: 'Customer not found' });

        if (!normalizeWhatsAppPhone(customer.phone)) {
            return res.status(400).json({ message: 'Customer does not have a valid WhatsApp phone number' });
        }

        const dueMap = await calculateCustomersDuesBatch(tenant._id, [customer as any]);
        const dueAmount = dueMap.get(customer._id.toString()) ?? 0;

        if (dueAmount <= 0) {
            return res.status(400).json({ message: 'This customer has no pending udhaar due' });
        }

        // Manual click ignores minDueAmount & cooldown so shopkeeper stays in control
        const tenantForSingle: any = {
            ...tenant,
            whatsappReminder: {
                ...(tenant as any).whatsappReminder,
                minDueAmount: 1
            }
        };

        const summary = await sendCustomerDueReminders({
            tenant: tenantForSingle,
            customers: [{
                _id: customer._id,
                name: customer.name,
                phone: customer.phone,
                dueAmount,
                lastWhatsAppReminderAt: customer.lastWhatsAppReminderAt
            }],
            triggerType: 'manual',
            respectCooldown: false
        });

        if (summary.sent === 0) {
            return res.status(400).json({
                success: false,
                message: summary.errors[0] || 'Failed to send WhatsApp reminder'
            });
        }

        res.status(200).json({
            success: true,
            message: `WhatsApp reminder sent to ${customer.name} for ₹${dueAmount.toLocaleString('en-IN')}`,
            dueAmount
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message || 'Failed to send customer reminder' });
    }
};

// @desc    Send WhatsApp due reminders in bulk to customers with pending udhaar
// @route   POST /api/whatsapp/remind-all
// @access  Private (Basic+)
export const sendBulkDueReminders = async (req: AuthRequest, res: Response) => {
    try {
        const respectCooldown = req.body?.respectCooldown !== false;

        const tenant = await Tenant.findById(req.tenantId)
            .select('+whatsappReminder.accessToken')
            .lean();
        if (!tenant) {
            return res.status(404).json({ message: 'Tenant not found' });
        }

        const { config, error } = resolveWhatsAppConfig(tenant as any);
        if (!config) {
            return res.status(400).json({ message: error || 'WhatsApp API not configured' });
        }

        const customers = await Customer.find({
            tenantId: tenant._id,
            phone: { $exists: true, $nin: ['', null] }
        })
            .select('_id name phone lastWhatsAppReminderAt')
            .lean();

        if (customers.length === 0) {
            return res.status(200).json({
                success: true,
                message: 'No customers with valid phone numbers found',
                attempted: 0,
                sent: 0,
                failed: 0,
                skipped: 0,
                errors: []
            });
        }

        const dueMap = await calculateCustomersDuesBatch(tenant._id, customers as any[]);
        const targets = customers
            .map((c) => ({
                _id: c._id,
                name: c.name,
                phone: c.phone,
                dueAmount: dueMap.get(c._id.toString()) ?? 0,
                lastWhatsAppReminderAt: c.lastWhatsAppReminderAt
            }))
            .filter((c) => c.dueAmount > 0);

        if (targets.length === 0) {
            return res.status(200).json({
                success: true,
                message: 'No customers currently have pending udhaar',
                attempted: 0,
                sent: 0,
                failed: 0,
                skipped: customers.length,
                errors: []
            });
        }

        const summary = await sendCustomerDueReminders({
            tenant: tenant as any,
            customers: targets,
            triggerType: 'bulk',
            respectCooldown
        });

        res.status(200).json({
            success: true,
            message: summary.attempted === 0
                ? 'All eligible customers were recently reminded or below minimum due amount.'
                : `Sent ${summary.sent} reminder(s)${summary.failed > 0 ? `, ${summary.failed} failed` : ''}${summary.skipped > 0 ? `, ${summary.skipped} skipped` : ''}.`,
            ...summary
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message || 'Failed to send bulk reminders' });
    }
};

// @desc    Get recent WhatsApp reminder logs & stats
// @route   GET /api/whatsapp/logs
// @access  Private
export const getReminderLogs = async (req: AuthRequest, res: Response) => {
    try {
        const tenantId = new mongoose.Types.ObjectId(req.tenantId as string);
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

        const [logs, statsAgg] = await Promise.all([
            ReminderLog.find({ tenantId })
                .sort({ createdAt: -1 })
                .limit(30)
                .select('customerName customerPhone dueAmount senderMode triggerType templateName status errorMessage createdAt')
                .lean(),
            ReminderLog.aggregate([
                { $match: { tenantId, createdAt: { $gte: sevenDaysAgo }, triggerType: { $ne: 'test' } } },
                { $group: { _id: '$status', count: { $sum: 1 } } }
            ])
        ]);

        let sentLast7Days = 0;
        let failedLast7Days = 0;
        for (const row of statsAgg) {
            if (row._id === 'sent') sentLast7Days = row.count;
            if (row._id === 'failed') failedLast7Days = row.count;
        }

        res.status(200).json({
            logs,
            stats: {
                sentLast7Days,
                failedLast7Days
            }
        });
    } catch (err: any) {
        res.status(500).json({ message: err.message || 'Failed to load reminder logs' });
    }
};
