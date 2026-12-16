import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StaffOrderManager } from '../../components/StaffOrderManager';
import { Button, Card, EmptyState, ErrorState, Input, LoadingState, Screen, StatusBadge, } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { formatClaimDateTime, formatCurrency, formatDateOnlyShort, formatDateTime, getFriendlyErrorMessage } from '../../lib/format';
import { fetchAllOrdersWithItems } from '../../lib/orderItems';
import { getReadyAt } from '../../lib/readySchedule';
import { supabase } from '../../lib/supabase';

const FILTERS = [
    'All',
    'Pending',
    'In Progress',
    'Partially Picked Up',
    'Completed',
    'Cancelled',
];

export default function StaffBookingsScreen() {
    const { status: initialStatus, openOrderId } = useLocalSearchParams();
    const normalizedStatus = Array.isArray(initialStatus) ? initialStatus[0] : initialStatus;
    const normalizedOpenOrderId = Array.isArray(openOrderId) ? openOrderId[0] : openOrderId;
    const insets = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    const [bookings, setBookings] = useState([]);
    const [filter, setFilter] = useState(normalizedStatus || 'All');
    const [search, setSearch] = useState('');
    const [managingOrderId, setManagingOrderId] = useState(normalizedOpenOrderId || null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState(null);

    useEffect(() => {
        setFilter(normalizedStatus || 'All');
    }, [normalizedStatus]);

    useEffect(() => {
        if (normalizedOpenOrderId) {
            setManagingOrderId(normalizedOpenOrderId);
        }
    }, [normalizedOpenOrderId]);

    const loadBookings = useCallback(async () => {
        try {
            setErrorMsg(null);
            const data = await fetchAllOrdersWithItems();
            setBookings(data ?? []);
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
            .channel('staff-bookings-list')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => loadBookings())
            .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, () => loadBookings())
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [loadBookings]);

    const countsByStatus = useMemo(() => {
        const map = { All: bookings.length };
        bookings.forEach((b) => {
            const st = b.derivedStatus || b.status;
            map[st] = (map[st] ?? 0) + 1;
        });
        return map;
    }, [bookings]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return bookings.filter((b) => {
            const st = b.derivedStatus || b.status;
            const statusMatch = filter === 'All' || st === filter;
            const itemsNames = (b.items || []).map((it) => it.service_name).join(' ').toLowerCase();
            const textMatch = !q ||
                b.order_code.toLowerCase().includes(q) ||
                (b.itemsTitle || b.service_name).toLowerCase().includes(q) ||
                itemsNames.includes(q) ||
                (b.customer?.full_name ?? '').toLowerCase().includes(q);
            return statusMatch && textMatch;
        });
    }, [bookings, filter, search]);

    if (loading)
        return <LoadingState message="Loading customer service orders..."/>;

    if (errorMsg && bookings.length === 0) {
        return (<ErrorState message={errorMsg} onRetry={() => {
                setLoading(true);
                loadBookings();
            }}/>);
    }

    const isDesktopWeb = Platform.OS === 'web' && width >= 500;

    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadBookings();
        }}>
      {errorMsg ? (<View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={18} color={Colors.danger}/>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>) : null}

      <Input placeholder="Search by order code, customer, or service..." value={search} onChangeText={setSearch}/>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {FILTERS.map((f) => {
            const active = filter === f;
            const count = countsByStatus[f] ?? 0;
            return (<Pressable key={f} onPress={() => setFilter(f)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {f} ({count})
              </Text>
            </Pressable>);
        })}
      </ScrollView>

      {filtered.length === 0 ? (<EmptyState icon="file-tray-outline" title="No matching service orders" subtitle="Customer bookings will appear here automatically. Try changing your status filter or search query."/>) : (filtered.map((item) => {
            const readyAt = getReadyAt(item);
            const summary = item.progressSummary;
            const derivedStatus = item.derivedStatus || item.status;
            const cleanNotes = item.cleanNotes ?? '';
            return (<Card key={item.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.code}>{item.order_code}</Text>
                <StatusBadge status={derivedStatus}/>
              </View>

              <Text style={styles.serviceTitle}>
                {item.itemsTitle || item.service_name}
              </Text>

              <Text style={styles.customerMeta}>
                Customer: {item.customer?.full_name || 'Customer'}
              </Text>

              <Text style={styles.meta}>
                {item.items?.length || 1} {(item.items?.length || 1) === 1 ? 'item' : 'items'} • Scheduled:{' '}
                {formatDateTime(item.scheduled_at)}
              </Text>

              {summary && summary.pickedUpCount > 0 && summary.pickedUpCount < summary.totalItems ? (<View style={styles.readyBadge}>
                  <Ionicons name="checkmark-done-outline" size={14} color={Colors.primaryDark}/>
                  <Text style={styles.readyBadgeText}>
                    {summary.pickedUpCount} of {summary.totalItems} picked up
                    {summary.nextReadyDate ? ` • Next: ${formatDateOnlyShort(summary.nextReadyDate)}` : ''}
                  </Text>
                </View>) : summary?.nextReadyDate && derivedStatus !== 'Completed' && derivedStatus !== 'Cancelled' ? (<View style={styles.readyBadge}>
                  <Ionicons name="calendar-outline" size={14} color={Colors.primaryDark}/>
                  <Text style={styles.readyBadgeText}>
                    Next ready: {formatDateOnlyShort(summary.nextReadyDate)}
                  </Text>
                </View>) : null}

              {readyAt ? (<Text style={styles.meta}>
                  Claim schedule: {formatClaimDateTime(readyAt)}
                </Text>) : null}

              {cleanNotes ? (<Text style={styles.notes} numberOfLines={2}>
                  Notes: {cleanNotes}
                </Text>) : null}

              <View style={styles.rowBetween}>
                <Text style={styles.price}>{formatCurrency(item.orderTotal ?? item.total_price)}</Text>
                <Button title="Manage Order" icon="create-outline" variant="secondary" onPress={() => setManagingOrderId(item.id)} style={styles.manageBtn}/>
              </View>
            </Card>);
        }))}

      <Modal visible={Boolean(managingOrderId)} animationType="slide" transparent={isDesktopWeb} onRequestClose={() => setManagingOrderId(null)}>
        <View style={[styles.modalOuter, isDesktopWeb && styles.modalDesktopOuter]}>
          <View style={[styles.modalShell, isDesktopWeb && styles.modalDesktopShell]}>
            <View style={[styles.modalHeader, { paddingTop: Math.max(insets.top, 12) }]}>
              <Pressable onPress={() => setManagingOrderId(null)} style={styles.modalCloseBtn}>
                <Ionicons name="arrow-back" size={20} color={Colors.text}/>
                <Text style={styles.modalCloseText}>Orders</Text>
              </Pressable>
              <Text style={styles.modalTitle}>Manage Order</Text>
              <Pressable onPress={() => setManagingOrderId(null)} style={styles.modalXBtn}>
                <Ionicons name="close" size={22} color={Colors.textSecondary}/>
              </Pressable>
            </View>
            {managingOrderId ? (<StaffOrderManager orderId={managingOrderId} onUpdated={loadBookings} onBackToOrders={() => setManagingOrderId(null)}/>) : null}
          </View>
        </View>
      </Modal>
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
    errorText: {
        flex: 1,
        color: Colors.danger,
        fontSize: 13,
        fontWeight: '600',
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
    card: {
        gap: 6,
    },
    rowBetween: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: Spacing.sm,
    },
    code: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primary,
    },
    serviceTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: Colors.text,
    },
    customerMeta: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.text,
    },
    meta: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    notes: {
        fontSize: 12,
        color: Colors.primaryDark,
        backgroundColor: Colors.primaryLight,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 4,
        borderRadius: Radius.sm,
    },
    price: {
        fontSize: 17,
        fontWeight: '800',
        color: Colors.primary,
    },
    manageBtn: {
        paddingVertical: 8,
        paddingHorizontal: 14,
    },
    readyBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: Colors.primaryLight,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 4,
        borderRadius: Radius.sm,
    },
    readyBadgeText: {
        flex: 1,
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
        maxHeight: '94%',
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
