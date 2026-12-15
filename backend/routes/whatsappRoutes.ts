import express from 'express';
import {
    getWhatsAppSettings,
    saveWhatsAppSettings,
    sendTestWhatsAppReminder,
    sendCustomerReminder,
    sendBulkDueReminders,
    getReminderLogs
} from '../controllers/whatsappController';
import { authorize, checkPlan, checkSubscription, protect } from '../middleware/auth';
import { checkPermission } from '../middleware/permission';

const router = express.Router();

router.use(protect);

router.get('/settings', getWhatsAppSettings);
router.post('/settings', authorize('owner'), checkSubscription, checkPlan('basic'), saveWhatsAppSettings);
router.post('/test', authorize('owner'), checkSubscription, checkPlan('basic'), sendTestWhatsAppReminder);
router.get('/logs', getReminderLogs);

router.post('/remind/:customerId', checkSubscription, checkPlan('basic'), checkPermission('customers', 'view'), sendCustomerReminder);
router.post('/remind-all', checkSubscription, checkPlan('basic'), checkPermission('customers', 'view'), sendBulkDueReminders);

export default router;
