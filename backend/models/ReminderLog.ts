import mongoose, { Schema } from 'mongoose';
import { IReminderLog } from '../types';

const reminderLogSchema: Schema = new mongoose.Schema({
    tenantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        required: true
    },
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Customer'
    },
    customerName: {
        type: String,
        required: true,
        trim: true
    },
    customerPhone: {
        type: String,
        required: true,
        trim: true
    },
    dueAmount: {
        type: Number,
        required: true
    },
    senderMode: {
        type: String,
        enum: ['billscale', 'custom'],
        required: true
    },
    triggerType: {
        type: String,
        enum: ['auto', 'manual', 'bulk', 'test'],
        default: 'auto'
    },
    templateName: {
        type: String,
        required: true,
        trim: true
    },
    status: {
        type: String,
        enum: ['sent', 'failed'],
        required: true
    },
    messageId: {
        type: String,
        trim: true
    },
    errorMessage: {
        type: String,
        trim: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

reminderLogSchema.index({ tenantId: 1, createdAt: -1 });
reminderLogSchema.index({ tenantId: 1, customerId: 1, createdAt: -1 });
// Auto-cleanup logs after 90 days to keep DB lean
reminderLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export default mongoose.model<IReminderLog>('ReminderLog', reminderLogSchema);
