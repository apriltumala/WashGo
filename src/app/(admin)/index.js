import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SimpleBarChart } from '../../components/SimpleBarChart';
import { Card, EmptyState, ErrorState, LoadingState, Screen, SectionHeader, StatusBadge, } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { formatCurrency, formatDateShort, formatDateTime, getFriendlyErrorMessage } from '../../lib/format';
import { fetchAllOrdersWithItems } from '../../lib/orderItems';
import { supabase } from '../../lib/supabase';
export default function AdminReportsScreen() {
    const router = useRouter();
    const [reports, setReports] = useState([]);
    const [recentBookings, setRecentBookings] = useState([]);
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);
    const loadReports = useCallback(async () => {
        try {
            setErrorMsg(null);
            const [repRes, allOrders, revRes] = await Promise.all([
                supabase.rpc('get_14_day_reports'),
                fetchAllOrdersWithItems(),
                supabase
                    .from('reviews')
                    .select('*, customer:users!reviews_customer_id_fkey(id, full_name), service:services(id, name), booking:bookings(id, order_code)')
                    .order('created_at', { ascending: false }),
            ]);
            if (repRes.error)
                throw repRes.error;
            if (revRes.error)
                throw revRes.error;
            setReports(repRes.data ?? []);
            setRecentBookings((allOrders ?? []).slice(0, 8));
            setReviews(revRes.data ?? []);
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
        loadReports();
    }, [loadReports]);
    useFocusEffect(useCallback(() => {
        loadReports();
    }, [loadReports]));
    useEffect(() => {
        const channel = supabase
            .channel('admin-reports-bookings')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => loadReports())
            .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, () => loadReports())
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [loadReports]);
    const totals = useMemo(() => {
        return reports.reduce((acc, r) => ({
            orders: acc.orders + Number(r.total_orders || 0),
            completed: acc.completed + Number(r.completed_orders || 0),
            revenue: acc.revenue + Number(r.total_revenue || 0),
        }), { orders: 0, completed: 0, revenue: 0 });
    }, [reports]);
    const avgRating = useMemo(() => {
        if (reviews.length === 0)
            return null;
        const sum = reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
        return (sum / reviews.length).toFixed(1);
    }, [reviews]);
    const reviewByBooking = useMemo(() => {
        const map = {};
        reviews.forEach((r) => {
            map[r.booking_id] = r;
        });
        return map;
    }, [reviews]);
    if (loading)
        return <LoadingState message="Loading business reports..."/>;
    if (errorMsg && reports.length === 0) {
        return (<ErrorState message={errorMsg} onRetry={() => {
                setLoading(true);
                loadReports();
            }}/>);
    }
    const orderBars = reports.map((r) => ({
        label: formatDateShort(r.report_date),
        value: Number(r.total_orders || 0),
        displayValue: String(r.total_orders || 0),
    }));
    const revenueBars = reports.map((r) => ({
        label: formatDateShort(r.report_date),
        value: Number(r.total_revenue || 0),
        displayValue: `₱${Math.round(Number(r.total_revenue || 0))}`,
    }));
    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadReports();
        }}>
      <View style={styles.kpiRow}>
        <Card style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Total Orders</Text>
          <Text style={styles.kpiVal}>{totals.orders}</Text>
          <Text style={styles.kpiSub}>{totals.completed} completed</Text>
        </Card>
        <Card style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Total Revenue</Text>
          <Text style={styles.kpiVal}>{formatCurrency(totals.revenue)}</Text>
          <Text style={styles.kpiSub}>Excludes cancelled</Text>
        </Card>
      </View>

      <Card onPress={() => router.push('/(admin)/reviews')} style={styles.ratingCard}>
        <View style={styles.rowBetween}>
          <View style={styles.ratingLeft}>
            <Ionicons name="star" size={22} color={Colors.warning}/>
            <View>
              <Text style={styles.kpiLabel}>Customer Rating</Text>
              <Text style={styles.ratingVal}>
                {avgRating ? `${avgRating} ★` : 'No ratings yet'}
              </Text>
            </View>
          </View>
          <View style={styles.ratingRight}>
            <Text style={styles.ratingCount}>
              {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
            </Text>
            <Text style={styles.viewAllLink}>View All →</Text>
          </View>
        </View>
      </Card>

      <Card style={styles.chartCard}>
        <Text style={styles.chartTitle}>Orders</Text>
        <SimpleBarChart data={orderBars} barColor={Colors.primary}/>
      </Card>

      <Card style={styles.chartCard}>
        <Text style={styles.chartTitle}>Revenue</Text>
        <SimpleBarChart data={revenueBars} barColor={Colors.accent}/>
      </Card>

      <SectionHeader title={`Recent Customer Reviews (${reviews.length})`} actionLabel="View All" onAction={() => router.push('/(admin)/reviews')}/>

      {reviews.length === 0 ? (<Card>
          <EmptyState icon="star-outline" title="No customer reviews yet" subtitle="Ratings submitted by customers will appear here."/>
        </Card>) : (reviews.slice(0, 5).map((rev) => (<Card key={rev.id} onPress={() => router.push('/(admin)/reviews')} style={styles.bookingCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.code}>
                {rev.booking?.order_code ? `#${rev.booking.order_code}` : 'Order'}
              </Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (<Ionicons key={star} name={star <= rev.rating ? 'star' : 'star-outline'} size={14} color={star <= rev.rating ? Colors.warning : Colors.border}/>))}
                <Text style={styles.starNum}>{rev.rating}/5</Text>
              </View>
            </View>
            <Text style={styles.reviewMeta}>
              {rev.customer?.full_name || 'Customer'} • {rev.service?.name || 'Service'}
            </Text>
            {rev.comment ? <Text style={styles.reviewComment}>{rev.comment}</Text> : null}
            <Text style={styles.reviewDate}>{formatDateTime(rev.created_at)}</Text>
          </Card>)))}

      <SectionHeader title="Recent Bookings (Read-Only)"/>

      {recentBookings.length === 0 ? (<EmptyState icon="bar-chart-outline" title="No bookings recorded yet" subtitle="Customer orders will appear here for reporting."/>) : (recentBookings.map((b) => {
            const rev = reviewByBooking[b.id];
            return (<Card key={b.id} style={styles.bookingCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.code}>{b.order_code}</Text>
              <StatusBadge status={b.derivedStatus || b.status}/>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.bookingMeta}>
                {b.customer?.full_name || 'Customer'} • {b.itemsTitle || b.service_name}
              </Text>
              <View style={styles.priceRatingRow}>
                {rev ? (<View style={styles.miniStarPill}>
                    <Ionicons name="star" size={12} color={Colors.warning}/>
                    <Text style={styles.miniStarText}>{rev.rating}/5</Text>
                  </View>) : null}
                <Text style={styles.bookingPrice}>{formatCurrency(b.orderTotal ?? b.total_price)}</Text>
              </View>
            </View>
          </Card>);
        }))}
    </Screen>);
}
const styles = StyleSheet.create({
    kpiRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
    },
    kpiCard: {
        flex: 1,
        gap: 4,
    },
    kpiLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.textMuted,
        textTransform: 'uppercase',
    },
    kpiVal: {
        fontSize: 22,
        fontWeight: '800',
        color: Colors.primary,
    },
    kpiSub: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    chartCard: {
        gap: Spacing.sm,
    },
    chartTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.text,
    },
    bookingCard: {
        gap: 6,
        padding: Spacing.md,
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
    bookingMeta: {
        fontSize: 13,
        color: Colors.textSecondary,
        flex: 1,
    },
    bookingPrice: {
        fontSize: 14,
        fontWeight: '800',
        color: Colors.text,
    },
    ratingCard: {
        backgroundColor: Colors.primaryLight,
        borderColor: Colors.primarySoft,
    },
    ratingLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
    },
    ratingVal: {
        fontSize: 20,
        fontWeight: '800',
        color: Colors.text,
    },
    ratingRight: {
        alignItems: 'flex-end',
        gap: 2,
    },
    ratingCount: {
        fontSize: 12,
        color: Colors.textSecondary,
        fontWeight: '600',
    },
    viewAllLink: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primary,
    },
    starsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
    },
    starNum: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.text,
        marginLeft: 4,
    },
    reviewMeta: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.text,
    },
    reviewComment: {
        fontSize: 13,
        color: Colors.textSecondary,
        lineHeight: 18,
    },
    reviewDate: {
        fontSize: 11,
        color: Colors.textMuted,
    },
    priceRatingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xs,
    },
    miniStarPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: Colors.warningBg,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: Radius.pill,
    },
    miniStarText: {
        fontSize: 11,
        fontWeight: '700',
        color: Colors.warning,
    },
});
