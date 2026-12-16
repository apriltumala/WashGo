import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Input, Screen } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { normalizeMobileNumber } from '../../lib/phone';
export default function RegisterScreen() {
    const { requestRegistrationOtp, signUp } = useAuth();
    const router = useRouter();
    const [step, setStep] = useState('details');
    const [fullName, setFullName] = useState('');
    const [phone, setPhone] = useState('');
    const [normalizedPhone, setNormalizedPhone] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [otpCode, setOtpCode] = useState('');
    const [cooldown, setCooldown] = useState(0);
    const [errorMsg, setErrorMsg] = useState(null);
    const [successMsg, setSuccessMsg] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    useEffect(() => {
        if (cooldown <= 0)
            return;
        const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);
    const handleSendOtp = async () => {
        setErrorMsg(null);
        setSuccessMsg(null);
        if (fullName.trim().length < 2) {
            setErrorMsg('Please enter your full name.');
            return;
        }
        const normalized = normalizeMobileNumber(phone);
        if (!normalized) {
            setErrorMsg('Please enter a valid mobile number (e.g., 0917 123 4567).');
            return;
        }
        if (password.length < 6) {
            setErrorMsg('Password must be at least 6 characters.');
            return;
        }
        if (password !== confirmPassword) {
            setErrorMsg('Passwords do not match.');
            return;
        }
        setSubmitting(true);
        const { error, phone: sentPhone } = await requestRegistrationOtp(normalized);
        setSubmitting(false);
        if (error) {
            setErrorMsg(error);
            return;
        }
        setNormalizedPhone(sentPhone || normalized);
        setStep('otp');
        setCooldown(60);
        setSuccessMsg(`A 6-digit OTP code was sent via SMS to ${sentPhone || normalized}.`);
    };
    const handleResendOtp = async () => {
        if (cooldown > 0)
            return;
        setErrorMsg(null);
        setSuccessMsg(null);
        setSubmitting(true);
        const { error } = await requestRegistrationOtp(normalizedPhone || phone);
        setSubmitting(false);
        if (error) {
            setErrorMsg(error);
            return;
        }
        setCooldown(60);
        setSuccessMsg(`A new OTP code was sent to ${normalizedPhone}.`);
    };
    const handleVerifyAndRegister = async () => {
        setErrorMsg(null);
        setSuccessMsg(null);
        if (!/^\d{6}$/.test(otpCode.trim())) {
            setErrorMsg('Please enter the 6-digit OTP code.');
            return;
        }
        setSubmitting(true);
        const { error, needsEmailConfirmation } = await signUp({
            phone: normalizedPhone || phone,
            password,
            fullName,
            otpCode: otpCode.trim(),
        });
        setSubmitting(false);
        if (error) {
            setErrorMsg(error);
            return;
        }
        if (needsEmailConfirmation) {
            setSuccessMsg('Account verified and created! Please sign in.');
            setTimeout(() => router.replace('/(auth)/login'), 1500);
        }
    };
    return (<Screen contentContainerStyle={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.inner}>
        <View style={styles.header}>
          <Text style={styles.title}>
            {step === 'details' ? 'Create Account' : 'Verify Mobile Number'}
          </Text>
          <Text style={styles.subtitle}>
            {step === 'details'
            ? 'Join WashGo using your mobile number'
            : `Enter the 6-digit SMS OTP sent to ${normalizedPhone}`}
          </Text>
        </View>

        <Card style={styles.card}>
          {errorMsg ? (<View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={18} color={Colors.danger}/>
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>) : null}

          {successMsg ? (<View style={styles.successBanner}>
              <Ionicons name="checkmark-circle" size={18} color={Colors.success}/>
              <Text style={styles.successBannerText}>{successMsg}</Text>
            </View>) : null}

          {step === 'details' ? (<>
              <Input label="Full Name" placeholder="Alex Rivera" value={fullName} onChangeText={setFullName}/>

              <Input label="Mobile Number" placeholder="0917 123 4567" keyboardType="phone-pad" autoComplete="tel" value={phone} onChangeText={setPhone}/>

              <Input label="Password" placeholder="At least 6 characters" secureTextEntry value={password} onChangeText={setPassword}/>

              <Input label="Confirm Password" placeholder="Re-enter your password" secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword}/>

              <Button title="Send OTP Code" onPress={handleSendOtp} loading={submitting} icon="chatbubble-ellipses-outline"/>
            </>) : (<>
              <Input label="6-Digit OTP Code" placeholder="123456" keyboardType="number-pad" maxLength={6} value={otpCode} onChangeText={setOtpCode} style={styles.otpInput}/>

              <Button title="Verify & Create Account" onPress={handleVerifyAndRegister} loading={submitting} icon="checkmark-circle-outline"/>

              <Button title={cooldown > 0 ? `Resend OTP (${cooldown}s)` : 'Resend OTP'} variant="secondary" disabled={cooldown > 0 || submitting} onPress={handleResendOtp} icon="refresh-outline"/>

              <Button title="Change Mobile Number" variant="outline" disabled={submitting} onPress={() => {
                setStep('details');
                setOtpCode('');
                setErrorMsg(null);
                setSuccessMsg(null);
            }}/>
            </>)}

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <Link href="/(auth)/login" style={styles.linkText}>
              Sign In
            </Link>
          </View>
        </Card>
      </KeyboardAvoidingView>
    </Screen>);
}
const styles = StyleSheet.create({
    container: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingVertical: Spacing.xl,
    },
    inner: {
        width: '100%',
        maxWidth: 440,
        alignSelf: 'center',
        gap: Spacing.lg,
    },
    header: {
        alignItems: 'center',
        gap: Spacing.xs,
    },
    title: {
        fontSize: 26,
        fontWeight: '800',
        color: Colors.text,
    },
    subtitle: {
        fontSize: 14,
        color: Colors.textSecondary,
        textAlign: 'center',
    },
    card: {
        gap: Spacing.md,
    },
    otpInput: {
        textAlign: 'center',
        fontSize: 22,
        fontWeight: '800',
        letterSpacing: 8,
    },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.dangerBg,
        borderRadius: Radius.md,
        padding: Spacing.md,
        gap: Spacing.sm,
    },
    errorBannerText: {
        flex: 1,
        color: Colors.danger,
        fontSize: 13,
        fontWeight: '500',
    },
    successBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.successBg,
        borderRadius: Radius.md,
        padding: Spacing.md,
        gap: Spacing.sm,
    },
    successBannerText: {
        flex: 1,
        color: Colors.success,
        fontSize: 13,
        fontWeight: '600',
    },
    footerRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: Spacing.xs,
    },
    footerText: {
        fontSize: 14,
        color: Colors.textSecondary,
    },
    linkText: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.primary,
    },
});
