import express from 'express';
import {
    getWhatsAppConfig,
    updateWhatsAppConfig,
    completeEmbeddedSignup,
    testMetaConnection,
    sendTestMessage,
    getDueReminderCandidates,
    sendManualDueReminders,
    getDailySummaryPreview,
    sendDailySummaryNow,
    toggleCustomerOptOut,
    getWhatsAppLogs,
    verifyMetaWebhook,
    handleMetaWebhook
} from '../controllers/whatsappController';
import { protect, authorize } from '../middleware/auth';
import tenantMiddleware from '../middleware/tenant';
import { checkPermission } from '../middleware/permission';

const router = express.Router();

// Public Meta Cloud API Webhook endpoints (verified by verify_token & X-Hub-Signature-256)
router.get('/webhook', verifyMetaWebhook);
router.post('/webhook', handleMetaWebhook);

// All management & dispatch routes require authentication + tenant context
router.use(protect as any);
router.use(tenantMiddleware as any);

// Configuration & Setup (Owner only)
router.get('/config', authorize('owner'), getWhatsAppConfig);
router.put('/config', authorize('owner'), updateWhatsAppConfig);
router.post('/embedded-signup', authorize('owner'), completeEmbeddedSignup);
router.post('/test-connection', authorize('owner'), testMetaConnection);
router.post('/test-message', authorize('owner'), sendTestMessage);

// Daily Owner Business Summary (Owner only)
router.get('/daily-summary/preview', authorize('owner'), getDailySummaryPreview);
router.post('/daily-summary/send-now', authorize('owner'), sendDailySummaryNow);

// Customer Dues Reminders (Owner or Staff with customer edit/view permission)
router.get('/due-candidates', checkPermission('customers', 'view'), getDueReminderCandidates);
router.post('/send-reminders', checkPermission('customers', 'edit'), sendManualDueReminders);
router.patch('/customers/:customerId/opt-out', checkPermission('customers', 'edit'), toggleCustomerOptOut);

// Audit & Delivery Logs
router.get('/logs', authorize('owner', 'accountant'), getWhatsAppLogs);

export default router;
