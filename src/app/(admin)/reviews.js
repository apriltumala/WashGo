import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, EmptyState, ErrorState, Input, LoadingState, Screen } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { formatDateTime, getFriendlyErrorMessage } from '../../lib/format';
import { supabase } from '../../lib/supabase';

const STAR_FILTERS = ['All', 5, 4, 3, 2, 1];

export default function AdminReviewsScreen() {
    const [reviews, setReviews] = useState([]);
    const [starFilter, setStarFilter] = useState('All');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);

    const loadReviews = useCallback(async () => {
        try {
            setErrorMsg(null);
            const { data, error } = await supabase
                .from('reviews')
                .select('*, customer:users!reviews_customer_id_fkey(id, full_name), service:services(id, name), booking:bookings(id, order_code)')
                .order('created_at', { ascending: false });
            if (error)
                throw error;
            setReviews(data ?? []);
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
        loadReviews();
    }, [loadReviews]);

    useFocusEffect(useCallback(() => {
        loadReviews();
    }, [loadReviews]));

    useEffect(() => {
        const channel = supabase
            .channel('admin-reviews-list')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, () => loadReviews())
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [loadReviews]);

    const avgRating = useMemo(() => {
        if (reviews.length === 0)
            return null;
        const total = reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0);
        return (total / reviews.length).toFixed(1);
    }, [reviews]);

    const countByStar = useMemo(() => {
        const map = { All: reviews.length };
        reviews.forEach((r) => {
            map[r.rating] = (map[r.rating] ?? 0) + 1;
        });
        return map;
    }, [reviews]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return reviews.filter((r) => {
            const starMatch = starFilter === 'All' || r.rating === starFilter;
            const textMatch = !q ||
                (r.booking?.order_code ?? '').toLowerCase().includes(q) ||
                (r.customer?.full_name ?? '').toLowerCase().includes(q) ||
                (r.service?.name ?? '').toLowerCase().includes(q) ||
                (r.comment ?? '').toLowerCase().includes(q);
            return starMatch && textMatch;
        });
    }, [reviews, starFilter, search]);

    if (loading)
        return <LoadingState message="Loading customer reviews..."/>;

    if (errorMsg && reviews.length === 0) {
        return (<ErrorState message={errorMsg} onRetry={() => {
                setLoading(true);
                loadReviews();
            }}/>);
    }

    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadReviews();
        }}>
      <Card style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <View style={styles.scoreBadge}>
            <Ionicons name="star" size={24} color={Colors.warning}/>
            <Text style={styles.scoreNum}>{avgRating ?? '—'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>Customer Satisfaction</Text>
            <Text style={styles.summarySub}>
              {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'} submitted
            </Text>
          </View>
        </View>
      </Card>

      <Input placeholder="Search by order code, customer, service, or comment..." value={search} onChangeText={setSearch}/>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {STAR_FILTERS.map((f) => {
            const active = starFilter === f;
            const count = countByStar[f] ?? 0;
            return (<Pressable key={String(f)} onPress={() => setStarFilter(f)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {f === 'All' ? `All (${count})` : `${f} ★ (${count})`}
              </Text>
            </Pressable>);
        })}
      </ScrollView>

      {filtered.length === 0 ? (<EmptyState icon="star-outline" title="No reviews found" subtitle="Customer ratings submitted on completed orders will appear here."/>) : (filtered.map((rev) => (<Card key={rev.id} style={styles.reviewCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.orderCode}>
                {rev.booking?.order_code ? `#${rev.booking.order_code}` : 'Order'}
              </Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (<Ionicons key={star} name={star <= rev.rating ? 'star' : 'star-outline'} size={15} color={star <= rev.rating ? Colors.warning : Colors.border}/>))}
                <Text style={styles.ratingNum}>{rev.rating}/5</Text>
              </View>
            </View>
            <Text style={styles.metaBold}>
              {rev.customer?.full_name || 'Customer'} • {rev.service?.name || 'Laundry Service'}
            </Text>
            {rev.comment ? <Text style={styles.comment}>{rev.comment}</Text> : null}
            <Text style={styles.time}>{formatDateTime(rev.created_at)}</Text>
          </Card>)))}
    </Screen>);
}

const styles = StyleSheet.create({
    summaryCard: {
        backgroundColor: Colors.primaryLight,
        borderColor: Colors.primarySoft,
    },
    summaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
    },
    scoreBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: Colors.surface,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.sm,
        borderRadius: Radius.md,
    },
    scoreNum: {
        fontSize: 22,
        fontWeight: '800',
        color: Colors.text,
    },
    summaryTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: Colors.text,
    },
    summarySub: {
        fontSize: 13,
        color: Colors.textSecondary,
        marginTop: 2,
    },
    filterRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
        paddingBottom: Spacing.xs,
    },
    chip: {
        paddingHorizontal: 13,
        paddingVertical: 8,
        borderRadius: Radius.pill,
        backgroundColor: Colors.surface,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    chipActive: {
        backgroundColor: Colors.primary,
        borderColor: Colors.primary,
    },
    chipText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.textSecondary,
    },
    chipTextActive: {
        color: Colors.white,
    },
    reviewCard: {
        gap: 6,
    },
    rowBetween: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: Spacing.sm,
    },
    orderCode: {
        fontSize: 13,
        fontWeight: '800',
        color: Colors.primary,
    },
    starsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
    },
    ratingNum: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.text,
        marginLeft: 4,
    },
    metaBold: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
    comment: {
        fontSize: 13,
        color: Colors.text,
        backgroundColor: Colors.background,
        padding: Spacing.sm,
        borderRadius: Radius.sm,
        lineHeight: 19,
    },
    time: {
        fontSize: 11,
        color: Colors.textMuted,
    },
});
