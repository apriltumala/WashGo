import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, ErrorState, Input, LoadingState, Screen } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useOrderCart } from '../../context/OrderCartContext';
import { formatCurrency, formatDateOnlyShort, getFriendlyErrorMessage } from '../../lib/format';
import { calculateEstimatedDeliveryDate, getServiceTurnaroundDays } from '../../lib/orderItems';
import { supabase } from '../../lib/supabase';

const TIME_WINDOWS = [
    { value: '08:00', label: '8–10 AM' },
    { value: '10:00', label: '10 AM–12 PM' },
    { value: '12:00', label: '12–2 PM' },
    { value: '14:00', label: '2–4 PM' },
    { value: '16:00', label: '4–6 PM' },
];

function buildUpcomingDays(count = 5) {
    const days = [];
    const now = new Date();
    for (let i = 0; i < count; i++) {
        const d = new Date(now);
        d.setDate(now.getDate() + i);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const isoDate = `${year}-${month}-${day}`;
        const weekday = d.toLocaleDateString(undefined, { weekday: 'short' });
        days.push({
            weekday,
            dayNum: String(d.getDate()),
            isoDate,
            monthYear: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
        });
    }
    return days;
}

export default function BookingFormScreen() {
    const { serviceId } = useLocalSearchParams();
    const initialServiceId = Array.isArray(serviceId) ? serviceId[0] : serviceId;
    const { profile } = useAuth();
    const { items, toggleService, ensureService, stepQuantity, updateQuantity, getItemQuantity, totalServices, totalAmount, } = useOrderCart();
    const router = useRouter();
    const days = useMemo(() => buildUpcomingDays(5), []);
    const [services, setServices] = useState([]);
    const [selectedDate, setSelectedDate] = useState(days[0].isoDate);
    const [selectedTime, setSelectedTime] = useState(TIME_WINDOWS[1].value);
    const [notes, setNotes] = useState('');
    const [formError, setFormError] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);

    const loadServices = useCallback(async () => {
        try {
            setLoadError(null);
            const { data, error } = await supabase
                .from('services')
                .select('*')
                .eq('is_active', true)
                .order('name', { ascending: true });
            if (error)
                throw error;
            const list = data ?? [];
            setServices(list);
            if (initialServiceId) {
                const matched = list.find((s) => s.id === initialServiceId);
                if (matched) {
                    ensureService(matched, 1);
                }
            }
        }
        catch (err) {
            setLoadError(getFriendlyErrorMessage(err));
        }
        finally {
            setLoading(false);
        }
    }, [initialServiceId, ensureService]);

    useEffect(() => {
        loadServices();
    }, [loadServices]);

    const previewScheduledAt = useMemo(() => {
        const [yr, mo, dy] = selectedDate.split('-').map(Number);
        const [hr, mn] = selectedTime.split(':').map(Number);
        return new Date(yr, (mo || 1) - 1, dy || 1, hr || 0, mn || 0, 0).toISOString();
    }, [selectedDate, selectedTime]);

    const selectedDayObj = useMemo(() => days.find((d) => d.isoDate === selectedDate) || days[0], [days, selectedDate]);

    const handleContinue = () => {
        setFormError(null);
        if (items.length === 0) {
            setFormError('Please select at least one laundry service below to continue.');
            return;
        }
        const invalidItem = items.find((it) => !Number.isFinite(Number(it.quantity)) || Number(it.quantity) <= 0);
        if (invalidItem) {
            setFormError(`Please enter a valid ${invalidItem.service.pricing_unit} quantity greater than 0 for ${invalidItem.service.name}.`);
            return;
        }
        router.push({
            pathname: '/(customer)/booking-summary',
            params: {
                fulfillmentType: 'pickup',
                scheduledAt: previewScheduledAt,
                notes: notes.trim(),
            },
        });
    };

    if (loading)
        return <LoadingState message="Preparing pickup schedule..."/>;

    if (loadError) {
        return (<ErrorState message={loadError} onRetry={() => {
                setLoading(true);
                loadServices();
            }}/>);
    }

    return (<Screen>
      {formError ? (<View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={18} color={Colors.danger}/>
          <Text style={styles.errorBannerText}>{formError}</Text>
        </View>) : null}

      {/* 1. Pickup date */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionHeading}>Pickup date</Text>
        <Text style={styles.monthHint}>{selectedDayObj.monthYear}</Text>
      </View>
      <View style={styles.dateRow}>
        {days.map((d) => {
            const active = selectedDate === d.isoDate;
            return (<Pressable key={d.isoDate} onPress={() => setSelectedDate(d.isoDate)} style={[styles.datePill, active && styles.datePillActive]}>
              <Text style={[styles.dateWeekday, active && styles.dateTextActive]}>{d.weekday}</Text>
              <Text style={[styles.dateNum, active && styles.dateTextActive]}>{d.dayNum}</Text>
            </Pressable>);
        })}
      </View>

      {/* 3. Pickup time */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionHeading}>Pickup time</Text>
        <Text style={styles.windowHint}>2-hour windows</Text>
      </View>
      <View style={styles.timeGrid}>
        {TIME_WINDOWS.map((slot) => {
            const active = selectedTime === slot.value;
            return (<Pressable key={slot.value} onPress={() => setSelectedTime(slot.value)} style={[styles.timeChip, active && styles.timeChipActive]}>
              {active ? <Ionicons name="checkmark" size={15} color={Colors.primary}/> : null}
              <Text style={[styles.timeText, active && styles.timeTextActive]}>{slot.label}</Text>
            </Pressable>);
        })}
      </View>

      {/* 4. Special instructions */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionHeading}>Special instructions</Text>
        <Text style={styles.windowHint}>Optional</Text>
      </View>
      <Card style={styles.notesCard}>
        <Input placeholder="Please take extra care of delicate items, separate whites..." multiline numberOfLines={3} value={notes} onChangeText={setNotes} style={styles.notesInput}/>
      </Card>

      {/* 5. Selected Services */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionHeading}>Your items ({totalServices})</Text>
        <Text style={styles.windowHint}>Tap to adjust</Text>
      </View>
      <Card style={styles.section}>
        <View style={styles.optionList}>
          {services.map((svc) => {
            const qty = getItemQuantity(svc.id);
            const active = qty > 0;
            const lineSubtotal = Number(svc.price_per_unit || 0) * qty;
            return (<View key={svc.id} style={[styles.serviceOptionWrap, active && styles.optionActive]}>
                <Pressable onPress={() => toggleService(svc)} style={styles.serviceOption}>
                  <View style={styles.serviceOptionText}>
                    <Text style={[styles.optionTitle, active && styles.optionTitleActive]}>
                      {svc.name}
                    </Text>
                    <Text style={styles.optionSub}>
                      {formatCurrency(svc.price_per_unit)} / {svc.pricing_unit}
                    </Text>
                  </View>
                  <Ionicons name={active ? 'checkmark-circle' : 'add-circle-outline'} size={22} color={active ? Colors.primary : Colors.textMuted}/>
                </Pressable>

                {active ? (<View style={styles.itemControls}>
                    <View style={styles.qtyRow}>
                      <Pressable onPress={() => stepQuantity(svc.id, -1)} style={styles.qtyBtn}>
                        <Ionicons name={qty <= 1 ? 'trash-outline' : 'remove'} size={16} color={Colors.primary}/>
                      </Pressable>
                      <View style={styles.qtyInputWrap}>
                        <Input keyboardType="decimal-pad" value={qty > 0 ? String(qty) : ''} onChangeText={(val) => updateQuantity(svc.id, val)} style={styles.qtyInput}/>
                      </View>
                      <Pressable onPress={() => stepQuantity(svc.id, 1)} style={styles.qtyBtn}>
                        <Ionicons name="add" size={16} color={Colors.primary}/>
                      </Pressable>
                    </View>
                    <Text style={styles.lineTotal}>
                      {qty} {svc.pricing_unit} = {formatCurrency(lineSubtotal)}
                    </Text>
                  </View>) : null}
              </View>);
        })}
        </View>
      </Card>

      {/* 6. Warm Sand Delivery Estimate Banner */}
      {items.length > 0 ? (<View style={styles.sandBanner}>
          <View style={styles.sandHeader}>
            <Ionicons name="storefront-outline" size={18} color={Colors.sandText}/>
            <Text style={styles.sandTitle}>Ready for store pickup</Text>
          </View>
          {items.map(({ service }) => {
                const estDate = calculateEstimatedDeliveryDate(previewScheduledAt, getServiceTurnaroundDays(service));
                return (<Text key={service.id} style={styles.sandLine}>
                • {service.name}: Est. {formatDateOnlyShort(estDate)}
              </Text>);
            })}
        </View>) : null}

      {/* 7. Bottom Footer */}
      <Card style={styles.footerCard}>
        <View style={styles.footerRow}>
          <View>
            <Text style={styles.footerLabel}>Total</Text>
            <Text style={styles.footerCount}>
              {totalServices} {totalServices === 1 ? 'item' : 'items'}
            </Text>
          </View>
          <Text style={styles.totalAmount}>{formatCurrency(totalAmount)}</Text>
        </View>

        <Button title="Continue to Confirm" icon="arrow-forward" onPress={handleContinue}/>
      </Card>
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
    section: {
        gap: Spacing.sm,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 2,
    },
    sectionHeading: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.text,
    },
    monthHint: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.primary,
    },
    windowHint: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    dateRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
    },
    datePill: {
        flex: 1,
        backgroundColor: Colors.surface,
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: Colors.border,
        paddingVertical: Spacing.md,
        alignItems: 'center',
        gap: 3,
    },
    datePillActive: {
        backgroundColor: Colors.primary,
        borderColor: Colors.primary,
    },
    dateWeekday: {
        fontSize: 11,
        fontWeight: '600',
        color: Colors.textSecondary,
    },
    dateNum: {
        fontSize: 16,
        fontWeight: '800',
        color: Colors.text,
    },
    dateTextActive: {
        color: Colors.white,
    },
    timeGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: Spacing.sm,
    },
    timeChip: {
        width: '48%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: Colors.surface,
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: Colors.border,
        paddingVertical: 12,
    },
    timeChipActive: {
        backgroundColor: Colors.primaryLight,
        borderColor: Colors.primarySoft,
    },
    timeText: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.text,
    },
    timeTextActive: {
        color: Colors.primaryDark,
        fontWeight: '700',
    },
    notesCard: {
        padding: Spacing.sm,
    },
    notesInput: {
        minHeight: 74,
        textAlignVertical: 'top',
        borderWidth: 0,
    },
    optionList: {
        gap: Spacing.sm,
    },
    serviceOptionWrap: {
        borderRadius: Radius.md,
        borderWidth: 1,
        borderColor: Colors.border,
        backgroundColor: Colors.background,
        padding: Spacing.md,
        gap: Spacing.sm,
    },
    serviceOption: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    optionActive: {
        borderColor: Colors.primarySoft,
        backgroundColor: Colors.primaryLight,
    },
    serviceOptionText: {
        gap: 2,
        flex: 1,
    },
    optionTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
    optionTitleActive: {
        color: Colors.primaryDark,
    },
    optionSub: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    itemControls: {
        gap: Spacing.xs,
        borderTopWidth: 1,
        borderTopColor: Colors.primarySoft,
        paddingTop: Spacing.sm,
    },
    qtyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
    },
    qtyBtn: {
        width: 36,
        height: 36,
        borderRadius: Radius.sm,
        backgroundColor: Colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: Colors.primarySoft,
    },
    qtyInputWrap: {
        flex: 1,
    },
    qtyInput: {
        textAlign: 'center',
        fontWeight: '700',
        fontSize: 15,
        paddingVertical: 6,
    },
    lineTotal: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primaryDark,
        textAlign: 'right',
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
    footerCard: {
        gap: Spacing.md,
    },
    footerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    footerLabel: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
    footerCount: {
        fontSize: 12,
        color: Colors.textSecondary,
    },
    totalAmount: {
        fontSize: 24,
        fontWeight: '800',
        color: Colors.text,
    },
});
