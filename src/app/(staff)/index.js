import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, EmptyState, ErrorState, LoadingState, Screen, SectionHeader, StatusBadge, } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { formatClaimDateTime, formatCurrency, formatDateOnlyShort, formatDateTime, getFriendlyErrorMessage, isSameLocalDay, } from '../../lib/format';
import { fetchAllOrdersWithItems, isOrderActive } from '../../lib/orderItems';
import { getReadyAt } from '../../lib/readySchedule';
import { supabase } from '../../lib/supabase';
import { DERIVED_ORDER_STATUSES } from '../../types/database';
export default function StaffDashboardScreen() {
    const { profile } = useAuth();
    const router = useRouter();
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);
    const loadBookings = useCallback(async () => {
        try {
            setErrorMsg(null);
            const data = await fetchAllOrdersWithItems();
            const sorted = [...(data ?? [])].sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
            setBookings(sorted);
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);
    useEffect(() => {
        loadBookings();
    }, [loadBookings]);
    useFocusEffect(useCallback(() => {
        loadBookings();
    }, [loadBookings]));
    useEffect(() => {
        const channel = supabase
            .channel('staff-dashboard-bookings')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => loadBookings())
            .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, () => loadBookings())
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [loadBookings]);
    const counts = useMemo(() => {
        const map = {
            Pending: 0,
            'In Progress': 0,
            'Partially Picked Up': 0,
            Completed: 0,
            Cancelled: 0,
        };
        bookings.forEach((b) => {
            const st = b.derivedStatus || b.status;
            map[st] = (map[st] ?? 0) + 1;
        });
        return map;
    }, [bookings]);
    const todaysPickups = useMemo(() => bookings.filter((b) => isSameLocalDay(b.scheduled_at) && isOrderActive(b)), [bookings]);
    if (loading)
        return <LoadingState message="Loading staff dashboard..."/>;
    if (errorMsg && bookings.length === 0) {
        return (<ErrorState message={errorMsg} onRetry={() => {
                setLoading(true);
                loadBookings();
            }}/>);
    }
    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadBookings();
        }}>
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>Staff Operations</Text>
        <Text style={styles.bannerSub}>
          Signed in as {profile?.full_name || 'Staff Member'}
        </Text>
      </View>

      <SectionHeader title="Orders by Status"/>
      <View style={styles.grid}>
        {DERIVED_ORDER_STATUSES.map((status) => (<Card key={status} onPress={() => router.push({ pathname: '/(staff)/bookings', params: { status } })} style={styles.statCard}>
            <Text style={styles.statCount}>{counts[status]}</Text>
            <StatusBadge status={status}/>
          </Card>))}
      </View>

      <SectionHeader title={`Today's Active Schedule (${todaysPickups.length})`} actionLabel="All Bookings" onAction={() => router.push('/(staff)/bookings')}/>

      {todaysPickups.length === 0 ? (<Card>
          <EmptyState icon="checkmark-done-outline" title="No scheduled orders today" subtitle="Check All Orders to manage upcoming or in-progress orders."/>
        </Card>) : (todaysPickups.map((item) => {
            const readyAt = getReadyAt(item);
            const summary = item.progressSummary;
            return (<Card key={item.id} onPress={() => router.push({ pathname: '/(staff)/bookings', params: { openOrderId: item.id } })} style={styles.orderCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.code}>{item.order_code}</Text>
              <StatusBadge status={item.derivedStatus || item.status}/>
            </View>
            <Text style={styles.customer}>
              {item.customer?.full_name || 'Customer'} • {item.itemsTitle || item.service_name}
            </Text>
            <Text style={styles.meta}>
              {item.items?.length || 1} {(item.items?.length || 1) === 1 ? 'item' : 'items'} • Scheduled at{' '}
              {formatDateTime(item.scheduled_at)}
            </Text>
            {summary?.badgeTone === 'partiallyPickedUp' ? (<Text style={styles.readyMeta}>{summary.badgeLabel}</Text>) : summary?.nextReadyDate ? (<Text style={styles.readyMeta}>
                Next ready: {formatDateOnlyShort(summary.nextReadyDate)}
              </Text>) : null}
            {readyAt ? (<Text style={styles.readyMeta}>
                Get laundry: {formatClaimDateTime(readyAt)}
              </Text>) : null}
            <View style={styles.rowBetween}>
              <Text style={styles.price}>{formatCurrency(item.orderTotal ?? item.total_price)}</Text>
              <Text style={styles.actionLink}>Open Order →</Text>
            </View>
          </Card>);
        }))}
    </Screen>);
}
const styles = StyleSheet.create({
    banner: {
        backgroundColor: Colors.primary,
        borderRadius: Radius.xl,
        padding: Spacing.xl,
        gap: 4,
    },
    bannerTitle: {
        fontSize: 22,
        fontWeight: '800',
        color: Colors.white,
    },
    bannerSub: {
        fontSize: 13,
        color: Colors.primaryLight,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.sm,
    },
    statCard: {
        width: '48%',
        gap: Spacing.xs,
        padding: Spacing.md,
    },
    statCount: {
        fontSize: 26,
        fontWeight: '800',
        color: Colors.text,
    },
    orderCard: {
        gap: 4,
    },
    rowBetween: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    code: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primary,
    },
    customer: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.text,
    },
    meta: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    readyMeta: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primaryDark,
    },
    price: {
        fontSize: 15,
        fontWeight: '800',
        color: Colors.text,
    },
    actionLink: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primary,
    },
});
