import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { addNotificationResponseListener } from '../lib/notifications';

function MobileWebFrame({ children }) {
    const { width } = useWindowDimensions();
    if (Platform.OS !== 'web') {
        return children;
    }
    const isDesktop = width >= 500;
    return (<View style={[styles.webBackdrop, isDesktop && styles.webBackdropDesktop]}>
      <View style={[styles.webPhoneFrame, isDesktop && styles.webPhoneFrameDesktop]}>
        {children}
      </View>
    </View>);
}

function RoleGate() {
    const { session, profile, loading } = useAuth();
    const router = useRouter();
    useEffect(() => {
        if (Platform.OS === 'web')
            return;
        const subscription = addNotificationResponseListener((response) => {
            const bookingId = response?.notification?.request?.content?.data?.bookingId;
            if (bookingId && profile?.role === 'customer') {
                router.push(`/(customer)/order/${bookingId}`);
            }
        });
        return () => {
            subscription?.remove();
        };
    }, [profile?.role, router]);
    const isAuthenticated = Boolean(session && profile);
    const isCustomer = isAuthenticated && profile?.role !== 'admin' && profile?.role !== 'staff';
    const isStaff = isAuthenticated && profile?.role === 'staff';
    const isAdmin = isAuthenticated && profile?.role === 'admin';
    return (<Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={loading}>
        <Stack.Screen name="index"/>
      </Stack.Protected>
      <Stack.Protected guard={!loading && !isAuthenticated}>
        <Stack.Screen name="(auth)"/>
      </Stack.Protected>
      <Stack.Protected guard={!loading && isCustomer}>
        <Stack.Screen name="(customer)"/>
      </Stack.Protected>
      <Stack.Protected guard={!loading && isStaff}>
        <Stack.Screen name="(staff)"/>
      </Stack.Protected>
      <Stack.Protected guard={!loading && isAdmin}>
        <Stack.Screen name="(admin)"/>
      </Stack.Protected>
    </Stack>);
}

export default function RootLayout() {
    return (<SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark"/>
        <MobileWebFrame>
          <RoleGate />
        </MobileWebFrame>
      </AuthProvider>
    </SafeAreaProvider>);
}

const styles = StyleSheet.create({
    webBackdrop: {
        flex: 1,
        backgroundColor: '#F4F8FD',
    },
    webBackdropDesktop: {
        backgroundColor: '#E6EEF8',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 20,
        paddingHorizontal: 16,
    },
    webPhoneFrame: {
        flex: 1,
        width: '100%',
        backgroundColor: '#F4F8FD',
    },
    webPhoneFrameDesktop: {
        maxWidth: 430,
        maxHeight: 880,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: '#CBD8EA',
        overflow: 'hidden',
        boxShadow: '0px 10px 24px rgba(15, 37, 64, 0.14)',
    },
});
