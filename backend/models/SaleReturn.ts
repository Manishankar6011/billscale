import mongoose, { Schema } from 'mongoose';
import { ISaleReturn } from '../types';

const saleReturnSchema: Schema = new mongoose.Schema({
    tenantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        required: true
    },
    saleId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Sale',
        required: true
    },
    invoiceNumber: {
        type: String,
        required: true,
        trim: true
    },
    creditNoteNumber: {
        type: String,
        required: true,
        trim: true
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
        trim: true
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    items: [{
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product',
            required: true
        },
        productName: {
            type: String,
            trim: true,
            default: ''
        },
        quantity: {
            type: Number,
            required: true
        },
        unit: {
            type: String,
            required: true
        },
        conversionFactor: {
            type: Number,
            default: 1
        },
        sellingPrice: {
            type: Number,
            required: true
        },
        purchasePriceAtTime: {
            type: Number,
            default: 0
        },
        mrpAtTime: {
            type: Number,
            default: 0
        },
        taxRate: {
            type: Number,
            default: 0
        },
        taxAmount: {
            type: Number,
            default: 0
        },
        refundAmount: {
            type: Number,
            required: true
        },
        profitReversed: {
            type: Number,
            default: 0
        }
    }],
    customItems: [{
        name: { type: String, required: true },
        quantity: { type: Number, required: true },
        price: { type: Number, required: true },
        purchasePrice: { type: Number, default: 0 },
        profitPercent: { type: Number, default: 0 },
        profitAmount: { type: Number, default: 0 },
        taxRate: { type: Number, default: 0 },
        taxAmount: { type: Number, default: 0 },
        refundAmount: { type: Number, required: true },
        profitReversed: { type: Number, default: 0 }
    }],
    totalReturnAmount: {
        type: Number,
        required: true
    },
    discountAdjustment: {
        type: Number,
        default: 0
    },
    roundOffAdjustment: {
        type: Number,
        default: 0
    },
    totalProfitReversed: {
        type: Number,
        default: 0
    },
    totalTaxReversed: {
        type: Number,
        default: 0
    },
    dueReduced: {
        type: Number,
        default: 0
    },
    cashRefunded: {
        type: Number,
        default: 0
    },
    refundMode: {
        type: String,
        enum: ['cash', 'upi', 'card', 'bank_transfer', 'credit_adjustment'],
        default: 'cash'
    },
    reason: {
        type: String,
        trim: true,
        default: ''
    },
    returnDate: {
        type: Date,
        default: Date.now
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

saleReturnSchema.index({ tenantId: 1, creditNoteNumber: 1 }, { unique: true });
saleReturnSchema.index({ tenantId: 1, saleId: 1, createdAt: -1 });
saleReturnSchema.index({ tenantId: 1, returnDate: -1 });

export default mongoose.model<ISaleReturn>('SaleReturn', saleReturnSchema);
