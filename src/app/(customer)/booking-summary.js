import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, EmptyState, Screen } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useOrderCart } from '../../context/OrderCartContext';
import { formatCurrency, formatDateOnlyShort, formatDateTime, formatTurnaroundDays, getFriendlyErrorMessage } from '../../lib/format';
import { calculateEstimatedDeliveryDate, createOrderWithItems, getServiceTurnaroundDays } from '../../lib/orderItems';
import { PAYMENT_METHODS } from '../../types/database';
export default function BookingSummaryScreen() {
    const params = useLocalSearchParams();
    const { profile } = useAuth();
    const { items, totalAmount, clearCart } = useOrderCart();
    const router = useRouter();
    const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHODS[0]);
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);
    const scheduledAt = Array.isArray(params.scheduledAt)
        ? params.scheduledAt[0]
        : params.scheduledAt || new Date().toISOString();
    const notes = Array.isArray(params.notes) ? params.notes[0] : params.notes || '';
    const handleSubmit = async () => {
        if (!profile?.id || items.length === 0)
            return;
        setErrorMsg(null);
        setSubmitting(true);
        try {
            await createOrderWithItems({
                customerId: profile.id,
                items,
                scheduledAt,
                pickupAddress: null,
                notes: notes || null,
                paymentMethod,
            });
            clearCart();
            router.replace({
                pathname: '/(customer)/orders',
                params: {
                    submitted: String(Date.now()),
                    count: String(items.length),
                },
            });
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setSubmitting(false);
        }
    };
    if (items.length === 0) {
        return (<Screen>
        <EmptyState icon="basket-outline" title="Your laundry order is empty" subtitle="Select one or more services to start your booking." actionLabel="Browse Services" onAction={() => router.replace('/(customer)/services')}/>
      </Screen>);
    }
    return (<Screen>
      {errorMsg ? (<View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={18} color={Colors.danger}/>
          <Text style={styles.errorBannerText}>{errorMsg}</Text>
        </View>) : null}

      <Card style={styles.card}>
        <Text style={styles.title}>Order Summary ({items.length})</Text>

        {items.map(({ service, quantity }) => {
            const lineTotal = Number(service.price_per_unit || 0) * Number(quantity || 0);
            const turnaroundDays = getServiceTurnaroundDays(service);
            const estDate = calculateEstimatedDeliveryDate(scheduledAt, turnaroundDays);
            return (<View key={service.id} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.val}>{service.name}</Text>
                <Text style={styles.itemSub}>
                  {quantity} {service.pricing_unit} × {formatCurrency(service.price_per_unit)} •{' '}
                  {formatTurnaroundDays(turnaroundDays)} turnaround
                </Text>
                <Text style={styles.estDateText}>
                  Est. ready: {formatDateOnlyShort(estDate)}
                </Text>
              </View>
              <Text style={styles.val}>{formatCurrency(lineTotal)}</Text>
            </View>);
        })}

        <View style={styles.divider}/>

        <View style={styles.row}>
          <Text style={styles.key}>Fulfillment</Text>
          <Text style={styles.val}>Store Pickup</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.key}>Drop-off / Schedule</Text>
          <Text style={styles.val}>{formatDateTime(scheduledAt)}</Text>
        </View>
        {notes ? (<View style={styles.row}>
            <Text style={styles.key}>Notes</Text>
            <Text style={[styles.val, styles.valRight]}>{notes}</Text>
          </View>) : null}

        <View style={styles.divider}/>

        <Text style={styles.payLabel}>Payment Method</Text>
        <View style={styles.chipsWrap}>
          {PAYMENT_METHODS.map((method) => {
            const active = paymentMethod === method;
            return (<Pressable key={method} onPress={() => setPaymentMethod(method)} style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {method}
                </Text>
              </Pressable>);
        })}
        </View>

        <View style={styles.divider}/>

        <View style={styles.row}>
          <Text style={styles.totalLabel}>Total Price</Text>
          <Text style={styles.totalVal}>{formatCurrency(totalAmount)}</Text>
        </View>
      </Card>

      <View style={styles.sandBanner}>
        <View style={styles.sandHeader}>
          <Ionicons name="storefront-outline" size={18} color={Colors.sandText}/>
          <Text style={styles.sandTitle}>Ready for store pickup</Text>
        </View>
        {items.map(({ service }) => {
            const turnaroundDays = getServiceTurnaroundDays(service);
            const estDate = calculateEstimatedDeliveryDate(scheduledAt, turnaroundDays);
            return (<Text key={service.id} style={styles.sandLine}>
              • {service.name}: Est. {formatDateOnlyShort(estDate)} ({formatTurnaroundDays(turnaroundDays)})
            </Text>);
        })}
      </View>

      {errorMsg ? (<View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={18} color={Colors.danger}/>
          <Text style={styles.errorBannerText}>{errorMsg}</Text>
        </View>) : null}

      <Button title="Confirm booking" icon="checkmark-circle-outline" loading={submitting} onPress={handleSubmit}/>
      <Button title="Edit Details" variant="outline" onPress={() => {
        if (router.canGoBack()) {
            router.back();
        }
        else {
            router.replace('/(customer)/book');
        }
    }} disabled={submitting}/>
    </Screen>);
}
const styles = StyleSheet.create({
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
        fontWeight: '600',
    },
    card: {
        gap: Spacing.md,
    },
    title: {
        fontSize: 20,
        fontWeight: '800',
        color: Colors.text,
    },
    itemRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: Spacing.md,
    },
    itemSub: {
        fontSize: 12,
        color: Colors.textSecondary,
        marginTop: 2,
    },
    estDateText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primaryDark,
        marginTop: 2,
    },
    payLabel: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.text,
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.sm,
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: Radius.pill,
        borderWidth: 1,
        borderColor: Colors.border,
        backgroundColor: Colors.surfaceMuted,
    },
    chipActive: {
        backgroundColor: Colors.primary,
        borderColor: Colors.primary,
    },
    chipText: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.textSecondary,
    },
    chipTextActive: {
        color: Colors.white,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: Spacing.md,
    },
    key: {
        fontSize: 14,
        color: Colors.textSecondary,
    },
    val: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
    valRight: {
        flex: 1,
        textAlign: 'right',
    },
    divider: {
        height: 1,
        backgroundColor: Colors.border,
        marginVertical: Spacing.xs,
    },
    totalLabel: {
        fontSize: 16,
        fontWeight: '800',
        color: Colors.text,
    },
    totalVal: {
        fontSize: 22,
        fontWeight: '800',
        color: Colors.primary,
    },
    sandBanner: {
        backgroundColor: Colors.sand,
        borderRadius: Radius.lg,
        padding: Spacing.lg,
        gap: 4,
    },
    sandHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
        marginBottom: 2,
    },
    sandTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: Colors.sandText,
    },
    sandLine: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.sandMuted,
    },
});
