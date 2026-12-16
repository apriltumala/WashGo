import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { Colors, Spacing } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
export default function SplashScreen() {
    const { authError } = useAuth();
    return (<View style={styles.container}>
      <View style={styles.logoCircle}>
        <Ionicons name="water" size={48} color={Colors.white}/>
      </View>
      <Text style={styles.title}>WashGo</Text>
      <Text style={styles.subtitle}>Fresh laundry, booked in seconds</Text>
      <ActivityIndicator size="large" color={Colors.primary} style={styles.spinner}/>
      {authError ? <Text style={styles.errorText}>{authError}</Text> : null}
    </View>);
}
const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        padding: Spacing.xxl,
    },
    logoCircle: {
        width: 96,
        height: 96,
        borderRadius: 48,
        backgroundColor: Colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: Spacing.lg,
        ...Platform.select({
            web: {
                boxShadow: '0px 8px 16px rgba(45, 102, 227, 0.28)',
            },
            default: {
                shadowColor: Colors.primary,
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.28,
                shadowRadius: 16,
                elevation: 6,
            },
        }),
    },
    title: {
        fontSize: 32,
        fontWeight: '800',
        color: Colors.text,
        letterSpacing: -0.5,
    },
    subtitle: {
        fontSize: 15,
        color: Colors.textSecondary,
        marginTop: Spacing.xs,
    },
    spinner: {
        marginTop: Spacing.xl,
    },
    errorText: {
        marginTop: Spacing.lg,
        color: Colors.danger,
        textAlign: 'center',
        fontSize: 13,
    },
});
