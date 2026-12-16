import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RateOrderForm } from '../../components/RateOrderForm';
import { Button, Card, EmptyState, ErrorState, LoadingState, Screen, StatusBadge, } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useOrderCart } from '../../context/OrderCartContext';
import { formatClaimDateTime, formatCurrency, formatDateOnlyShort, formatDateTime, getFriendlyErrorMessage } from '../../lib/format';
import { calculateEstimatedDeliveryDate, createOrderWithItems, fetchCustomerOrdersWithItems, getServiceTurnaroundDays, isOrderActive } from '../../lib/orderItems';
import { getReadyAt } from '../../lib/readySchedule';
import { supabase } from '../../lib/supabase';
export default function MyOrdersScreen() {
    const { profile } = useAuth();
    const { items: draftItems, totalServices, totalAmount, clearCart } = useOrderCart();
    const { submitted, count, tab: initialTab } = useLocalSearchParams();
    const submittedKey = Array.isArray(submitted) ? submitted[0] : submitted;
    const submittedCount = Array.isArray(count) ? count[0] : count;
    const normalizedTab = Array.isArray(initialTab) ? initialTab[0] : initialTab;
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    const [orders, setOrders] = useState([]);
    const [reviewsByBooking, setReviewsByBooking] = useState({});
    const [ratingOrderId, setRatingOrderId] = useState(null);
    const [tab, setTab] = useState(normalizedTab === 'past' ? 'past' : 'active');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [submittingDraft, setSubmittingDraft] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);
    const [bannerMsg, setBannerMsg] = useState(null);
    const loadOrders = useCallback(async () => {
        if (!profile?.id) {
            setLoading(false);
            return;
        }
        try {
            setErrorMsg(null);
            const [data, reviewsRes] = await Promise.all([
                fetchCustomerOrdersWithItems(profile.id),
                supabase
                    .from('reviews')
                    .select('booking_id, rating')
                    .eq('customer_id', profile.id),
            ]);
            setOrders(data ?? []);
            const map = {};
            (reviewsRes.data ?? []).forEach((r) => {
                map[r.booking_id] = r.rating;
            });
            setReviewsByBooking(map);
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [profile?.id]);
    useEffect(() => {
        loadOrders();
    }, [loadOrders]);
    useFocusEffect(useCallback(() => {
        loadOrders();
    }, [loadOrders]));
    useEffect(() => {
        if (normalizedTab === 'active' || normalizedTab === 'past') {
            setTab(normalizedTab);
        }
    }, [normalizedTab]);
    useEffect(() => {
        if (!submittedKey)
            return;
        setTab('active');
        setBannerMsg(Number(submittedCount) > 1
            ? `Order submitted with ${submittedCount} items! Track each item under Active Orders.`
            : 'Order submitted! Your laundry booking is now in Active Orders.');
        loadOrders();
    }, [submittedKey, submittedCount, loadOrders]);
    useEffect(() => {
        if (!profile?.id)
            return;
        const channel = supabase
            .channel(`customer-orders-${profile.id}`)
            .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'bookings',
            filter: `customer_id=eq.${profile.id}`,
        }, () => {
            loadOrders();
        })
            .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'order_items',
        }, () => {
            loadOrders();
        })
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [profile?.id, loadOrders]);
    const handleSubmitDraftOrder = async () => {
        if (!profile?.id || draftItems.length === 0)
            return;
        setErrorMsg(null);
        setBannerMsg(null);
        setSubmittingDraft(true);
        try {
            const scheduledAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
            await createOrderWithItems({
                customerId: profile.id,
                items: draftItems,
                scheduledAt,
                pickupAddress: null,
                notes: null,
            });
            clearCart();
            setBannerMsg(draftItems.length > 1
                ? `Order with ${draftItems.length} items submitted to Staff!`
                : 'Order submitted to Staff! Your laundry booking is now active.');
            await loadOrders();
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setSubmittingDraft(false);
        }
    };
    const filteredOrders = useMemo(() => {
        if (tab === 'active') {
            return orders.filter((o) => isOrderActive(o));
        }
        return orders.filter((o) => !isOrderActive(o));
    }, [orders, tab]);
    const openOrderDetail = (orderId) => {
        router.push({
            pathname: '/(customer)/order/[id]',
            params: { id: orderId },
        });
    };
    if (loading)
        return <LoadingState message="Loading your orders..."/>;
    if (errorMsg && orders.length === 0) {
        return (<ErrorState message={errorMsg} onRetry={() => {
                setLoading(true);
                loadOrders();
            }}/>);
    }
    const isDesktopWeb = Platform.OS === 'web' && width >= 500;
    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadOrders();
        }}>
      {errorMsg ? (<View style={styles.errorBanner}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>) : null}

      {bannerMsg ? (<View style={styles.successBanner}>
          <Ionicons name="checkmark-circle" size={18} color={Colors.success}/>
          <Text style={styles.successText}>{bannerMsg}</Text>
        </View>) : null}

      <View style={styles.segmentRow}>
        {['active', 'past'].map((key) => {
            const active = tab === key;
            return (<Pressable key={key} onPress={() => setTab(key)} style={[styles.segmentBtn, active && styles.segmentBtnActive]}>
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                {key === 'active' ? 'Active Orders' : 'Past Orders'}
              </Text>
            </Pressable>);
        })}
      </View>

      {tab === 'active' && totalServices > 0 ? (<Card style={styles.draftCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.draftTitle}>
              Draft Laundry Order ({totalServices}{' '}
              {totalServices === 1 ? 'service' : 'services'})
            </Text>
            <View style={styles.draftBadge}>
              <Text style={styles.draftBadgeText}>Not Submitted</Text>
            </View>
          </View>
          {draftItems.map(({ service, quantity }) => {
                const estDate = calculateEstimatedDeliveryDate(new Date(Date.now() + 60 * 60 * 1000).toISOString(), getServiceTurnaroundDays(service));
                return (<Text key={service.id} style={styles.draftItemText}>
              • {service.name} ({quantity} {service.pricing_unit}) — Est. {formatDateOnlyShort(estDate)}
            </Text>);
            })}
          <View style={styles.rowBetween}>
            <Text style={styles.price}>{formatCurrency(totalAmount)}</Text>
            <Button title="Complete & Submit Order" loading={submittingDraft} onPress={handleSubmitDraftOrder} style={styles.actionBtn}/>
          </View>
        </Card>) : null}

      {filteredOrders.length === 0 ? (tab === 'active' && totalServices > 0 ? null : (<EmptyState icon="receipt-outline" title={tab === 'active' ? 'No active orders' : 'No past orders yet'} subtitle="Book a laundry service to see your order progress here." actionLabel="Book Now" onAction={() => router.push('/(customer)/book')}/>)) : (filteredOrders.map((order) => {
            const readyAt = getReadyAt(order);
            const summary = order.progressSummary;
            const orderStatus = order.derivedStatus || order.status;
            const isActiveTab = tab === 'active';
            const isPartial = summary?.badgeTone === 'partiallyPickedUp';
            const existingRating = reviewsByBooking[order.id];
            return (<Card key={order.id} style={[styles.card, isActiveTab && styles.activeOrderTint]}>
            <Pressable onPress={() => openOrderDetail(order.id)} style={({ pressed }) => [styles.cardBody, pressed && styles.cardBodyPressed]}>
              <View style={styles.rowBetween}>
                <Text style={styles.code}>Order #{order.order_code}</Text>
                {isActiveTab && summary ? (<View style={[styles.progressPill, isPartial && styles.progressPillPartial]}>
                    <Text style={[styles.progressPillText, isPartial && styles.progressPillTextPartial]}>
                      {summary.badgeLabel}
                    </Text>
                  </View>) : (<StatusBadge status={orderStatus}/>)}
              </View>
              <Text style={styles.service}>{order.itemsTitle || order.service_name}</Text>
              <Text style={styles.meta}>
                {order.items?.length || 1} {(order.items?.length || 1) === 1 ? 'item' : 'items'} • Scheduled:{' '}
                {formatDateTime(order.scheduled_at)}
              </Text>
              {isActiveTab && isPartial && summary?.nextReadyDate ? (<Text style={styles.nextDeliveryText}>
                  Next ready: {formatDateOnlyShort(summary.nextReadyDate)}
                </Text>) : null}
              {readyAt ? (<View style={styles.readyRow}>
                  <Ionicons name="calendar-outline" size={14} color={Colors.primaryDark}/>
                  <Text style={styles.readyText}>
                    Get laundry: {formatClaimDateTime(readyAt)}
                  </Text>
                </View>) : null}
            </Pressable>
            <View style={styles.rowBetween}>
              <Text style={styles.price}>{formatCurrency(order.orderTotal ?? order.total_price)}</Text>
              {orderStatus === 'Completed' ? (existingRating ? (<View style={styles.ratedPill}>
                  <Ionicons name="star" size={13} color={Colors.warning}/>
                  <Text style={styles.ratedPillText}>Rated {existingRating}/5</Text>
                </View>) : (<Button title="Rate" variant="secondary" onPress={() => setRatingOrderId(order.id)} style={styles.actionBtn}/>)) : null}
            </View>
          </Card>);
        }))}

      <Modal visible={Boolean(ratingOrderId)} animationType="slide" transparent={isDesktopWeb} onRequestClose={() => setRatingOrderId(null)}>
        <View style={[styles.modalOuter, isDesktopWeb && styles.modalDesktopOuter]}>
          <View style={[styles.modalShell, isDesktopWeb && styles.modalDesktopShell]}>
            <View style={[styles.modalHeader, { paddingTop: Math.max(insets.top, 12) }]}>
              <Pressable onPress={() => setRatingOrderId(null)} style={styles.modalCloseBtn}>
                <Ionicons name="arrow-back" size={20} color={Colors.text}/>
                <Text style={styles.modalCloseText}>Orders</Text>
              </Pressable>
              <Text style={styles.modalTitle}>Rate & Review</Text>
              <Pressable onPress={() => setRatingOrderId(null)} style={styles.modalXBtn}>
                <Ionicons name="close" size={22} color={Colors.textSecondary}/>
              </Pressable>
            </View>
            {ratingOrderId ? (<RateOrderForm bookingId={ratingOrderId} onSubmitted={loadOrders} onClose={() => setRatingOrderId(null)}/>) : null}
          </View>
        </View>
      </Modal>
    </Screen>);
}
const styles = StyleSheet.create({
    errorBanner: {
        backgroundColor: Colors.dangerBg,
        borderRadius: Radius.md,
        padding: Spacing.md,
    },
    errorText: {
        color: Colors.danger,
        fontSize: 13,
        fontWeight: '600',
    },
    successBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.successBg,
        borderRadius: Radius.md,
        padding: Spacing.md,
        gap: Spacing.sm,
    },
    successText: {
        flex: 1,
        color: Colors.success,
        fontSize: 13,
        fontWeight: '600',
    },
    segmentRow: {
        flexDirection: 'row',
        backgroundColor: Colors.primaryLight,
        borderRadius: Radius.md,
        padding: 4,
    },
    segmentBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: Radius.sm,
        alignItems: 'center',
    },
    segmentBtnActive: {
        backgroundColor: Colors.primary,
    },
    segmentText: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.textSecondary,
    },
    segmentTextActive: {
        color: Colors.white,
    },
    draftCard: {
        gap: Spacing.xs,
        backgroundColor: Colors.primaryLight,
        borderColor: Colors.primarySoft,
    },
    draftTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: Colors.primaryDark,
        flex: 1,
    },
    draftBadge: {
        backgroundColor: Colors.warningBg,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: Radius.pill,
    },
    draftBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: Colors.warning,
    },
    draftItemText: {
        fontSize: 13,
        color: Colors.textSecondary,
    },
    card: {
        gap: Spacing.xs,
    },
    cardBody: {
        gap: Spacing.xs,
    },
    cardBodyPressed: {
        opacity: 0.88,
    },
    ratedPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: Colors.primaryLight,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: Radius.pill,
    },
    ratedPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primaryDark,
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
    activeOrderTint: {
        backgroundColor: Colors.primaryLight,
        borderColor: Colors.primarySoft,
    },
    rowBetween: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 2,
        gap: Spacing.sm,
    },
    code: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primary,
    },
    service: {
        fontSize: 16,
        fontWeight: '700',
        color: Colors.text,
    },
    meta: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    price: {
        fontSize: 16,
        fontWeight: '800',
        color: Colors.text,
    },
    actionBtn: {
        paddingVertical: 6,
        paddingHorizontal: 14,
    },
    readyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: Colors.primaryLight,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 5,
        borderRadius: Radius.sm,
        marginTop: 2,
    },
    readyText: {
        flex: 1,
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primaryDark,
    },
    progressPill: {
        backgroundColor: Colors.primaryLight,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: Radius.pill,
    },
    progressPillPartial: {
        backgroundColor: Colors.infoBg,
    },
    progressPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primaryDark,
    },
    progressPillTextPartial: {
        color: Colors.info,
    },
    nextDeliveryText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primaryDark,
    },
});
