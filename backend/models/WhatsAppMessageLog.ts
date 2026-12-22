import mongoose, { Document, Schema, Types } from 'mongoose';

export type WhatsAppMessageType = 'due_reminder' | 'daily_summary' | 'test_message';
export type WhatsAppTriggerType = 'auto' | 'manual' | 'bulk';
export type WhatsAppDeliveryStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'skipped';

export interface IWhatsAppMessageLog extends Document {
    tenantId: Types.ObjectId;
    customerId?: Types.ObjectId | null;
    recipientPhone: string;
    recipientName: string;
    messageType: WhatsAppMessageType;
    triggerType: WhatsAppTriggerType;
    providerMode: 'platform' | 'custom';
    phoneNumberId?: string;
    templateName?: string;
    templateLanguage?: string;
    messagePreview: string;
    idempotencyKey?: string;
    metaMessageId?: string;
    status: WhatsAppDeliveryStatus;
    errorCode?: string;
    errorMessage?: string;
    metadata?: Record<string, any>;
    sentAt?: Date;
    deliveredAt?: Date;
    readAt?: Date;
    failedAt?: Date;
    createdAt: Date;
}

const whatsAppMessageLogSchema = new Schema<IWhatsAppMessageLog>({
    tenantId: {
        type: Schema.Types.ObjectId,
        ref: 'Tenant',
        required: true,
        index: true
    },
    customerId: {
        type: Schema.Types.ObjectId,
        ref: 'Customer',
        default: null,
        index: true
    },
    recipientPhone: {
        type: String,
        required: true,
        trim: true
    },
    recipientName: {
        type: String,
        required: true,
        trim: true
    },
    messageType: {
        type: String,
        enum: ['due_reminder', 'daily_summary', 'test_message'],
        required: true,
        index: true
    },
    triggerType: {
        type: String,
        enum: ['auto', 'manual', 'bulk'],
        default: 'manual'
    },
    providerMode: {
        type: String,
        enum: ['platform', 'custom'],
        default: 'platform'
    },
    phoneNumberId: {
        type: String,
        trim: true,
        default: ''
    },
    templateName: {
        type: String,
        trim: true,
        default: ''
    },
    templateLanguage: {
        type: String,
        trim: true,
        default: 'en'
    },
    messagePreview: {
        type: String,
        default: ''
    },
    idempotencyKey: {
        type: String,
        trim: true,
        sparse: true,
        unique: true
    },
    metaMessageId: {
        type: String,
        trim: true,
        index: true
    },
    status: {
        type: String,
        enum: ['queued', 'sent', 'delivered', 'read', 'failed', 'skipped'],
        default: 'queued',
        index: true
    },
    errorCode: {
        type: String,
        trim: true,
        default: ''
    },
    errorMessage: {
        type: String,
        trim: true,
        default: ''
    },
    metadata: {
        type: Schema.Types.Mixed,
        default: () => ({})
    },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    readAt: { type: Date },
    failedAt: { type: Date },
    createdAt: {
        type: Date,
        default: Date.now,
        index: true
    }
});

whatsAppMessageLogSchema.index({ tenantId: 1, createdAt: -1 });
whatsAppMessageLogSchema.index({ tenantId: 1, messageType: 1, createdAt: -1 });

export default mongoose.model<IWhatsAppMessageLog>('WhatsAppMessageLog', whatsAppMessageLogSchema);
