import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, } from 'react';
import { getFriendlyErrorMessage } from '../lib/format';
import { registerForPushNotificationsAsync, scheduleLocalOrderNotification, } from '../lib/notifications';
import { mobileToAuthEmail, normalizeMobileNumber, toAuthEmail } from '../lib/phone';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { requestOtpViaServer } from '../lib/textbee';
const AuthContext = createContext(undefined);
export function AuthProvider({ children }) {
    const [session, setSession] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [authError, setAuthError] = useState(null);
    const loadProfile = useCallback(async (userId) => {
        try {
            setAuthError(null);
            const { data, error } = await supabase
                .from('users')
                .select('*')
                .eq('id', userId)
                .single();
            if (error) {
                setAuthError(getFriendlyErrorMessage(error));
                return null;
            }
            const loaded = data;
            setProfile(loaded);
            // Register & persist Expo push token in the background
            registerForPushNotificationsAsync()
                .then(async (token) => {
                if (token && token !== loaded.expo_push_token) {
                    await supabase
                        .from('users')
                        .update({ expo_push_token: token })
                        .eq('id', userId);
                }
            })
                .catch(() => { });
            return loaded;
        }
        catch (err) {
            setAuthError(getFriendlyErrorMessage(err));
            return null;
        }
    }, []);
    useEffect(() => {
        let mounted = true;
        async function bootstrap() {
            if (!isSupabaseConfigured) {
                if (mounted) {
                    setAuthError('Supabase is not configured. Copy .env.example to .env and add your keys.');
                    setLoading(false);
                }
                return;
            }
            try {
                const { data: { session: initialSession }, } = await supabase.auth.getSession();
                if (!mounted)
                    return;
                setSession(initialSession);
                if (initialSession?.user) {
                    await loadProfile(initialSession.user.id);
                }
            }
            catch (err) {
                if (mounted)
                    setAuthError(getFriendlyErrorMessage(err));
            }
            finally {
                if (mounted)
                    setLoading(false);
            }
        }
        bootstrap();
        const { data: { subscription }, } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
            if (!mounted)
                return;
            setSession(nextSession);
            if (nextSession?.user) {
                await loadProfile(nextSession.user.id);
            }
            else {
                setProfile(null);
            }
            setLoading(false);
        });
        return () => {
            mounted = false;
            subscription.unsubscribe();
        };
    }, [loadProfile]);
    // Realtime notification listener for signed-in user
    useEffect(() => {
        if (!session?.user?.id || !isSupabaseConfigured)
            return;
        const channel = supabase
            .channel(`user-notifications-${session.user.id}`)
            .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${session.user.id}`,
        }, (payload) => {
            const row = payload.new;
            if (row.title && row.body) {
                scheduleLocalOrderNotification(row.title, row.body, row.booking_id);
            }
        })
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [session?.user?.id]);
    const signIn = useCallback(async (mobileOrEmail, password) => {
        try {
            setAuthError(null);
            const authEmail = toAuthEmail(mobileOrEmail);
            if (!authEmail) {
                return { error: 'Please enter a valid mobile number (e.g., 0917 123 4567).' };
            }
            const { error } = await supabase.auth.signInWithPassword({
                email: authEmail,
                password,
            });
            if (error) {
                return { error: getFriendlyErrorMessage(error) };
            }
            return {};
        }
        catch (err) {
            return { error: getFriendlyErrorMessage(err) };
        }
    }, []);
    const requestRegistrationOtp = useCallback(async (rawPhone) => {
        try {
            setAuthError(null);
            const normalized = normalizeMobileNumber(rawPhone);
            if (!normalized) {
                return { error: 'Please enter a valid mobile number (e.g., 0917 123 4567).' };
            }
            const result = await requestOtpViaServer(normalized);
            return { phone: result.phone || normalized };
        }
        catch (err) {
            return { error: getFriendlyErrorMessage(err) };
        }
    }, []);
    const signUp = useCallback(async ({ password, fullName, phone, otpCode }) => {
        try {
            setAuthError(null);
            const normalized = normalizeMobileNumber(phone);
            if (!normalized) {
                return { error: 'Please enter a valid mobile number.' };
            }
            const cleanOtp = String(otpCode ?? '').trim();
            if (!/^\d{6}$/.test(cleanOtp)) {
                return { error: 'Please enter the 6-digit OTP sent to your mobile number.' };
            }
            const { error: verifyError } = await supabase.rpc('verify_phone_otp', {
                p_phone: normalized,
                p_code: cleanOtp,
            });
            if (verifyError) {
                return { error: getFriendlyErrorMessage(verifyError) };
            }
            const authEmail = mobileToAuthEmail(normalized);
            const { data, error } = await supabase.auth.signUp({
                email: authEmail,
                password,
                options: {
                    data: {
                        full_name: fullName.trim(),
                        phone: normalized,
                        phone_verified: true,
                    },
                },
            });
            if (error) {
                return { error: getFriendlyErrorMessage(error) };
            }
            if (!data.session) {
                const { error: loginError } = await supabase.auth.signInWithPassword({
                    email: authEmail,
                    password,
                });
                if (loginError) {
                    return { needsEmailConfirmation: true };
                }
            }
            return {};
        }
        catch (err) {
            return { error: getFriendlyErrorMessage(err) };
        }
    }, []);
    const signOut = useCallback(async () => {
        await supabase.auth.signOut();
        setProfile(null);
        setSession(null);
    }, []);
    const refreshProfile = useCallback(async () => {
        if (session?.user?.id) {
            await loadProfile(session.user.id);
        }
    }, [loadProfile, session?.user?.id]);
    const updateProfile = useCallback(async (updates) => {
        if (!session?.user?.id)
            return { error: 'Not signed in.' };
        try {
            const { data, error } = await supabase
                .from('users')
                .update(updates)
                .eq('id', session.user.id)
                .select('*')
                .single();
            if (error)
                return { error: getFriendlyErrorMessage(error) };
            setProfile(data);
            return {};
        }
        catch (err) {
            return { error: getFriendlyErrorMessage(err) };
        }
    }, [session?.user?.id]);
    const changePassword = useCallback(async (currentPassword, newPassword) => {
        const email = session?.user?.email ||
            profile?.email ||
            (profile?.phone ? mobileToAuthEmail(profile.phone) : null);
        if (!email) {
            return { error: 'Not signed in.' };
        }
        try {
            const { error: verifyError } = await supabase.auth.signInWithPassword({
                email,
                password: currentPassword,
            });
            if (verifyError) {
                const msg = verifyError.message?.toLowerCase().includes('invalid login credentials')
                    ? 'Current password is incorrect.'
                    : getFriendlyErrorMessage(verifyError);
                return { error: msg };
            }
            const { error: updateError } = await supabase.auth.updateUser({
                password: newPassword,
            });
            if (updateError) {
                return { error: getFriendlyErrorMessage(updateError) };
            }
            return {};
        }
        catch (err) {
            return { error: getFriendlyErrorMessage(err) };
        }
    }, [profile?.email, session?.user?.email]);
    const value = useMemo(() => ({
        session,
        profile,
        loading,
        authError,
        signIn,
        requestRegistrationOtp,
        signUp,
        signOut,
        refreshProfile,
        updateProfile,
        changePassword,
    }), [session, profile, loading, authError, signIn, requestRegistrationOtp, signUp, signOut, refreshProfile, updateProfile, changePassword]);
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth must be used inside an AuthProvider');
    }
    return ctx;
}
