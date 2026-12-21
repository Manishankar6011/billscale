import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
    GOOGLE_CLIENT_ID,
    acquireGoogleAuthLock,
    ensureGoogleInitialized,
    registerGoogleHandler,
    releaseGoogleAuthLock,
} from './GoogleOneTap';
import { getStoredAttribution } from '../utils/analytics';

const GoogleLogoIcon = () => (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
        />
        <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
        />
        <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
        />
        <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
        />
    </svg>
);

interface GoogleSignInBoxProps {
    label?: string;
    buttonText?: 'continue_with' | 'signup_with' | 'signin_with';
    referralCode?: string;
    companyName?: string;
    businessType?: string;
    onLoadingChange?: (loading: boolean) => void;
}

/**
 * Prominent top Google Sign-In / Sign-Up block with One Tap status badge.
 */
const GoogleSignInBox: React.FC<GoogleSignInBoxProps> = ({
    label = 'Continue with Google',
    buttonText = 'continue_with',
    referralCode,
    companyName,
    businessType,
    onLoadingChange,
}) => {
    const { googleLogin } = useAuth();
    const { showToast } = useToast();
    const [googleLoading, setGoogleLoading] = useState(false);
    const [gisReady, setGisReady] = useState(false);
    const googleBtnRef = useRef<HTMLDivElement>(null);
    const extraRef = useRef({ referralCode, companyName, businessType });
    extraRef.current = { referralCode, companyName, businessType };

    const setLoadingState = (val: boolean) => {
        setGoogleLoading(val);
        onLoadingChange?.(val);
    };

    const handleGoogleCredential = async (credential: string) => {
        if (!acquireGoogleAuthLock()) return;
        setLoadingState(true);
        try {
            const params = new URLSearchParams(window.location.search);
            const refFromUrl = params.get('ref') || getStoredAttribution()?.refCode || undefined;
            await googleLogin(credential, {
                referralCode: extraRef.current.referralCode || refFromUrl,
                companyName: extraRef.current.companyName,
                businessType: extraRef.current.businessType,
            });
            showToast('Signed in with Google!', 'success');
        } catch (error: any) {
            showToast(error.response?.data?.message || 'Google sign-in failed', 'error');
        } finally {
            releaseGoogleAuthLock();
            setLoadingState(false);
        }
    };

    const handleCredentialRef = useRef(handleGoogleCredential);
    handleCredentialRef.current = handleGoogleCredential;

    useEffect(() => {
        if (!GOOGLE_CLIENT_ID) return;

        let cancelled = false;
        let attempts = 0;

        const onCredential = (credential: string) => {
            handleCredentialRef.current(credential);
        };

        const renderGoogleButton = () => {
            if (cancelled) return;
            const container = googleBtnRef.current;
            const ready = ensureGoogleInitialized(onCredential, 'button');

            if (ready && container && window.google?.accounts?.id) {
                container.innerHTML = '';
                const measuredWidth = container.clientWidth || container.parentElement?.clientWidth || 300;
                const width = Math.min(400, Math.max(200, measuredWidth));
                window.google.accounts.id.renderButton(container, {
                    theme: 'outline',
                    size: 'large',
                    text: buttonText,
                    shape: 'rectangular',
                    logo_alignment: 'center',
                    width,
                });
                setGisReady(true);
                return;
            }

            if (attempts < 25) {
                attempts += 1;
                window.setTimeout(renderGoogleButton, 200);
            }
        };

        renderGoogleButton();

        return () => {
            cancelled = true;
            registerGoogleHandler('button', null);
        };
    }, [buttonText]);

    const handleFallbackGoogleClick = () => {
        if (!GOOGLE_CLIENT_ID) {
            showToast(
                'Google Sign-In requires VITE_GOOGLE_CLIENT_ID in frontend .env',
                'info'
            );
            return;
        }
        if (ensureGoogleInitialized((c) => handleCredentialRef.current(c), 'button')) {
            window.google?.accounts?.id?.prompt?.();
        } else {
            showToast('Google Sign-In is still loading, please try again.', 'info');
        }
    };

    return (
        <div className="rounded-2xl bg-navy-50/80 border border-navy-100 p-4 mb-6">
            <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-navy-800">
                    {label}
                </span>
                <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        gisReady
                            ? 'bg-accent-50 border-accent-200 text-accent-700'
                            : 'bg-white border-navy-200 text-navy-700'
                    }`}
                >
                    <span
                        className={`w-1.5 h-1.5 rounded-full ${
                            gisReady ? 'bg-accent-500 animate-pulse' : 'bg-navy-400'
                        }`}
                    />
                    {gisReady ? 'One Tap Ready' : 'Quick Sign-In'}
                </span>
            </div>

            {googleLoading ? (
                <div className="w-full h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center gap-2 text-sm font-bold text-navy-900">
                    <Loader2 size={16} className="animate-spin text-accent-600" />
                    Signing in with Google...
                </div>
            ) : (
                <>
                    <div
                        ref={googleBtnRef}
                        className={
                            gisReady
                                ? 'w-full flex justify-center min-h-[44px]'
                                : 'w-full h-0 overflow-hidden opacity-0 pointer-events-none'
                        }
                    />
                    {!gisReady && (
                        <button
                            type="button"
                            onClick={handleFallbackGoogleClick}
                            className="w-full h-11 px-4 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl flex items-center justify-center gap-3 text-sm font-bold text-slate-800 shadow-sm transition-all active:scale-[0.99]"
                        >
                            <GoogleLogoIcon />
                            <span>{label}</span>
                        </button>
                    )}
                </>
            )}
        </div>
    );
};

export default GoogleSignInBox;
