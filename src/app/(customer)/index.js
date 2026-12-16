import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState, ErrorState, LoadingState, Screen, SectionHeader } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useOrderCart } from '../../context/OrderCartContext';
import { formatClaimDateTime, formatCurrency, formatDateOnlyShort, formatDateTime, formatTurnaroundDays, getFriendlyErrorMessage, } from '../../lib/format';
import { fetchCustomerOrdersWithItems, getServiceTurnaroundDays, isOrderActive, isOrderCompleted, } from '../../lib/orderItems';
import { getReadyAt } from '../../lib/readySchedule';
import { supabase } from '../../lib/supabase';

const REFRESH_CATEGORIES = [
    { key: 'wash_fold', label: 'Wash & Fold', icon: 'water-outline', activeBg: true },
    { key: 'dry_clean', label: 'Dry Cleaning', icon: 'shirt-outline', activeBg: false },
    { key: 'ironing', label: 'Ironing', icon: 'sparkles-outline', activeBg: false },
];

function getOrderProgressPercent(order) {
    const items = order?.items ?? [];
    if (items.length === 0)
        return 0.2;
    const weights = {
        Pending: 0.14,
        Received: 0.35,
        Processing: 0.58,
        'Ready for Pickup': 0.82,
        'Picked Up': 1,
        Cancelled: 0,
    };
    const active = items.filter((it) => it.status !== 'Cancelled');
    if (active.length === 0)
        return 0;
    const sum = active.reduce((acc, it) => acc + (weights[it.status] ?? 0.2), 0);
    return Math.min(1, Math.max(0.1, sum / active.length));
}

