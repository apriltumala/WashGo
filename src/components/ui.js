import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Spacing, STATUS_COLORS } from '../constants/theme';
export function Screen({ children, scroll = true, refreshing = false, onRefresh, style, contentContainerStyle, }) {
    if (!scroll) {
        return (<SafeAreaView style={[styles.safe, style]} edges={['left', 'right', 'bottom']}>
        {children}
      </SafeAreaView>);
    }
    return (<SafeAreaView style={[styles.safe, style]} edges={['left', 'right', 'bottom']}>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollContent, contentContainerStyle]} keyboardShouldPersistTaps="handled" refreshControl={onRefresh ? (<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]}/>) : undefined}>
        {children}
      </ScrollView>
    </SafeAreaView>);
}
export function Card({ children, style, onPress, }) {
    if (onPress) {
        return (<Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.cardPressed, style]}>
        {children}
      </Pressable>);
    }
    return <View style={[styles.card, style]}>{children}</View>;
}
export function Button({ title, onPress, variant = 'primary', loading = false, disabled = false, icon, style, }) {
    const isDisabled = disabled || loading;
    return (<Pressable onPress={onPress} disabled={isDisabled} style={({ pressed }) => [
            styles.button,
            variant === 'primary' && styles.buttonPrimary,
            variant === 'secondary' && styles.buttonSecondary,
            variant === 'outline' && styles.buttonOutline,
            variant === 'danger' && styles.buttonDanger,
            isDisabled && styles.buttonDisabled,
            pressed && !isDisabled && styles.buttonPressed,
            style,
        ]}>
      {loading ? (<ActivityIndicator size="small" color={variant === 'outline' || variant === 'secondary' ? Colors.primary : Colors.white}/>) : (<View style={styles.buttonContent}>
          {icon ? (<Ionicons name={icon} size={18} color={variant === 'outline' || variant === 'secondary' ? Colors.primary : Colors.white} style={styles.buttonIcon}/>) : null}
          <Text style={[
                styles.buttonText,
                (variant === 'outline' || variant === 'secondary') && styles.buttonTextPrimary,
            ]}>
            {title}
          </Text>
        </View>)}
    </Pressable>);
}
export function Input({ label, error, style, ...props }) {
    return (<View style={styles.inputGroup}>
      {label ? <Text style={styles.inputLabel}>{label}</Text> : null}
      <TextInput placeholderTextColor={Colors.textMuted} style={[styles.input, error ? styles.inputError : null, style]} {...props}/>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>);
}
export function StatusBadge({ status }) {
    const palette = STATUS_COLORS[status] ?? STATUS_COLORS.Pending;
    return (<View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <View style={[styles.badgeDot, { backgroundColor: palette.dot }]}/>
      <Text style={[styles.badgeText, { color: palette.text }]}>{status}</Text>
    </View>);
}
export function SectionHeader({ title, actionLabel, onAction, }) {
    return (<View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel && onAction ? (<Pressable onPress={onAction}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </Pressable>) : null}
    </View>);
}
export function LoadingState({ message = 'Loading...' }) {
    return (<View style={styles.stateContainer}>
      <ActivityIndicator size="large" color={Colors.primary}/>
      <Text style={styles.stateText}>{message}</Text>
    </View>);
}
export function EmptyState({ icon = 'water-outline', title, subtitle, actionLabel, onAction, }) {
    return (<View style={styles.stateContainer}>
      <View style={styles.stateIconWrap}>
        <Ionicons name={icon} size={32} color={Colors.primary}/>
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      {subtitle ? <Text style={styles.stateText}>{subtitle}</Text> : null}
      {actionLabel && onAction ? (<Button title={actionLabel} onPress={onAction} style={styles.stateButton}/>) : null}
    </View>);
}
export function ErrorState({ message, onRetry, }) {
    return (<View style={styles.stateContainer}>
      <View style={[styles.stateIconWrap, { backgroundColor: Colors.dangerBg }]}>
        <Ionicons name="cloud-offline-outline" size={32} color={Colors.danger}/>
      </View>
      <Text style={styles.stateTitle}>Unable to load data</Text>
      <Text style={styles.stateText}>{message}</Text>
      {onRetry ? (<Button title="Try Again" onPress={onRetry} variant="outline" style={styles.stateButton}/>) : null}
    </View>);
}
const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: Colors.background,
    },
    scroll: {
        flex: 1,
    },
    scrollContent: {
        padding: Spacing.lg,
        gap: Spacing.md,
        paddingBottom: Spacing.xxl,
    },
    card: {
        backgroundColor: Colors.surface,
        borderRadius: Radius.lg,
        padding: Spacing.lg,
        borderWidth: 1,
        borderColor: Colors.border,
        ...Platform.select({
            web: {
                boxShadow: '0px 2px 10px rgba(22, 32, 50, 0.05)',
            },
            default: {
                shadowColor: '#162032',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.04,
                shadowRadius: 10,
                elevation: 1,
            },
        }),
    },
    cardPressed: {
        opacity: 0.94,
        transform: [{ scale: 0.99 }],
    },
    button: {
        borderRadius: Radius.md,
        paddingVertical: 14,
        paddingHorizontal: Spacing.lg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    buttonPrimary: {
        backgroundColor: Colors.primary,
    },
    buttonSecondary: {
        backgroundColor: Colors.primaryLight,
    },
    buttonOutline: {
        backgroundColor: Colors.surface,
        borderWidth: 1.5,
        borderColor: Colors.primary,
    },
    buttonDanger: {
        backgroundColor: Colors.danger,
    },
    buttonDisabled: {
        opacity: 0.55,
    },
    buttonPressed: {
        opacity: 0.88,
    },
    buttonContent: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    buttonIcon: {
        marginRight: Spacing.sm,
    },
    buttonText: {
        color: Colors.white,
        fontSize: 15,
        fontWeight: '700',
    },
    buttonTextPrimary: {
        color: Colors.primary,
    },
    inputGroup: {
        gap: 6,
    },
    inputLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.text,
    },
    input: {
        backgroundColor: Colors.surface,
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: Radius.md,
        paddingHorizontal: Spacing.md,
        paddingVertical: 13,
        fontSize: 15,
        color: Colors.text,
    },
    inputError: {
        borderColor: Colors.danger,
    },
    errorText: {
        color: Colors.danger,
        fontSize: 12,
        fontWeight: '500',
    },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: Radius.pill,
        alignSelf: 'flex-start',
        gap: 6,
    },
    badgeDot: {
        width: 7,
        height: 7,
        borderRadius: 4,
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '700',
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: Spacing.xs,
    },
    sectionTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: Colors.text,
    },
    sectionAction: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.primary,
    },
    stateContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: Spacing.xxl,
        gap: Spacing.sm,
        minHeight: 220,
    },
    stateIconWrap: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: Colors.primaryLight,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: Spacing.xs,
    },
    stateTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: Colors.text,
        textAlign: 'center',
    },
    stateText: {
        fontSize: 14,
        color: Colors.textSecondary,
        textAlign: 'center',
        lineHeight: 20,
    },
    stateButton: {
        marginTop: Spacing.sm,
        minWidth: 160,
    },
});
