import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ItemProgressBar } from '../../../components/ItemProgressBar';
import { RateOrderForm } from '../../../components/RateOrderForm';
import { Button, Card, ErrorState, LoadingState, Screen, SectionHeader, StatusBadge, } from '../../../components/ui';
import { Colors, Radius, Spacing } from '../../../constants/theme';
import { formatClaimDateTime, formatCurrency, formatDateOnlyFull, formatDateOnlyShort, formatDateTime, formatTurnaroundDays, getFriendlyErrorMessage, } from '../../../lib/format';
import { fetchOrderWithItems } from '../../../lib/orderItems';
import { getReadyAt } from '../../../lib/readySchedule';
import { supabase } from '../../../lib/supabase';

function getOrderHeroContent(derivedStatus, summary) {
    if (derivedStatus === 'Cancelled') {
        return {
            title: 'Order cancelled.',
            sub: 'This laundry order was cancelled.',
        };
    }
    if (derivedStatus === 'Completed') {
        return {
            title: 'All items picked up!',
            sub: 'Thank you for choosing WashGo Laundry.',
        };
    }
    if (derivedStatus === 'Partially Picked Up' && summary) {
        return {
            title: `${summary.pickedUpCount} of ${summary.totalItems} items picked up.`,
            sub: 'Remaining items are being processed for store pickup.',
        };
    }
    if (derivedStatus === 'Pending') {
        return {
            title: 'Order scheduled.',
            sub: "We'll notify you as soon as your laundry is received and processed.",
        };
    }
    return {
        title: 'Your laundry is being cared for.',
        sub: "We'll notify you as soon as your items are ready for store pickup.",
    };
}