export default function CustomerHomeScreen() {
    const { profile } = useAuth();
    const { addService, getItemQuantity, totalServices } = useOrderCart();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const [bookings, setBookings] = useState([]);
    const [services, setServices] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);

    const loadDashboard = useCallback(async () => {
        if (!profile?.id) {
            setLoading(false);
            return;
        }
        try {
            setErrorMsg(null);
            const [ordersData, servicesRes, notifRes] = await Promise.all([
                fetchCustomerOrdersWithItems(profile.id),
                supabase
                    .from('services')
                    .select('*')
                    .eq('is_active', true)
                    .order('price_per_unit', { ascending: true })
                    .limit(4),
                supabase
                    .from('notifications')
                    .select('id', { count: 'exact', head: true })
                    .eq('user_id', profile.id)
                    .eq('is_read', false),
            ]);
            if (servicesRes.error)
                throw servicesRes.error;
            setBookings(ordersData ?? []);
            setServices(servicesRes.data ?? []);
            setUnreadCount(notifRes.count ?? 0);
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
        loadDashboard();
    }, [loadDashboard]);

    useFocusEffect(useCallback(() => {
        loadDashboard();
    }, [loadDashboard]));

    useEffect(() => {
        if (!profile?.id)
            return;
        const channel = supabase
            .channel(`customer-home-${profile.id}`)
            .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'bookings',
            filter: `customer_id=eq.${profile.id}`,
        }, () => loadDashboard())
            .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'order_items',
        }, () => loadDashboard())
            .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${profile.id}`,
        }, () => loadDashboard())
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [profile?.id, loadDashboard]);

    const activeOrders = useMemo(() => bookings.filter((o) => isOrderActive(o)).slice(0, 5), [bookings]);
    const activeCount = useMemo(() => bookings.filter((o) => isOrderActive(o)).length, [bookings]);
    const completedCount = useMemo(() => bookings.filter((o) => isOrderCompleted(o)).length, [bookings]);

    if (loading) {
        return <LoadingState message="Loading your WashGo home..."/>;
    }

    if (errorMsg && services.length === 0) {
        return (<ErrorState message={errorMsg} onRetry={() => {
                setLoading(true);
                loadDashboard();
            }}/>);
    }

    const firstName = profile?.full_name?.split(' ')[0] || 'there';

    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadDashboard();
        }} contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 8 }]}>
      {/* 1. Header Greeting & Bell */}
      <View style={styles.topHeader}>
        <View style={styles.greetingCol}>
          <Text style={styles.greeting}>Hello, {firstName}</Text>
          <Text style={styles.subGreeting}>A fresh start for your everyday.</Text>
        </View>
        <Pressable onPress={() => router.push('/(customer)/notifications')} style={styles.bellBtn}>
          <Ionicons name="notifications-outline" size={20} color={Colors.text}/>
          {unreadCount > 0 ? (<View style={styles.bellDot}>
              <Text style={styles.bellDotText}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </Text>
            </View>) : null}
        </Pressable>
      </View>

      {/* 2. Warm Sand Promo Banner */}
      <View style={styles.promoCard}>
        <View style={styles.promoLeft}>
          <Text style={styles.promoKicker}>FRESH LOOK, LESS EFFORT</Text>
          <Text style={styles.promoHeadline}>{'Fresh clothes.\nMore free time.'}</Text>
          <Text style={styles.promoSub}>
            Store pickup & per-item live tracking
          </Text>
        </View>
        <View style={styles.promoArtCircle}>
          <Ionicons name="basket" size={38} color={Colors.sandMuted}/>
        </View>
      </View>

      {/* 4. What needs a refresh? */}
      <Text style={styles.blockTitle}>What needs a refresh?</Text>
      <View style={styles.categoryRow}>
        {REFRESH_CATEGORIES.map((cat) => (<Pressable key={cat.key} onPress={() => router.push({
                pathname: '/(customer)/services',
                params: { category: cat.key },
            })} style={({ pressed }) => [
                styles.catTile,
                cat.activeBg && styles.catTileActive,
                pressed && styles.pressed,
            ]}>
            <View style={[styles.catIconBox, cat.activeBg && styles.catIconBoxActive]}>
              <Ionicons name={cat.icon} size={22} color={cat.activeBg ? Colors.primary : Colors.text}/>
            </View>
            <Text style={[styles.catTileText, cat.activeBg && styles.catTileTextActive]} numberOfLines={1}>
              {cat.label}
            </Text>
          </Pressable>))}
      </View>

      {/* 5. Derived Order Counters */}
      <View style={styles.statsRow}>
        <Pressable onPress={() => router.push({ pathname: '/(customer)/orders', params: { tab: 'active' } })} style={styles.statCard}>
          <Text style={styles.statVal}>{activeCount}</Text>
          <Text style={styles.statLabel}>Active</Text>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/(customer)/orders', params: { tab: 'past' } })} style={styles.statCard}>
          <Text style={styles.statVal}>{completedCount}</Text>
          <Text style={styles.statLabel}>Completed</Text>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/(customer)/orders', params: { tab: 'active' } })} style={styles.statCard}>
          <Text style={styles.statVal}>{totalServices}</Text>
          <Text style={styles.statLabel}>In Cart</Text>
        </Pressable>
      </View>

      {/* 6. Your active order(s) */}
      <SectionHeader title={activeOrders.length === 1 ? 'Your active order' : `Your active orders (${activeCount})`} actionLabel="View all" onAction={() => router.push('/(customer)/orders')}/>

      {activeOrders.length > 0 ? (activeOrders.map((order) => {
            const readyAt = getReadyAt(order);
            const summary = order.progressSummary;
            const itemCount = order.items?.length || 1;
            const progressPct = getOrderProgressPercent(order);
            const leftLabel = summary?.pickedUpCount > 0 && summary?.pickedUpCount < summary?.totalItems
                ? `${summary.pickedUpCount} of ${summary.totalItems} picked up`
                : order.derivedStatus;
            return (<Pressable key={order.id} onPress={() => router.push({
                pathname: '/(customer)/order/[id]',
                params: { id: order.id },
            })} style={({ pressed }) => [styles.activeOrderCard, pressed && styles.pressed]}>
            <View style={styles.activeTopRow}>
              <View style={styles.activeIconBadge}>
                <Ionicons name="receipt-outline" size={20} color={Colors.primary}/>
              </View>
              <View style={styles.activeTitleCol}>
                <Text style={styles.activeOrderCode}>
                  Order #{order.order_code}
                </Text>
                <Text style={styles.activeOrderMeta} numberOfLines={1}>
                  {order.itemsTitle || order.service_name} • {itemCount}{' '}
                  {itemCount === 1 ? 'item' : 'items'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={Colors.textSecondary}/>
            </View>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${Math.round(progressPct * 100)}%` }]}/>
            </View>

            <View style={styles.activeBottomRow}>
              <Text style={styles.activeLeftStatus}>{leftLabel}</Text>
              <Text style={styles.activeRightMeta}>
                {summary?.nextReadyDate
                    ? `Next ready: ${formatDateOnlyShort(summary.nextReadyDate)}`
                    : `Scheduled: ${formatDateTime(order.scheduled_at)}`}
              </Text>
            </View>

            {readyAt ? (<Text style={styles.readyClaimHint}>
                Claim schedule: {formatClaimDateTime(readyAt)}
              </Text>) : null}
          </Pressable>);
        })) : (<View style={styles.emptyCard}>
          <EmptyState icon="basket-outline" title="No active laundry orders" subtitle="Choose a category above or browse services to schedule pickup." actionLabel="Select services" onAction={() => router.push('/(customer)/services')}/>
        </View>)}

      {/* 7. Quick-add Popular Services */}
      <SectionHeader title="Popular services" actionLabel="See all" onAction={() => router.push('/(customer)/services')}/>

      {services.map((service, idx) => {
            const inOrderQty = getItemQuantity(service.id);
            const useSand = idx % 2 === 1;
            return (<Pressable key={service.id} onPress={() => router.push({
                pathname: '/(customer)/service/[id]',
                params: { id: service.id },
            })} style={styles.serviceRowCard}>
            <View style={[styles.serviceIconBox, useSand ? styles.iconSand : styles.iconBlue]}>
              <Ionicons name="shirt-outline" size={20} color={useSand ? Colors.sandMuted : Colors.primary}/>
            </View>
            <View style={styles.serviceInfoCol}>
              <Text style={styles.serviceRowName}>{service.name}</Text>
              <Text style={styles.serviceRowMeta}>
                {formatCurrency(service.price_per_unit)} / {service.pricing_unit} •{' '}
                {formatTurnaroundDays(getServiceTurnaroundDays(service))}
              </Text>
            </View>
            <Pressable onPress={(e) => {
                e?.stopPropagation?.();
                addService(service, 1);
            }} style={styles.circleAddBtn}>
              <Ionicons name={inOrderQty > 0 ? 'checkmark' : 'add'} size={18} color={Colors.white}/>
            </Pressable>
          </Pressable>);
        })}
    </Screen>);
}

