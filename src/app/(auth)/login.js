import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Input, Screen } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { toAuthEmail } from '../../lib/phone';
const DEMO_ACCOUNTS = __DEV__
    ? [
        { label: 'Customer', mobile: '09170000001', fallbackEmail: 'customer@washgo.app', password: 'Password123!', icon: 'person-outline' },
        { label: 'Staff', mobile: '09170000002', fallbackEmail: 'staff@washgo.app', password: 'Password123!', icon: 'shirt-outline' },
        { label: 'Admin', mobile: '09170000003', fallbackEmail: 'admin@washgo.app', password: 'Password123!', icon: 'shield-checkmark-outline' },
    ]
    : [];
export default function LoginScreen() {
    const { signIn, authError } = useAuth();
    const [mobile, setMobile] = useState('');
    const [password, setPassword] = useState('');
    const [formError, setFormError] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const handleLogin = async () => {
        setFormError(null);
        if (!toAuthEmail(mobile)) {
            setFormError('Please enter a valid mobile number (e.g., 0917 123 4567).');
            return;
        }
        if (password.length < 6) {
            setFormError('Password must be at least 6 characters.');
            return;
        }
        setSubmitting(true);
        const { error } = await signIn(mobile, password);
        setSubmitting(false);
        if (error) {
            setFormError(error);
        }
    };
    const handleDemoLogin = async (acc) => {
        setFormError(null);
        setMobile(acc.mobile);
        setPassword(acc.password);
        setSubmitting(true);
        let { error } = await signIn(acc.mobile, acc.password);
        if (error && acc.fallbackEmail) {
            const fallbackResult = await signIn(acc.fallbackEmail, acc.password);
            if (!fallbackResult.error) {
                error = undefined;
            }
        }
        setSubmitting(false);
        if (error) {
            setFormError(`${error} (Make sure you ran supabase/seed_demo_users.sql)`);
        }
    };
    const displayError = formError || authError;
    return (<Screen contentContainerStyle={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.inner}>
        <View style={styles.header}>
          <View style={styles.logoBadge}>
            <Ionicons name="water" size={34} color={Colors.white}/>
          </View>
          <Text style={styles.brand}>WashGo</Text>
          <Text style={styles.tagline}>
            Sign in with your mobile number as Customer, Staff, or Admin
          </Text>
        </View>

        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Welcome Back</Text>

          {displayError ? (<View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={18} color={Colors.danger}/>
              <Text style={styles.errorBannerText}>{displayError}</Text>
            </View>) : null}

          <Input label="Mobile Number" placeholder="0917 123 4567" autoCapitalize="none" keyboardType="phone-pad" autoComplete="tel" value={mobile} onChangeText={setMobile}/>

          <Input label="Password" placeholder="Enter your password" secureTextEntry autoComplete="password" value={password} onChangeText={setPassword}/>

          <Button title="Sign In" onPress={handleLogin} loading={submitting} icon="log-in-outline"/>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>New to WashGo? </Text>
            <Link href="/(auth)/register" style={styles.linkText}>
              Create Customer Account
            </Link>
          </View>
        </Card>

        {__DEV__ ? (
          <Card style={styles.demoCard}>
            <Text style={styles.demoTitle}>Quick Demo Accounts</Text>
            <Text style={styles.demoSub}>
              Password: Password123! (seeded via supabase/seed_demo_users.sql)
            </Text>
            <View style={styles.demoRow}>
              {DEMO_ACCOUNTS.map((acc) => (<Pressable key={acc.label} disabled={submitting} onPress={() => handleDemoLogin(acc)} style={({ pressed }) => [styles.demoBtn, pressed && { opacity: 0.8 }]}>
                  <Ionicons name={acc.icon} size={18} color={Colors.primary}/>
                  <Text style={styles.demoBtnText}>{acc.label}</Text>
                </Pressable>))}
            </View>
          </Card>
        ) : null}
      </KeyboardAvoidingView>
    </Screen>);
}
const styles = StyleSheet.create({
    container: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingVertical: Spacing.xxl,
    },
    inner: {
        width: '100%',
        maxWidth: 440,
        alignSelf: 'center',
        gap: Spacing.xl,
    },
    header: {
        alignItems: 'center',
        gap: Spacing.xs,
    },
    logoBadge: {
        width: 68,
        height: 68,
        borderRadius: 22,
        backgroundColor: Colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: Spacing.xs,
    },
    brand: {
        fontSize: 28,
        fontWeight: '800',
        color: Colors.text,
    },
    tagline: {
        fontSize: 14,
        color: Colors.textSecondary,
        textAlign: 'center',
    },
    card: {
        gap: Spacing.md,
    },
    cardTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: Colors.text,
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
    demoCard: {
        gap: Spacing.sm,
        backgroundColor: Colors.primaryLight,
        borderColor: Colors.primarySoft,
    },
    demoTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.primaryDark,
    },
    demoSub: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    demoRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
        marginTop: 2,
    },
    demoBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: Colors.surface,
        borderWidth: 1,
        borderColor: Colors.primarySoft,
        borderRadius: Radius.md,
        paddingVertical: 10,
    },
    demoBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primary,
    },
});
