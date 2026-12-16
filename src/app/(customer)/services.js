import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, EmptyState, ErrorState, Input, LoadingState, Screen } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useOrderCart } from '../../context/OrderCartContext';
import { formatCurrency, formatTurnaroundDays, getFriendlyErrorMessage, SERVICE_CATEGORY_LABELS, } from '../../lib/format';
import { getServiceTurnaroundDays } from '../../lib/orderItems';
import { supabase } from '../../lib/supabase';

const CATEGORIES = [
    'all',
    'wash_fold',
    'dry_clean',
    'ironing',
    'express',
    'specialty',
];

function getCategoryIcon(category) {
    switch (category) {
        case 'dry_clean':
            return 'shirt-outline';
        case 'ironing':
            return 'sparkles-outline';
        case 'express':
            return 'flash-outline';
        case 'specialty':
            return 'bed-outline';
        default:
            return 'water-outline';
    }
}

export default function ServiceListScreen() {
    const router = useRouter();
    const { category: initialCategory } = useLocalSearchParams();
    const normalizedCategory = Array.isArray(initialCategory) ? initialCategory[0] : initialCategory;
    const { addService, stepQuantity, getItemQuantity, totalServices, totalAmount } = useOrderCart();
    const [services, setServices] = useState([]);
    const [selectedCategory, setSelectedCategory] = useState(normalizedCategory || 'all');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);

    useEffect(() => {
        if (normalizedCategory && CATEGORIES.includes(normalizedCategory)) {
            setSelectedCategory(normalizedCategory);
        }
    }, [normalizedCategory]);

    const loadServices = useCallback(async () => {
        try {
            setErrorMsg(null);
            const { data, error } = await supabase
                .from('services')
                .select('*')
                .eq('is_active', true)
                .order('name', { ascending: true });
            if (error)
                throw error;
            setServices(data ?? []);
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
        loadServices();
    }, [loadServices]);

    useFocusEffect(useCallback(() => {
        loadServices();
    }, [loadServices]));

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return services.filter((svc) => {
            const catMatch = selectedCategory === 'all' || svc.category === selectedCategory;
            const textMatch = !q ||
                svc.name.toLowerCase().includes(q) ||
                svc.description.toLowerCase().includes(q);
            return catMatch && textMatch;
        });
    }, [services, selectedCategory, search]);

    if (loading)
        return <LoadingState message="Loading laundry services..."/>;

    if (errorMsg && services.length === 0) {
        return (<ErrorState message={errorMsg} onRetry={() => {
                setLoading(true);
                loadServices();
            }}/>);
    }

    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadServices();
        }}>
      <View style={styles.introBlock}>
        <Text style={styles.headline}>A little care goes a long way.</Text>
        <Text style={styles.subHeadline}>Choose a service and add your items.</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.segmentContainer}>
        {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            const label = cat === 'all' ? 'All' : SERVICE_CATEGORY_LABELS[cat];
            return (<Pressable key={cat} onPress={() => setSelectedCategory(cat)} style={[styles.segmentPill, active && styles.segmentPillActive]}>
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
            </Pressable>);
        })}
      </ScrollView>

      <Input placeholder="Search wash, dry clean, ironing..." value={search} onChangeText={setSearch}/>

      {filtered.length === 0 ? (<EmptyState icon="search-outline" title="No matching services" subtitle="Try clearing your search or selecting a different category."/>) : (filtered.map((svc, idx) => {
            const qty = getItemQuantity(svc.id);
            const useSand = idx % 2 === 1;
            const turnaround = getServiceTurnaroundDays(svc);
            return (<Pressable key={svc.id} onPress={() => router.push(`/(customer)/service/${svc.id}`)} style={styles.serviceCard}>
              <View style={[styles.iconBadge, useSand ? styles.iconBadgeSand : styles.iconBadgeBlue]}>
                <Ionicons name={getCategoryIcon(svc.category)} size={21} color={useSand ? Colors.sandMuted : Colors.primary}/>
              </View>

              <View style={styles.serviceMid}>
                <Text style={styles.title}>{svc.name}</Text>
                <Text style={styles.priceLine}>
                  {formatCurrency(svc.price_per_unit)} / {svc.pricing_unit}
                </Text>
                <Text style={styles.turnaround}>
                  {formatTurnaroundDays(turnaround)} turnaround
                </Text>
              </View>

              {qty > 0 ? (<View style={styles.stepperRow}>
                  <Pressable onPress={(e) => {
                    e?.stopPropagation?.();
                    stepQuantity(svc.id, -1);
                }} style={styles.minusBtn}>
                    <Ionicons name={qty <= 1 ? 'trash-outline' : 'remove'} size={16} color={Colors.textSecondary}/>
                  </Pressable>
                  <Text style={styles.stepQty}>{qty}</Text>
                  <Pressable onPress={(e) => {
                    e?.stopPropagation?.();
                    stepQuantity(svc.id, 1);
                }} style={styles.plusCircleBtn}>
                    <Ionicons name="add" size={16} color={Colors.white}/>
                  </Pressable>
                </View>) : (<Pressable onPress={(e) => {
                e?.stopPropagation?.();
                addService(svc, 1);
            }} style={styles.plusCircleBtn}>
                  <Ionicons name="add" size={18} color={Colors.white}/>
                </Pressable>)}
            </Pressable>);
        }))}

      <View style={styles.careStrip}>
        <Ionicons name="sparkles-outline" size={16} color={Colors.primaryDark}/>
        <Text style={styles.careStripText}>
          Gentle cleaning. Expert care. Every time.
        </Text>
      </View>

      {totalServices > 0 ? (<View style={styles.checkoutFooter}>
          <View style={styles.checkoutRow}>
            <Text style={styles.checkoutCount}>
              {totalServices} {totalServices === 1 ? 'service' : 'services'} selected
            </Text>
            <Text style={styles.checkoutTotal}>{formatCurrency(totalAmount)}</Text>
          </View>
          <Button title="Continue to view orders" icon="arrow-forward" onPress={() => router.push('/(customer)/book')}/>
        </View>) : null}
    </Screen>);
}