export default function OrderTrackingScreen() {
    const { id } = useLocalSearchParams();
    const orderId = Array.isArray(id) ? id[0] : id;
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    const [booking, setBooking] = useState(null);
    const [existingReview, setExistingReview] = useState(null);
    const [showRateModal, setShowRateModal] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);

    const loadOrder = useCallback(async () => {
        if (!orderId) {
            setLoading(false);
            return;
        }
        try {
            setErrorMsg(null);
            const [enrichedBooking, reviewRes] = await Promise.all([
                fetchOrderWithItems(orderId, false),
                supabase.from('reviews').select('*').eq('booking_id', orderId).maybeSingle(),
            ]);
            setBooking(enrichedBooking);
            setExistingReview(reviewRes.data ?? null);
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [orderId]);

    useEffect(() => {
        setLoading(true);
        loadOrder();
    }, [loadOrder]);

    useFocusEffect(useCallback(() => {
        loadOrder();
    }, [loadOrder]));

    useEffect(() => {
        if (!orderId)
            return;
        const channel = supabase
            .channel(`order-tracking-${orderId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `id=eq.${orderId}` }, () => loadOrder())
            .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items', filter: `booking_id=eq.${orderId}` }, () => loadOrder())
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [orderId, loadOrder]);

    if (loading)
        return <LoadingState message="Loading order status..."/>;

    if (errorMsg || !booking) {
        return (<Screen>
        <ErrorState message={errorMsg || 'Order not found.'} onRetry={() => {
                setLoading(true);
                loadOrder();
            }}/>
        <Button title="Back to My Orders" variant="outline" onPress={() => router.replace('/(customer)/orders')}/>
      </Screen>);
    }

    const readyAt = getReadyAt(booking);
    const cleanNotes = booking.cleanNotes ?? '';
    const items = booking.items ?? [];
    const derivedStatus = booking.derivedStatus || booking.status;
    const summary = booking.progressSummary;
    const hero = getOrderHeroContent(derivedStatus, summary);

    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadOrder();
        }}>
      {/* 1. Warm Sand Status Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.heroCode}>ORDER #{booking.order_code}</Text>
          <StatusBadge status={derivedStatus}/>
        </View>
        <Text style={styles.heroHeadline}>{hero.title}</Text>
        <View style={styles.heroDateRow}>
          <Ionicons name="calendar-outline" size={16} color={Colors.sandText}/>
          <Text style={styles.heroDateText}>
            {summary?.nextReadyDate && derivedStatus !== 'Completed' && derivedStatus !== 'Cancelled'
                ? `Next est. ready: ${formatDateOnlyFull(summary.nextReadyDate)}`
                : `Scheduled: ${formatDateTime(booking.scheduled_at)}`}
          </Text>
        </View>
        <Text style={styles.heroSub}>{hero.sub}</Text>
      </View>

      {/* 2. Per-item tracking list */}
      <SectionHeader title={`Order items (${items.length})`}/>
      {items.map((item) => (<Card key={item.id} style={styles.itemCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.itemTitle}>{item.service_name}</Text>
            <StatusBadge status={item.status}/>
          </View>
          <Text style={styles.meta}>
            {item.quantity} {item.pricing_unit} × {formatCurrency(item.unit_price)} ={' '}
            {formatCurrency(item.line_total)} • {formatTurnaroundDays(item.turnaround_days)} turnaround
          </Text>
          <View style={styles.deliveryBadge}>
            <Ionicons name={item.status === 'Picked Up' ? 'checkmark-circle' : 'calendar-outline'} size={15} color={item.status === 'Picked Up' ? Colors.success : Colors.primaryDark}/>
            <Text style={[
                styles.deliveryBadgeText,
                item.status === 'Picked Up' && styles.deliveryBadgeDoneText,
            ]}>
              {item.status === 'Picked Up' && item.delivered_at
                ? `Picked up: ${formatClaimDateTime(item.delivered_at)}`
                : `Est. ready: ${formatDateOnlyFull(item.estimated_delivery_date)}`}
            </Text>
          </View>
          <ItemProgressBar status={item.status}/>
        </Card>))}

      {/* 3. Ice-Blue Store Pickup Card */}
      <View style={styles.infoStripCard}>
        <View style={styles.infoCircle}>
          <Ionicons name="storefront-outline" size={19} color={Colors.primary}/>
        </View>
        <View style={styles.infoCol}>
          <Text style={styles.infoTitle}>
            Scheduled: {formatDateTime(booking.scheduled_at)}
          </Text>
          <Text style={styles.infoSub}>Pickup at WashGo Laundry Store</Text>
          {readyAt ? (<Text style={styles.infoHighlight}>
              Claim schedule: {formatClaimDateTime(readyAt)}
            </Text>) : null}
        </View>
      </View>

      {/* 5. Order Details Summary Card */}
      <Card style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.detailsHeading}>Order details</Text>
          <Text style={styles.detailsTotal}>
            {formatCurrency(booking.orderTotal ?? booking.total_price)}
          </Text>
        </View>
        <Text style={styles.meta}>
          {booking.itemsTitle || booking.service_name} • {items.length}{' '}
          {items.length === 1 ? 'item' : 'items'} • {booking.paymentMethod || 'Cash at Store'}
        </Text>
        {summary?.nextReadyDate && derivedStatus !== 'Completed' ? (<Text style={styles.meta}>
            Next ready expected: {formatDateOnlyShort(summary.nextReadyDate)}
          </Text>) : null}
        {cleanNotes ? <Text style={styles.meta}>Notes: {cleanNotes}</Text> : null}
      </Card>

      {derivedStatus === 'Completed' && !existingReview ? (<Button title="Rate & Review Service" icon="star-outline" onPress={() => setShowRateModal(true)}/>) : null}

      {existingReview ? (<Card style={styles.reviewDoneCard}>
          <Text style={styles.reviewDoneTitle}>
            Your Review: {existingReview.rating}/5 ★
          </Text>
          {existingReview.comment ? (<Text style={styles.reviewDoneComment}>{existingReview.comment}</Text>) : null}
        </Card>) : null}

      <Modal visible={showRateModal} animationType="slide" transparent={Platform.OS === 'web' && width >= 500} onRequestClose={() => setShowRateModal(false)}>
        <View style={[styles.modalOuter, Platform.OS === 'web' && width >= 500 && styles.modalDesktopOuter]}>
          <View style={[styles.modalShell, Platform.OS === 'web' && width >= 500 && styles.modalDesktopShell]}>
            <View style={[styles.modalHeader, { paddingTop: Math.max(insets.top, 12) }]}>
              <Pressable onPress={() => setShowRateModal(false)} style={styles.modalCloseBtn}>
                <Ionicons name="arrow-back" size={20} color={Colors.text}/>
                <Text style={styles.modalCloseText}>Order</Text>
              </Pressable>
              <Text style={styles.modalTitle}>Rate & Review</Text>
              <Pressable onPress={() => setShowRateModal(false)} style={styles.modalXBtn}>
                <Ionicons name="close" size={22} color={Colors.textSecondary}/>
              </Pressable>
            </View>
            <RateOrderForm bookingId={booking.id} onSubmitted={loadOrder} onClose={() => setShowRateModal(false)}/>
          </View>
        </View>
      </Modal>
    </Screen>);
}

const styles = StyleSheet.create({
    heroCard: {
        backgroundColor: Colors.sand,
        borderRadius: Radius.xl,
        padding: Spacing.xl,
        gap: Spacing.xs,
    },
    heroCode: {
        fontSize: 11,
        fontWeight: '800',
        color: Colors.sandMuted,
        letterSpacing: 0.6,
    },
    heroHeadline: {
        fontSize: 21,
        fontWeight: '800',
        color: Colors.sandText,
        marginTop: 2,
    },
    heroDateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 2,
    },
    heroDateText: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.sandText,
    },
    heroSub: {
        fontSize: 12,
        color: Colors.sandMuted,
        lineHeight: 17,
        marginTop: 2,
    },
    card: {
        gap: Spacing.xs,
    },
    itemCard: {
        gap: Spacing.xs,
    },
    rowBetween: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: Spacing.sm,
    },
    itemTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: Colors.text,
        flex: 1,
    },
    meta: {
        fontSize: 13,
        color: Colors.textSecondary,
        lineHeight: 18,
    },
    deliveryBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: Colors.primaryLight,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 5,
        borderRadius: Radius.sm,
        marginTop: 2,
    },
    deliveryBadgeText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primaryDark,
        flex: 1,
    },
    deliveryBadgeDoneText: {
        color: Colors.success,
    },
    infoStripCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.primaryLight,
        borderRadius: Radius.lg,
        padding: Spacing.lg,
        gap: Spacing.md,
    },
    infoCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: Colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
    },
    infoCol: {
        flex: 1,
        gap: 2,
    },
    infoTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
    infoSub: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    infoHighlight: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primaryDark,
        marginTop: 2,
    },
    detailsHeading: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.text,
    },
    detailsTotal: {
        fontSize: 22,
        fontWeight: '800',
        color: Colors.text,
    },
    reviewDoneCard: {
        backgroundColor: Colors.primaryLight,
        borderColor: Colors.primarySoft,
        gap: 4,
    },
    reviewDoneTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.primaryDark,
    },
    reviewDoneComment: {
        fontSize: 13,
        color: Colors.textSecondary,
    },
    modalOuter: {
        flex: 1,
        backgroundColor: Colors.background,
    },
    modalDesktopOuter: {
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
    },
    modalShell: {
        flex: 1,
        backgroundColor: Colors.background,
    },
    modalDesktopShell: {
        width: '100%',
        maxWidth: 430,
        maxHeight: '90%',
        borderRadius: 24,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: Colors.border,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: Colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: Colors.border,
        paddingHorizontal: Spacing.lg,
        paddingBottom: Spacing.md,
    },
    modalCloseBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        minWidth: 72,
    },
    modalCloseText: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.text,
    },
    modalTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: Colors.text,
    },
    modalXBtn: {
        minWidth: 72,
        alignItems: 'flex-end',
    },
});
