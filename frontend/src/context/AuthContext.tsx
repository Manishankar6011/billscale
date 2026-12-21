import  { createContext, useState, useContext, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { User } from '../types';
import { getStoredAttribution, trackEvent } from '../utils/analytics';

interface GoogleLoginOptions {
    referralCode?: string | undefined;
    companyName?: string | undefined;
    businessType?: string | undefined;
}

interface OnboardingPayload {
    companyName?: string | undefined;
    businessType?: string | undefined;
    phone?: string | undefined;
    referralCode?: string | undefined;
    skip?: boolean | undefined;
}

interface AuthContextType {
    user: User | null;
    setUser: (user: User | null) => void;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    googleLogin: (credential: string, options?: GoogleLoginOptions | string) => Promise<void>;
    completeOnboarding: (payload: OnboardingPayload) => Promise<void>;
    register: (name: string, email: string, password: string, companyName: string, businessType: string, referralCode?: string) => Promise<void>;
    logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const userTokenRef = useRef<string | undefined>(undefined);
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    userTokenRef.current = user?.token;

    const flattenUser = useCallback((data: any, token?: string): User => {
        const t = data.tenantId || {};
        return {
            ...data,
            tenantId: t._id || t,
            companyName: t.companyName || data.companyName,
            subscriptionStatus: t.subscriptionStatus || data.subscriptionStatus,
            planType: t.planType || data.planType,
            subscriptionExpiryDate: t.subscriptionExpiryDate || data.subscriptionExpiryDate,
            aiUsageCount: t.aiUsageCount !== undefined ? t.aiUsageCount : (data.aiUsageCount || 0),
            referralCode: t.referralCode || data.referralCode,
            logoUrl: t.logoUrl || data.logoUrl,
            billingEmail: t.billingEmail || data.billingEmail,
            billingAddress: t.billingAddress || data.billingAddress,
            phone: t.phone || data.phone,
            signature: t.signature || data.signature,
            upiId: t.upiId || data.upiId,
            gstin: t.gstin || data.gstin,
            pan: t.pan || data.pan,
            stateName: t.stateName || data.stateName,
            stateCode: t.stateCode || data.stateCode,
            invoiceFormat: t.invoiceFormat || data.invoiceFormat,
            businessType: t.businessType || data.businessType,
            onboardingCompleted: t.onboardingCompleted ?? data.onboardingCompleted ?? true,
            slug: t.slug || data.slug,
            socialLinks: t.socialLinks || data.socialLinks || {},
            enableInventoryImageUpload: t.enableInventoryImageUpload ?? data.enableInventoryImageUpload ?? false,
            token: token || data.token
        };
    }, []);

    useEffect(() => {
        const storedUser = localStorage.getItem('user');
        const lastActiveAt = localStorage.getItem('last_active_at');
        
        const syncProfile = async (token: string) => {
            try {
                axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
                const { data } = await axios.get('/api/auth/profile');
                const flattened = flattenUser(data, token);
                setUser(flattened);
                localStorage.setItem('user', JSON.stringify(flattened));
                localStorage.setItem('last_active_at', Date.now().toString());
            } catch (err) {
                console.error('Failed to sync profile:', err);
            }
        };

        // Setup axios interceptor to automatically handle 401 responses
        // (like when a token genuinely expires or JWT_SECRET changes), while
        // ignoring unauthenticated / auth endpoint failures so login/register/One Tap errors stay on-page.
        const interceptor = axios.interceptors.response.use(
            (response) => response,
            (error) => {
                const reqUrl = String(error.config?.url || '');
                const isAuthEndpoint =
                    reqUrl.includes('/api/auth/login') ||
                    reqUrl.includes('/api/auth/register') ||
                    reqUrl.includes('/api/auth/google') ||
                    reqUrl.includes('/api/auth/forgot-password') ||
                    reqUrl.includes('/api/auth/reset-password');
                const hasActiveSession = Boolean(localStorage.getItem('user'));

                if (error.response?.status === 401 && !isAuthEndpoint && hasActiveSession) {
                    console.warn('Unauthorized request - Token likely invalid or expired. Logging out.');
                    setUser(null);
                    localStorage.removeItem('user');
                    localStorage.removeItem('last_active_at');
                    delete axios.defaults.headers.common['Authorization'];
                    navigate('/login');
                }
                return Promise.reject(error);
            }
        );

        if (storedUser) {
            try {
                const userData = JSON.parse(storedUser);
                const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
                const now = Date.now();

                if (lastActiveAt && (now - parseInt(lastActiveAt, 10)) > THIRTY_DAYS_MS) {
                    console.log('Session expired due to 30 days of inactivity.');
                    localStorage.removeItem('user');
                    localStorage.removeItem('last_active_at');
                    delete axios.defaults.headers.common['Authorization'];
                    setUser(null);
                } else if (userData?.token) {
                    setUser(userData);
                    axios.defaults.headers.common['Authorization'] = `Bearer ${userData.token}`;
                    localStorage.setItem('last_active_at', now.toString());

                    // Sync profile fresh from DB
                    syncProfile(userData.token);
                }
            } catch {
                localStorage.removeItem('user');
                localStorage.removeItem('last_active_at');
            }
        }
        setLoading(false);

        return () => {
            axios.interceptors.response.eject(interceptor);
        };
    }, []);

    const updateStateAndStorage = useCallback((userData: User | null): User | null => {
        if (!userData) {
            setUser(null);
            localStorage.removeItem('user');
            return null;
        }
        // Preserve existing token if not provided in new data
        const flattened = flattenUser(userData, userData.token || userTokenRef.current);
        setUser(flattened);
        localStorage.setItem('user', JSON.stringify(flattened));
        return flattened;
    }, [flattenUser]);

    const login = useCallback(async (email: string, password: string) => {
        const { data } = await axios.post('/api/auth/login', { email, password });
        const flattened = updateStateAndStorage(data);
        localStorage.setItem('last_active_at', Date.now().toString());
        axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
        navigate(flattened?.onboardingCompleted === false ? '/onboarding' : '/dashboard');
    }, [navigate, updateStateAndStorage]);

    const googleLogin = useCallback(async (credential: string, options?: GoogleLoginOptions | string) => {
        const attribution = getStoredAttribution();
        const body =
            typeof options === 'string'
                ? { credential, referralCode: options, attribution }
                : {
                      credential,
                      referralCode: options?.referralCode,
                      companyName: options?.companyName,
                      businessType: options?.businessType,
                      attribution,
                  };
        const response = await axios.post('/api/auth/google', body);
        const { data, status } = response;
        if (status === 201) {
            trackEvent('CompleteRegistration', {
                method: 'google',
                utm_source: attribution?.utmSource || 'direct',
                utm_campaign: attribution?.utmCampaign || 'none',
            });
        }
        const flattened = updateStateAndStorage(data);
        localStorage.setItem('last_active_at', Date.now().toString());
        axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
        navigate(flattened?.onboardingCompleted === false ? '/onboarding' : '/dashboard');
    }, [navigate, updateStateAndStorage]);

    const completeOnboarding = useCallback(async (payload: OnboardingPayload) => {
        const { data } = await axios.put('/api/auth/onboarding', payload);
        updateStateAndStorage(data);
        localStorage.setItem('last_active_at', Date.now().toString());
        navigate('/dashboard');
    }, [navigate, updateStateAndStorage]);

    const register = useCallback(async (name: string, email: string, password: string, companyName: string, businessType: string, referralCode?: string) => {
        const attribution = getStoredAttribution();
        const { data } = await axios.post('/api/auth/register', { name, email, password, companyName, businessType, referralCode, attribution });
        trackEvent('CompleteRegistration', {
            method: 'email',
            business_type: businessType,
            utm_source: attribution?.utmSource || 'direct',
            utm_campaign: attribution?.utmCampaign || 'none',
        });
        updateStateAndStorage(data);
        localStorage.setItem('last_active_at', Date.now().toString());
        axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`;
        navigate('/dashboard');
    }, [navigate, updateStateAndStorage]);

    const logout = useCallback(() => {
        try {
            (window as any).google?.accounts?.id?.disableAutoSelect?.();
        } catch {}
        updateStateAndStorage(null);
        localStorage.removeItem('last_active_at');
        delete axios.defaults.headers.common['Authorization'];
        queryClient.clear();
        navigate('/login');
    }, [navigate, queryClient, updateStateAndStorage]);

    const contextValue = useMemo(
        () => ({ user, setUser: updateStateAndStorage, loading, login, googleLogin, completeOnboarding, register, logout }),
        [user, updateStateAndStorage, loading, login, googleLogin, completeOnboarding, register, logout]
    );

    return (
        <AuthContext.Provider value={contextValue}>
            {!loading && children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
