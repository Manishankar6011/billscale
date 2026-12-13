import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

declare global {
    interface Window {
        google?: {
            accounts?: {
                id?: {
                    initialize: (config: {
                        client_id: string;
                        callback: (response: { credential?: string }) => void;
                        auto_select?: boolean;
                        cancel_on_tap_outside?: boolean;
                        itp_support?: boolean;
                        use_fedcm_for_prompt?: boolean;
                    }) => void;
                    prompt: (momentListener?: (notification: any) => void) => void;
                    renderButton: (
                        parent: HTMLElement,
                        options: {
                            theme?: 'outline' | 'filled_blue' | 'filled_black';
                            size?: 'large' | 'medium' | 'small';
                            text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
                            shape?: 'rectangular' | 'pill' | 'circle' | 'square';
                            logo_alignment?: 'left' | 'center';
                            width?: number | string;
                        }
                    ) => void;
                    cancel: () => void;
                    disableAutoSelect: () => void;
                };
            };
        };
    }
}

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

let initializedClientId: string | null = null;
let activeCredentialHandler: ((credential: string) => void) | null = null;

export const ensureGoogleInitialized = (
    onCredential: (credential: string) => void
): boolean => {
    const googleId = window.google?.accounts?.id;
    if (!googleId || !GOOGLE_CLIENT_ID) return false;

    activeCredentialHandler = onCredential;

    if (initializedClientId !== GOOGLE_CLIENT_ID) {
        googleId.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (response: { credential?: string }) => {
                if (response?.credential && activeCredentialHandler) {
                    activeCredentialHandler(response.credential);
                }
            },
            auto_select: true,
            cancel_on_tap_outside: false,
            itp_support: true,
            use_fedcm_for_prompt: true,
        });
        initializedClientId = GOOGLE_CLIENT_ID;
    }

    return true;
};

/**
 * Automatically triggers Google One Tap on the Homescreen (/) and Auth pages
 * (/login, /register) when the user is not signed in.
 */
const GoogleOneTap = () => {
    const { user, googleLogin } = useAuth();
    const { showToast } = useToast();
    const location = useLocation();
    const handlingRef = useRef(false);

    const isEligibleRoute =
        location.pathname === '/' ||
        location.pathname === '/login' ||
        location.pathname === '/register';

    useEffect(() => {
        if (user || !isEligibleRoute || !GOOGLE_CLIENT_ID) {
            try {
                window.google?.accounts?.id?.cancel?.();
            } catch {}
            return;
        }

        const handleCredential = async (credential: string) => {
            if (handlingRef.current) return;
            handlingRef.current = true;
            try {
                const params = new URLSearchParams(window.location.search);
                const refCode = params.get('ref') || undefined;
                await googleLogin(credential, refCode);
                showToast('Signed in with Google!', 'success');
            } catch (error: any) {
                showToast(
                    error.response?.data?.message || 'Google sign-in failed',
                    'error'
                );
            } finally {
                handlingRef.current = false;
            }
        };

        let cancelled = false;
        let attempts = 0;

        const tryPrompt = () => {
            if (cancelled) return;
            if (ensureGoogleInitialized(handleCredential)) {
                try {
                    window.google?.accounts?.id?.prompt?.();
                } catch {}
                return;
            }
            if (attempts < 25) {
                attempts += 1;
                window.setTimeout(tryPrompt, 200);
            }
        };

        tryPrompt();

        return () => {
            cancelled = true;
            try {
                window.google?.accounts?.id?.cancel?.();
            } catch {}
        };
    }, [user, isEligibleRoute, googleLogin, showToast]);

    return null;
};

export default GoogleOneTap;