const styles = StyleSheet.create({
    introBlock: {
        gap: 3,
    },
    headline: {
        fontSize: 22,
        fontWeight: '800',
        color: Colors.text,
        letterSpacing: -0.3,
    },
    subHeadline: {
        fontSize: 13,
        color: Colors.textSecondary,
    },
    segmentContainer: {
        backgroundColor: Colors.primaryLight,
        borderRadius: Radius.md,
        padding: 4,
        flexDirection: 'row',
        gap: 4,
    },
    segmentPill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: Radius.sm,
    },
    segmentPillActive: {
        backgroundColor: Colors.primary,
    },
    segmentText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.textSecondary,
    },
    segmentTextActive: {
        color: Colors.white,
    },
    serviceCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.surface,
        borderRadius: Radius.lg,
        borderWidth: 1,
        borderColor: Colors.border,
        padding: Spacing.md,
        gap: Spacing.md,
    },
    iconBadge: {
        width: 46,
        height: 46,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconBadgeBlue: {
        backgroundColor: Colors.primaryLight,
    },
    iconBadgeSand: {
        backgroundColor: Colors.sandSoft,
    },
    serviceMid: {
        flex: 1,
        gap: 2,
    },
    title: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.text,
    },
    priceLine: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.textSecondary,
    },
    turnaround: {
        fontSize: 11,
        fontWeight: '600',
        color: Colors.primary,
    },
    stepperRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    minusBtn: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: Colors.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    stepQty: {
        minWidth: 18,
        textAlign: 'center',
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
    plusCircleBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: Colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    careStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
        backgroundColor: Colors.primaryLight,
        borderRadius: Radius.md,
        padding: Spacing.md,
    },
    careStripText: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.primaryDark,
    },
    checkoutFooter: {
        backgroundColor: Colors.surface,
        borderRadius: Radius.xl,
        borderWidth: 1,
        borderColor: Colors.border,
        padding: Spacing.lg,
        gap: Spacing.md,
    },
    checkoutRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    checkoutCount: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.textSecondary,
    },
    checkoutTotal: {
        fontSize: 24,
        fontWeight: '800',
        color: Colors.text,
    },
});