const styles = StyleSheet.create({
    scrollContent: {
        paddingHorizontal: Spacing.lg,
        paddingBottom: Spacing.xxl,
        gap: Spacing.md,
    },
    pressed: {
        opacity: 0.9,
        transform: [{ scale: 0.99 }],
    },
    topHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: Spacing.md,
    },
    greetingCol: {
        flex: 1,
        gap: 2,
    },
    greeting: {
        fontSize: 26,
        fontWeight: '800',
        color: Colors.text,
        letterSpacing: -0.4,
    },
    subGreeting: {
        fontSize: 13,
        color: Colors.textSecondary,
    },
    bellBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: Colors.surface,
        borderWidth: 1,
        borderColor: Colors.border,
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    bellDot: {
        position: 'absolute',
        top: -2,
        right: -2,
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: Colors.primary,
        paddingHorizontal: 4,
        alignItems: 'center',
        justifyContent: 'center',
    },
    bellDotText: {
        fontSize: 10,
        fontWeight: '800',
        color: Colors.white,
    },
    promoCard: {
        backgroundColor: Colors.sand,
        borderRadius: Radius.xl,
        padding: Spacing.xl,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: Spacing.md,
    },
    promoLeft: {
        flex: 1,
        gap: 6,
    },
    promoKicker: {
        fontSize: 10,
        fontWeight: '800',
        color: Colors.sandMuted,
        letterSpacing: 0.7,
    },
    promoHeadline: {
        fontSize: 22,
        fontWeight: '800',
        color: Colors.sandText,
        lineHeight: 27,
    },
    promoSub: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.sandMuted,
    },
    promoArtCircle: {
        width: 78,
        height: 78,
        borderRadius: 22,
        backgroundColor: Colors.sandSoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    blockTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: Colors.text,
        marginTop: 2,
    },
    categoryRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
    },
    catTile: {
        flex: 1,
        backgroundColor: Colors.surface,
        borderRadius: Radius.lg,
        borderWidth: 1,
        borderColor: Colors.border,
        paddingVertical: Spacing.md,
        paddingHorizontal: Spacing.xs,
        alignItems: 'center',
        gap: Spacing.sm,
    },
    catTileActive: {
        backgroundColor: Colors.primaryLight,
        borderColor: Colors.primarySoft,
    },
    catIconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: Colors.background,
        alignItems: 'center',
        justifyContent: 'center',
    },
    catIconBoxActive: {
        backgroundColor: Colors.surface,
    },
    catTileText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.text,
    },
    catTileTextActive: {
        color: Colors.primaryDark,
    },
    statsRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
    },
    statCard: {
        flex: 1,
        backgroundColor: Colors.surface,
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: Colors.border,
        alignItems: 'center',
        paddingVertical: Spacing.md,
        gap: 2,
    },
    statVal: {
        fontSize: 20,
        fontWeight: '800',
        color: Colors.primary,
    },
    statLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.textSecondary,
    },
    activeOrderCard: {
        backgroundColor: Colors.primaryLight,
        borderRadius: Radius.xl,
        borderWidth: 1,
        borderColor: Colors.primarySoft,
        padding: Spacing.lg,
        gap: Spacing.md,
    },
    activeTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
    },
    activeIconBadge: {
        width: 42,
        height: 42,
        borderRadius: 14,
        backgroundColor: Colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
    },
    activeTitleCol: {
        flex: 1,
        gap: 2,
    },
    activeOrderCode: {
        fontSize: 15,
        fontWeight: '800',
        color: Colors.text,
    },
    activeOrderMeta: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    progressTrack: {
        height: 6,
        borderRadius: 3,
        backgroundColor: Colors.surface,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 3,
        backgroundColor: Colors.primary,
    },
    activeBottomRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: Spacing.sm,
    },
    activeLeftStatus: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primary,
    },
    activeRightMeta: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.textSecondary,
    },
    readyClaimHint: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primaryDark,
    },
    emptyCard: {
        backgroundColor: Colors.surface,
        borderRadius: Radius.xl,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    serviceRowCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.surface,
        borderRadius: Radius.lg,
        borderWidth: 1,
        borderColor: Colors.border,
        padding: Spacing.md,
        gap: Spacing.md,
    },
    serviceIconBox: {
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconBlue: {
        backgroundColor: Colors.primaryLight,
    },
    iconSand: {
        backgroundColor: Colors.sandSoft,
    },
    serviceInfoCol: {
        flex: 1,
        gap: 2,
    },
    serviceRowName: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.text,
    },
    serviceRowMeta: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    circleAddBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: Colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
