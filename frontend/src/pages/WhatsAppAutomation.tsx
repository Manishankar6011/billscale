import React, { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import {
  MessageCircle,
  Send,
  CheckCircle2,
  AlertCircle,
  Clock,
  TrendingUp,
  IndianRupee,
  Receipt,
  Settings2,
  History,
  ShieldCheck,
  Loader2,
  Search,
  CheckCheck,
  XCircle,
  Copy,
  Sparkles,
  RefreshCw,
  Ban,
  Zap,
  Smartphone,
  KeyRound,
  Building2,
} from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { cn } from "../lib/utils";
import Skeleton from "../components/Skeleton";

type ActiveTab = "reminders" | "summary" | "setup" | "logs";

interface WhatsAppConfigResponse {
  platformConfigured: boolean;
  platformPhoneNumberIdHint: string;
  webhookUrl: string;
  primaryWebhookHubUrl?: string;
  webhookVerifyTokenConfigured: boolean;
  embeddedSignup?: {
    appId: string;
    configId: string;
    ready: boolean;
  };
  templateBlueprints: {
    dueReminder: {
      name: string;
      category: string;
      language: string;
      body: string;
      variables: string[];
    };
    dailySummary: {
      name: string;
      category: string;
      language: string;
      body: string;
      variables: string[];
    };
  };
  config: {
    providerMode: "platform" | "custom";
    customWaba: {
      wabaId: string;
      phoneNumberId: string;
      hasAccessToken: boolean;
      accessTokenMasked: string;
      displayPhoneNumber: string;
      verifiedName: string;
      qualityRating: string;
      isVerified: boolean;
    };
    dueReminders: {
      enabled: boolean;
      sendHourIst: number;
      cooldownDays: number;
      minDueAmount: number;
      templateName: string;
      templateLanguage: string;
      includePaymentLink: boolean;
      lastRunAt: string | null;
    };
    dailySummary: {
      enabled: boolean;
      ownerPhone: string;
      sendHourIst: number;
      templateName: string;
      templateLanguage: string;
      includeProfit: boolean;
      includePendingDues: boolean;
      lastRunAt: string | null;
    };
  };
}

interface DueCandidate {
  _id: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  hasValidPhone: boolean;
  dueAmount: number;
  lastWhatsAppReminderAt: string | null;
  whatsappReminderCount: number;
  whatsappOptOut: boolean;
  cooldownRemainingDays: number;
  eligibleForAuto: boolean;
  formattedDue: string;
}

const IST_HOURS_REMINDER = Array.from({ length: 17 }, (_, i) => i + 6); // 6 AM - 10 PM
const IST_HOURS_SUMMARY = Array.from({ length: 7 }, (_, i) => i + 17); // 5 PM - 11 PM

const formatHourLabel = (hour: number) => {
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix} IST`;
};

const WhatsAppAutomation: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<ActiveTab>("reminders");
  const [savingConfig, setSavingConfig] = useState(false);

  // Config state
  const [providerMode, setProviderMode] = useState<"platform" | "custom">("platform");
  const [customWaba, setCustomWaba] = useState({
    wabaId: "",
    phoneNumberId: "",
    accessToken: "",
  });
  const [dueSettings, setDueSettings] = useState({
    enabled: false,
    sendHourIst: 10,
    cooldownDays: 3,
    minDueAmount: 100,
    templateName: "",
    templateLanguage: "en",
    includePaymentLink: true,
  });
  const [summarySettings, setSummarySettings] = useState({
    enabled: false,
    ownerPhone: "",
    sendHourIst: 21,
    templateName: "",
    templateLanguage: "en",
    includeProfit: true,
    includePendingDues: true,
  });

  // Candidate table state
  const [candidateSearch, setCandidateSearch] = useState("");
  const [candidateFilter, setCandidateFilter] = useState<"all" | "eligible" | "opted_out" | "no_phone">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sendingBulk, setSendingBulk] = useState(false);
  const [sendingSingleId, setSendingSingleId] = useState<string | null>(null);

  // Summary & Test actions
  const [sendingSummary, setSendingSummary] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [connectingEmbedded, setConnectingEmbedded] = useState(false);
  const [fbSdkReady, setFbSdkReady] = useState(false);
  const embeddedSessionRef = useRef<{ wabaId?: string; phoneNumberId?: string }>({});
  const embeddedResolverRef = useRef<(() => void) | null>(null);

  // Logs filters
  const [logType, setLogType] = useState("all");
  const [logStatus, setLogStatus] = useState("all");
  const [logSearch, setLogSearch] = useState("");
  const [logPage, setLogPage] = useState(1);

  const authHeaders = { Authorization: `Bearer ${user?.token}` };

  const { data: configData, isLoading: loadingConfig } = useQuery<WhatsAppConfigResponse>({
    queryKey: ["whatsapp-config"],
    queryFn: async () => {
      const res = await axios.get("/api/whatsapp/config", { headers: authHeaders });
      return res.data;
    },
    enabled: !!user?.token,
  });

  const {
    data: candidatesData,
    isLoading: loadingCandidates,
    refetch: refetchCandidates,
  } = useQuery({
    queryKey: ["whatsapp-due-candidates"],
    queryFn: async () => {
      const res = await axios.get("/api/whatsapp/due-candidates", { headers: authHeaders });
      return res.data as {
        totalCustomersWithDues: number;
        eligibleForAutoCount: number;
        totalOutstandingDues: number;
        candidates: DueCandidate[];
      };
    },
    enabled: !!user?.token,
  });

  const { data: summaryPreview, refetch: refetchSummary } = useQuery({
    queryKey: ["whatsapp-daily-summary-preview"],
    queryFn: async () => {
      const res = await axios.get("/api/whatsapp/daily-summary/preview", { headers: authHeaders });
      return res.data;
    },
    enabled: !!user?.token,
  });

  const { data: logsData, isLoading: loadingLogs, refetch: refetchLogs } = useQuery({
    queryKey: ["whatsapp-logs", logType, logStatus, logSearch, logPage],
    queryFn: async () => {
      const res = await axios.get("/api/whatsapp/logs", {
        headers: authHeaders,
        params: { messageType: logType, status: logStatus, search: logSearch, page: logPage, limit: 20 },
      });
      return res.data;
    },
    enabled: !!user?.token,
  });

  const hydratedConfigRef = useRef(false);

  useEffect(() => {
    if (configData?.config && !hydratedConfigRef.current) {
      hydratedConfigRef.current = true;
      const c = configData.config;
      setProviderMode(c.providerMode || "platform");
      setCustomWaba({
        wabaId: c.customWaba.wabaId || "",
        phoneNumberId: c.customWaba.phoneNumberId || "",
        accessToken: "",
      });
      setDueSettings({
        enabled: c.dueReminders.enabled,
        sendHourIst: c.dueReminders.sendHourIst,
        cooldownDays: c.dueReminders.cooldownDays,
        minDueAmount: c.dueReminders.minDueAmount,
        templateName: c.dueReminders.templateName,
        templateLanguage: c.dueReminders.templateLanguage || "en",
        includePaymentLink: c.dueReminders.includePaymentLink,
      });
      setSummarySettings({
        enabled: c.dailySummary.enabled,
        ownerPhone: c.dailySummary.ownerPhone || "",
        sendHourIst: c.dailySummary.sendHourIst,
        templateName: c.dailySummary.templateName,
        templateLanguage: c.dailySummary.templateLanguage || "en",
        includeProfit: c.dailySummary.includeProfit,
        includePendingDues: c.dailySummary.includePendingDues,
      });
      if (!testPhone && c.dailySummary.ownerPhone) {
        setTestPhone(c.dailySummary.ownerPhone);
      }
    }
  }, [configData]);

  const resolvedMetaAppId = (
    (import.meta as any).env?.VITE_META_APP_ID ||
    configData?.embeddedSignup?.appId ||
    ""
  ).trim();
  const resolvedMetaConfigId = (
    (import.meta as any).env?.VITE_META_WA_CONFIG_ID ||
    configData?.embeddedSignup?.configId ||
    ""
  ).trim();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.protocol !== "https:" || !resolvedMetaAppId) return;

    const w = window as any;
    const initFb = () => {
      try {
        w.FB?.init({
          appId: resolvedMetaAppId,
          cookie: true,
          xfbml: true,
          version: "v21.0",
        });
        setFbSdkReady(true);
      } catch {
        setFbSdkReady(false);
      }
    };

    w.fbAsyncInit = initFb;
    if (w.FB) {
      initFb();
      return;
    }

    if (!document.getElementById("facebook-jssdk")) {
      const js = document.createElement("script");
      js.id = "facebook-jssdk";
      js.src = "https://connect.facebook.net/en_US/sdk.js";
      js.async = true;
      js.defer = true;
      document.body.appendChild(js);
    }
  }, [resolvedMetaAppId]);

  useEffect(() => {
    const allowedOrigins = new Set([
      "https://www.facebook.com",
      "https://web.facebook.com",
      "https://m.facebook.com",
      "https://business.facebook.com",
    ]);
    const onMessage = (event: MessageEvent) => {
      if (!allowedOrigins.has(event.origin)) return;
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data?.type === "WA_EMBEDDED_SIGNUP") {
          if (
            (data.event === "FINISH" ||
              data.event === "FINISH_ONLY_WABA" ||
              data.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") &&
            data.data
          ) {
            embeddedSessionRef.current = {
              wabaId: data.data.waba_id,
              phoneNumberId: data.data.phone_number_id,
            };
            embeddedResolverRef.current?.();
            embeddedResolverRef.current = null;
          } else if (data.event === "CANCEL" || data.event === "ERROR") {
            setConnectingEmbedded(false);
            embeddedResolverRef.current?.();
            embeddedResolverRef.current = null;
            showToast(
              data.data?.error_message || "Meta Embedded Signup cancelled.",
              "error"
            );
          }
        }
      } catch {
        // ignore non-JSON messages
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [showToast]);

  const handleEmbeddedSignup = () => {
    if (typeof window !== "undefined" && window.location.protocol !== "https:") {
      showToast("Meta Embedded Signup requires HTTPS (open billscale.in over HTTPS).", "error");
      return;
    }
    if (!resolvedMetaConfigId) {
      showToast(
        "Meta Embedded Signup Config ID (META_WA_CONFIG_ID / VITE_META_WA_CONFIG_ID) is not configured yet.",
        "error"
      );
      return;
    }
    const w = window as any;
    if (!w.FB) {
      showToast("Facebook SDK is still loading or blocked by an ad-blocker.", "error");
      return;
    }

    embeddedSessionRef.current = {};
    setConnectingEmbedded(true);

    w.FB.login(
      (response: { authResponse?: { code?: string } }) => {
        const code = response?.authResponse?.code;
        if (!code) {
          setConnectingEmbedded(false);
          showToast("Meta Embedded Signup popup was closed or cancelled.", "error");
          return;
        }

        const waitForSession = async () => {
          if (!embeddedSessionRef.current.wabaId) {
            await new Promise<void>((resolve) => {
              embeddedResolverRef.current = resolve;
              setTimeout(() => {
                embeddedResolverRef.current = null;
                resolve();
              }, 2500);
            });
          }
        };

        waitForSession()
          .then(() =>
            axios.post(
              "/api/whatsapp/embedded-signup",
              {
                code,
                wabaId: embeddedSessionRef.current.wabaId,
                phoneNumberId: embeddedSessionRef.current.phoneNumberId,
              },
              { headers: authHeaders }
            )
          )
          .then(async (res) => {
            const cw = res.data?.customWaba;
            if (cw) {
              setCustomWaba({
                wabaId: cw.wabaId || "",
                phoneNumberId: cw.phoneNumberId || "",
                accessToken: "",
              });
            }
            hydratedConfigRef.current = false;
            await queryClient.invalidateQueries({ queryKey: ["whatsapp-config"] });
            showToast(
              `Connected ${cw?.verifiedName || "WhatsApp"} (${cw?.displayPhoneNumber || "WABA"}) via Meta Embedded Signup!`,
              "success"
            );
          })
          .catch((err: any) => {
            showToast(
              err.response?.data?.message || "Failed to link Meta WhatsApp Business Account",
              "error"
            );
          })
          .finally(() => setConnectingEmbedded(false));
      },
      {
        config_id: resolvedMetaConfigId,
        response_type: "code",
        override_default_response_type: true,
        extras: {
          sessionInfoVersion: "3",
          setup: {},
        },
      }
    );
  };

  const isCustomSameVerifiedNumber =
    customWaba.phoneNumberId.trim() !== "" &&
    customWaba.phoneNumberId.trim() === (configData?.config.customWaba.phoneNumberId || "").trim();

  const isApiReady =
    providerMode === "platform"
      ? Boolean(configData?.platformConfigured)
      : Boolean(
          (configData?.config.customWaba.isVerified && isCustomSameVerifiedNumber && !customWaba.accessToken.trim()) ||
            (isCustomSameVerifiedNumber && configData?.config.customWaba.hasAccessToken)
        );

  const handleSaveConfig = async (overrides?: { dueEnabled?: boolean; summaryEnabled?: boolean }): Promise<boolean> => {
    setSavingConfig(true);
    try {
      await axios.put(
        "/api/whatsapp/config",
        {
          providerMode,
          customWaba: {
            wabaId: customWaba.wabaId,
            phoneNumberId: customWaba.phoneNumberId,
            ...(customWaba.accessToken.trim() ? { accessToken: customWaba.accessToken.trim() } : {}),
          },
          dueReminders: {
            ...dueSettings,
            enabled: overrides?.dueEnabled !== undefined ? overrides.dueEnabled : dueSettings.enabled,
          },
          dailySummary: {
            ...summarySettings,
            enabled: overrides?.summaryEnabled !== undefined ? overrides.summaryEnabled : summarySettings.enabled,
          },
        },
        { headers: authHeaders }
      );
      setCustomWaba((prev) => ({ ...prev, accessToken: "" }));
      await queryClient.invalidateQueries({ queryKey: ["whatsapp-config"] });
      await queryClient.invalidateQueries({ queryKey: ["whatsapp-due-candidates"] });
      await queryClient.invalidateQueries({ queryKey: ["whatsapp-daily-summary-preview"] });
      showToast("WhatsApp automation settings saved!", "success");
      return true;
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to save settings", "error");
      return false;
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    try {
      const res = await axios.post(
        "/api/whatsapp/test-connection",
        {
          mode: providerMode,
          wabaId: customWaba.wabaId,
          phoneNumberId: customWaba.phoneNumberId,
          accessToken: customWaba.accessToken || undefined,
        },
        { headers: authHeaders }
      );
      if (providerMode === "custom" && customWaba.accessToken.trim()) {
        setCustomWaba((prev) => ({ ...prev, accessToken: "" }));
      }
      showToast(
        `Verified! ${res.data.verifiedName || "WhatsApp"} (${res.data.displayPhoneNumber || "Connected"}) • Quality: ${res.data.qualityRating || "GREEN"}`,
        "success"
      );
      queryClient.invalidateQueries({ queryKey: ["whatsapp-config"] });
    } catch (err: any) {
      showToast(err.response?.data?.errorMessage || err.response?.data?.message || "Meta verification failed", "error");
    } finally {
      setTestingConnection(false);
    }
  };

  const ensureConfigSynced = async (scope: "provider" | "due" | "summary"): Promise<boolean> => {
    const saved = configData?.config;
    if (!saved) return true;

    const providerChanged =
      providerMode !== saved.providerMode ||
      (providerMode === "custom" &&
        (customWaba.phoneNumberId.trim() !== (saved.customWaba.phoneNumberId || "").trim() ||
          customWaba.wabaId.trim() !== (saved.customWaba.wabaId || "").trim() ||
          Boolean(customWaba.accessToken.trim())));

    const dueChanged =
      scope === "due" &&
      (dueSettings.includePaymentLink !== saved.dueReminders.includePaymentLink ||
        dueSettings.templateName.trim() !== (saved.dueReminders.templateName || "").trim() ||
        (dueSettings.templateLanguage.trim() || "en") !== (saved.dueReminders.templateLanguage || "en"));

    const summaryChanged =
      scope === "summary" &&
      (summarySettings.includeProfit !== saved.dailySummary.includeProfit ||
        summarySettings.includePendingDues !== saved.dailySummary.includePendingDues ||
        summarySettings.ownerPhone.trim() !== (saved.dailySummary.ownerPhone || "").trim() ||
        summarySettings.templateName.trim() !== (saved.dailySummary.templateName || "").trim() ||
        (summarySettings.templateLanguage.trim() || "en") !== (saved.dailySummary.templateLanguage || "en"));

    if (providerChanged || dueChanged || summaryChanged) {
      return handleSaveConfig();
    }
    return true;
  };

  const handleSendTestMessage = async () => {
    if (!testPhone.trim()) {
      showToast("Enter a WhatsApp phone number to test", "error");
      return;
    }
    const synced = await ensureConfigSynced("provider");
    if (!synced) return;

    setSendingTest(true);
    try {
      const res = await axios.post(
        "/api/whatsapp/test-message",
        { phone: testPhone.trim() },
        { headers: authHeaders }
      );
      showToast(res.data.message || "Test message sent via Meta API!", "success");
      refetchLogs();
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to send test message", "error");
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendSingleReminder = async (customer: DueCandidate) => {
    const synced = await ensureConfigSynced("due");
    if (!synced) return;

    setSendingSingleId(customer._id);
    try {
      const res = await axios.post(
        "/api/whatsapp/send-reminders",
        { customerIds: [customer._id], bypassCooldown: true },
        { headers: authHeaders }
      );
      if (res.data.sent > 0) {
        showToast(`Reminder sent to ${customer.name} via Meta API!`, "success");
      } else {
        const reason = res.data.results?.[0]?.reason || "Could not send reminder";
        showToast(reason, "error");
      }
      refetchCandidates();
      refetchLogs();
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to send reminder", "error");
    } finally {
      setSendingSingleId(null);
    }
  };

  const handleSendBulkReminders = async () => {
    if (selectedIds.length === 0) {
      showToast("Select at least one customer", "error");
      return;
    }
    const synced = await ensureConfigSynced("due");
    if (!synced) return;

    setSendingBulk(true);
    try {
      const res = await axios.post(
        "/api/whatsapp/send-reminders",
        { customerIds: selectedIds, bypassCooldown: true },
        { headers: authHeaders }
      );
      showToast(
        `Bulk dispatch complete: ${res.data.sent} sent, ${res.data.failed} failed, ${res.data.skipped} skipped`,
        res.data.sent > 0 ? "success" : "error"
      );
      setSelectedIds([]);
      refetchCandidates();
      refetchLogs();
    } catch (err: any) {
      showToast(err.response?.data?.message || "Bulk send failed", "error");
    } finally {
      setSendingBulk(false);
    }
  };

  const handleToggleOptOut = async (customer: DueCandidate) => {
    try {
      await axios.patch(
        `/api/whatsapp/customers/${customer._id}/opt-out`,
        { optOut: !customer.whatsappOptOut },
        { headers: authHeaders }
      );
      if (!customer.whatsappOptOut) {
        setSelectedIds((prev) => prev.filter((id) => id !== customer._id));
      }
      showToast(
        customer.whatsappOptOut
          ? `${customer.name} re-enabled for WhatsApp reminders`
          : `${customer.name} opted out of WhatsApp reminders`,
        "success"
      );
      refetchCandidates();
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to update preference", "error");
    }
  };

  const handleSendDailySummaryNow = async () => {
    const synced = await ensureConfigSynced("summary");
    if (!synced) return;

    setSendingSummary(true);
    try {
      const res = await axios.post(
        "/api/whatsapp/daily-summary/send-now",
        { phone: summarySettings.ownerPhone },
        { headers: authHeaders }
      );
      showToast(res.data.message || "Today's summary sent to your WhatsApp!", "success");
      refetchLogs();
    } catch (err: any) {
      showToast(err.response?.data?.message || "Failed to send summary", "error");
    } finally {
      setSendingSummary(false);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    showToast(`${label} copied!`, "success");
  };

  const candidates = candidatesData?.candidates || [];
  const filteredCandidates = candidates.filter((c) => {
    const matchesSearch =
      !candidateSearch.trim() ||
      c.name.toLowerCase().includes(candidateSearch.toLowerCase()) ||
      (c.phone || "").includes(candidateSearch);

    if (!matchesSearch) return false;
    if (candidateFilter === "eligible") return c.hasValidPhone && !c.whatsappOptOut;
    if (candidateFilter === "opted_out") return c.whatsappOptOut;
    if (candidateFilter === "no_phone") return !c.hasValidPhone;
    return true;
  });

  const selectableVisible = filteredCandidates.filter((c) => c.hasValidPhone && !c.whatsappOptOut);
  const allVisibleSelected =
    selectableVisible.length > 0 && selectableVisible.every((c) => selectedIds.includes(c._id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(selectableVisible.map((c) => c._id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...selectableVisible.map((c) => c._id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const stats = logsData?.stats || { total: 0, sent: 0, delivered: 0, read: 0, failed: 0 };
  const deliveryRate = stats.sent > 0 ? Math.round((stats.delivered / stats.sent) * 100) : 0;

  if (loadingConfig) return <Skeleton count={6} />;

  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-navy-950/20 relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-14 h-14 bg-emerald-500 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/30 shrink-0">
              <MessageCircle size={28} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5 mb-1">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                  WhatsApp Command Center
                </h1>
                <span
                  className={cn(
                    "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 border",
                    isApiReady
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/30"
                      : "bg-amber-500/20 text-amber-300 border-amber-400/30"
                  )}
                >
                  <span
                    className={cn(
                      "w-2 h-2 rounded-full",
                      isApiReady ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                    )}
                  />
                  {isApiReady ? "Meta Official API Ready" : "Meta API Setup Needed"}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-navy-200 font-medium">
                Automated Customer Udhaar Reminders &amp; Daily Owner Sales/Profit Pulse via Meta Cloud API
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => handleSaveConfig()}
              disabled={savingConfig}
              className="px-6 py-3.5 bg-accent-600 hover:bg-accent-500 text-white rounded-2xl font-black uppercase tracking-wider text-xs shadow-lg shadow-accent-600/30 transition-all flex items-center gap-2 active:scale-95 disabled:opacity-60"
            >
              {savingConfig ? <Loader2 size={16} className="animate-spin" /> : <Zap size={16} />}
              {savingConfig ? "Saving..." : "Save Automation Settings"}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Pending Udhaar Pool
            </span>
            <div className="p-2 bg-rose-50 text-rose-600 rounded-xl">
              <IndianRupee size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-navy-900">
            ₹{(candidatesData?.totalOutstandingDues || 0).toLocaleString("en-IN")}
          </p>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            {candidatesData?.totalCustomersWithDues || 0} customers ({candidatesData?.eligibleForAutoCount || 0} auto-ready)
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Today&apos;s Sales &amp; Bills
            </span>
            <div className="p-2 bg-navy-50 text-navy-700 rounded-xl">
              <Receipt size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-navy-900">
            ₹{(summaryPreview?.metrics?.totalSales || 0).toLocaleString("en-IN")}
          </p>
          <p className="text-xs text-emerald-600 font-bold mt-1">
            {summaryPreview?.metrics?.billCount || 0} bills • Profit ₹
            {(summaryPreview?.metrics?.totalProfit || 0).toLocaleString("en-IN")}
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Messages Sent (30d)
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <Send size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-navy-900">{stats.sent}</p>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            {stats.delivered} delivered • {stats.read} read • {stats.failed} failed
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Meta Delivery Rate
            </span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <CheckCheck size={16} />
            </div>
          </div>
          <p className="text-2xl font-black text-navy-900">{deliveryRate}%</p>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Webhook tracked in real time
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-sm">
        {[
          { id: "reminders", label: "Customer Dues Reminders", icon: IndianRupee },
          { id: "summary", label: "Daily Business Summary", icon: TrendingUp },
          { id: "setup", label: "Meta Cloud API & Templates", icon: Settings2 },
          { id: "logs", label: "Delivery & Audit Logs", icon: History },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as ActiveTab)}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
              activeTab === tab.id
                ? "bg-navy-900 text-white shadow-md"
                : "text-slate-600 hover:bg-navy-50 hover:text-navy-900"
            )}
          >
            <tab.icon size={15} className={activeTab === tab.id ? "text-accent-400" : ""} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: CUSTOMER DUES REMINDERS */}
      {activeTab === "reminders" && (
        <div className="space-y-6">
          {/* Automation Policy Card */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-black text-navy-900">
                  Automated Udhaar Recovery Rules
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  Automatically remind customers with pending dues on WhatsApp using official Meta templates
                </p>
              </div>
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <span className="text-xs font-black uppercase tracking-wider text-navy-900">
                  {dueSettings.enabled ? "Auto-Reminders ON" : "Auto-Reminders OFF"}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const prev = dueSettings.enabled;
                    const next = !prev;
                    setDueSettings((p) => ({ ...p, enabled: next }));
                    const ok = await handleSaveConfig({ dueEnabled: next });
                    if (!ok) {
                      setDueSettings((p) => ({ ...p, enabled: prev }));
                    }
                  }}
                  className={cn(
                    "relative inline-flex h-7 w-12 items-center rounded-full transition-colors",
                    dueSettings.enabled ? "bg-emerald-500" : "bg-slate-300"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform",
                      dueSettings.enabled ? "translate-x-6" : "translate-x-1"
                    )}
                  />
                </button>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                  Send Time (IST)
                </label>
                <select
                  value={dueSettings.sendHourIst}
                  onChange={(e) =>
                    setDueSettings({ ...dueSettings, sendHourIst: Number(e.target.value) })
                  }
                  className="w-full bg-surface border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-navy-900 outline-none focus:border-navy-700"
                >
                  {IST_HOURS_REMINDER.map((h) => (
                    <option key={h} value={h}>
                      {formatHourLabel(h)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                  Reminder Cooldown
                </label>
                <select
                  value={dueSettings.cooldownDays}
                  onChange={(e) =>
                    setDueSettings({ ...dueSettings, cooldownDays: Number(e.target.value) })
                  }
                  className="w-full bg-surface border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-navy-900 outline-none focus:border-navy-700"
                >
                  <option value={1}>Every 1 day (Daily)</option>
                  <option value={3}>Every 3 days (Recommended)</option>
                  <option value={7}>Every 7 days (Weekly)</option>
                  <option value={15}>Every 15 days</option>
                  <option value={30}>Every 30 days (Monthly)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                  Minimum Due Amount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={dueSettings.minDueAmount}
                  onChange={(e) =>
                    setDueSettings({ ...dueSettings, minDueAmount: Number(e.target.value) || 0 })
                  }
                  className="w-full bg-surface border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-navy-900 outline-none focus:border-navy-700"
                />
              </div>

              <div className="flex items-end">
                <label className="flex items-center gap-2.5 bg-surface border border-slate-200 rounded-xl px-3.5 py-2.5 w-full cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dueSettings.includePaymentLink}
                    onChange={(e) =>
                      setDueSettings({ ...dueSettings, includePaymentLink: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  <span className="text-xs font-bold text-navy-900">Include UPI ID &amp; Store Link</span>
                </label>
              </div>
            </div>
          </div>

          {/* Customers with Dues Table */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-black text-navy-900">
                  Customers With Pending Dues ({filteredCandidates.length})
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  Send instant 1-click reminders or run a bulk WhatsApp campaign via Meta Cloud API
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={toggleSelectAllVisible}
                  className="px-4 py-2.5 bg-navy-50 hover:bg-navy-100 text-navy-900 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
                >
                  {allVisibleSelected ? "Unselect All" : `Select All Eligible (${selectableVisible.length})`}
                </button>
                <button
                  onClick={handleSendBulkReminders}
                  disabled={sendingBulk || selectedIds.length === 0}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 shadow-md shadow-emerald-600/20"
                >
                  {sendingBulk ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                  Send Bulk ({selectedIds.length})
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={candidateSearch}
                  onChange={(e) => setCandidateSearch(e.target.value)}
                  placeholder="Search customer name or phone..."
                  className="w-full bg-surface border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm font-semibold text-navy-900 outline-none focus:border-navy-700"
                />
              </div>
              <select
                value={candidateFilter}
                onChange={(e) => setCandidateFilter(e.target.value as any)}
                className="bg-surface border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider text-navy-900 outline-none"
              >
                <option value="all">All Dues</option>
                <option value="eligible">Ready to Send</option>
                <option value="opted_out">Opted Out</option>
                <option value="no_phone">Invalid / Missing Phone</option>
              </select>
            </div>

            {loadingCandidates ? (
              <Skeleton count={4} />
            ) : filteredCandidates.length === 0 ? (
              <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-2xl">
                <CheckCircle2 size={32} className="mx-auto text-emerald-500 mb-2" />
                <p className="text-sm font-black text-navy-900">No customers match this filter</p>
                <p className="text-xs text-slate-500 mt-1">All pending dues are clear or filtered out.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-400">
                      <th className="py-3 px-3 w-10"></th>
                      <th className="py-3 px-3">Customer</th>
                      <th className="py-3 px-3">Phone</th>
                      <th className="py-3 px-3 text-right">Pending Due</th>
                      <th className="py-3 px-3">Last Reminded</th>
                      <th className="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredCandidates.map((c) => {
                      const canSend = c.hasValidPhone && !c.whatsappOptOut;
                      const isChecked = selectedIds.includes(c._id);
                      return (
                        <tr key={c._id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-3">
                            <input
                              type="checkbox"
                              disabled={!canSend}
                              checked={isChecked}
                              onChange={() =>
                                setSelectedIds((prev) =>
                                  prev.includes(c._id)
                                    ? prev.filter((id) => id !== c._id)
                                    : [...prev, c._id]
                                )
                              }
                              className="w-4 h-4 rounded text-emerald-600 disabled:opacity-30"
                            />
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-black text-navy-900">{c.name}</p>
                            {c.whatsappOptOut && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full mt-0.5">
                                <Ban size={10} /> Opted Out
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 font-semibold text-slate-600">
                            {c.hasValidPhone ? (
                              <span>+{c.normalizedPhone}</span>
                            ) : (
                              <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded-lg">
                                {c.phone ? `Invalid (${c.phone})` : "No Phone"}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right font-black text-rose-600">
                            {c.formattedDue}
                          </td>
                          <td className="py-3.5 px-3 text-xs text-slate-500 font-semibold">
                            {c.lastWhatsAppReminderAt ? (
                              <div>
                                <p>{format(new Date(c.lastWhatsAppReminderAt), "dd MMM, hh:mm a")}</p>
                                {c.cooldownRemainingDays > 0 && (
                                  <span className="text-[10px] text-amber-600 font-bold">
                                    Cooldown: {c.cooldownRemainingDays}d left
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">Never</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleToggleOptOut(c)}
                                className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                                title={c.whatsappOptOut ? "Allow Reminders" : "Mark Opt-Out"}
                              >
                                {c.whatsappOptOut ? "Opt-In" : "Opt-Out"}
                              </button>
                              <button
                                onClick={() => handleSendSingleReminder(c)}
                                disabled={!canSend || sendingSingleId === c._id}
                                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all"
                              >
                                {sendingSingleId === c._id ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : (
                                  <Send size={13} />
                                )}
                                Remind
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DAILY BUSINESS SUMMARY */}
      {activeTab === "summary" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-black text-navy-900">
                  Daily Owner Business Pulse (Aaj ka Hisab)
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  Receive your store&apos;s bills count, total sales, profit &amp; collections every evening on WhatsApp
                </p>
              </div>
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <span className="text-xs font-black uppercase tracking-wider text-navy-900">
                  {summarySettings.enabled ? "Daily Report ON" : "Daily Report OFF"}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const prev = summarySettings.enabled;
                    const next = !prev;
                    setSummarySettings((p) => ({ ...p, enabled: next }));
                    const ok = await handleSaveConfig({ summaryEnabled: next });
                    if (!ok) {
                      setSummarySettings((p) => ({ ...p, enabled: prev }));
                    }
                  }}
                  className={cn(
                    "relative inline-flex h-7 w-12 items-center rounded-full transition-colors",
                    summarySettings.enabled ? "bg-emerald-500" : "bg-slate-300"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform",
                      summarySettings.enabled ? "translate-x-6" : "translate-x-1"
                    )}
                  />
                </button>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                  Owner WhatsApp Number
                </label>
                <div className="relative">
                  <Smartphone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    value={summarySettings.ownerPhone}
                    onChange={(e) =>
                      setSummarySettings({ ...summarySettings, ownerPhone: e.target.value })
                    }
                    placeholder="e.g. 9876543210"
                    className="w-full bg-surface border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm font-bold text-navy-900 outline-none focus:border-navy-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                  Daily Delivery Time (IST)
                </label>
                <select
                  value={summarySettings.sendHourIst}
                  onChange={(e) =>
                    setSummarySettings({ ...summarySettings, sendHourIst: Number(e.target.value) })
                  }
                  className="w-full bg-surface border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-navy-900 outline-none focus:border-navy-700"
                >
                  {IST_HOURS_SUMMARY.map((h) => (
                    <option key={h} value={h}>
                      {formatHourLabel(h)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center gap-3 bg-surface border border-slate-200 rounded-2xl p-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={summarySettings.includeProfit}
                  onChange={(e) =>
                    setSummarySettings({ ...summarySettings, includeProfit: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-emerald-600"
                />
                <div>
                  <p className="text-xs font-black text-navy-900">Include Net Profit</p>
                  <p className="text-[11px] text-slate-500">Show today&apos;s earned profit margin</p>
                </div>
              </label>

              <label className="flex items-center gap-3 bg-surface border border-slate-200 rounded-2xl p-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={summarySettings.includePendingDues}
                  onChange={(e) =>
                    setSummarySettings({ ...summarySettings, includePendingDues: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-emerald-600"
                />
                <div>
                  <p className="text-xs font-black text-navy-900">Include Market Udhaar</p>
                  <p className="text-[11px] text-slate-500">Show total outstanding dues across customers</p>
                </div>
              </label>
            </div>

            {/* Live Today Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-4 rounded-2xl bg-navy-50 border border-navy-100">
                <p className="text-[10px] font-black uppercase tracking-wider text-navy-600">
                  Bills Created Today
                </p>
                <p className="text-xl font-black text-navy-900 mt-1">
                  {summaryPreview?.metrics?.billCount || 0}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100">
                <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                  Total Sales Today
                </p>
                <p className="text-xl font-black text-emerald-900 mt-1">
                  ₹{(summaryPreview?.metrics?.totalSales || 0).toLocaleString("en-IN")}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-100">
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">
                  Net Profit Today
                </p>
                <p className="text-xl font-black text-amber-900 mt-1">
                  ₹{(summaryPreview?.metrics?.totalProfit || 0).toLocaleString("en-IN")}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Collected Today
                </p>
                <p className="text-lg font-black text-navy-900 mt-1">
                  ₹{(summaryPreview?.metrics?.totalCollectedToday || 0).toLocaleString("en-IN")}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Today Udhaar Given
                </p>
                <p className="text-lg font-black text-rose-600 mt-1">
                  ₹{(summaryPreview?.metrics?.creditGivenToday || 0).toLocaleString("en-IN")}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Total Market Dues
                </p>
                <p className="text-lg font-black text-navy-900 mt-1">
                  ₹{(summaryPreview?.metrics?.totalMarketDues || 0).toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={handleSendDailySummaryNow}
                disabled={sendingSummary}
                className="px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-emerald-600/20 disabled:opacity-50"
              >
                {sendingSummary ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                Send Today&apos;s Summary Now
              </button>
              <button
                onClick={() => refetchSummary()}
                className="px-4 py-3.5 bg-slate-100 hover:bg-slate-200 text-navy-900 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-2"
              >
                <RefreshCw size={15} /> Refresh Numbers
              </button>
            </div>
          </div>

          {/* Live WhatsApp Bubble Preview */}
          <div className="lg:col-span-5 bg-[#e5ddd5] rounded-3xl p-5 border border-slate-300 shadow-inner flex flex-col justify-between">
            <div>
              <div className="bg-[#075e54] text-white px-4 py-3 rounded-2xl flex items-center gap-3 mb-4 shadow-sm">
                <div className="w-9 h-9 bg-emerald-400 text-navy-950 rounded-full flex items-center justify-center font-black">
                  B
                </div>
                <div>
                  <p className="text-sm font-black leading-none flex items-center gap-1.5">
                    BillScale Official <CheckCircle2 size={14} className="text-emerald-300" />
                  </p>
                  <p className="text-[10px] text-emerald-100 mt-0.5">TechMani System • Meta Verified Business</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl rounded-tl-none p-4 shadow-sm text-xs font-mono whitespace-pre-wrap text-slate-800 leading-relaxed border border-slate-200">
                {summaryPreview?.previewMessage || "Loading today's preview..."}
              </div>
            </div>

            <p className="text-[11px] text-slate-600 font-semibold mt-4 text-center">
              Delivered automatically every evening via Meta Official Cloud API
            </p>
          </div>
        </div>
      )}

      {/* TAB 3: META CLOUD API SETUP & TEMPLATES */}
      {activeTab === "setup" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Provider Selector */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-5">
              <div>
                <h2 className="text-lg font-black text-navy-900">
                  Meta Official WhatsApp Cloud API Mode
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  Choose BillScale&apos;s built-in official WABA or connect your own Meta Business Account
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setProviderMode("platform")}
                  className={cn(
                    "p-4 rounded-2xl border text-left transition-all",
                    providerMode === "platform"
                      ? "border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20"
                      : "border-slate-200 hover:bg-slate-50"
                  )}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Sparkles size={18} className="text-emerald-600" />
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                      Zero Setup
                    </span>
                  </div>
                  <p className="text-sm font-black text-navy-900">BillScale Official API</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Platform-managed Meta Cloud API. Works instantly for all stores.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setProviderMode("custom")}
                  className={cn(
                    "p-4 rounded-2xl border text-left transition-all",
                    providerMode === "custom"
                      ? "border-navy-700 bg-navy-50/70 ring-2 ring-navy-700/20"
                      : "border-slate-200 hover:bg-slate-50"
                  )}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Building2 size={18} className="text-navy-700" />
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-navy-100 text-navy-800">
                      Own Brand
                    </span>
                  </div>
                  <p className="text-sm font-black text-navy-900">Your Own Meta WABA</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Send from your own verified WhatsApp Business phone number.
                  </p>
                </button>
              </div>

              {providerMode === "platform" ? (
                <div
                  className={cn(
                    "p-4 rounded-2xl border flex items-start gap-3",
                    configData?.platformConfigured
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-amber-50 border-amber-200 text-amber-900"
                  )}
                >
                  {configData?.platformConfigured ? (
                    <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle size={20} className="text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div className="text-xs">
                    <p className="font-black">
                      {configData?.platformConfigured
                        ? `Platform Meta Sender Active (${configData.platformPhoneNumberIdHint})`
                        : "Server Meta Credentials Not Configured Yet"}
                    </p>
                    <p className="opacity-80 mt-1 leading-relaxed">
                      {configData?.platformConfigured
                        ? "BillScale's official Meta WhatsApp Cloud API is active and ready to dispatch reminders and daily summaries."
                        : "Add META_WHATSAPP_ACCESS_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID to backend/.env, or switch to 'Your Own Meta WABA'."}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 pt-2">
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <p className="text-xs font-black text-emerald-900">
                          1-Click Meta Embedded Signup (TechMani Shared App)
                        </p>
                        <p className="text-[11px] text-emerald-800/80">
                          Connect your own WhatsApp Business number with Facebook popup without copying tokens manually.
                        </p>
                      </div>
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                        {fbSdkReady ? "SDK Ready" : "HTTPS Required"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleEmbeddedSignup}
                      disabled={connectingEmbedded}
                      className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2"
                    >
                      {connectingEmbedded ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Zap size={14} />
                      )}
                      {connectingEmbedded
                        ? "Connecting Meta Account..."
                        : "Connect WhatsApp with Facebook"}
                    </button>
                    {!resolvedMetaConfigId && (
                      <p className="text-[10px] font-bold text-amber-800">
                        Note: Set META_WA_CONFIG_ID (or VITE_META_WA_CONFIG_ID) in env from Meta App → Facebook Login for Business.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">
                      Phone Number ID *
                    </label>
                    <input
                      type="text"
                      value={customWaba.phoneNumberId}
                      onChange={(e) =>
                        setCustomWaba({ ...customWaba, phoneNumberId: e.target.value })
                      }
                      placeholder="e.g. 412345678901234"
                      className="w-full bg-surface border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold text-navy-900 outline-none focus:border-navy-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">
                      WhatsApp Business Account (WABA) ID
                    </label>
                    <input
                      type="text"
                      value={customWaba.wabaId}
                      onChange={(e) => setCustomWaba({ ...customWaba, wabaId: e.target.value })}
                      placeholder="e.g. 109876543210987"
                      className="w-full bg-surface border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold text-navy-900 outline-none focus:border-navy-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">
                      Permanent System User Access Token *
                    </label>
                    <div className="relative">
                      <KeyRound size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="password"
                        value={customWaba.accessToken}
                        onChange={(e) =>
                          setCustomWaba({ ...customWaba, accessToken: e.target.value })
                        }
                        placeholder={
                          configData?.config.customWaba.hasAccessToken
                            ? `Saved (${configData.config.customWaba.accessTokenMasked}) — leave blank to keep`
                            : "EAAG..."
                        }
                        className="w-full bg-surface border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm font-bold text-navy-900 outline-none focus:border-navy-700"
                      />
                    </div>
                  </div>
                  {configData?.config.customWaba.isVerified && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-bold flex items-center justify-between">
                      <span>
                        Verified: {configData.config.customWaba.verifiedName} (
                        {configData.config.customWaba.displayPhoneNumber})
                      </span>
                      <span className="px-2 py-0.5 bg-emerald-200 rounded-md text-[10px]">
                        Quality: {configData.config.customWaba.qualityRating || "GREEN"}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testingConnection}
                  className="px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2"
                >
                  {testingConnection ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <ShieldCheck size={14} />
                  )}
                  Verify Meta Connection
                </button>
              </div>
            </div>

            {/* Quick Test & Webhook Box */}
            <div className="space-y-6">
              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <h3 className="text-base font-black text-navy-900">
                  Send Live Test Message (`hello_world`)
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  Test your Meta Cloud API setup immediately using Meta&apos;s built-in <code>hello_world</code> template.
                </p>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="tel"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    placeholder="Enter WhatsApp number (e.g. 9876543210)"
                    className="flex-1 bg-surface border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold text-navy-900 outline-none focus:border-navy-700"
                  />
                  <button
                    type="button"
                    onClick={handleSendTestMessage}
                    disabled={sendingTest}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2"
                  >
                    {sendingTest ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                    Send Test
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
                <h3 className="text-base font-black text-navy-900">
                  Meta Webhook (Delivery Ticks &amp; STOP Opt-Out)
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  Configure this Callback URL in Meta App Dashboard → WhatsApp → Configuration to track Sent/Delivered/Read statuses and auto-handle STOP replies.
                </p>
                <div className="flex items-center gap-2 bg-surface border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <code className="text-xs font-mono text-navy-900 truncate flex-1">
                    {configData?.webhookUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(configData?.webhookUrl || "", "Webhook URL")}
                    className="p-1.5 hover:bg-slate-200 rounded-lg text-navy-700"
                  >
                    <Copy size={14} />
                  </button>
                </div>
                {configData?.primaryWebhookHubUrl && (
                  <p className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                    Shared TechMani Hub: Meta App webhook points to{" "}
                    <code className="font-mono">{configData.primaryWebhookHubUrl}</code>, which verifies and forwards events here automatically.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Template Blueprints & Overrides */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-5">
            <div>
              <h3 className="text-lg font-black text-navy-900">
                Meta Utility Template Blueprints &amp; Overrides
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Create these two Utility templates in Meta WhatsApp Manager (exact variable order) or map your existing approved template names below.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Due Reminder Blueprint */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-navy-900">
                    1. Due Reminder Template
                  </span>
                  <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-black">
                    UTILITY
                  </span>
                </div>
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-xs font-mono text-slate-700 leading-relaxed">
                  {configData?.templateBlueprints.dueReminder.body}
                </div>
                <div className="text-[11px] text-slate-600 space-y-1">
                  {configData?.templateBlueprints.dueReminder.variables.map((v) => (
                    <p key={v} className="font-semibold">
                      • {v}
                    </p>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <input
                    type="text"
                    value={dueSettings.templateName}
                    onChange={(e) =>
                      setDueSettings({ ...dueSettings, templateName: e.target.value })
                    }
                    placeholder={configData?.templateBlueprints.dueReminder.name}
                    className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-navy-900"
                  />
                  <input
                    type="text"
                    value={dueSettings.templateLanguage}
                    onChange={(e) =>
                      setDueSettings({ ...dueSettings, templateLanguage: e.target.value })
                    }
                    placeholder="en"
                    className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-navy-900"
                  />
                </div>
              </div>

              {/* Daily Summary Blueprint */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-navy-900">
                    2. Daily Business Summary Template
                  </span>
                  <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-black">
                    UTILITY
                  </span>
                </div>
                <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-xs font-mono text-slate-700 leading-relaxed">
                  {configData?.templateBlueprints.dailySummary.body}
                </div>
                <div className="text-[11px] text-slate-600 space-y-1">
                  {configData?.templateBlueprints.dailySummary.variables.map((v) => (
                    <p key={v} className="font-semibold">
                      • {v}
                    </p>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <input
                    type="text"
                    value={summarySettings.templateName}
                    onChange={(e) =>
                      setSummarySettings({ ...summarySettings, templateName: e.target.value })
                    }
                    placeholder={configData?.templateBlueprints.dailySummary.name}
                    className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-navy-900"
                  />
                  <input
                    type="text"
                    value={summarySettings.templateLanguage}
                    onChange={(e) =>
                      setSummarySettings({ ...summarySettings, templateLanguage: e.target.value })
                    }
                    placeholder="en"
                    className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-navy-900"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DELIVERY & AUDIT LOGS */}
      {activeTab === "logs" && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-black text-navy-900">WhatsApp Delivery &amp; Audit Ledger</h2>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={logSearch}
                onChange={(e) => {
                  setLogSearch(e.target.value);
                  setLogPage(1);
                }}
                placeholder="Search recipient or phone..."
                className="bg-surface border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold text-navy-900 outline-none"
              />
              <select
                value={logType}
                onChange={(e) => {
                  setLogType(e.target.value);
                  setLogPage(1);
                }}
                className="bg-surface border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-navy-900"
              >
                <option value="all">All Types</option>
                <option value="due_reminder">Due Reminders</option>
                <option value="daily_summary">Daily Summaries</option>
                <option value="test_message">Test Messages</option>
              </select>
              <select
                value={logStatus}
                onChange={(e) => {
                  setLogStatus(e.target.value);
                  setLogPage(1);
                }}
                className="bg-surface border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-navy-900"
              >
                <option value="all">All Status</option>
                <option value="sent">Sent</option>
                <option value="delivered">Delivered</option>
                <option value="read">Read</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          </div>

          {loadingLogs ? (
            <Skeleton count={5} />
          ) : (logsData?.logs || []).length === 0 ? (
            <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-2xl">
              <History size={32} className="mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-black text-navy-900">No WhatsApp logs yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Sent reminders, daily summaries, and Meta delivery receipts will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <th className="py-3 px-3">Recipient</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Message Preview</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(logsData?.logs || []).map((log: any) => (
                    <tr key={log._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <p className="font-black text-navy-900">{log.recipientName}</p>
                        <p className="text-slate-500 font-semibold">+{log.recipientPhone}</p>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2.5 py-1 rounded-lg bg-navy-50 text-navy-800 font-black uppercase text-[10px]">
                          {log.messageType.replace("_", " ")}
                        </span>
                        <p className="text-[10px] text-slate-400 font-bold mt-1 uppercase">
                          {log.triggerType}
                        </p>
                      </td>
                      <td className="py-3 px-3 max-w-md">
                        <p className="text-slate-700 whitespace-pre-line line-clamp-3 font-medium">
                          {log.messagePreview}
                        </p>
                        {log.errorMessage && (
                          <p className="text-rose-600 font-bold mt-1">
                            Error ({log.errorCode}): {log.errorMessage}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase",
                            log.status === "read" && "bg-blue-50 text-blue-700",
                            log.status === "delivered" && "bg-emerald-50 text-emerald-700",
                            log.status === "sent" && "bg-teal-50 text-teal-700",
                            log.status === "failed" && "bg-rose-50 text-rose-700",
                            (log.status === "queued" || log.status === "skipped") &&
                              "bg-slate-100 text-slate-600"
                          )}
                        >
                          {log.status === "read" || log.status === "delivered" ? (
                            <CheckCheck size={12} />
                          ) : log.status === "failed" ? (
                            <XCircle size={12} />
                          ) : (
                            <Clock size={12} />
                          )}
                          {log.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right text-slate-500 font-semibold whitespace-nowrap">
                        {format(new Date(log.createdAt), "dd MMM, hh:mm a")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {logsData?.pagination?.totalPages > 1 && (
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs font-bold">
              <span className="text-slate-500">
                Page {logsData.pagination.page} of {logsData.pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  disabled={logPage <= 1}
                  onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  disabled={logPage >= logsData.pagination.totalPages}
                  onClick={() => setLogPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default WhatsAppAutomation;
