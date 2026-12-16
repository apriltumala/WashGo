import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, EmptyState, ErrorState, LoadingState, Screen, SectionHeader, } from '../../../components/ui';
import { Colors, Radius, Spacing } from '../../../constants/theme';
import { useOrderCart } from '../../../context/OrderCartContext';
import { formatCurrency, formatDateShort, formatTurnaroundDays, getFriendlyErrorMessage, SERVICE_CATEGORY_LABELS, } from '../../../lib/format';
import { getServiceTurnaroundDays } from '../../../lib/orderItems';
import { supabase } from '../../../lib/supabase';
export default function ServiceDetailScreen() {
    const { id } = useLocalSearchParams();
    const serviceId = Array.isArray(id) ? id[0] : id;
    const router = useRouter();
    const { addService, ensureService, getItemQuantity } = useOrderCart();
    const [service, setService] = useState(null);
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState(null);
    const loadDetails = useCallback(async () => {
        if (!serviceId) {
            setLoading(false);
            return;
        }
        try {
            setErrorMsg(null);
            const [svcRes, revRes] = await Promise.all([
                supabase.from('services').select('*').eq('id', serviceId).single(),
                supabase
                    .from('reviews')
                    .select('*')
                    .eq('service_id', serviceId)
                    .order('created_at', { ascending: false })
                    .limit(10),
            ]);
            if (svcRes.error)
                throw svcRes.error;
            setService(svcRes.data);
            setReviews(revRes.data ?? []);
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setLoading(false);
        }
    }, [serviceId]);
    useEffect(() => {
        loadDetails();
    }, [loadDetails]);
    if (loading)
        return <LoadingState message="Loading service details..."/>;
    if (errorMsg || !service) {
        return (<ErrorState message={errorMsg || 'Service not found.'} onRetry={() => {
                setLoading(true);
                loadDetails();
            }}/>);
    }
    const avgRating = reviews.length > 0
        ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
        : null;
    const inOrderQty = getItemQuantity(service.id);
    return (<Screen>
      <Card style={styles.heroCard}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{SERVICE_CATEGORY_LABELS[service.category]}</Text>
        </View>
        <Text style={styles.title}>{service.name}</Text>
        <Text style={styles.desc}>{service.description}</Text>

        <View style={styles.metricsRow}>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Price</Text>
            <Text style={styles.metricValue}>
              {formatCurrency(service.price_per_unit)} / {service.pricing_unit}
            </Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Turnaround</Text>
            <Text style={styles.metricValue}>
              {formatTurnaroundDays(getServiceTurnaroundDays(service))}
            </Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Rating</Text>
            <Text style={styles.metricValue}>
              {avgRating ? `${avgRating} ★` : 'New'}
            </Text>
          </View>
        </View>

        <View style={styles.ctaGroup}>
          <Button title={inOrderQty > 0
            ? `Added (${inOrderQty} ${service.pricing_unit} in order) — Add +1`
            : 'Add to Laundry Order'} variant="secondary" icon="add-circle-outline" onPress={() => addService(service, 1)}/>
          <Button title="Go to Laundry Order" icon="calendar-outline" onPress={() => {
            ensureService(service, 1);
            router.push({
                pathname: '/(customer)/book',
                params: { serviceId: service.id },
            });
        }}/>
        </View>
      </Card>

      <SectionHeader title={`Customer Reviews (${reviews.length})`}/>

      {reviews.length === 0 ? (<Card>
          <EmptyState icon="star-outline" title="No reviews yet" subtitle="Be the first to rate this service after your order completes."/>
        </Card>) : (reviews.map((rev) => (<Card key={rev.id} style={styles.reviewCard}>
            <View style={styles.reviewHeader}>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (<Ionicons key={star} name={star <= rev.rating ? 'star' : 'star-outline'} size={15} color={Colors.warning}/>))}
              </View>
              <Text style={styles.reviewDate}>{formatDateShort(rev.created_at)}</Text>
            </View>
            {rev.comment ? <Text style={styles.reviewComment}>{rev.comment}</Text> : null}
          </Card>)))}
    </Screen>);
}
const styles = StyleSheet.create({
    heroCard: {
        gap: Spacing.md,
    },
    badge: {
        alignSelf: 'flex-start',
        backgroundColor: Colors.primaryLight,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: Radius.pill,
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primary,
    },
    title: {
        fontSize: 22,
        fontWeight: '800',
        color: Colors.text,
    },
    desc: {
        fontSize: 14,
        color: Colors.textSecondary,
        lineHeight: 21,
    },
    metricsRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
    },
    metricBox: {
        flex: 1,
        backgroundColor: Colors.surfaceMuted,
        padding: Spacing.md,
        borderRadius: Radius.md,
        gap: 4,
    },
    metricLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: Colors.textMuted,
        textTransform: 'uppercase',
    },
    metricValue: {
        fontSize: 15,
        fontWeight: '800',
        color: Colors.text,
    },
    ctaGroup: {
        gap: Spacing.sm,
    },
    reviewCard: {
        gap: Spacing.xs,
    },
    reviewHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    starsRow: {
        flexDirection: 'row',
        gap: 2,
    },
    reviewDate: {
        fontSize: 12,
        color: Colors.textMuted,
    },
    reviewComment: {
        fontSize: 14,
        color: Colors.textSecondary,
        lineHeight: 20,
    },
});
