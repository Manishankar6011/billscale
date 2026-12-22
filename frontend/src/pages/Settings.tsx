import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { NavLink, useNavigate } from 'react-router-dom';
import { User, Building2, Phone, MapPin, Save, ShieldCheck, Crown, ArrowRight, Upload, Image, Mail, Pen, X, AlertCircle, Loader2, MessageSquare, MessageCircle, Bug, Lightbulb, Trash2, AlertTriangle, Users, Plus, Link, ExternalLink, Globe, Settings as SettingsIcon, ChevronRight, KeyRound, CheckSquare, Square, Box, Receipt, ShoppingCart, UserRound, Sparkles, BarChart3, Wallet, CalendarCheck, Check, Instagram, Facebook, Twitter, Youtube, Share2, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { canUseFeature } from '../utils/planLimits';
import { Lock, CreditCard, Eye, EyeOff } from 'lucide-react';
import { cn } from '../lib/utils';
import { DEFAULT_STAFF_PERMISSIONS, type StaffPermissions } from '../types';
import { buildWhatsAppBillMessage } from '../utils/whatsapp';

const SOCIAL_PLATFORMS = [
    {
        id: 'whatsapp',
        label: 'WhatsApp',
        desc: 'Chat, Channel or Group link',
        placeholder: 'e.g. 9876543210 or https://chat.whatsapp.com/...',
        icon: MessageCircle,
        color: 'text-emerald-600',
        bg: 'bg-emerald-50',
        ring: 'focus:ring-emerald-500/20 focus:border-emerald-500',
    },
    {
        id: 'instagram',
        label: 'Instagram',
        desc: 'Profile handle or link',
        placeholder: 'e.g. @yourshop or instagram.com/yourshop',
        icon: Instagram,
        color: 'text-pink-600',
        bg: 'bg-pink-50',
        ring: 'focus:ring-pink-500/20 focus:border-pink-500',
    },
    {
        id: 'facebook',
        label: 'Facebook',
        desc: 'Page or profile link',
        placeholder: 'e.g. facebook.com/yourshop',
        icon: Facebook,
        color: 'text-blue-600',
        bg: 'bg-blue-50',
        ring: 'focus:ring-blue-500/20 focus:border-blue-500',
    },
    {
        id: 'website',
        label: 'Website / Store',
        desc: 'Online store or website link',
        placeholder: 'e.g. https://yourbusiness.com',
        icon: Globe,
        color: 'text-teal-600',
        bg: 'bg-teal-50',
        ring: 'focus:ring-teal-500/20 focus:border-teal-500',
    },
    {
        id: 'googleReview',
        label: 'Google Review',
        desc: 'Customer review or Maps link',
        placeholder: 'e.g. https://g.page/r/your-shop/review',
        icon: Star,
        color: 'text-amber-500',
        bg: 'bg-amber-50',
        ring: 'focus:ring-amber-500/20 focus:border-amber-500',
    },
    {
        id: 'youtube',
        label: 'YouTube',
        desc: 'Channel link or handle',
        placeholder: 'e.g. youtube.com/@yourshop',
        icon: Youtube,
        color: 'text-red-600',
        bg: 'bg-red-50',
        ring: 'focus:ring-red-500/20 focus:border-red-500',
    },
    {
        id: 'twitter',
        label: 'Twitter / X',
        desc: 'Profile handle or link',
        placeholder: 'e.g. @yourshop or x.com/yourshop',
        icon: Twitter,
        color: 'text-slate-800',
        bg: 'bg-slate-100',
        ring: 'focus:ring-slate-500/20 focus:border-slate-500',
    },
] as const;

const Settings = () => {
    const { t, i18n } = useTranslation();
    const { user, setUser, logout } = useAuth();
    const { showToast } = useToast();
    const queryClient = useQueryClient();
    const navigate = useNavigate();

    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

    const { data: profile, isLoading: loading } = useQuery({
        queryKey: ['profile'],
        queryFn: async () => {
            const res = await axios.get('/api/auth/profile');
            return res.data;
        },
        enabled: !!user
    });

    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState<'logo' | 'signature' | null>(null);
    const [formData, setFormData] = useState({
        name: '',
        companyName: '',
        address: '',
        phone: '',
        billingEmail: '',
        billingAddress: '',
        logoUrl: '',
        signature: '',
        upiId: '',
        slug: '',
        gstin: '',
        pan: '',
        stateName: '',
        stateCode: '',
        invoiceFormat: 'modern' as 'modern' | 'gst',
        enableInventoryImageUpload: false,
        socialLinks: {
            whatsapp: '',
            instagram: '',
            facebook: '',
            twitter: '',
            youtube: '',
            website: '',
            googleReview: '',
        }
    });

    const [enabledSocials, setEnabledSocials] = useState<Record<string, boolean>>({});

    const toggleSocialPlatform = (id: string) => {
        setEnabledSocials(prev => {
            const nextVal = !prev[id];
            if (!nextVal) {
                setFormData(f => ({
                    ...f,
                    socialLinks: { ...f.socialLinks, [id]: '' }
                }));
            }
            return { ...prev, [id]: nextVal };
        });
    };

    const logoInputRef = useRef<HTMLInputElement>(null);
    const sigInputRef = useRef<HTMLInputElement>(null);
    
    // Staff Management State
    const [showStaffModal, setShowStaffModal] = useState(false);
    const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
    const [staffFormData, setStaffFormData] = useState({
        name: '',
        email: '',
        password: '',
        permissions: JSON.parse(JSON.stringify(DEFAULT_STAFF_PERMISSIONS)) as StaffPermissions
    });
    const [creatingStaff, setCreatingStaff] = useState(false);

    // Custom Domain State
    const [customDomainInput, setCustomDomainInput] = useState('');
    const [customDomainStatus, setCustomDomainStatus] = useState<'pending' | 'active' | 'failed' | ''>('');
    const [savedCustomDomain, setSavedCustomDomain] = useState('');
    const [domainSaving, setDomainSaving] = useState(false);
    const [domainVerifying, setDomainVerifying] = useState(false);
    const [domainRemoving, setDomainRemoving] = useState(false);

    // Payment Gateway State (Razorpay)
    const [razorpayKeyId, setRazorpayKeyId] = useState('');
    const [razorpayKeySecret, setRazorpayKeySecret] = useState('');
    const [showKeySecret, setShowKeySecret] = useState(false);
    const [gatewaySaving, setGatewaySaving] = useState(false);
    const [gatewayStatus, setGatewayStatus] = useState<{ provider: string; keyId: string; isActive: boolean }>({
        provider: 'none',
        keyId: '',
        isActive: false
    });

    const { data: staffUsers = [], refetch: refetchStaff } = useQuery({
        queryKey: ['staff-users'],
        queryFn: async () => {
            const res = await axios.get('/api/auth/staff');
            return res.data;
        },
        enabled: user?.role === 'owner'
    });

    useEffect(() => {
        if (profile) {
            setFormData({
                name: profile.name || '',
                companyName: profile.tenantId?.companyName || '',
                address: profile.tenantId?.address || '',
                phone: profile.tenantId?.phone || '',
                billingEmail: profile.tenantId?.billingEmail || '',
                billingAddress: profile.tenantId?.billingAddress || '',
                logoUrl: profile.tenantId?.logoUrl || '',
                signature: profile.tenantId?.signature || '',
                upiId: profile.tenantId?.upiId || '',
                slug: profile.tenantId?.slug || '',
                gstin: profile.tenantId?.gstin || '',
                pan: profile.tenantId?.pan || '',
                stateName: profile.tenantId?.stateName || '',
                stateCode: profile.tenantId?.stateCode || '',
                invoiceFormat: profile.tenantId?.invoiceFormat || 'modern',
                enableInventoryImageUpload: profile.tenantId?.enableInventoryImageUpload || false,
                socialLinks: {
                    whatsapp: profile.tenantId?.socialLinks?.whatsapp || '',
                    instagram: profile.tenantId?.socialLinks?.instagram || '',
                    facebook: profile.tenantId?.socialLinks?.facebook || '',
                    twitter: profile.tenantId?.socialLinks?.twitter || '',
                    youtube: profile.tenantId?.socialLinks?.youtube || '',
                    website: profile.tenantId?.socialLinks?.website || '',
                    googleReview: profile.tenantId?.socialLinks?.googleReview || '',
                }
            });

            const sl = profile.tenantId?.socialLinks || {};
            setEnabledSocials({
                whatsapp: Boolean(sl.whatsapp?.trim()),
                instagram: Boolean(sl.instagram?.trim()),
                facebook: Boolean(sl.facebook?.trim()),
                website: Boolean(sl.website?.trim()),
                googleReview: Boolean(sl.googleReview?.trim()),
                youtube: Boolean(sl.youtube?.trim()),
                twitter: Boolean(sl.twitter?.trim()),
            });
            // Load saved custom domain info
            setSavedCustomDomain(profile.tenantId?.customDomain || '');
            setCustomDomainInput(profile.tenantId?.customDomain || '');
            setCustomDomainStatus(profile.tenantId?.customDomainStatus || '');

            // Load saved payment gateway info
            if (profile.tenantId?.paymentGateway) {
                const gw = profile.tenantId.paymentGateway;
                setGatewayStatus({
                    provider: gw.provider || 'none',
                    keyId: gw.keyId || '',
                    isActive: Boolean(gw.isActive && gw.keyId)
                });
                if (gw.keyId) setRazorpayKeyId(gw.keyId);
            }
        }
    }, [profile]);

    const handleSaveGateway = async () => {
        if (!razorpayKeyId.trim()) {
            showToast('Razorpay Key ID is required', 'error');
            return;
        }
        if (!gatewayStatus.isActive && !razorpayKeySecret.trim()) {
            showToast('Razorpay Key Secret is required', 'error');
            return;
        }
        setGatewaySaving(true);
        try {
            const res = await axios.post('/api/settings/payment-gateway', {
                provider: 'razorpay',
                keyId: razorpayKeyId.trim(),
                keySecret: razorpayKeySecret.trim()
            }, {
                headers: { Authorization: `Bearer ${user?.token}` }
            });
            setGatewayStatus(res.data.gateway);
            setRazorpayKeySecret('');
            showToast(res.data.message || 'Payment gateway connected!', 'success');
        } catch (err: any) {
            showToast(err.response?.data?.message || 'Failed to connect payment gateway', 'error');
        } finally {
            setGatewaySaving(false);
        }
    };

    const handleDisconnectGateway = async () => {
        if (!window.confirm('Are you sure you want to disconnect Razorpay? Customers will not be able to pay online.')) return;
        setGatewaySaving(true);
        try {
            await axios.post('/api/settings/payment-gateway/disconnect', {}, {
                headers: { Authorization: `Bearer ${user?.token}` }
            });
            setGatewayStatus({ provider: 'none', keyId: '', isActive: false });
            setRazorpayKeySecret('');
            showToast('Payment gateway disconnected', 'info');
        } catch (err: any) {
            showToast(err.response?.data?.message || 'Failed to disconnect gateway', 'error');
        } finally {
            setGatewaySaving(false);
        }
    };

    const handleSaveCustomDomain = async () => {
        if (!customDomainInput.trim()) return;
        setDomainSaving(true);
        try {
            const res = await axios.post('/api/catalog/custom-domain/save', { domain: customDomainInput.trim() });
            setSavedCustomDomain(res.data.customDomain);
            setCustomDomainStatus('pending');
            showToast('Domain saved! Now add the CNAME record and verify.', 'success');
        } catch (err: any) {
            showToast(err.response?.data?.message || 'Failed to save domain', 'error');
        } finally {
            setDomainSaving(false);
        }
    };

    const handleVerifyCustomDomain = async () => {
        setDomainVerifying(true);
        try {
            const res = await axios.post('/api/catalog/custom-domain/verify');
            setCustomDomainStatus('active');
            showToast(res.data.message, 'success');
        } catch (err: any) {
            setCustomDomainStatus('failed');
            showToast(err.response?.data?.message || 'Verification failed', 'error');
        } finally {
            setDomainVerifying(false);
        }
    };

    const handleRemoveCustomDomain = async () => {
        if (!window.confirm('Are you sure you want to remove your custom domain?')) return;
        setDomainRemoving(true);
        try {
            await axios.delete('/api/catalog/custom-domain/remove');
            setSavedCustomDomain('');
            setCustomDomainInput('');
            setCustomDomainStatus('');
            showToast('Custom domain removed successfully.', 'success');
        } catch (err: any) {
            showToast(err.response?.data?.message || 'Failed to remove domain', 'error');
        } finally {
            setDomainRemoving(false);
        }
    };

    const uploadToCloudinary = async (file: File, field: 'logoUrl' | 'signature') => {
        const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
        const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

        if (!cloudName || !uploadPreset) {
            showToast('Cloudinary is not configured on the frontend. Please add VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET to .env', 'error');
            return;
        }

        setUploading(field === 'logoUrl' ? 'logo' : 'signature');
        
        const formData = new FormData();
        formData.append('file', file);
        formData.append('upload_preset', uploadPreset);

        try {
            const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
                method: 'POST',
                body: formData
            });
            const data = await res.json();
            
            if (data.secure_url) {
                setFormData(prev => ({ ...prev, [field]: data.secure_url }));
                showToast(`${field === 'logoUrl' ? 'Logo' : 'Signature'} uploaded to cloud`, 'success');
            } else {
                throw new Error(data.error?.message || 'Upload failed');
            }
        } catch (error: any) {
            showToast(error.message || 'Upload failed', 'error');
        } finally {
            setUploading(null);
        }
    };

    const updateMutation = useMutation({
        mutationFn: async (data: any) => {
            return axios.put('/api/auth/profile', data);
        },
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ['profile'] });
            setUser(res.data);
            showToast('Settings updated successfully!', 'success');
        },
        onError: (err: any) => {
            showToast(err.response?.data?.message || 'Failed to update settings', 'error');
        },
        onSettled: () => {
            setSaving(false);
        }
    });

    const handleSubmit = async (e?: React.FormEvent) => {
        e?.preventDefault();
        setSaving(true);
        updateMutation.mutate(formData);
    };

    const deleteMutation = useMutation({
        mutationFn: async () => {
            return axios.delete('/api/auth/account');
        },
        onSuccess: () => {
            setIsDeleteModalOpen(false);
            showToast('Account deleted successfully', 'success');
            logout();
        },
        onError: (err: any) => {
            showToast(err.response?.data?.message || 'Failed to delete account', 'error');
            setIsDeleteModalOpen(false);
        }
    });

    const handleDeleteAccount = () => {
        deleteMutation.mutate();
    };

    const handleOpenAddStaff = () => {
        const currentCount = staffUsers.length;
        const plan = user?.planType || 'free';
        if (plan === 'free') { navigate('/dashboard/pricing'); return; }
        if (plan === 'basic' && currentCount >= 1) { navigate('/dashboard/pricing'); return; }
        if (plan === 'business' && currentCount >= 5) { return; }
        setEditingStaffId(null);
        setStaffFormData({
            name: '',
            email: '',
            password: '',
            permissions: JSON.parse(JSON.stringify(DEFAULT_STAFF_PERMISSIONS))
        });
        setShowStaffModal(true);
    };

    const handleOpenEditStaff = (staff: any) => {
        setEditingStaffId(staff._id);
        const basePerms: StaffPermissions = JSON.parse(JSON.stringify(DEFAULT_STAFF_PERMISSIONS));
        if (staff.permissions && typeof staff.permissions === 'object') {
            Object.keys(basePerms).forEach((mod) => {
                if (staff.permissions[mod]) {
                    basePerms[mod] = {
                        ...(basePerms[mod] || {}),
                        ...staff.permissions[mod]
                    };
                }
            });
        }
        setStaffFormData({
            name: staff.name || '',
            email: staff.email || '',
            password: '',
            permissions: basePerms
        });
        setShowStaffModal(true);
    };

    const togglePermission = (module: string, action: string) => {
        setStaffFormData(prev => {
            const currentModule = prev.permissions[module] || {};
            const currentValue = Boolean(currentModule[action]);
            const updatedModule = { ...currentModule, [action]: !currentValue };
            
            // If turning on any sub-action, automatically turn on 'view'
            if (!currentValue && action !== 'view') {
                updatedModule.view = true;
            }
            
            // If turning off 'view', also turn off all actions in this module
            if (currentValue && action === 'view') {
                Object.keys(updatedModule).forEach(k => {
                    updatedModule[k] = false;
                });
            }

            return {
                ...prev,
                permissions: {
                    ...prev.permissions,
                    [module]: updatedModule
                }
            };
        });
    };

    const applyPreset = (preset: 'cashier' | 'inventory' | 'manager' | 'viewOnly') => {
        let newPerms: StaffPermissions = JSON.parse(JSON.stringify(DEFAULT_STAFF_PERMISSIONS));
        if (preset === 'cashier') {
            newPerms = {
                dashboard: { view: true },
                inventory: { view: true, create: false, edit: false, delete: false },
                sales: { view: true, create: true, edit: false, delete: false, viewProfit: false, editInvoiceDate: false },
                purchases: { view: false, create: false, edit: false, delete: false },
                customers: { view: true, create: true, edit: false, delete: false },
                staff: { view: false, create: false, edit: false, delete: false },
                attendance: { view: false, edit: false },
                salary: { view: false, pay: false },
                ledger: { view: false },
                reports: { view: false },
                settings: { view: false },
            };
        } else if (preset === 'inventory') {
            newPerms = {
                dashboard: { view: true },
                inventory: { view: true, create: true, edit: true, delete: false },
                sales: { view: true, create: false, edit: false, delete: false, viewProfit: false, editInvoiceDate: false },
                purchases: { view: true, create: true, edit: true, delete: false },
                customers: { view: false, create: false, edit: false, delete: false },
                staff: { view: false, create: false, edit: false, delete: false },
                attendance: { view: false, edit: false },
                salary: { view: false, pay: false },
                ledger: { view: false },
                reports: { view: false },
                settings: { view: false },
            };
        } else if (preset === 'manager') {
            newPerms = {
                dashboard: { view: true },
                inventory: { view: true, create: true, edit: true, delete: true },
                sales: { view: true, create: true, edit: true, delete: true, viewProfit: true, editInvoiceDate: true },
                purchases: { view: true, create: true, edit: true, delete: true },
                customers: { view: true, create: true, edit: true, delete: true },
                staff: { view: true, create: true, edit: true, delete: false },
                attendance: { view: true, edit: true },
                salary: { view: true, pay: true },
                ledger: { view: true },
                reports: { view: true },
                settings: { view: false },
            };
        } else if (preset === 'viewOnly') {
            newPerms = {
                dashboard: { view: true },
                inventory: { view: true, create: false, edit: false, delete: false },
                sales: { view: true, create: false, edit: false, delete: false, viewProfit: false, editInvoiceDate: false },
                purchases: { view: true, create: false, edit: false, delete: false },
                customers: { view: true, create: false, edit: false, delete: false },
                staff: { view: false, create: false, edit: false, delete: false },
                attendance: { view: false, edit: false },
                salary: { view: false, pay: false },
                ledger: { view: false },
                reports: { view: false },
                settings: { view: false },
            };
        }
        setStaffFormData(prev => ({ ...prev, permissions: newPerms }));
    };

    const handleCreateStaff = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreatingStaff(true);
        try {
            if (editingStaffId) {
                const payload: any = {
                    name: staffFormData.name,
                    email: staffFormData.email,
                    permissions: staffFormData.permissions
                };
                if (staffFormData.password.trim()) {
                    payload.password = staffFormData.password;
                }
                await axios.put(`/api/auth/staff/${editingStaffId}`, payload);
                showToast('Staff permissions updated successfully', 'success');
            } else {
                await axios.post('/api/auth/staff', staffFormData);
                showToast('Staff account created successfully', 'success');
            }
            setShowStaffModal(false);
            setEditingStaffId(null);
            refetchStaff();
        } catch (err: any) {
            showToast(err.response?.data?.message || 'Failed to save staff account', 'error');
        } finally {
            setCreatingStaff(false);
        }
    };

    const handleDeleteStaff = async (id: string) => {
        if (!window.confirm('Are you sure you want to delete this staff account?')) return;
        try {
            await axios.delete(`/api/auth/staff/${id}`);
            showToast('Staff account deleted successfully', 'success');
            refetchStaff();
        } catch (err: any) {
            showToast(err.response?.data?.message || 'Failed to delete staff account', 'error');
        }
    };

    const tabs = [
        { id: 'account', label: t('settings.personnel'), icon: User, color: 'bg-indigo-500' },
        { id: 'business', label: t('settings.organization'), icon: Building2, color: 'bg-emerald-500' },
        { id: 'billing', label: 'GST & Subscription', icon: ShieldCheck, color: 'bg-blue-500' },
        { id: 'staff', label: 'Staff Logins', icon: Users, color: 'bg-purple-500', ownerOnly: true },
        { id: 'catalog', label: 'Digital Catalog', icon: Globe, color: 'bg-teal-500', ownerOnly: true },
        { id: 'system', label: 'Preferences', icon: Save, color: 'bg-orange-500' },
        { id: 'support', label: 'Support', icon: MessageSquare, color: 'bg-rose-500' },
        { id: 'danger', label: 'Danger Zone', icon: AlertTriangle, color: 'bg-red-500', ownerOnly: true },
    ];

    const [activeTab, setActiveTab] = useState('account');

    if (loading) return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
            <div className="w-12 h-12 border-4 border-navy-100 border-t-accent-600 rounded-full animate-spin"></div>
            <p className="text-navy-700 font-black uppercase tracking-widest text-xs">{t('common.loading')}</p>
        </div>
    );

    return (
        <div className="mx-auto pb-20 animate-in fade-in duration-500 w-full min-w-0">
            {/* Header */}
            <div className="w-full flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5 md:mb-8 bg-white p-4 sm:p-5 md:p-7 rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm">
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 md:w-14 md:h-14 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-lg shadow-navy-950/20 shrink-0">
                        <SettingsIcon className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-navy-900 tracking-tight leading-none mb-1 truncate">{t('settings.title')}</h1>
                        <p className="text-slate-500 font-bold uppercase tracking-widest text-[9px] md:text-[10px] flex items-center gap-1.5 sm:gap-2">
                            <ShieldCheck size={12} className="text-accent-600 shrink-0" />
                            <span className="truncate">{t('settings.identity_org_management')}</span>
                        </p>
                    </div>
                </div>

                <button 
                    onClick={() => handleSubmit()} 
                    disabled={saving} 
                    className="w-full md:w-auto bg-accent-600 hover:bg-accent-700 text-white px-6 md:px-9 py-3 sm:py-3.5 text-[11px] font-black uppercase tracking-widest shadow-lg shadow-accent-600/20 flex items-center justify-center gap-2.5 rounded-2xl active:scale-[0.98] transition-all group shrink-0"
                >
                    {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} className="group-hover:scale-110 transition-transform" />}
                    {t('common.save')}
                </button>
            </div>

            <div className="flex flex-col lg:flex-row gap-5 md:gap-8 items-start w-full">
                <div className="w-full lg:w-72 shrink-0 bg-white border border-slate-200/80 shadow-sm rounded-2xl sm:rounded-3xl p-2 md:p-3 lg:sticky lg:top-24 z-30 overflow-hidden">
                    <nav className="flex flex-row lg:flex-col overflow-x-auto lg:overflow-x-visible p-1 gap-1.5 custom-horizontal-scrollbar w-full">
                        {tabs.filter(t => !t.ownerOnly || user?.role === 'owner').map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    "flex items-center gap-2.5 lg:gap-3 px-3 py-2 lg:px-4 lg:py-3 rounded-xl lg:rounded-2xl text-left transition-all duration-200 group whitespace-nowrap lg:whitespace-normal shrink-0 lg:shrink",
                                    activeTab === tab.id 
                                        ? "bg-navy-900 text-white shadow-md shadow-navy-950/15" 
                                        : "text-slate-600 hover:bg-navy-50 hover:text-navy-900"
                                )}
                            >
                                <div className={cn(
                                    "w-7 h-7 lg:w-8 lg:h-8 rounded-lg lg:rounded-xl flex items-center justify-center transition-colors shrink-0",
                                    activeTab === tab.id ? "bg-white/10 text-accent-400" : "bg-navy-50 text-navy-700 group-hover:bg-white"
                                )}>
                                    <tab.icon size={15} />
                                </div>
                                <span className="font-black uppercase tracking-widest text-[10px]">{tab.label}</span>
                                {activeTab === tab.id && <ChevronRight size={14} className="ml-auto text-accent-400 hidden lg:block" />}
                            </button>
                        ))}
                    </nav>
                </div>

                <div className="flex-1 w-full min-w-0">
                    <div className="p-4 sm:p-6 md:p-10 bg-white border border-slate-200/80 shadow-sm rounded-2xl sm:rounded-3xl min-h-[420px] md:min-h-[600px]">
                        {activeTab === 'account' && (
                            <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
                                <div className="flex items-center gap-3.5 sm:gap-4 border-b border-slate-100 pb-4 sm:pb-5">
                                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                                        <User size={22} />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-lg sm:text-xl font-black text-navy-900 tracking-tight uppercase">{t('settings.personnel')}</h3>
                                        <p className="text-xs text-slate-500 font-medium">Manage your personal identity and security</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2.5">
                                        <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">{t('common.name')}</label>
                                        <div className="relative group">
                                            <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-accent-600 transition-colors w-4 h-4" />
                                            <input 
                                                type="text" 
                                                className="pl-12 py-3.5 font-bold bg-surface border border-slate-200 text-navy-900 transition-all focus:border-navy-700 focus:bg-white rounded-2xl w-full outline-none" 
                                                value={formData.name} 
                                                onChange={(e) => setFormData({...formData, name: e.target.value})} 
                                                required 
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2.5">
                                        <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">{t('common.email')}</label>
                                        <div className="relative">
                                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                                            <input 
                                                type="email" 
                                                className="pl-12 py-3.5 font-bold bg-slate-100 border border-slate-200 text-slate-500 cursor-not-allowed rounded-2xl w-full outline-none" 
                                                value={user?.email} 
                                                disabled 
                                            />
                                        </div>
                                        <p className="text-[10px] text-slate-400 font-bold ml-1 flex items-center gap-1">
                                            <ShieldCheck size={11} className="text-emerald-600" />
                                            {t('settings.email_security_msg')}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'business' && (
                            <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
                                <div className="flex items-center gap-3.5 sm:gap-4 border-b border-slate-100 pb-4 sm:pb-5">
                                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                                        <Building2 size={22} />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-lg sm:text-xl font-black text-navy-900 tracking-tight uppercase">{t('settings.organization')}</h3>
                                        <p className="text-xs text-slate-500 font-medium">Configure your business branding and contact info</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
                                    <div className="space-y-6">
                                        <div className="space-y-2.5">
                                            <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">{t('settings.company_logo')}</label>
                                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-5 p-4 sm:p-5 bg-surface rounded-2xl border border-dashed border-slate-300 group/upload relative">
                                                {formData.logoUrl ? (
                                                    <div className="relative shrink-0 mx-auto sm:mx-0 w-fit">
                                                        <img src={formData.logoUrl} alt="Logo" className="w-24 h-24 object-contain rounded-2xl bg-white p-2 shadow-sm border border-slate-100" />
                                                        <button 
                                                            type="button" 
                                                            onClick={() => setFormData(f => ({ ...f, logoUrl: '' }))} 
                                                            className="absolute -top-2.5 -right-2.5 w-8 h-8 bg-white text-rose-500 rounded-full flex items-center justify-center shadow-lg hover:bg-rose-500 hover:text-white transition-all active:scale-90"
                                                        >
                                                            <X size={16} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-slate-200 bg-white flex items-center justify-center shrink-0 mx-auto sm:mx-0">
                                                        <Image size={32} className="text-slate-300" />
                                                    </div>
                                                )}
                                                <div className="flex-1 min-w-0">
                                                    <button 
                                                        type="button" 
                                                        onClick={() => logoInputRef.current?.click()} 
                                                        disabled={!!uploading}
                                                        className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-navy-900 hover:bg-accent-600 text-white rounded-xl font-black uppercase tracking-widest text-[10px] shadow-sm transition-all active:scale-95 disabled:opacity-50"
                                                    >
                                                        {uploading === 'logo' ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} 
                                                        {uploading === 'logo' ? 'Wait...' : 'Pick Logo'}
                                                    </button>
                                                    <p className="text-[9px] text-slate-400 mt-3 font-medium text-center">PNG/JPG under 5MB</p>
                                                    <input ref={logoInputRef} type="file" className="hidden" accept="image/*" onChange={(e) => {
                                                        const file = e.target.files?.[0];
                                                        if (file) uploadToCloudinary(file, 'logoUrl'); 
                                                    }} />
                                                </div>
                                            </div>
                                        </div>

                                        <div className="space-y-2.5">
                                            <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">{t('settings.digital_signature')}</label>
                                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-5 p-4 sm:p-5 bg-surface rounded-2xl border border-dashed border-slate-300">
                                                {formData.signature ? (
                                                    <div className="relative shrink-0 mx-auto sm:mx-0 w-fit">
                                                        <img src={formData.signature} alt="Signature" className="h-16 w-32 object-contain rounded-2xl bg-white px-2 shadow-sm border border-slate-100" />
                                                        <button 
                                                            type="button" 
                                                            onClick={() => setFormData(f => ({ ...f, signature: '' }))} 
                                                            className="absolute -top-2.5 -right-2.5 w-8 h-8 bg-white text-rose-500 rounded-full flex items-center justify-center shadow-lg hover:bg-rose-500 hover:text-white transition-all active:scale-90"
                                                        >
                                                            <X size={16} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="h-16 w-32 rounded-2xl border-2 border-dashed border-slate-200 bg-white flex items-center justify-center shrink-0 mx-auto sm:mx-0">
                                                        <Pen size={24} className="text-slate-300" />
                                                    </div>
                                                )}
                                                <div className="flex-1 min-w-0">
                                                    <button 
                                                        type="button" 
                                                        onClick={() => sigInputRef.current?.click()} 
                                                        disabled={!!uploading}
                                                        className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-navy-900 hover:bg-accent-600 text-white rounded-xl font-black uppercase tracking-widest text-[10px] shadow-sm transition-all active:scale-95 disabled:opacity-50"
                                                    >
                                                        {uploading === 'signature' ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                                                        {uploading === 'signature' ? 'Wait...' : 'Pick Signature'}
                                                    </button>
                                                    <input ref={sigInputRef} type="file" className="hidden" accept="image/*" onChange={(e) => {
                                                        const file = e.target.files?.[0];
                                                        if (file) uploadToCloudinary(file, 'signature'); 
                                                    }} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-5">
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">{t('settings.company_reg_name')}</label>
                                            <div className="relative group">
                                                <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-accent-600 transition-colors w-4 h-4" />
                                                <input 
                                                    type="text" 
                                                    className="pl-12 py-3.5 font-bold bg-surface border border-slate-200 text-navy-900 focus:border-navy-700 focus:bg-white rounded-2xl w-full transition-all outline-none" 
                                                    value={formData.companyName} 
                                                    onChange={(e) => setFormData({...formData, companyName: e.target.value})} 
                                                    required 
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">{t('common.phone')}</label>
                                            <div className="relative group">
                                                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-accent-600 transition-colors w-4 h-4" />
                                                <input 
                                                    type="tel" 
                                                    className="pl-12 py-3.5 font-bold bg-surface border border-slate-200 text-navy-900 focus:border-navy-700 focus:bg-white rounded-2xl w-full transition-all outline-none" 
                                                    value={formData.phone} 
                                                    onChange={(e) => setFormData({...formData, phone: e.target.value})} 
                                                    placeholder="e.g. 919876543210" 
                                                />
                                            </div>
                                            <p className="text-[10px] text-emerald-600 font-bold ml-1 flex items-center gap-1">
                                                <MessageSquare size={10} /> Used for WhatsApp Catalog orders.
                                            </p>
                                        </div>

                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">{t('settings.billing_address_label')}</label>
                                            <div className="relative group">
                                                <MapPin className="absolute left-4 top-4 text-slate-400 group-focus-within:text-accent-600 transition-colors w-4 h-4" />
                                                <textarea 
                                                    className="pl-12 py-3.5 font-bold bg-surface border border-slate-200 text-navy-900 focus:border-navy-700 focus:bg-white rounded-2xl w-full min-h-[96px] transition-all outline-none" 
                                                    value={formData.billingAddress} 
                                                    onChange={(e) => setFormData({...formData, billingAddress: e.target.value})} 
                                                    placeholder="Full shop address..." 
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">{t('settings.upi_id_label')}</label>
                                            <div className="relative group">
                                                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[10px] font-black text-navy-700">UPI</div>
                                                <input 
                                                    type="text" 
                                                    className="pl-14 py-3.5 font-bold bg-surface border border-slate-200 text-navy-900 focus:border-navy-700 focus:bg-white rounded-2xl w-full transition-all outline-none" 
                                                    value={formData.upiId} 
                                                    onChange={(e) => setFormData({...formData, upiId: e.target.value})} 
                                                    placeholder="yourname@bank" 
                                                />
                                            </div>
                                            <p className="text-[10px] text-slate-400 font-bold ml-1 italic">Used for dynamic QR codes on bills</p>
                                        </div>
                                    </div>
                                </div>

                                {/* Official Meta WhatsApp Automation Banner */}
                                {user?.role === 'owner' && (
                                    <div className="p-5 rounded-3xl bg-gradient-to-r from-emerald-900 to-navy-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
                                        <div className="flex items-start sm:items-center gap-3.5">
                                            <div className="w-11 h-11 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                                                <MessageCircle size={22} />
                                            </div>
                                            <div>
                                                <h4 className="text-sm font-black uppercase tracking-wider">
                                                    Official Meta WhatsApp Cloud API Automation
                                                </h4>
                                                <p className="text-xs text-emerald-100/90 mt-0.5">
                                                    Configure automated customer dues reminders &amp; daily sales/profit summaries
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => navigate('/dashboard/whatsapp')}
                                            className="px-5 py-3 bg-emerald-500 hover:bg-emerald-400 text-navy-950 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shrink-0 transition-all"
                                        >
                                            Open Command Center <ArrowRight size={15} />
                                        </button>
                                    </div>
                                )}

                                {/* Social Media Links for WhatsApp Bill Share */}
                                <div className="pt-8 border-t border-slate-100">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center shrink-0">
                                                <Share2 size={18} />
                                            </div>
                                            <div>
                                                <h4 className="text-base font-black text-navy-900 uppercase tracking-tight">
                                                    Social Media & WhatsApp Bill Share
                                                </h4>
                                                <p className="text-xs text-slate-500 font-medium">
                                                    Turn on the channels you want to share with customers on WhatsApp bills
                                                </p>
                                            </div>
                                        </div>
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 w-fit">
                                            <Sparkles size={12} /> WhatsApp Enabled
                                        </span>
                                    </div>

                                    {/* Clean Platform Cards with Toggle Switches */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {SOCIAL_PLATFORMS.map((platform) => {
                                            const isEnabled = Boolean(enabledSocials[platform.id]);
                                            const Icon = platform.icon;
                                            const currentValue = (formData.socialLinks as any)[platform.id] || '';

                                            return (
                                                <div
                                                    key={platform.id}
                                                    className={`p-4 rounded-2xl border transition-all duration-200 ${
                                                        isEnabled
                                                            ? 'bg-white border-slate-200 shadow-sm ring-1 ring-slate-100'
                                                            : 'bg-slate-50/50 border-slate-100 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-3">
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${platform.bg} ${platform.color}`}>
                                                                <Icon size={18} />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <span className="text-xs font-black text-slate-800 block truncate">
                                                                    {platform.label}
                                                                </span>
                                                                <span className="text-[10px] text-slate-400 font-medium block truncate">
                                                                    {platform.desc}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {/* Toggle Switch */}
                                                        <button
                                                            type="button"
                                                            role="switch"
                                                            aria-checked={isEnabled}
                                                            onClick={() => toggleSocialPlatform(platform.id)}
                                                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                                                isEnabled ? 'bg-accent-600' : 'bg-slate-200'
                                                            }`}
                                                            title={`Toggle ${platform.label}`}
                                                        >
                                                            <span
                                                                aria-hidden="true"
                                                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                                                    isEnabled ? 'translate-x-5' : 'translate-x-0'
                                                                }`}
                                                            />
                                                        </button>
                                                    </div>

                                                    {/* Expandable Input when Switch is ON */}
                                                    {isEnabled && (
                                                        <div className="mt-3 pt-3 border-t border-slate-100 animate-in fade-in slide-in-from-top-1 duration-200">
                                                            <input
                                                                type="text"
                                                                value={currentValue}
                                                                onChange={(e) =>
                                                                    setFormData({
                                                                        ...formData,
                                                                        socialLinks: {
                                                                            ...formData.socialLinks,
                                                                            [platform.id]: e.target.value,
                                                                        },
                                                                    })
                                                                }
                                                                placeholder={platform.placeholder}
                                                                className={`input py-2.5 px-3.5 font-bold bg-slate-50 border border-slate-200 focus:bg-white rounded-xl w-full text-xs transition-all outline-none ${platform.ring}`}
                                                                autoFocus={!currentValue}
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Real-time WhatsApp Message Preview */}
                                    <div className="mt-6 p-3.5 sm:p-5 bg-navy-50/70 rounded-2xl border border-navy-100">
                                        <div className="flex items-center gap-2 mb-2 text-navy-900 font-black text-xs uppercase tracking-wider">
                                            <MessageSquare size={14} className="text-accent-600 shrink-0" />
                                            WhatsApp Bill Share Message Preview
                                        </div>
                                        <p className="text-[11px] text-slate-500 font-medium mb-3">
                                            When you click "WhatsApp Share" on any bill, the message will include your enabled links like this:
                                        </p>
                                        <div className="bg-white p-3 sm:p-4 rounded-2xl border border-navy-100 shadow-sm text-xs font-mono whitespace-pre-wrap break-words [overflow-wrap:anywhere] overflow-x-auto text-navy-900 leading-relaxed">
                                            {buildWhatsAppBillMessage(
                                                {
                                                    customerName: 'Rahul Sharma',
                                                    invoiceNumber: 'INV-1024',
                                                    totalAmount: 1450,
                                                    _id: 'example_id',
                                                },
                                                formData.companyName || 'Your Store Name',
                                                `${window.location.origin}/public-invoice/example_id`,
                                                formData.socialLinks
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'billing' && (
                            <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
                                <div className="flex items-center gap-3.5 sm:gap-4 border-b border-slate-100 pb-4 sm:pb-5">
                                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                                        <ShieldCheck size={22} />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-lg sm:text-xl font-black text-navy-900 tracking-tight uppercase">GST & Subscription</h3>
                                        <p className="text-xs text-slate-500 font-medium">Manage tax identification and plan details</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">GSTIN</label>
                                        <input 
                                            type="text" 
                                            className="py-3.5 px-4 font-bold bg-surface border border-slate-200 text-navy-900 focus:border-navy-700 focus:bg-white rounded-2xl w-full transition-all outline-none" 
                                            value={formData.gstin} 
                                            onChange={(e) => setFormData({...formData, gstin: e.target.value.toUpperCase()})} 
                                            placeholder="27AAAAA0000A1Z5" 
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">PAN Number</label>
                                        <input 
                                            type="text" 
                                            className="py-3.5 px-4 font-bold bg-surface border border-slate-200 text-navy-900 focus:border-navy-700 focus:bg-white rounded-2xl w-full transition-all outline-none" 
                                            value={formData.pan} 
                                            onChange={(e) => setFormData({...formData, pan: e.target.value.toUpperCase()})} 
                                            placeholder="ABCDE1234F" 
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">State Name</label>
                                        <input 
                                            type="text" 
                                            className="py-3.5 px-4 font-bold bg-surface border border-slate-200 text-navy-900 focus:border-navy-700 focus:bg-white rounded-2xl w-full transition-all outline-none" 
                                            value={formData.stateName} 
                                            onChange={(e) => setFormData({...formData, stateName: e.target.value})} 
                                            placeholder="Bihar" 
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">State Code</label>
                                        <input 
                                            type="text" 
                                            className="py-3.5 px-4 font-bold bg-surface border border-slate-200 text-navy-900 focus:border-navy-700 focus:bg-white rounded-2xl w-full transition-all outline-none" 
                                            value={formData.stateCode} 
                                            onChange={(e) => setFormData({...formData, stateCode: e.target.value})} 
                                            placeholder="10" 
                                        />
                                    </div>
                                </div>

                                <div className="p-5 sm:p-8 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 rounded-2xl sm:rounded-3xl relative overflow-hidden group/plan shadow-xl shadow-navy-950/20">
                                    <div className="absolute top-0 right-0 p-8 text-white opacity-5 group-hover/plan:scale-110 transition-transform pointer-events-none">
                                        <Crown size={120} />
                                    </div>
                                    <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6">
                                        <div className="space-y-3">
                                            <div className="flex items-center gap-3">
                                                <div className="w-11 h-11 bg-white/10 rounded-2xl flex items-center justify-center backdrop-blur-md shrink-0">
                                                    <Crown className="text-accent-400" size={22} />
                                                </div>
                                                <h2 className="text-base sm:text-lg font-black text-white tracking-tight uppercase">Active Plan</h2>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                                                <span className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight">{user?.planType || 'Free'} Plan</span>
                                                <span className="px-3 py-1 bg-emerald-500/20 text-emerald-400 text-[10px] font-black uppercase tracking-widest rounded-full border border-emerald-500/25">Active</span>
                                            </div>
                                        </div>
                                        <NavLink to="/dashboard/pricing" className="w-full md:w-auto px-7 py-3.5 bg-accent-600 hover:bg-accent-500 text-white rounded-2xl font-black uppercase tracking-widest text-[11px] shadow-lg shadow-accent-600/25 transition-all flex items-center justify-center gap-2.5">
                                            Upgrade Plan <ArrowRight size={16} />
                                        </NavLink>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'staff' && (
                            <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
                                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 sm:pb-5">
                                    <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                                        <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                                            <Users size={22} />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-lg sm:text-xl font-black text-navy-900 tracking-tight uppercase">Staff Logins</h3>
                                            <p className="text-xs text-slate-500 font-medium">Create restricted accounts for your employees</p>
                                        </div>
                                    </div>
                                    <button 
                                        onClick={handleOpenAddStaff}
                                        className="w-full sm:w-auto px-6 py-3 bg-accent-600 text-white rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-accent-700 transition-all flex items-center justify-center gap-2 shadow-md shadow-accent-600/20 active:scale-95 shrink-0"
                                    >
                                        <Plus size={16} /> Add Staff
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    {staffUsers.length === 0 ? (
                                        <div className="col-span-full py-16 text-center bg-surface rounded-3xl border-2 border-dashed border-slate-200 flex flex-col items-center">
                                            <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center text-navy-300 border border-slate-100 mb-3">
                                                <Users size={28} />
                                            </div>
                                            <p className="text-slate-400 font-black uppercase tracking-widest text-[10px]">No staff accounts created yet</p>
                                        </div>
                                    ) : (
                                        staffUsers.map((s: any) => {
                                            const staffPerms = s.permissions && Object.keys(s.permissions).length > 0
                                                ? s.permissions
                                                : DEFAULT_STAFF_PERMISSIONS;
                                            const hasProfit = Boolean(staffPerms.sales?.viewProfit);
                                            const hasDateEdit = Boolean(staffPerms.sales?.editInvoiceDate);

                                            return (
                                                <div key={s._id} className="p-4 sm:p-5 bg-surface rounded-2xl flex flex-col justify-between group/item hover:bg-white hover:shadow-md transition-all border border-slate-200/80 gap-4 min-w-0">
                                                    <div className="flex items-start justify-between gap-2 min-w-0">
                                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                                            <div className="w-10 h-10 sm:w-11 sm:h-11 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center font-black shadow-sm shrink-0">
                                                                {s.name.charAt(0).toUpperCase()}
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <p className="font-black text-navy-900 uppercase tracking-tight truncate">{s.name}</p>
                                                                <p className="text-[10px] text-slate-500 font-bold tracking-wider flex items-center gap-1 min-w-0">
                                                                    <Mail size={10} className="shrink-0" />
                                                                    <span className="truncate">{s.email}</span>
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-1 shrink-0">
                                                            <button 
                                                                onClick={() => handleOpenEditStaff(s)}
                                                                className="p-2 text-navy-700 bg-navy-50 hover:bg-navy-900 hover:text-white rounded-xl transition-all active:scale-90"
                                                                title="Configure Permissions"
                                                            >
                                                                <KeyRound size={15} />
                                                            </button>
                                                            <button 
                                                                onClick={() => handleDeleteStaff(s._id)}
                                                                className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all active:scale-90"
                                                                title="Delete Account"
                                                            >
                                                                <Trash2 size={15} />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* Permissions Pills */}
                                                    <div className="pt-2.5 border-t border-slate-200/60 flex flex-wrap items-center gap-1.5">
                                                        {staffPerms.sales?.view && (
                                                            <span className="px-2.5 py-1 bg-navy-50 text-navy-800 text-[9px] font-black uppercase tracking-wider rounded-lg border border-navy-100 flex items-center gap-1">
                                                                <Receipt size={10} /> Sales {staffPerms.sales?.create ? '(Billing)' : ''}
                                                            </span>
                                                        )}
                                                        {staffPerms.inventory?.view && (
                                                            <span className="px-2.5 py-1 bg-navy-50 text-navy-800 text-[9px] font-black uppercase tracking-wider rounded-lg border border-navy-100 flex items-center gap-1">
                                                                <Box size={10} /> Inventory {staffPerms.inventory?.edit ? '(Edit)' : ''}
                                                            </span>
                                                        )}
                                                        {staffPerms.purchases?.view && (
                                                            <span className="px-2.5 py-1 bg-accent-50 text-accent-700 text-[9px] font-black uppercase tracking-wider rounded-lg border border-accent-100 flex items-center gap-1">
                                                                <ShoppingCart size={10} /> Purchases
                                                            </span>
                                                        )}
                                                        {staffPerms.customers?.view && (
                                                            <span className="px-2.5 py-1 bg-navy-50 text-navy-800 text-[9px] font-black uppercase tracking-wider rounded-lg border border-navy-100 flex items-center gap-1">
                                                                <UserRound size={10} /> Customers
                                                            </span>
                                                        )}
                                                        {hasProfit ? (
                                                            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-[9px] font-black uppercase tracking-wider rounded-lg border border-emerald-200 flex items-center gap-1">
                                                                ⭐ Profit View ON
                                                            </span>
                                                        ) : (
                                                            <span className="px-2.5 py-1 bg-slate-100 text-slate-400 text-[9px] font-bold uppercase tracking-wider rounded-lg">
                                                                Profit Hidden
                                                            </span>
                                                        )}
                                                        {hasDateEdit ? (
                                                            <span className="px-2.5 py-1 bg-navy-50 text-navy-800 text-[9px] font-black uppercase tracking-wider rounded-lg border border-navy-100 flex items-center gap-1">
                                                                📅 Date Edit ON
                                                            </span>
                                                        ) : (
                                                            <span className="px-2.5 py-1 bg-slate-100 text-slate-400 text-[9px] font-bold uppercase tracking-wider rounded-lg">
                                                                Date Locked
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>

                                <div className="p-4 sm:p-5 bg-navy-50/70 rounded-2xl border border-navy-100 flex items-start gap-3 sm:gap-4">
                                    <div className="p-2 bg-white rounded-xl text-accent-600 border border-navy-100 shadow-sm mt-0.5 shrink-0">
                                        <ShieldCheck size={18} />
                                    </div>
                                    <p className="text-[11px] text-navy-900/80 font-bold leading-relaxed">
                                        <span className="text-navy-900 block mb-1 uppercase tracking-widest text-[10px]">Granular Access Control:</span>
                                        You have full control over what each staff member sees and does. Click the key icon on any staff card to customize their tab visibility, editing permissions, or toggle the Net Profit card & margin metrics.
                                    </p>
                                </div>
                            </div>
                        )}

                        {activeTab === 'catalog' && (
                            <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
                                <div className="flex items-center gap-3.5 sm:gap-4 border-b border-slate-100 pb-4 sm:pb-5">
                                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                                        <Globe size={22} />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-lg sm:text-xl font-black text-navy-900 tracking-tight uppercase">Digital Catalog</h3>
                                        <p className="text-xs text-slate-500 font-medium">Launch your online storefront in seconds</p>
                                    </div>
                                </div>

                                {!canUseFeature(user?.planType || 'free', 'hasDigitalCatalog') ? (
                                    <div className="py-16 text-center flex flex-col items-center">
                                        <div className="w-20 h-20 bg-navy-900 text-accent-400 rounded-3xl flex items-center justify-center mb-6 shadow-xl shadow-navy-950/20">
                                            <Lock size={32} />
                                        </div>
                                        <h4 className="text-2xl font-black text-navy-900 tracking-tight uppercase mb-3">Feature Locked</h4>
                                        <p className="text-slate-500 text-sm font-medium max-w-sm mb-8 leading-relaxed">
                                            Digital Catalog and WhatsApp Ordering are premium features available in Basic & Business plans.
                                        </p>
                                        <button 
                                            onClick={() => navigate('/dashboard/pricing')}
                                            className="px-9 py-4 bg-accent-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-lg shadow-accent-600/25 hover:bg-accent-700 transition-all flex items-center gap-3 active:scale-95"
                                        >
                                            Upgrade Now <ArrowRight size={18} />
                                        </button>
                                    </div>
                                ) : (
                                    <div className="space-y-8">
                                        {/* ── Slug Section ── */}
                                        <div className="space-y-3">
                                            <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">Your Shop URL Slug</label>
                                            <div className="flex flex-col sm:flex-row items-stretch gap-2">
                                                <div className="bg-navy-50 px-5 py-3.5 rounded-2xl text-navy-800 font-black text-xs border border-navy-100 flex items-center">
                                                    billscale.in/catalog/
                                                </div>
                                                <input 
                                                    type="text"
                                                    className="flex-grow bg-surface border border-slate-200 rounded-2xl py-3.5 px-5 text-sm font-black text-navy-900 focus:border-navy-700 focus:bg-white transition-all outline-none"
                                                    placeholder="your-shop-name"
                                                    value={formData.slug}
                                                    onChange={(e) => setFormData({ ...formData, slug: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                                                />
                                            </div>
                                            <p className="text-[10px] text-slate-400 font-bold ml-1 italic">Use letters, numbers, and dashes only.</p>
                                        </div>

                                        {/* ── Public Store Link Card ── */}
                                        <div className="p-5 sm:p-7 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 rounded-2xl sm:rounded-3xl shadow-xl shadow-navy-950/20 relative overflow-hidden group/link">
                                            <div className="absolute -right-10 -bottom-10 p-12 text-white/5 opacity-20 group-hover/link:scale-110 transition-transform pointer-events-none">
                                                <ExternalLink size={160} />
                                            </div>
                                            <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 sm:gap-6">
                                                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                                                    <div className="p-3 sm:p-4 bg-white/10 rounded-2xl text-accent-400 backdrop-blur-md shrink-0">
                                                        <Link size={20} />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-[10px] font-black text-navy-200 uppercase tracking-widest mb-1">Your Public Store Link</p>
                                                        <p className="text-xs sm:text-sm font-bold text-white truncate">
                                                            {window.location.origin}/catalog/{formData.slug || 'your-slug'}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto shrink-0">
                                                    <button 
                                                        type="button"
                                                        onClick={() => {
                                                            navigator.clipboard.writeText(`${window.location.origin}/catalog/${formData.slug}`);
                                                            showToast('Link copied to clipboard!', 'success');
                                                        }}
                                                        className="flex-1 sm:flex-none px-5 py-3.5 bg-white/10 hover:bg-white/20 text-white rounded-xl font-black uppercase tracking-widest text-[10px] border border-white/10 transition-all flex items-center justify-center gap-2"
                                                    >
                                                        Copy Link
                                                    </button>
                                                    <a 
                                                        href={`/catalog/${formData.slug}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="flex-1 sm:flex-none px-6 py-3.5 bg-accent-600 hover:bg-accent-500 text-white rounded-xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-accent-600/25 transition-all flex items-center justify-center gap-2"
                                                    >
                                                        Visit <ExternalLink size={14} />
                                                    </a>
                                                </div>
                                            </div>
                                        </div>

                                        {/* ══════════════════════════════════════════════
                                             CUSTOM DOMAIN SECTION
                                        ══════════════════════════════════════════════ */}
                                        <div className="border-t border-slate-100 pt-8 space-y-5">
                                            <div className="flex items-center gap-3">
                                                <div className="w-9 h-9 bg-navy-900 text-accent-400 rounded-xl flex items-center justify-center">
                                                    <Globe size={16} />
                                                </div>
                                                <div>
                                                    <h4 className="text-sm font-black text-navy-900 uppercase tracking-tight">Custom Domain</h4>
                                                    <p className="text-[10px] text-slate-500 font-medium">Connect your own domain like <span className="font-black text-navy-900">shop.yourdomain.com</span></p>
                                                </div>
                                            </div>

                                            {/* Domain Input + Save */}
                                            <div className="space-y-2.5">
                                                <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">Your Domain</label>
                                                <div className="flex flex-col sm:flex-row gap-3">
                                                    <input
                                                        id="custom-domain-input"
                                                        type="text"
                                                        className="flex-grow bg-surface border border-slate-200 rounded-2xl py-3.5 px-5 text-sm font-bold text-navy-900 focus:border-navy-700 focus:bg-white transition-all outline-none placeholder:text-slate-400"
                                                        placeholder="shop.yourdomain.com"
                                                        value={customDomainInput}
                                                        onChange={(e) => setCustomDomainInput(e.target.value.toLowerCase().trim().replace(/^https?:\/\//, ''))}
                                                        disabled={domainSaving}
                                                    />
                                                    <button
                                                        id="btn-save-custom-domain"
                                                        type="button"
                                                        onClick={handleSaveCustomDomain}
                                                        disabled={domainSaving || !customDomainInput.trim() || customDomainInput.trim() === savedCustomDomain}
                                                        className="px-7 py-3.5 bg-accent-600 hover:bg-accent-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-md shadow-accent-600/20 transition-all flex items-center justify-center gap-2 whitespace-nowrap active:scale-95"
                                                    >
                                                        {domainSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                                                        {domainSaving ? 'Saving...' : 'Save Domain'}
                                                    </button>
                                                </div>
                                            </div>

                                            {/* DNS Instructions — shown only when domain is saved */}
                                            {savedCustomDomain && (
                                                <div className="p-4 sm:p-6 bg-amber-50 border border-amber-200 rounded-2xl sm:rounded-[1.5rem] space-y-4 min-w-0">
                                                    <div className="flex items-start gap-3">
                                                        <div className="w-7 h-7 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center shrink-0 mt-0.5">
                                                            <AlertCircle size={14} />
                                                        </div>
                                                        <div>
                                                            <p className="text-xs font-black text-amber-800 mb-1">Step 1 — Add this CNAME record to your DNS provider</p>
                                                            <p className="text-[10px] text-amber-700 font-medium">Go to your domain registrar (GoDaddy, Namecheap, Cloudflare, etc.) and add:</p>
                                                        </div>
                                                    </div>
                                                    <div className="bg-white border border-amber-200 rounded-xl overflow-x-auto">
                                                        <table className="w-full min-w-[420px] text-xs font-mono">
                                                            <thead>
                                                                <tr className="bg-amber-100/60">
                                                                    <th className="text-left px-4 py-2 text-amber-700 font-black uppercase tracking-widest text-[9px]">Type</th>
                                                                    <th className="text-left px-4 py-2 text-amber-700 font-black uppercase tracking-widest text-[9px]">Name / Host</th>
                                                                    <th className="text-left px-4 py-2 text-amber-700 font-black uppercase tracking-widest text-[9px]">Value / Target</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                <tr>
                                                                    <td className="px-4 py-3 text-slate-700 font-black">CNAME</td>
                                                                    <td className="px-4 py-3 text-violet-700 font-bold">{savedCustomDomain.split('.')[0]}</td>
                                                                    <td className="px-4 py-3 text-emerald-700 font-bold">cname.billscale.in</td>
                                                                </tr>
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                    <p className="text-[10px] text-amber-600 font-bold italic ml-1">⏱ DNS changes can take 5 minutes to 48 hours to propagate.</p>
                                                </div>
                                            )}

                                            {/* Status + Verify/Remove */}
                                            {savedCustomDomain && (
                                                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 sm:p-5 bg-slate-50 rounded-2xl sm:rounded-[1.5rem] border border-slate-100">
                                                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 w-full sm:w-auto">
                                                        <div className="text-sm font-bold text-slate-700 break-all">{savedCustomDomain}</div>
                                                        {customDomainStatus === 'active' && (
                                                            <span className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                                                                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
                                                                Active
                                                            </span>
                                                        )}
                                                        {customDomainStatus === 'pending' && (
                                                            <span className="px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                                                                <span className="w-1.5 h-1.5 bg-amber-500 rounded-full"></span>
                                                                Pending DNS
                                                            </span>
                                                        )}
                                                        {customDomainStatus === 'failed' && (
                                                            <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-[9px] font-black uppercase tracking-widest flex items-center gap-1">
                                                                <span className="w-1.5 h-1.5 bg-red-500 rounded-full"></span>
                                                                Failed
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                                                        {customDomainStatus !== 'active' && (
                                                            <button
                                                                id="btn-verify-custom-domain"
                                                                type="button"
                                                                onClick={handleVerifyCustomDomain}
                                                                disabled={domainVerifying}
                                                                className="flex-1 sm:flex-none px-5 py-2.5 bg-navy-900 hover:bg-accent-600 disabled:opacity-50 text-white rounded-xl font-black uppercase tracking-widest text-[9px] shadow-sm transition-all flex items-center justify-center gap-2 active:scale-95"
                                                            >
                                                                {domainVerifying ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />}
                                                                {domainVerifying ? 'Checking...' : 'Verify DNS'}
                                                            </button>
                                                        )}
                                                        {customDomainStatus === 'active' && (
                                                            <a
                                                                href={`https://${savedCustomDomain}`}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="flex-1 sm:flex-none px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-black uppercase tracking-widest text-[9px] shadow-md shadow-emerald-200 transition-all flex items-center justify-center gap-2"
                                                            >
                                                                Visit Store <ExternalLink size={11} />
                                                            </a>
                                                        )}
                                                        <button
                                                            id="btn-remove-custom-domain"
                                                            type="button"
                                                            onClick={handleRemoveCustomDomain}
                                                            disabled={domainRemoving}
                                                            className="flex-1 sm:flex-none px-5 py-2.5 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-600 rounded-xl font-black uppercase tracking-widest text-[9px] border border-red-100 transition-all flex items-center justify-center gap-2 active:scale-95"
                                                        >
                                                            {domainRemoving ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                                                            Remove
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Payment Gateway (Razorpay) Settings */}
                                <div className="p-4 sm:p-7 bg-surface rounded-2xl sm:rounded-3xl border border-slate-200/80 space-y-5 sm:space-y-6">
                                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200/70 pb-4 sm:pb-5">
                                        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                                            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                                                <CreditCard size={22} />
                                            </div>
                                            <div className="min-w-0">
                                                <h4 className="font-black text-navy-900 uppercase tracking-tight text-sm sm:text-base">Payment Gateway (Razorpay)</h4>
                                                <p className="text-xs text-slate-500 font-medium">Allow customers to pay online directly from your catalog website</p>
                                            </div>
                                        </div>
                                        {gatewayStatus.isActive ? (
                                            <span className="px-3.5 py-1.5 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 border border-emerald-200">
                                                <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                                                Connected & Active
                                            </span>
                                        ) : (
                                            <span className="px-3.5 py-1.5 bg-slate-200 text-slate-600 rounded-full text-[10px] font-black uppercase tracking-widest">
                                                Not Connected
                                            </span>
                                        )}
                                    </div>

                                    <div className="space-y-4">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                                    Razorpay Key ID
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="rzp_live_... or rzp_test_..."
                                                    className="w-full bg-white border border-slate-200 rounded-2xl py-3.5 px-4 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                                                    value={razorpayKeyId}
                                                    onChange={(e) => setRazorpayKeyId(e.target.value.trim())}
                                                    disabled={gatewaySaving}
                                                />
                                            </div>

                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                                    Razorpay Key Secret
                                                </label>
                                                <div className="relative">
                                                    <input
                                                        type={showKeySecret ? "text" : "password"}
                                                        placeholder={gatewayStatus.isActive ? "•••••••••••••••• (configured)" : "Enter key secret from Razorpay"}
                                                        className="w-full bg-white border border-slate-200 rounded-2xl py-3.5 pl-4 pr-10 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                                                        value={razorpayKeySecret}
                                                        onChange={(e) => setRazorpayKeySecret(e.target.value.trim())}
                                                        disabled={gatewaySaving}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => setShowKeySecret(!showKeySecret)}
                                                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                                    >
                                                        {showKeySecret ? <EyeOff size={15} /> : <Eye size={15} />}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-2">
                                            <p className="text-xs text-slate-500 font-medium">
                                                Find your API Keys in <a href="https://dashboard.razorpay.com/#/app/keys" target="_blank" rel="noreferrer" className="text-accent-600 font-bold underline inline-flex items-center gap-0.5">Razorpay Dashboard <ExternalLink size={11} /></a>
                                            </p>

                                            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                                                {gatewayStatus.isActive && (
                                                    <button
                                                        type="button"
                                                        onClick={handleDisconnectGateway}
                                                        disabled={gatewaySaving}
                                                        className="px-5 py-3 bg-red-50 hover:bg-red-100 text-red-600 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all"
                                                    >
                                                        Disconnect
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={handleSaveGateway}
                                                    disabled={gatewaySaving || !razorpayKeyId.trim()}
                                                    className="flex-1 sm:flex-none px-7 py-3 bg-accent-600 hover:bg-accent-700 disabled:opacity-50 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-md shadow-accent-600/20 transition-all flex items-center justify-center gap-2 active:scale-95"
                                                >
                                                    {gatewaySaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                                                    {gatewaySaving ? 'Connecting...' : gatewayStatus.isActive ? 'Update Gateway' : 'Connect Gateway'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'system' && (
                            <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
                                <div className="flex items-center gap-3.5 sm:gap-4 border-b border-slate-100 pb-4 sm:pb-5">
                                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                                        <Save size={22} />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-lg sm:text-xl font-black text-navy-900 tracking-tight uppercase">{t('settings.system_pref')}</h3>
                                        <p className="text-xs text-slate-500 font-medium">Customize your application experience</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-2.5">
                                        <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">{t('landing.choose_lang')}</label>
                                        <select 
                                            className="py-3.5 px-4 font-bold bg-surface border border-slate-200 text-navy-900 rounded-2xl cursor-pointer hover:bg-white transition-all outline-none focus:border-navy-700 w-full" 
                                            value={i18n.language?.startsWith('hi') ? 'hi' : 'en'} 
                                            onChange={(e) => i18n.changeLanguage(e.target.value)}
                                        >
                                            <option value="en">{t('settings.english_lang') || 'English'}</option>
                                            <option value="hi">{t('settings.hindi_lang') || 'हिंदी (Hindi)'}</option>
                                        </select>
                                    </div>
                                    <div className="space-y-2.5">
                                        <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">Default Invoice Format</label>
                                        <select 
                                            className="py-3.5 px-4 font-bold bg-surface border border-slate-200 text-navy-900 rounded-2xl cursor-pointer hover:bg-white transition-all outline-none focus:border-navy-700 w-full" 
                                            value={formData.invoiceFormat} 
                                            onChange={(e) => setFormData({...formData, invoiceFormat: e.target.value as any})}
                                        >
                                            <option value="thermal">Thermal Receipt (80mm)</option>
                                            <option value="modern">Modern Professional (A4)</option>
                                            <option value="gst">GST Tax Invoice (A4)</option>
                                        </select>
                                    </div>
                                    
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">Enable Inventory Image Upload</label>
                                            {profile?.tenantId?.planType !== 'business' && (
                                                <div className="flex items-center gap-1 text-[9px] font-bold text-accent-700 bg-accent-50 border border-accent-100 px-2.5 py-0.5 rounded-md">
                                                    <Crown size={10} /> Business Plan
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <button 
                                                type="button"
                                                disabled={profile?.tenantId?.planType !== 'business'}
                                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-accent-500 focus:ring-offset-2 ${
                                                    formData.enableInventoryImageUpload ? 'bg-accent-600' : 'bg-slate-200'
                                                } ${profile?.tenantId?.planType !== 'business' ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                onClick={() => setFormData({...formData, enableInventoryImageUpload: !formData.enableInventoryImageUpload})}
                                            >
                                                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                                    formData.enableInventoryImageUpload ? 'translate-x-6' : 'translate-x-1'
                                                }`} />
                                            </button>
                                            <span className="text-xs font-bold text-navy-800">
                                                {formData.enableInventoryImageUpload ? 'Enabled' : 'Disabled'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'support' && (
                            <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
                                <div className="flex items-center gap-3.5 sm:gap-4 border-b border-slate-100 pb-4 sm:pb-5">
                                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                                        <MessageSquare size={22} />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-lg sm:text-xl font-black text-navy-900 tracking-tight uppercase">Support & Feedback</h3>
                                        <p className="text-xs text-slate-500 font-medium">We're here to help you grow your business</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                                    <NavLink to="/dashboard/contact" className="p-5 sm:p-7 bg-surface rounded-2xl sm:rounded-3xl hover:bg-white hover:shadow-md transition-all group/card border border-slate-200/80 hover:border-navy-200">
                                        <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center mb-4 sm:mb-5 shadow-sm group-hover/card:bg-accent-600 group-hover/card:text-white transition-colors">
                                            <Mail size={22} />
                                        </div>
                                        <h4 className="font-black text-navy-900 uppercase tracking-tight mb-1.5">Contact Us</h4>
                                        <p className="text-xs text-slate-500 font-medium leading-relaxed">Direct support from our dedicated customer success team.</p>
                                    </NavLink>
                                    <NavLink to="/dashboard/contact?subject=Report%20a%20Bug" className="p-5 sm:p-7 bg-surface rounded-2xl sm:rounded-3xl hover:bg-white hover:shadow-md transition-all group/card border border-slate-200/80 hover:border-navy-200">
                                        <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center mb-4 sm:mb-5 shadow-sm group-hover/card:bg-rose-600 group-hover/card:text-white transition-colors">
                                            <Bug size={22} />
                                        </div>
                                        <h4 className="font-black text-navy-900 uppercase tracking-tight mb-1.5">Report Bug</h4>
                                        <p className="text-xs text-slate-500 font-medium leading-relaxed">Found something broken? Let us know and we'll fix it ASAP.</p>
                                    </NavLink>
                                    <NavLink to="/dashboard/contact?subject=Request%20a%20Feature" className="p-5 sm:p-7 bg-surface rounded-2xl sm:rounded-3xl hover:bg-white hover:shadow-md transition-all group/card border border-slate-200/80 hover:border-navy-200">
                                        <div className="w-11 h-11 sm:w-12 sm:h-12 bg-navy-900 text-accent-400 rounded-2xl flex items-center justify-center mb-4 sm:mb-5 shadow-sm group-hover/card:bg-emerald-600 group-hover/card:text-white transition-colors">
                                            <Lightbulb size={22} />
                                        </div>
                                        <h4 className="font-black text-navy-900 uppercase tracking-tight mb-1.5">Request Feature</h4>
                                        <p className="text-xs text-slate-500 font-medium leading-relaxed">Have an idea for a new tool? We build what our users want.</p>
                                    </NavLink>
                                </div>
                            </div>
                        )}

                        {activeTab === 'danger' && (
                            <div className="space-y-6 sm:space-y-10 animate-in fade-in slide-in-from-right-4 duration-500">
                                <div className="flex items-center gap-3.5 sm:gap-4 border-b border-slate-100 pb-4 sm:pb-6">
                                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center shrink-0">
                                        <AlertTriangle size={24} />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-lg sm:text-xl font-black text-rose-600 tracking-tight uppercase">Danger Zone</h3>
                                        <p className="text-xs text-slate-400 font-medium">Critical account actions and data deletion</p>
                                    </div>
                                </div>

                                <div className="p-5 sm:p-8 bg-rose-50 rounded-3xl sm:rounded-[2.5rem] border border-rose-100">
                                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-8">
                                        <div className="space-y-2">
                                            <h4 className="font-black text-rose-900 uppercase tracking-tight">Delete Account permanently</h4>
                                            <p className="text-xs text-rose-900/60 font-medium max-w-md leading-relaxed">
                                                This action will permanently delete all your data including inventory, sales, customers, and staff logins. This cannot be undone.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsDeleteModalOpen(true)}
                                            className="w-full md:w-auto px-8 py-4 bg-white text-rose-600 hover:bg-rose-600 hover:text-white rounded-2xl font-black uppercase tracking-widest text-[10px] border border-rose-200 hover:border-rose-600 transition-all flex items-center justify-center gap-2 shadow-sm"
                                        >
                                            <Trash2 size={16} /> Delete Account
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {isDeleteModalOpen && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
                    <div className="bg-white rounded-3xl sm:rounded-[3rem] p-6 sm:p-10 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-300 border border-slate-100">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 bg-rose-100 rounded-2xl sm:rounded-[2rem] flex items-center justify-center text-rose-600 mb-6 sm:mb-8 mx-auto shadow-xl shadow-rose-100">
                            <AlertTriangle size={34} />
                        </div>
                        <h3 className="text-xl sm:text-2xl font-black text-center text-slate-900 uppercase tracking-tight mb-3">Delete Account?</h3>
                        <p className="text-center text-slate-500 font-medium text-sm mb-7 sm:mb-10 leading-relaxed">
                            Are you absolutely sure? All your business data will be permanently erased from our servers.
                        </p>
                        <div className="flex flex-col gap-3">
                            <button
                                onClick={handleDeleteAccount}
                                disabled={deleteMutation.isPending}
                                className="w-full py-4 sm:py-5 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-xl shadow-rose-200"
                            >
                                {deleteMutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={18} />}
                                {deleteMutation.isPending ? 'Processing...' : 'Yes, Delete Everything'}
                            </button>
                            <button
                                onClick={() => setIsDeleteModalOpen(false)}
                                className="w-full py-4 sm:py-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {showStaffModal && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-navy-950/60 backdrop-blur-md animate-in fade-in duration-300 overflow-y-auto">
                    <div className="bg-white rounded-2xl sm:rounded-3xl max-w-2xl w-full shadow-2xl animate-in zoom-in-95 duration-300 border border-slate-200/80 max-h-[92vh] flex flex-col overflow-hidden">
                        <div className="bg-navy-900 text-white px-5 py-4 sm:px-7 sm:py-5 flex items-center justify-between gap-3 shrink-0">
                            <div className="min-w-0">
                                <h3 className="text-lg sm:text-xl font-black uppercase tracking-tight truncate">
                                    {editingStaffId ? 'Edit Staff Permissions' : 'Add Staff Login'}
                                </h3>
                                <p className="text-[10px] text-accent-400 font-bold uppercase tracking-widest mt-0.5 truncate">
                                    Employee Access & Feature Permissions
                                </p>
                            </div>
                            <button onClick={() => setShowStaffModal(false)} className="w-9 h-9 bg-white/10 hover:bg-accent-600 text-white rounded-xl flex items-center justify-center transition-all active:scale-90 shrink-0">
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleCreateStaff} className="space-y-5 sm:space-y-6 p-4 sm:p-8 overflow-y-auto flex-1 custom-scrollbar">
                            {/* Basic Credentials */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">Staff Name</label>
                                    <input 
                                        type="text" 
                                        required 
                                        className="py-3 px-4 font-bold bg-surface border border-slate-200 text-navy-900 rounded-2xl w-full outline-none focus:border-navy-700 focus:bg-white transition-all text-sm" 
                                        placeholder="Full Name"
                                        value={staffFormData.name}
                                        onChange={(e) => setStaffFormData({...staffFormData, name: e.target.value})}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">Email Address</label>
                                    <input 
                                        type="email" 
                                        required 
                                        className="py-3 px-4 font-bold bg-surface border border-slate-200 text-navy-900 rounded-2xl w-full outline-none focus:border-navy-700 focus:bg-white transition-all text-sm" 
                                        placeholder="staff@billscale.in"
                                        value={staffFormData.email}
                                        onChange={(e) => setStaffFormData({...staffFormData, email: e.target.value})}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-navy-700 uppercase tracking-widest ml-1">
                                    {editingStaffId ? 'New Password (leave empty to keep current)' : 'Login Password'}
                                </label>
                                <input 
                                    type="password" 
                                    required={!editingStaffId}
                                    minLength={editingStaffId ? 0 : 6}
                                    className="py-3 px-4 font-bold bg-surface border border-slate-200 text-navy-900 rounded-2xl w-full outline-none focus:border-navy-700 focus:bg-white transition-all text-sm" 
                                    placeholder={editingStaffId ? '••••••••' : 'Min 6 characters'}
                                    value={staffFormData.password}
                                    onChange={(e) => setStaffFormData({...staffFormData, password: e.target.value})}
                                />
                            </div>

                            {/* Quick Presets */}
                            <div className="p-4 bg-navy-50/70 rounded-2xl border border-navy-100 space-y-2.5">
                                <div className="flex items-center gap-2">
                                    <Sparkles size={14} className="text-accent-600" />
                                    <span className="text-[10px] font-black uppercase tracking-wider text-navy-900">1-Click Quick Presets</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button 
                                        type="button" 
                                        onClick={() => applyPreset('cashier')}
                                        className="px-3 py-1.5 bg-white border border-navy-200 hover:bg-navy-900 hover:text-white rounded-xl text-[11px] font-bold text-navy-900 transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                                    >
                                        ⚡ Billing / Cashier
                                    </button>
                                    <button 
                                        type="button" 
                                        onClick={() => applyPreset('inventory')}
                                        className="px-3 py-1.5 bg-white border border-navy-200 hover:bg-navy-900 hover:text-white rounded-xl text-[11px] font-bold text-navy-900 transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                                    >
                                        📦 Inventory Manager
                                    </button>
                                    <button 
                                        type="button" 
                                        onClick={() => applyPreset('manager')}
                                        className="px-3 py-1.5 bg-white border border-navy-200 hover:bg-navy-900 hover:text-white rounded-xl text-[11px] font-bold text-navy-900 transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                                    >
                                        ⭐ Store Manager (All)
                                    </button>
                                    <button 
                                        type="button" 
                                        onClick={() => applyPreset('viewOnly')}
                                        className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl text-[11px] font-bold text-slate-700 transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                                    >
                                        👁️ View Only
                                    </button>
                                </div>
                            </div>

                            {/* Granular Permission Matrix */}
                            <div className="space-y-4">
                                <h4 className="text-xs font-black uppercase tracking-widest text-slate-400">
                                    Feature & Tab Permissions
                                </h4>

                                {/* 1. SALES & BILLING */}
                                <div className="p-3.5 sm:p-4 bg-slate-50/70 rounded-2xl border border-slate-200/60 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="p-2 bg-violet-100 text-violet-700 rounded-xl shrink-0">
                                                <Receipt size={16} />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-slate-800 uppercase tracking-tight">Sales & Billing</p>
                                                <p className="text-[10px] text-slate-400 font-medium">Invoices, POS & counter sales</p>
                                            </div>
                                        </div>
                                        <label className="flex items-center gap-2 cursor-pointer select-none shrink-0">
                                            <input 
                                                type="checkbox"
                                                checked={Boolean(staffFormData.permissions.sales?.view)}
                                                onChange={() => togglePermission('sales', 'view')}
                                                className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                            />
                                            <span className="text-xs font-bold text-slate-700">Show Tab</span>
                                        </label>
                                    </div>

                                    {staffFormData.permissions.sales?.view && (
                                        <div className="pl-3 sm:pl-4 border-l-2 border-purple-200 pt-1 space-y-2">
                                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                    <input 
                                                        type="checkbox"
                                                        checked={Boolean(staffFormData.permissions.sales?.create)}
                                                        onChange={() => togglePermission('sales', 'create')}
                                                        className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                    />
                                                    Create Bills
                                                </label>
                                                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                    <input 
                                                        type="checkbox"
                                                        checked={Boolean(staffFormData.permissions.sales?.edit)}
                                                        onChange={() => togglePermission('sales', 'edit')}
                                                        className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                    />
                                                    Edit Bills
                                                </label>
                                                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                    <input 
                                                        type="checkbox"
                                                        checked={Boolean(staffFormData.permissions.sales?.delete)}
                                                        onChange={() => togglePermission('sales', 'delete')}
                                                        className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                    />
                                                    Delete Bills
                                                </label>
                                            </div>

                                            {/* Profit Card & Margins Toggle */}
                                            <div className={`p-3 rounded-xl border transition-all ${
                                                staffFormData.permissions.sales?.viewProfit 
                                                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900' 
                                                    : 'bg-slate-100/80 border-slate-200 text-slate-600'
                                            }`}>
                                                <label className="flex items-start gap-3 cursor-pointer select-none">
                                                    <input 
                                                        type="checkbox"
                                                        checked={Boolean(staffFormData.permissions.sales?.viewProfit)}
                                                        onChange={() => togglePermission('sales', 'viewProfit')}
                                                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 mt-0.5"
                                                    />
                                                    <div>
                                                        <span className="text-xs font-black uppercase tracking-tight block">
                                                            ⭐ Show Profit Card & Margin Rates
                                                        </span>
                                                        <span className="text-[10px] text-slate-500 leading-tight block mt-0.5">
                                                            Displays the Net Profit summary card and Cost Price / Profit / Margin % columns in the Sales list. (Hidden by default for staff)
                                                        </span>
                                                    </div>
                                                </label>
                                            </div>

                                            {/* Allow Custom Invoice Date */}
                                            <div className={`p-3 rounded-xl border transition-all ${
                                                staffFormData.permissions.sales?.editInvoiceDate 
                                                    ? 'bg-blue-50/80 border-blue-200 text-blue-900' 
                                                    : 'bg-slate-100/80 border-slate-200 text-slate-600'
                                            }`}>
                                                <label className="flex items-start gap-3 cursor-pointer select-none">
                                                    <input 
                                                        type="checkbox"
                                                        checked={Boolean(staffFormData.permissions.sales?.editInvoiceDate)}
                                                        onChange={() => togglePermission('sales', 'editInvoiceDate')}
                                                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 mt-0.5"
                                                    />
                                                    <div>
                                                        <span className="text-xs font-black uppercase tracking-tight block">
                                                            📅 Allow Custom Invoice Date
                                                        </span>
                                                        <span className="text-[10px] text-slate-500 leading-tight block mt-0.5">
                                                            Allows staff to select custom or past/future invoice dates in sale modal. If disabled, invoice date is locked to today's date.
                                                        </span>
                                                    </div>
                                                </label>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* 2. INVENTORY */}
                                <div className="p-3.5 sm:p-4 bg-slate-50/70 rounded-2xl border border-slate-200/60 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl shrink-0">
                                                <Box size={16} />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-slate-800 uppercase tracking-tight">Inventory & Stock</p>
                                                <p className="text-[10px] text-slate-400 font-medium">Product master, stock counts & barcodes</p>
                                            </div>
                                        </div>
                                        <label className="flex items-center gap-2 cursor-pointer select-none shrink-0">
                                            <input 
                                                type="checkbox"
                                                checked={Boolean(staffFormData.permissions.inventory?.view)}
                                                onChange={() => togglePermission('inventory', 'view')}
                                                className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                            />
                                            <span className="text-xs font-bold text-slate-700">Show Tab</span>
                                        </label>
                                    </div>

                                    {staffFormData.permissions.inventory?.view && (
                                        <div className="pl-3 sm:pl-4 border-l-2 border-blue-200 pt-1 grid grid-cols-2 sm:grid-cols-3 gap-2">
                                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.inventory?.create)}
                                                    onChange={() => togglePermission('inventory', 'create')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                Add / Bulk Upload
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.inventory?.edit)}
                                                    onChange={() => togglePermission('inventory', 'edit')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                Edit Stock / Price
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.inventory?.delete)}
                                                    onChange={() => togglePermission('inventory', 'delete')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                Delete Product
                                            </label>
                                        </div>
                                    )}
                                </div>

                                {/* 3. PURCHASES */}
                                <div className="p-3.5 sm:p-4 bg-slate-50/70 rounded-2xl border border-slate-200/60 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="p-2 bg-amber-100 text-amber-700 rounded-xl shrink-0">
                                                <ShoppingCart size={16} />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-slate-800 uppercase tracking-tight">Purchases</p>
                                                <p className="text-[10px] text-slate-400 font-medium">Vendor bills and supplier records</p>
                                            </div>
                                        </div>
                                        <label className="flex items-center gap-2 cursor-pointer select-none shrink-0">
                                            <input 
                                                type="checkbox"
                                                checked={Boolean(staffFormData.permissions.purchases?.view)}
                                                onChange={() => togglePermission('purchases', 'view')}
                                                className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                            />
                                            <span className="text-xs font-bold text-slate-700">Show Tab</span>
                                        </label>
                                    </div>

                                    {staffFormData.permissions.purchases?.view && (
                                        <div className="pl-3 sm:pl-4 border-l-2 border-amber-200 pt-1 grid grid-cols-2 sm:grid-cols-3 gap-2">
                                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.purchases?.create)}
                                                    onChange={() => togglePermission('purchases', 'create')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                Add Purchase
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.purchases?.edit)}
                                                    onChange={() => togglePermission('purchases', 'edit')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                Edit Purchase
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.purchases?.delete)}
                                                    onChange={() => togglePermission('purchases', 'delete')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                Delete Purchase
                                            </label>
                                        </div>
                                    )}
                                </div>

                                {/* 4. CUSTOMERS & KHATA */}
                                <div className="p-3.5 sm:p-4 bg-slate-50/70 rounded-2xl border border-slate-200/60 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="p-2 bg-cyan-100 text-cyan-700 rounded-xl shrink-0">
                                                <UserRound size={16} />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-slate-800 uppercase tracking-tight">Customers & Khata</p>
                                                <p className="text-[10px] text-slate-400 font-medium">Customer balance, ledger and payments</p>
                                            </div>
                                        </div>
                                        <label className="flex items-center gap-2 cursor-pointer select-none shrink-0">
                                            <input 
                                                type="checkbox"
                                                checked={Boolean(staffFormData.permissions.customers?.view)}
                                                onChange={() => togglePermission('customers', 'view')}
                                                className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                            />
                                            <span className="text-xs font-bold text-slate-700">Show Tab</span>
                                        </label>
                                    </div>

                                    {staffFormData.permissions.customers?.view && (
                                        <div className="pl-3 sm:pl-4 border-l-2 border-cyan-200 pt-1 grid grid-cols-2 sm:grid-cols-3 gap-2">
                                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.customers?.create)}
                                                    onChange={() => togglePermission('customers', 'create')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                Add Customer
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.customers?.edit)}
                                                    onChange={() => togglePermission('customers', 'edit')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                Edit / Add Payments
                                            </label>
                                            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.customers?.delete)}
                                                    onChange={() => togglePermission('customers', 'delete')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                Delete Customer
                                            </label>
                                        </div>
                                    )}
                                </div>

                                {/* 5. ATTENDANCE & PAYROLL */}
                                <div className="p-3.5 sm:p-4 bg-slate-50/70 rounded-2xl border border-slate-200/60 space-y-3">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl shrink-0">
                                                <CalendarCheck size={16} />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-slate-800 uppercase tracking-tight">Staff & Attendance</p>
                                                <p className="text-[10px] text-slate-400 font-medium">Workers list and daily attendance tracking</p>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-4 shrink-0 pl-1 sm:pl-0">
                                            <label className="flex items-center gap-1.5 cursor-pointer select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.attendance?.view)}
                                                    onChange={() => togglePermission('attendance', 'view')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                <span className="text-xs font-bold text-slate-700">Attendance</span>
                                            </label>
                                            <label className="flex items-center gap-1.5 cursor-pointer select-none">
                                                <input 
                                                    type="checkbox"
                                                    checked={Boolean(staffFormData.permissions.salary?.view)}
                                                    onChange={() => togglePermission('salary', 'view')}
                                                    className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                                />
                                                <span className="text-xs font-bold text-slate-700">Salary</span>
                                            </label>
                                        </div>
                                    </div>
                                </div>

                                {/* 6. REPORTS & LEDGER */}
                                <div className="p-3.5 sm:p-4 bg-slate-50/70 rounded-2xl border border-slate-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="p-2 bg-rose-100 text-rose-700 rounded-xl shrink-0">
                                            <BarChart3 size={16} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-black text-slate-800 uppercase tracking-tight">Reports & Ledger</p>
                                            <p className="text-[10px] text-slate-400 font-medium">Business analytics, GST and full accounts ledger</p>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-4 shrink-0 pl-1 sm:pl-0">
                                        <label className="flex items-center gap-1.5 cursor-pointer select-none">
                                            <input 
                                                type="checkbox"
                                                checked={Boolean(staffFormData.permissions.reports?.view)}
                                                onChange={() => togglePermission('reports', 'view')}
                                                className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                            />
                                            <span className="text-xs font-bold text-slate-700">Reports</span>
                                        </label>
                                        <label className="flex items-center gap-1.5 cursor-pointer select-none">
                                            <input 
                                                type="checkbox"
                                                checked={Boolean(staffFormData.permissions.ledger?.view)}
                                                onChange={() => togglePermission('ledger', 'view')}
                                                className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                                            />
                                            <span className="text-xs font-bold text-slate-700">Ledger</span>
                                        </label>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-4 border-t border-slate-100 shrink-0">
                                <button 
                                    type="submit" 
                                    disabled={creatingStaff}
                                    className="w-full py-4 bg-accent-600 hover:bg-accent-700 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-accent-600/25 transition-all flex items-center justify-center gap-3 disabled:opacity-50 active:scale-95"
                                >
                                    {creatingStaff ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                                    {creatingStaff ? 'Saving...' : editingStaffId ? 'Update Staff Permissions' : 'Create Staff Account'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default Settings;
