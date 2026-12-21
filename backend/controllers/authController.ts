import { Request, Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth';
import User from '../models/User';
import Tenant from '../models/Tenant';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import sendEmail from '../utils/sendEmail';
import Attendance from '../models/Attendance';
import Customer from '../models/Customer';
import MasterProduct from '../models/MasterProduct';
import Payment from '../models/Payment';
import Product from '../models/Product';
import Purchase from '../models/Purchase';
import SalaryPayment from '../models/SalaryPayment';
import Sale from '../models/Sale';
import Staff from '../models/Staff';
import CustomerPayment from '../models/CustomerPayment';
import { slugify } from '../utils/slugify';

const generateToken = (id: string) => {
    return jwt.sign({ id }, process.env.JWT_SECRET as string, {
        expiresIn: '30d',
    });
};

const ensureTenantSlug = async (populatedUser: any) => {
    if (populatedUser?.tenantId && !(populatedUser.tenantId as any).slug) {
        const tenant = await Tenant.findById((populatedUser.tenantId as any)._id);
        if (tenant) {
            tenant.slug = slugify(tenant.companyName);
            try {
                await tenant.save();
                (populatedUser.tenantId as any).slug = tenant.slug;
            } catch {
                tenant.slug = `${tenant.slug}-${Math.floor(Math.random() * 1000)}`;
                await tenant.save();
                (populatedUser.tenantId as any).slug = tenant.slug;
            }
        }
    }
};

const createUniqueSlug = async (baseName: string): Promise<string> => {
    const baseSlug = slugify(baseName) || `store-${Date.now()}`;
    const existing = await Tenant.findOne({ slug: baseSlug }).select('_id');
    if (!existing) return baseSlug;
    for (let i = 0; i < 5; i++) {
        const candidate = `${baseSlug}-${Math.floor(1000 + Math.random() * 9000)}`;
        const collision = await Tenant.findOne({ slug: candidate }).select('_id');
        if (!collision) return candidate;
    }
    return `${baseSlug}-${Date.now().toString(36)}`;
};

const sanitizeAttribution = (raw: any) => {
    if (!raw || typeof raw !== 'object') return undefined;
    const pick = (val: any, maxLen = 120) =>
        typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
    const utmSource = pick(raw.utmSource);
    const utmMedium = pick(raw.utmMedium);
    const utmCampaign = pick(raw.utmCampaign);
    const utmContent = pick(raw.utmContent);
    const utmTerm = pick(raw.utmTerm);
    const refCode = pick(raw.refCode, 32).toUpperCase();
    const landingPath = pick(raw.landingPath, 200);
    if (!utmSource && !utmMedium && !utmCampaign && !utmContent && !utmTerm && !refCode && !landingPath) {
        return undefined;
    }
    const parsedDate = raw.capturedAt ? new Date(raw.capturedAt) : undefined;
    return {
        utmSource,
        utmMedium,
        utmCampaign,
        utmContent,
        utmTerm,
        refCode,
        landingPath,
        capturedAt: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : new Date(),
    };
};

export const registerContractor = async (req: Request, res: Response, next: NextFunction) => {
    const { name, email, password, companyName, businessType, referralCode, attribution } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    let createdTenantId: string | null = null;

    try {
        const userExists = await User.findOne({ email: normalizedEmail });

        if (userExists) {
            return res.status(400).json({ message: 'User already exists' });
        }

        const resolvedReferralCode = referralCode || attribution?.refCode;
        let referredBy = undefined;
        if (resolvedReferralCode) {
            const referrer = await Tenant.findOne({ referralCode: String(resolvedReferralCode).trim().toUpperCase() });
            if (referrer) {
                referredBy = referrer._id;
            }
        }

        const uniqueSlug = await createUniqueSlug(companyName || name || 'store');
        const sanitizedAttribution = sanitizeAttribution(attribution);

        const tenant = await Tenant.create({
            companyName,
            email: normalizedEmail,
            businessType: businessType || 'Retail',
            planType: 'basic',
            subscriptionStatus: 'trial',
            subscriptionExpiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days trial on Basic Plan
            referredBy,
            slug: uniqueSlug,
            ...(sanitizedAttribution ? { attribution: sanitizedAttribution } : {})
        });
        createdTenantId = tenant._id.toString();

        const user = await User.create({
            name,
            email: normalizedEmail,
            password,
            role: 'owner',
            tenantId: tenant._id
        });

        if (user) {
            const populatedUser = await User.findById(user._id).select('-password').populate('tenantId');
            const token = generateToken(user._id.toString());
            res.status(201).json({
                ...populatedUser?.toObject(),
                token
            });
        }
    } catch (error: any) {
        if (createdTenantId) {
            await Tenant.findByIdAndDelete(createdTenantId).catch(() => {});
        }
        if (error.code === 11000) {
            const duplicateField = Object.keys(error.keyPattern || error.keyValue || {})[0];
            if (duplicateField === 'email') {
                return res.status(400).json({ message: 'User already exists with this email. Please login.' });
            }
            return res.status(400).json({ message: 'An account with these business details already exists. Please try again.' });
        }
        res.status(500).json({ message: error.message });
    }
};

export const loginUser = async (req: Request, res: Response, next: NextFunction) => {
    const { email, password } = req.body;

    try {
        const user = await User.findOne({ email: email?.toLowerCase() });

        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        if (!user.password) {
            return res.status(401).json({ message: 'This account uses Google Sign-In. Please continue with Google or reset your password.' });
        }

        if (await user.comparePassword(password)) {
            const populatedUser = await User.findById(user._id).select('-password').populate('tenantId');
            const token = generateToken(user._id.toString());
            await ensureTenantSlug(populatedUser);

            res.json({
                ...populatedUser?.toObject(),
                token
            });
        } else {
            res.status(401).json({ message: 'Invalid email or password' });
        }
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

export const googleAuth = async (req: Request, res: Response) => {
    const { credential, referralCode, companyName, businessType, attribution } = req.body;

    if (!credential || typeof credential !== 'string') {
        return res.status(400).json({ message: 'Google credential token is required' });
    }

    try {
        const verifyRes = await fetch(
            `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
        );

        if (!verifyRes.ok) {
            return res.status(401).json({ message: 'Invalid or expired Google token' });
        }

        const payload: any = await verifyRes.json();

        const validIssuers = ['https://accounts.google.com', 'accounts.google.com'];
        if (!validIssuers.includes(payload.iss)) {
            return res.status(401).json({ message: 'Invalid Google token issuer' });
        }

        if (!payload.email || !(payload.email_verified === true || payload.email_verified === 'true')) {
            return res.status(401).json({ message: 'Google email is not verified' });
        }

        if (payload.exp && Number(payload.exp) * 1000 <= Date.now()) {
            return res.status(401).json({ message: 'Google token has expired' });
        }

        const configuredClientIds = (process.env.GOOGLE_CLIENT_ID || '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean);
        if (configuredClientIds.length === 0) {
            return res.status(500).json({ message: 'Google authentication is not configured on the server' });
        }
        if (!configuredClientIds.includes(payload.aud)) {
            return res.status(401).json({ message: 'Google token audience mismatch' });
        }

        const email = payload.email.toLowerCase();
        const displayName = (payload.name || email.split('@')[0] || 'BillScale User').trim();

        let user = await User.findOne({ email });

        if (user) {
            let modified = false;
            if (!user.googleId && payload.sub) {
                user.googleId = payload.sub;
                modified = true;
            }
            if (payload.picture && !user.avatar) {
                user.avatar = payload.picture;
                modified = true;
            }
            if (modified) {
                await user.save();
            }

            const populatedUser = await User.findById(user._id).select('-password').populate('tenantId');
            const token = generateToken(user._id.toString());
            await ensureTenantSlug(populatedUser);

            return res.json({
                ...populatedUser?.toObject(),
                token,
            });
        }

        const resolvedReferralCode = referralCode || attribution?.refCode;
        let referredBy = undefined;
        if (resolvedReferralCode) {
            const referrer = await Tenant.findOne({ referralCode: String(resolvedReferralCode).trim().toUpperCase() });
            if (referrer) {
                referredBy = referrer._id;
            }
        }

        const customCompanyName = typeof companyName === 'string' ? companyName.trim() : '';
        const hasCustomCompany = Boolean(customCompanyName);
        const resolvedCompanyName = hasCustomCompany ? customCompanyName : `${displayName}'s Business`;
        const resolvedBusinessType =
            typeof businessType === 'string' && businessType.trim()
                ? businessType.trim()
                : 'Retail';
        const uniqueSlug = await createUniqueSlug(resolvedCompanyName);
        const sanitizedAttribution = sanitizeAttribution(attribution);

        let createdTenantId: string | null = null;
        try {
            const tenant = await Tenant.create({
                companyName: resolvedCompanyName,
                email,
                businessType: resolvedBusinessType,
                planType: 'basic',
                subscriptionStatus: 'trial',
                subscriptionExpiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
                referredBy,
                slug: uniqueSlug,
                onboardingCompleted: hasCustomCompany,
                ...(sanitizedAttribution ? { attribution: sanitizedAttribution } : {})
            });
            createdTenantId = tenant._id.toString();

            user = await User.create({
                name: displayName,
                email,
                googleId: payload.sub,
                avatar: payload.picture,
                authProvider: 'google',
                role: 'owner',
                tenantId: tenant._id,
            });
        } catch (creationError) {
            if (createdTenantId) {
                await Tenant.findByIdAndDelete(createdTenantId).catch(() => {});
            }
            throw creationError;
        }

        const populatedUser = await User.findById(user._id).select('-password').populate('tenantId');
        const token = generateToken(user._id.toString());

        return res.status(201).json({
            ...populatedUser?.toObject(),
            token,
        });
    } catch (error: any) {
        console.error('Google Auth Error:', error);
        return res.status(500).json({ message: error.message || 'Google authentication failed' });
    }
};

export const completeOnboarding = async (req: AuthRequest, res: Response) => {
    const { companyName, businessType, phone, referralCode, skip } = req.body;

    try {
        const user = await User.findById(req.user?._id);
        if (!user || !user.tenantId) {
            return res.status(404).json({ message: 'User or business account not found' });
        }

        const tenant = await Tenant.findById(user.tenantId);
        if (!tenant) {
            return res.status(404).json({ message: 'Business account not found' });
        }

        if (!skip) {
            const trimmedCompany = typeof companyName === 'string' ? companyName.trim() : '';
            if (!trimmedCompany) {
                return res.status(400).json({ message: 'Business name is required' });
            }
            if (trimmedCompany !== tenant.companyName) {
                tenant.companyName = trimmedCompany;
                tenant.slug = await createUniqueSlug(trimmedCompany);
            }
            if (typeof businessType === 'string' && businessType.trim()) {
                tenant.businessType = businessType.trim();
            }
            if (typeof phone === 'string' && phone.trim()) {
                tenant.phone = phone.trim();
            }
            if (referralCode && !tenant.referredBy) {
                const referrer = await Tenant.findOne({
                    referralCode: String(referralCode).trim().toUpperCase(),
                    _id: { $ne: tenant._id },
                });
                if (referrer) {
                    tenant.referredBy = referrer._id as any;
                }
            }
        }

        tenant.onboardingCompleted = true;
        await tenant.save();

        const updatedUser = await User.findById(user._id).select('-password').populate('tenantId');
        return res.json(updatedUser);
    } catch (error: any) {
        return res.status(500).json({ message: error.message || 'Failed to complete onboarding' });
    }
};

export const getProfile = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const user = await User.findById(req.user?._id).select('-password').populate('tenantId');
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        res.json(user);
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

export const updateProfile = async (req: AuthRequest, res: Response, next: NextFunction) => {
    const { name, companyName, address, phone, billingEmail, billingAddress, logoUrl, signature, upiId, slug, gstin, pan, stateName, stateCode, invoiceFormat, enableInventoryImageUpload, socialLinks } = req.body;

    try {
        const user = await User.findById(req.user?._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (name) user.name = name;
        await user.save();

        if (user.tenantId) {
            const tenant = await Tenant.findById(user.tenantId);
            if (tenant) {
                if (companyName) tenant.companyName = companyName;
                if (address) tenant.address = address;
                if (phone) tenant.phone = phone;
                if (billingEmail !== undefined) tenant.billingEmail = billingEmail;
                if (billingAddress !== undefined) tenant.billingAddress = billingAddress;
                if (upiId !== undefined) tenant.upiId = upiId;
                if (gstin !== undefined) tenant.gstin = gstin;
                if (pan !== undefined) tenant.pan = pan;
                if (stateName !== undefined) tenant.stateName = stateName;
                if (stateCode !== undefined) tenant.stateCode = stateCode;
                if (invoiceFormat !== undefined) tenant.invoiceFormat = invoiceFormat;
                if (enableInventoryImageUpload !== undefined) {
                    tenant.enableInventoryImageUpload = Boolean(enableInventoryImageUpload);
                    tenant.markModified('enableInventoryImageUpload');
                }
                if (socialLinks !== undefined && typeof socialLinks === 'object') {
                    tenant.socialLinks = {
                        whatsapp: (socialLinks.whatsapp || '').trim(),
                        instagram: (socialLinks.instagram || '').trim(),
                        facebook: (socialLinks.facebook || '').trim(),
                        twitter: (socialLinks.twitter || '').trim(),
                        youtube: (socialLinks.youtube || '').trim(),
                        website: (socialLinks.website || '').trim(),
                        googleReview: (socialLinks.googleReview || '').trim(),
                    };
                    tenant.markModified('socialLinks');
                }
                if (slug) tenant.slug = slugify(slug);
                
                // Handle Logo Update & Cleanup
                if (logoUrl !== undefined && logoUrl !== tenant.logoUrl) {
                    // Delete old logo if it exists on Cloudinary
                    if (tenant.logoUrl) {
                        try {
                            const { deleteImageFromCloudinary } = require('../utils/cloudinary');
                            await deleteImageFromCloudinary(tenant.logoUrl);
                        } catch (err) {
                            console.error('Failed to delete old logo:', err);
                        }
                    }

                    // If it's Base64, upload it (Fallback/Direct)
                    if (logoUrl.startsWith('data:image')) {
                        const { uploadImage } = require('../utils/cloudinary');
                        tenant.logoUrl = await uploadImage(logoUrl, `tenants/${tenant._id}/logos`);
                    } else {
                        tenant.logoUrl = logoUrl;
                    }
                }

                // Handle Signature Update & Cleanup
                if (signature !== undefined && signature !== tenant.signature) {
                    // Delete old signature if it exists on Cloudinary
                    if (tenant.signature) {
                        try {
                            const { deleteImageFromCloudinary } = require('../utils/cloudinary');
                            await deleteImageFromCloudinary(tenant.signature);
                        } catch (err) {
                            console.error('Failed to delete old signature:', err);
                        }
                    }

                    // If it's Base64, upload it
                    if (signature.startsWith('data:image')) {
                        const { uploadImage } = require('../utils/cloudinary');
                        tenant.signature = await uploadImage(signature, `tenants/${tenant._id}/signatures`);
                    } else {
                        tenant.signature = signature;
                    }
                }

                await tenant.save();
            }
        }

        const updatedUser = await User.findById(req.user?._id).select('-password').populate('tenantId');
        res.json(updatedUser);
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

export const getReferralStats = async (req: AuthRequest, res: Response) => {
    try {
        const referrals = await Tenant.find({ referredBy: req.tenantId })
            .select('companyName planType createdAt referralRewardClaimed email')
            .sort({ createdAt: -1 });

        res.json(referrals);
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

export const forgotPassword = async (req: Request, res: Response, next: NextFunction) => {
    const { email } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    try {
        const user = await User.findOne({ email: normalizedEmail });

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Generate reset token
        const resetToken = crypto.randomBytes(20).toString('hex');

        // Hash and set to User model
        user.resetPasswordToken = crypto
            .createHash('sha256')
            .update(resetToken)
            .digest('hex');

        // Set expire (10 minutes)
        user.resetPasswordExpire = new Date(Date.now() + 600000);

        await user.save();

        // Create reset URL (Point to Frontend)
        const host = req.get('host') || 'localhost:5000';
        let frontendUrl = process.env.FRONTEND_URL;
        if (!frontendUrl) {
            frontendUrl = host.includes('localhost') || host.includes('127.0.0.1')
                ? `${req.protocol}://${host.replace(':5000', ':5173')}`
                : 'https://billscale.in';
        }
        const resetUrl = `${frontendUrl}/reset-password/${resetToken}`;

        const message = `You are receiving this email because you (or someone else) has requested the reset of a password. Please make a put request to: \n\n ${resetUrl}`;

        try {
            await sendEmail({
                email: user.email,
                subject: 'BillScale Password Reset',
                message
            });

            res.json({ message: 'Email sent successfully' });
        } catch (err: any) {
            console.error(err);
            user.resetPasswordToken = undefined;
            user.resetPasswordExpire = undefined;
            await user.save();
            return res.status(500).json({ message: 'Email could not be sent' });
        }
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

export const resetPassword = async (req: Request, res: Response, next: NextFunction) => {
    const { token } = req.params;
    const { password } = req.body;

    try {
        const resetPasswordToken = crypto
            .createHash('sha256')
            .update(token as string)
            .digest('hex');

        const user = await User.findOne({
            resetPasswordToken,
            resetPasswordExpire: { $gt: Date.now() }
        });

        if (!user) {
            return res.status(400).json({ message: 'Invalid or expired token' });
        }

        // Set new password
        user.password = password;
        user.resetPasswordToken = undefined;
        user.resetPasswordExpire = undefined;

        await user.save();

        res.json({ message: 'Password reset successful' });
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

export const deleteAccount = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const user = await User.findById(req.user?._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (user.role !== 'owner') {
            return res.status(403).json({ message: 'Only the account owner can delete the account' });
        }

        const tenantId = user.tenantId;

        if (!tenantId) {
            return res.status(400).json({ message: 'No tenant associated with this user' });
        }

        // Delete all data associated with the tenant
        await Promise.all([
            Attendance.deleteMany({ tenantId }),
            Customer.deleteMany({ tenantId }),
            MasterProduct.deleteMany({ tenantId }),
            Payment.deleteMany({ tenantId }),
            Product.deleteMany({ tenantId }),
            Purchase.deleteMany({ tenantId }),
            SalaryPayment.deleteMany({ tenantId }),
            Sale.deleteMany({ tenantId }),
            User.deleteMany({ tenantId }),
            Staff.deleteMany({ tenantId }),
            CustomerPayment.deleteMany({ tenantId })
        ]);

        // Delete the tenant itself
        await Tenant.findByIdAndDelete(tenantId);

        res.json({ message: 'Account and all associated data deleted successfully' });
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Create a new staff user account
// @route   POST /api/auth/staff
// @access  Private (Owner Only)
export const createStaffUser = async (req: AuthRequest, res: Response) => {
    const { name, email, password, permissions } = req.body;
    const tenantId = req.tenantId;

    try {
        if (!name || !email || !password) {
            return res.status(400).json({ message: 'Please provide name, email and password' });
        }

        const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
        const userExists = await User.findOne({ email: normalizedEmail });
        if (userExists) {
            return res.status(400).json({ message: 'User already exists with this email' });
        }

        // Plan-based Staff Account Limit
        const tenant = await Tenant.findById(tenantId);
        const plan = tenant?.planType || 'free';
        const staffAccountsCount = await User.countDocuments({ tenantId, role: 'staff' });

        if (plan === 'free' && staffAccountsCount >= 0) {
            return res.status(403).json({ message: 'Free Plan limit reached! You can only manage 0 staff accounts. Please upgrade.' });
        }
        if (plan === 'basic' && staffAccountsCount >= 1) {
            return res.status(403).json({ message: 'Basic Plan limit reached! You can only manage up to 1 staff account. Please upgrade.' });
        }
        if (plan === 'business' && staffAccountsCount >= 5) {
            return res.status(403).json({ message: 'Business Plan limit reached! You can only manage up to 5 staff accounts.' });
        }

        const user = await User.create({
            name,
            email: normalizedEmail,
            password,
            role: 'staff',
            tenantId,
            permissions: permissions || undefined
        });

        res.status(201).json({
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            tenantId: user.tenantId,
            permissions: user.permissions
        });
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Update a staff user account (name, email, password, permissions)
// @route   PUT /api/auth/staff/:id
// @access  Private (Owner Only)
export const updateStaffUser = async (req: AuthRequest, res: Response) => {
    const { name, email, password, permissions } = req.body;
    try {
        const user = await User.findOne({ 
            _id: req.params.id, 
            tenantId: req.tenantId,
            role: 'staff'
        });

        if (!user) {
            return res.status(404).json({ message: 'Staff user not found' });
        }

        if (name) user.name = name;
        const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
        if (normalizedEmail && normalizedEmail !== user.email) {
            const emailExists = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } });
            if (emailExists) {
                return res.status(400).json({ message: 'Email is already taken by another account' });
            }
            user.email = normalizedEmail;
        }
        if (password) {
            user.password = password; // Trigger mongoose pre-save hash
        }
        if (permissions !== undefined) {
            user.permissions = permissions;
            user.markModified('permissions');
        }

        await user.save();

        const updatedUser = await User.findById(user._id).select('-password');
        res.json(updatedUser);
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Get all staff users for a tenant
// @route   GET /api/auth/staff
// @access  Private (Owner/Accountant)
export const getStaffUsers = async (req: AuthRequest, res: Response) => {
    try {
        const staffUsers = await User.find({ 
            tenantId: req.tenantId, 
            role: 'staff' 
        }).select('-password');
        
        res.json(staffUsers);
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};

// @desc    Delete a staff user account
// @route   DELETE /api/auth/staff/:id
// @access  Private (Owner Only)
export const deleteStaffUser = async (req: AuthRequest, res: Response) => {
    try {
        const user = await User.findOne({ 
            _id: req.params.id, 
            tenantId: req.tenantId,
            role: 'staff'
        });

        if (!user) {
            return res.status(404).json({ message: 'Staff user not found' });
        }

        await User.deleteOne({ _id: user._id });
        res.json({ message: 'Staff user deleted successfully' });
    } catch (error: any) {
        res.status(500).json({ message: error.message });
    }
};
