import { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    MessageCircle,
    Lock,
    ArrowRight,
    Save,
    Loader2,
    Send,
    Eye,
    EyeOff,
    CheckCircle2,
    AlertCircle,
    Clock,
    ShieldCheck,
    Building2,
    RefreshCw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { canUseFeature } from '../utils/planLimits';
import { format } from 'date-fns';

type TemplateVariable = 'customerName' | 'dueAmount' | 'shopName' | 'shopPhone' | 'upiId';

const VARIABLE_OPTIONS: { key: TemplateVariable; label: string; sample: string }[] = [
    { key: 'customerName', label: 'Customer Name', sample: 'Rahul Kumar' },
    { key: 'dueAmount', label: 'Due Amount', sample: '₹1,500' },
    { key: 'shopName', label: 'Shop Name', sample: 'Sharma Kirana' },
    { key: 'shopPhone', label: 'Shop Phone', sample: '9876543210' },
    { key: 'upiId', label: 'Shop UPI ID', sample: 'sharma@upi' }
];

const IST_HOURS = Array.from({ length: 14 }, (_, idx) => idx + 8); // 8 AM to 9 PM IST

const formatHourLabel = (hour: number) => {
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${h12}:00 ${suffix} IST`;
};

const WhatsAppReminderSettings = () => {
    const { user } = useAuth();
    const { showToast } = useToast();
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const hasAccess = canUseFeature(user?.planType || 'free', 'hasAutoWhatsAppReminders');

    const [enabled, setEnabled] = useState(false);
    const [senderMode, setSenderMode] = useState<'billscale' | 'custom'>('billscale');
    const [phoneNumberId, setPhoneNumberId] = useState('');
    const [accessToken, setAccessToken] = useState('');
    const [hasAccessToken, setHasAccessToken] = useState(false);
    const [showToken, setShowToken] = useState(false);
    const [templateName, setTemplateName] = useState('');
    const [templateLanguage, setTemplateLanguage] = useState('en');
    const [templateVariables, setTemplateVariables] = useState<TemplateVariable[]>([
        'customerName',
        'dueAmount',
        'shopName'
    ]);
    const [frequencyDays, setFrequencyDays] = useState(7);
    const [minDueAmount, setMinDueAmount] = useState(100);
    const [sendHourIst, setSendHourIst] = useState(10);
    const [testPhone, setTestPhone] = useState('');

    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);

    const { data: settingsData, isLoading: loadingSettings } = useQuery({
        queryKey: ['whatsapp-settings'],
        queryFn: async () => {
            const res = await axios.get('/api/whatsapp/settings', {
                headers: { Authorization: `Bearer ${user?.token}` }
            });
            return res.data;
        },
        enabled: !!user?.token
    });

    const { data: logsData, refetch: refetchLogs, isFetching: fetchingLogs } = useQuery({
        queryKey: ['whatsapp-logs'],
        queryFn: async () => {
            const res = await axios.get('/api/whatsapp/logs', {
                headers: { Authorization: `Bearer ${user?.token}` }
            });
            return res.data;
        },
        enabled: !!user?.token && hasAccess
    });

    useEffect(() => {
        if (settingsData) {
            setEnabled(Boolean(settingsData.enabled));
            setSenderMode(settingsData.senderMode === 'custom' ? 'custom' : 'billscale');
            setPhoneNumberId(settingsData.phoneNumberId || '');
            setHasAccessToken(Boolean(settingsData.hasAccessToken));
            setTemplateName(settingsData.templateName || '');
            setTemplateLanguage(settingsData.templateLanguage || 'en');
            if (Array.isArray(settingsData.templateVariables) && settingsData.templateVariables.length > 0) {
                setTemplateVariables(settingsData.templateVariables);
            }
            setFrequencyDays(Number(settingsData.frequencyDays) || 7);
            setMinDueAmount(Number(settingsData.minDueAmount) || 100);
            setSendHourIst(Number(settingsData.sendHourIst) || 10);
        }
    }, [settingsData]);

    const toggleTemplateVariable = (key: TemplateVariable) => {
        setTemplateVariables((prev) => {
            if (prev.includes(key)) {
                return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
            }
            return [...prev, key];
        });
    };

    const handleSave = async () => {
        if (senderMode === 'custom') {
            if (!phoneNumberId.trim()) {
                showToast('Meta Phone Number ID is required for custom sender', 'error');
                return;
            }
            if (!hasAccessToken && !accessToken.trim()) {
                showToast('Meta Permanent Access Token is required', 'error');
                return;
            }
            if (!templateName.trim()) {
                showToast('Pre-approved Meta Template Name is required', 'error');
                return;
            }
        }

        setSaving(true);
        try {
            const res = await axios.post(
                '/api/whatsapp/settings',
                {
                    enabled,
                    senderMode,
                    phoneNumberId: phoneNumberId.trim(),
                    accessToken: accessToken.trim() || undefined,
                    templateName: templateName.trim(),
                    templateLanguage: templateLanguage.trim() || 'en',
                    templateVariables,
                    frequencyDays,
                    minDueAmount,
                    sendHourIst
                },
                { headers: { Authorization: `Bearer ${user?.token}` } }
            );
            setAccessToken('');
            setHasAccessToken(Boolean(res.data.settings?.hasAccessToken));
            queryClient.invalidateQueries({ queryKey: ['whatsapp-settings'] });
            showToast(res.data.message || 'WhatsApp reminder settings saved!', 'success');
        } catch (err: any) {
            showToast(err.response?.data?.message || 'Failed to save WhatsApp settings', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleTestSend = async () => {
        if (!testPhone.trim()) {
            showToast('Enter a WhatsApp number to send a test template', 'error');
            return;
        }
        setTesting(true);
        try {
            const res = await axios.post(
                '/api/whatsapp/test',
                {
                    testPhone: testPhone.trim(),
                    senderMode,
                    phoneNumberId: phoneNumberId.trim(),
                    accessToken: accessToken.trim() || undefined,
                    templateName: templateName.trim(),
                    templateLanguage: templateLanguage.trim() || 'en',
                    templateVariables
                },
                { headers: { Authorization: `Bearer ${user?.token}` } }
            );
            showToast(res.data.message || 'Test message sent!', 'success');
            refetchLogs();
        } catch (err: any) {
            showToast(err.response?.data?.message || 'Test message failed', 'error');
            refetchLogs();
        } finally {
            setTesting(false);
        }
    };

    if (loadingSettings) {
        return (
            <div className="py-16 flex justify-center">
                <Loader2 className="animate-spin text-accent-600" size={28} />
            </div>
        );
    }

    return (
        <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 sm:pb-5">
                <div className="flex items-center gap-3.5 sm:gap-4">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-emerald-600 text-white rounded-2xl flex items-center justify-center shadow-sm shrink-0">
                        <MessageCircle size={22} />
                    </div>
                    <div>
                        <h3 className="text-lg sm:text-xl font-black text-navy-900 tracking-tight uppercase">
                            WhatsApp Udhaar Auto-Reminders
                        </h3>
                        <p className="text-xs text-slate-500 font-medium">
                            Automatically remind customers with pending udhaar via Official Meta WhatsApp API
                        </p>
                    </div>
                </div>
                {hasAccess && (
                    <span
                        className={`px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest self-start sm:self-auto flex items-center gap-1.5 border ${
                            enabled
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                    >
                        <span className={`w-2 h-2 rounded-full ${enabled ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                        {enabled ? 'Auto-Cron Active' : 'Paused'}
                    </span>
                )}
            </div>

            {!hasAccess ? (
                <div className="py-14 text-center flex flex-col items-center">
                    <div className="w-20 h-20 bg-navy-900 text-accent-400 rounded-3xl flex items-center justify-center mb-6 shadow-xl shadow-navy-950/20">
                        <Lock size={32} />
                    </div>
                    <h4 className="text-2xl font-black text-navy-900 tracking-tight uppercase mb-3">
                        Feature Locked
                    </h4>
                    <p className="text-slate-500 text-sm font-medium max-w-md mb-8 leading-relaxed">
                        Automated WhatsApp Udhaar Reminders (via BillScale or your own Meta Business API) are available on Basic &amp; Business Pro plans.
                    </p>
                    <button
                        type="button"
                        onClick={() => navigate('/dashboard/pricing')}
                        className="px-9 py-4 bg-accent-600 text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-lg shadow-accent-600/25 hover:bg-accent-700 transition-all flex items-center gap-3 active:scale-95"
                    >
                        Upgrade Now <ArrowRight size={18} />
                    </button>
                </div>
            ) : (
                <>
                    {/* Enable Toggle + Schedule Card */}
                    <div className="p-5 sm:p-6 bg-surface rounded-2xl sm:rounded-3xl border border-slate-200/80 space-y-5">
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <h4 className="font-black text-navy-900 text-sm uppercase tracking-tight">
                                    Enable Daily Automatic Reminders
                                </h4>
                                <p className="text-xs text-slate-500 font-medium mt-0.5">
                                    Automatically checks pending udhaar every day and sends WhatsApp templates to eligible customers
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEnabled(!enabled)}
                                className={`relative w-14 h-8 rounded-full transition-colors shrink-0 ${
                                    enabled ? 'bg-emerald-600' : 'bg-slate-300'
                                }`}
                            >
                                <span
                                    className={`absolute top-1 left-1 w-6 h-6 bg-white rounded-full shadow transition-transform ${
                                        enabled ? 'translate-x-6' : 'translate-x-0'
                                    }`}
                                />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200/70">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">
                                    Remind Every (Days)
                                </label>
                                <select
                                    value={frequencyDays}
                                    onChange={(e) => setFrequencyDays(Number(e.target.value))}
                                    className="w-full bg-white border border-slate-200 rounded-2xl py-3 px-4 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                                >
                                    <option value={1}>Every Day (1 day)</option>
                                    <option value={3}>Every 3 Days</option>
                                    <option value={7}>Every 7 Days (Weekly)</option>
                                    <option value={15}>Every 15 Days</option>
                                    <option value={30}>Every 30 Days</option>
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">
                                    Minimum Due Amount (₹)
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    value={minDueAmount}
                                    onChange={(e) => setMinDueAmount(Math.max(1, Number(e.target.value) || 1))}
                                    className="w-full bg-white border border-slate-200 rounded-2xl py-3 px-4 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">
                                    Daily Send Time (IST)
                                </label>
                                <select
                                    value={sendHourIst}
                                    onChange={(e) => setSendHourIst(Number(e.target.value))}
                                    className="w-full bg-white border border-slate-200 rounded-2xl py-3 px-4 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                                >
                                    {IST_HOURS.map((h) => (
                                        <option key={h} value={h}>
                                            {formatHourLabel(h)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* Sender Mode Selection */}
                    <div className="space-y-4">
                        <h4 className="text-xs font-black text-navy-900 uppercase tracking-widest">
                            Choose WhatsApp Sender
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <button
                                type="button"
                                onClick={() => setSenderMode('billscale')}
                                className={`text-left p-5 rounded-2xl border-2 transition-all ${
                                    senderMode === 'billscale'
                                        ? 'border-emerald-600 bg-emerald-50/40 shadow-sm'
                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-navy-900">
                                        <ShieldCheck size={16} className="text-emerald-600" />
                                        BillScale Official Number
                                    </span>
                                    {senderMode === 'billscale' && (
                                        <CheckCircle2 size={18} className="text-emerald-600" />
                                    )}
                                </div>
                                <p className="text-xs text-slate-600 font-medium leading-relaxed">
                                    Zero setup needed. Messages go from BillScale&apos;s verified Meta API with your shop name &amp; due amount.
                                </p>
                                <p className="text-[10px] font-bold mt-2 text-slate-500">
                                    Template: <span className="text-navy-800">{settingsData?.billscaleTemplateName || 'udhaar_payment_reminder'}</span>
                                    {' · '}
                                    {settingsData?.billscaleSenderConfigured ? (
                                        <span className="text-emerald-600">Server Ready</span>
                                    ) : (
                                        <span className="text-amber-600">Pending Server Env Setup</span>
                                    )}
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => setSenderMode('custom')}
                                className={`text-left p-5 rounded-2xl border-2 transition-all ${
                                    senderMode === 'custom'
                                        ? 'border-emerald-600 bg-emerald-50/40 shadow-sm'
                                        : 'border-slate-200 bg-white hover:border-slate-300'
                                }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-navy-900">
                                        <Building2 size={16} className="text-accent-600" />
                                        Your Own Meta Business API
                                    </span>
                                    {senderMode === 'custom' && (
                                        <CheckCircle2 size={18} className="text-emerald-600" />
                                    )}
                                </div>
                                <p className="text-xs text-slate-600 font-medium leading-relaxed">
                                    Connect your own Meta Phone Number ID, Permanent Token, and Pre-Approved Template to send from your shop&apos;s own number.
                                </p>
                            </button>
                        </div>
                    </div>

                    {/* Custom Meta API Form */}
                    {senderMode === 'custom' && (
                        <div className="p-5 sm:p-6 bg-white rounded-2xl sm:rounded-3xl border border-slate-200 space-y-5">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                        Meta Phone Number ID*
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. 123456789012345"
                                        value={phoneNumberId}
                                        onChange={(e) => setPhoneNumberId(e.target.value)}
                                        className="w-full bg-surface border border-slate-200 rounded-2xl py-3 px-4 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                        Meta Permanent Access Token*
                                    </label>
                                    <div className="relative">
                                        <input
                                            type={showToken ? 'text' : 'password'}
                                            placeholder={hasAccessToken ? '•••••••••••••••• (saved securely)' : 'EAAG...'}
                                            value={accessToken}
                                            onChange={(e) => setAccessToken(e.target.value)}
                                            className="w-full bg-surface border border-slate-200 rounded-2xl py-3 pl-4 pr-10 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowToken(!showToken)}
                                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                        >
                                            {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                        Approved Template Name*
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. udhaar_payment_reminder"
                                        value={templateName}
                                        onChange={(e) => setTemplateName(e.target.value)}
                                        className="w-full bg-surface border border-slate-200 rounded-2xl py-3 px-4 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                        Template Language Code
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="en or en_US or hi"
                                        value={templateLanguage}
                                        onChange={(e) => setTemplateLanguage(e.target.value)}
                                        className="w-full bg-surface border border-slate-200 rounded-2xl py-3 px-4 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                                    />
                                </div>
                            </div>

                            {/* Template Variable Order Selector */}
                            <div className="space-y-2.5 pt-2 border-t border-slate-100">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">
                                    Template Body Variables Order ({'{{1}}, {{2}}, ...'})
                                </label>
                                <div className="flex flex-wrap gap-2">
                                    {VARIABLE_OPTIONS.map((opt) => {
                                        const idx = templateVariables.indexOf(opt.key);
                                        const selected = idx !== -1;
                                        return (
                                            <button
                                                key={opt.key}
                                                type="button"
                                                onClick={() => toggleTemplateVariable(opt.key)}
                                                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                                                    selected
                                                        ? 'bg-navy-900 text-white border-navy-900'
                                                        : 'bg-surface text-slate-600 border-slate-200 hover:border-slate-300'
                                                }`}
                                            >
                                                {selected && (
                                                    <span className="px-1.5 py-0.5 rounded bg-accent-500 text-white text-[10px] font-black">
                                                        {`{{${idx + 1}}}`}
                                                    </span>
                                                )}
                                                {opt.label}
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="text-[11px] text-slate-500 font-medium">
                                    Current order sent to Meta:{' '}
                                    {templateVariables.map((v, i) => {
                                        const meta = VARIABLE_OPTIONS.find((o) => o.key === v);
                                        return `{{${i + 1}}} = ${meta?.label} (${meta?.sample})`;
                                    }).join('  |  ')}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Save + Test Row */}
                    <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 p-5 bg-navy-950 text-white rounded-2xl sm:rounded-3xl">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                            <input
                                type="tel"
                                placeholder="Test WhatsApp No. (e.g. 9876543210)"
                                value={testPhone}
                                onChange={(e) => setTestPhone(e.target.value)}
                                className="bg-navy-900 border border-navy-700 rounded-xl py-2.5 px-4 text-xs font-bold text-white placeholder:text-navy-300 outline-none focus:border-emerald-400 sm:w-64"
                            />
                            <button
                                type="button"
                                onClick={handleTestSend}
                                disabled={testing}
                                className="px-4 py-2.5 bg-navy-800 hover:bg-navy-700 text-emerald-400 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                            >
                                {testing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                                Send Test
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={saving}
                            className="px-7 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 transition-all disabled:opacity-50"
                        >
                            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                            {saving ? 'Saving...' : 'Save WhatsApp Settings'}
                        </button>
                    </div>

                    {/* Recent Logs & 7-Day Summary */}
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-3">
                                <h4 className="text-xs font-black text-navy-900 uppercase tracking-widest flex items-center gap-1.5">
                                    <Clock size={14} className="text-slate-400" />
                                    Recent Reminder Activity
                                </h4>
                                {logsData?.stats && (
                                    <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider">
                                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700">
                                            7d Sent: {logsData.stats.sentLast7Days}
                                        </span>
                                        {logsData.stats.failedLast7Days > 0 && (
                                            <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700">
                                                7d Failed: {logsData.stats.failedLast7Days}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => refetchLogs()}
                                disabled={fetchingLogs}
                                className="text-xs font-bold text-slate-500 hover:text-navy-900 flex items-center gap-1"
                            >
                                <RefreshCw size={13} className={fetchingLogs ? 'animate-spin' : ''} />
                                Refresh
                            </button>
                        </div>

                        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                            {!logsData?.logs || logsData.logs.length === 0 ? (
                                <div className="p-6 text-center text-xs text-slate-400 font-medium">
                                    No reminders sent yet. Send a test message or trigger reminders from Customers page.
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                                    {logsData.logs.map((log: any) => (
                                        <div key={log._id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                            <div className="flex items-start gap-2.5">
                                                {log.status === 'sent' ? (
                                                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                                                ) : (
                                                    <AlertCircle size={16} className="text-rose-500 shrink-0 mt-0.5" />
                                                )}
                                                <div>
                                                    <p className="font-bold text-navy-900">
                                                        {log.customerName}{' '}
                                                        <span className="text-slate-400 font-medium">(+{log.customerPhone})</span>
                                                    </p>
                                                    <p className="text-[11px] text-slate-500">
                                                        Due: ₹{Number(log.dueAmount || 0).toLocaleString('en-IN')} · Mode: {log.senderMode} · {log.triggerType}
                                                    </p>
                                                    {log.errorMessage && (
                                                        <p className="text-[11px] text-rose-600 font-medium mt-0.5">{log.errorMessage}</p>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="text-[10px] font-bold text-slate-400 shrink-0">
                                                {format(new Date(log.createdAt), 'dd MMM, hh:mm a')}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default WhatsAppReminderSettings;
