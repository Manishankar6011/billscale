import mongoose, { Schema } from 'mongoose';
import { ITenant } from '../types';

const tenantSchema: Schema = new mongoose.Schema({
    companyName: {
        type: String,
        required: true,
        trim: true
    },
    address: String,
    phone: String,
    email: {
        type: String,
        unique: true,
        required: true
    },
    businessType: {
        type: String,
        default: 'Retail',
        trim: true
    },
    planType: {
        type: String,
        enum: ['free', 'basic', 'business'],
        default: 'free'
    },
    subscriptionStatus: {
        type: String,
        enum: ['active', 'inactive', 'trial'],
        default: 'trial'
    },
    subscriptionExpiryDate: {
        type: Date,
        default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days trial
    },
    razorpayOrderId: String,
    razorpayPaymentId: String,
    logoUrl: { type: String, default: '' },
    billingEmail: { type: String, default: '' },
    billingAddress: { type: String, default: '' },
    signature: { type: String, default: '' },
    aiUsageCount: { type: Number, default: 0 },
    referralCode: {
        type: String,
        unique: true,
        immutable: true,
        default: () => Math.random().toString(36).substring(2, 8).toUpperCase()
    },
    referredBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant'
    },
    referralRewardClaimed: {
        type: Boolean,
        default: false
    },
    nextInvoiceNumber: {
        type: Number,
        default: 1
    },
    nextCreditNoteNumber: {
        type: Number,
        default: 1
    },
    upiId: {
        type: String,
        trim: true,
        default: ''
    },
    slug: {
        type: String,
        unique: true,
        trim: true,
        lowercase: true,
        sparse: true // Allows nulls while enforcing uniqueness on non-nulls during migration
    },
    gstin: {
        type: String,
        trim: true,
        default: ''
    },
    pan: {
        type: String,
        trim: true,
        default: ''
    },
    stateName: {
        type: String,
        trim: true,
        default: ''
    },
    stateCode: {
        type: String,
        trim: true,
        default: ''
    },
    invoiceFormat: {
        type: String,
        enum: ['thermal', 'modern', 'gst'],
        default: 'modern'
    },
    customDomain: {
        type: String,
        trim: true,
        lowercase: true,
        sparse: true,
        unique: true,
        default: ''
    },
    customDomainStatus: {
        type: String,
        enum: ['pending', 'active', 'failed'],
        default: 'pending'
    },
    customDomainVerifiedAt: {
        type: Date
    },
    enableInventoryImageUpload: {
        type: Boolean,
        default: false
    },
    paymentGateway: {
        provider: {
            type: String,
            enum: ['razorpay', 'none'],
            default: 'none'
        },
        keyId: {
            type: String,
            default: ''
        },
        keySecret: {
            type: String,
            default: '',
            select: false
        },
        isActive: {
            type: Boolean,
            default: false
        }
    },
    customCategories: {
        type: [String],
        default: []
    },
    onboardingCompleted: {
        type: Boolean,
        default: true
    },
    socialLinks: {
        whatsapp: { type: String, trim: true, default: '' },
        instagram: { type: String, trim: true, default: '' },
        facebook: { type: String, trim: true, default: '' },
        twitter: { type: String, trim: true, default: '' },
        youtube: { type: String, trim: true, default: '' },
        website: { type: String, trim: true, default: '' },
        googleReview: { type: String, trim: true, default: '' }
    },
    whatsappReminder: {
        enabled: { type: Boolean, default: false },
        senderMode: {
            type: String,
            enum: ['billscale', 'custom'],
            default: 'billscale'
        },
        phoneNumberId: { type: String, trim: true, default: '' },
        accessToken: { type: String, default: '', select: false },
        templateName: { type: String, trim: true, default: '' },
        templateLanguage: { type: String, trim: true, default: 'en' },
        templateVariables: {
            type: [String],
            enum: ['customerName', 'dueAmount', 'shopName', 'shopPhone', 'upiId'],
            default: ['customerName', 'dueAmount', 'shopName']
        },
        frequencyDays: { type: Number, default: 7, min: 1, max: 90 },
        minDueAmount: { type: Number, default: 100, min: 1 },
        sendHourIst: { type: Number, default: 10, min: 8, max: 21 },
        lastCronRunAt: { type: Date }
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

tenantSchema.index({
    'whatsappReminder.enabled': 1,
    planType: 1,
    subscriptionStatus: 1,
    'whatsappReminder.sendHourIst': 1
});

export default mongoose.model<ITenant>('Tenant', tenantSchema);
