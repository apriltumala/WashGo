import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, Radius, Spacing } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { confirmAction } from '../lib/confirm';
import { formatClaimDateTime, formatCurrency, formatDateOnlyFull, formatTurnaroundDays, getFriendlyErrorMessage } from '../lib/format';
import { fetchOrderWithItems, isOrderActive, updateOrderItemStatus, updateOrderPickupSchedule, } from '../lib/orderItems';
import { READY_TIME_SLOTS, buildReadyDateOptions, formatTimeSlotLabel, getReadyAt, parseLocalDateTimeToIso, saveBookingReadySchedule, toLocalDateAndTimeInputs, } from '../lib/readySchedule';
import { supabase } from '../lib/supabase';
import { ITEM_NEXT_ACTION_LABELS, NEXT_ITEM_STATUS } from '../types/database';
import { ItemProgressBar } from './ItemProgressBar';
import { Button, Card, ErrorState, Input, LoadingState, Screen, SectionHeader, StatusBadge } from './ui';

export function StaffOrderManager({ orderId, onUpdated, onBackToOrders }) {
    const { profile } = useAuth();
    const [booking, setBooking] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [busyItemId, setBusyItemId] = useState(null);
    const [savingPickup, setSavingPickup] = useState(false);
    const [savingSchedule, setSavingSchedule] = useState(false);
    const [cancellingOrder, setCancellingOrder] = useState(false);
    const [pickupDateInput, setPickupDateInput] = useState('');
    const [pickupTimeInput, setPickupTimeInput] = useState('');
    const [dateInput, setDateInput] = useState('');
    const [timeInput, setTimeInput] = useState('');
    const [errorMsg, setErrorMsg] = useState(null);
    const [successMsg, setSuccessMsg] = useState(null);
    const lastSyncedPickupKeyRef = useRef('');
    const lastSyncedKeyRef = useRef('');
    const dateOptions = useMemo(() => buildReadyDateOptions(7), []);

    const loadOrder = useCallback(async () => {
        if (!orderId) {
            setLoading(false);
            return;
        }
        try {
            setErrorMsg(null);
            const loadedBooking = await fetchOrderWithItems(orderId, true);
            setBooking(loadedBooking);

            const pickupSyncKey = `${loadedBooking?.id || ''}|${loadedBooking?.scheduled_at || ''}`;
            if (lastSyncedPickupKeyRef.current !== pickupSyncKey) {
                lastSyncedPickupKeyRef.current = pickupSyncKey;
                const { dateStr: pDate, timeStr: pTime } = toLocalDateAndTimeInputs(loadedBooking?.scheduled_at);
                setPickupDateInput(pDate);
                setPickupTimeInput(pTime);
            }

            const loadedReadyAt = getReadyAt(loadedBooking);
            const syncKey = `${loadedBooking?.id || ''}|${loadedReadyAt || ''}`;
            if (lastSyncedKeyRef.current !== syncKey) {
                lastSyncedKeyRef.current = syncKey;
                const { dateStr, timeStr } = toLocalDateAndTimeInputs(loadedReadyAt);
                setDateInput(dateStr);
                setTimeInput(timeStr);
            }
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
        lastSyncedPickupKeyRef.current = '';
        lastSyncedKeyRef.current = '';
        setLoading(true);
        setSuccessMsg(null);
        setErrorMsg(null);
        loadOrder();
    }, [loadOrder]);

    useFocusEffect(useCallback(() => {
        loadOrder();
    }, [loadOrder]));

    useEffect(() => {
        if (!orderId)
            return;
        const channel = supabase
            .channel(`staff-order-mgr-${orderId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `id=eq.${orderId}` }, () => loadOrder())
            .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items', filter: `booking_id=eq.${orderId}` }, () => loadOrder())
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [orderId, loadOrder]);

    const handleSaveSchedule = async () => {
        if (!booking || !profile?.id)
            return;
        setErrorMsg(null);
        setSuccessMsg(null);
        const parsedIso = parseLocalDateTimeToIso(pickupDateInput, pickupTimeInput);
        if (!parsedIso) {
            setErrorMsg('Please enter a valid Schedule Date (YYYY-MM-DD) and Schedule Time (e.g. 14:00 or 2:00 PM).');
            return;
        }
        setSavingPickup(true);
        try {
            await updateOrderPickupSchedule({
                order: booking,
                newScheduledAt: parsedIso,
                staffId: profile.id,
            });
            setSuccessMsg(`Order schedule updated: ${formatClaimDateTime(parsedIso)}.`);
            await loadOrder();
            onUpdated?.();
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setSavingPickup(false);
        }
    };

    const handleSaveReadySchedule = async () => {
        if (!booking || !profile?.id)
            return;
        setErrorMsg(null);
        setSuccessMsg(null);
        const parsedIso = parseLocalDateTimeToIso(dateInput, timeInput);
        if (!parsedIso) {
            setErrorMsg('Please enter a valid Claim Date (YYYY-MM-DD) and Claim Time (e.g. 14:00 or 2:00 PM).');
            return;
        }
        setSavingSchedule(true);
        try {
            const { error } = await saveBookingReadySchedule(booking, parsedIso, {
                assigned_staff_id: profile.id,
            });
            if (error)
                throw error;
            setSuccessMsg(`Customer claim schedule saved: ${formatClaimDateTime(parsedIso)}.`);
            await loadOrder();
            onUpdated?.();
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setSavingSchedule(false);
        }
    };

    const handleUpdateItem = async (item, nextStatus) => {
        if (!booking || !profile?.id || !nextStatus)
            return;
        setErrorMsg(null);
        setSuccessMsg(null);
        setBusyItemId(item.id);
        try {
            await updateOrderItemStatus({
                order: booking,
                itemId: item.id,
                nextStatus,
                staffId: profile.id,
            });
            setSuccessMsg(`${item.service_name} moved to ${nextStatus}.`);
            await loadOrder();
            onUpdated?.();
        }
        catch (err) {
            setErrorMsg(getFriendlyErrorMessage(err));
        }
        finally {
            setBusyItemId(null);
        }
    };

    const confirmCancelItem = (item) => {
        confirmAction('Cancel Order Item', `Cancel "${item.service_name}" from ${booking?.order_code}?`, () => handleUpdateItem(item, 'Cancelled'), 'Cancel Item');
    };

    const confirmCancelWholeOrder = () => {
        if (!booking || !profile?.id)
            return;
        confirmAction('Cancel Entire Order', `Are you sure you want to cancel all pending items in ${booking.order_code}?`, async () => {
            setErrorMsg(null);
            setSuccessMsg(null);
            setCancellingOrder(true);
            try {
                for (const item of booking.items || []) {
                    if (item.status === 'Pending') {
                        await updateOrderItemStatus({
                            order: booking,
                            itemId: item.id,
                            nextStatus: 'Cancelled',
                            staffId: profile.id,
                        });
                    }
                }
                setSuccessMsg(`Order ${booking.order_code} has been cancelled.`);
                await loadOrder();
                onUpdated?.();
            }
            catch (err) {
                setErrorMsg(getFriendlyErrorMessage(err));
            }
            finally {
                setCancellingOrder(false);
            }
        }, 'Cancel Order');
    };

    if (loading)
        return <LoadingState message="Loading order details..."/>;

    if (!booking) {
        return (<Screen>
        <ErrorState message={errorMsg || 'Order not found.'} onRetry={() => {
                setLoading(true);
                loadOrder();
            }}/>
        {onBackToOrders ? <Button title="Back to Orders" variant="outline" onPress={onBackToOrders}/> : null}
      </Screen>);
    }

    const items = booking.items ?? [];
    const derivedStatus = booking.derivedStatus || booking.status;
    const savedReadyAt = getReadyAt(booking);
    const cleanNotes = booking.cleanNotes ?? '';
    const previewPickupIso = parseLocalDateTimeToIso(pickupDateInput, pickupTimeInput);
    const previewReadyIso = parseLocalDateTimeToIso(dateInput, timeInput);
    const canEditSchedule = isOrderActive(booking);
    const allItemsPending = items.length > 0 && items.every((it) => it.status === 'Pending');
    const isAnyBusy = Boolean(busyItemId) || savingPickup || savingSchedule || cancellingOrder;

    const clearError = () => {
        if (errorMsg)
            setErrorMsg(null);
    };

    return (<Screen refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            loadOrder();
        }}>
      {errorMsg ? (<View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={18} color={Colors.danger}/>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>) : null}

      {successMsg ? (<View style={styles.successBanner}>
          <Ionicons name="checkmark-circle" size={18} color={Colors.success}/>
          <Text style={styles.successText}>{successMsg}</Text>
        </View>) : null}

      <Card style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.code}>{booking.order_code}</Text>
          <StatusBadge status={derivedStatus}/>
        </View>
        <Text style={styles.title}>{booking.itemsTitle || booking.service_name}</Text>
        <Text style={styles.meta}>
          Customer: {booking.customer?.full_name || 'N/A'}
        </Text>
        <Text style={styles.meta}>
          Items: {items.length} • Total: {formatCurrency(booking.orderTotal ?? booking.total_price)}
        </Text>
        <Text style={styles.meta}>
          Payment: {booking.paymentMethod || 'Cash at Store'}
        </Text>
        <Text style={styles.meta}>
          Scheduled: {formatClaimDateTime(booking.scheduled_at)}
        </Text>
        {savedReadyAt ? (<View style={styles.readyInfoBox}>
            <Ionicons name="calendar-outline" size={16} color={Colors.primaryDark}/>
            <Text style={styles.readyInfoText}>
              Customer claim schedule: {formatClaimDateTime(savedReadyAt)}
            </Text>
          </View>) : null}
        {cleanNotes ? <Text style={styles.notes}>Notes: {cleanNotes}</Text> : null}
      </Card>

      <SectionHeader title={`Order Items Progress (${items.length})`}/>
      {items.map((item) => {
            const nextItemStatus = NEXT_ITEM_STATUS[item.status];
            const nextLabel = ITEM_NEXT_ACTION_LABELS[item.status];
            const itemBusy = busyItemId === item.id;
            return (<Card key={item.id} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.itemTitle}>{item.service_name}</Text>
              <StatusBadge status={item.status}/>
            </View>
            <Text style={styles.meta}>
              {item.quantity} {item.pricing_unit} × {formatCurrency(item.unit_price)} ={' '}
              {formatCurrency(item.line_total)} • {formatTurnaroundDays(item.turnaround_days)} turnaround
            </Text>
            <View style={styles.estDateRow}>
              <Ionicons name={item.status === 'Picked Up' ? 'checkmark-circle' : 'calendar-outline'} size={15} color={item.status === 'Picked Up' ? Colors.success : Colors.primaryDark}/>
              <Text style={[
                    styles.estDateText,
                    item.status === 'Picked Up' && styles.deliveredText,
                ]}>
                {item.status === 'Picked Up' && item.delivered_at
                    ? `Picked up: ${formatClaimDateTime(item.delivered_at)}`
                    : `Est. ready: ${formatDateOnlyFull(item.estimated_delivery_date)}`}
              </Text>
            </View>
            <ItemProgressBar status={item.status}/>

            {nextItemStatus || item.status === 'Pending' ? (<View style={styles.itemActionsRow}>
                {nextItemStatus ? (<Button title={nextLabel || `Move to ${nextItemStatus}`} icon="arrow-forward-circle-outline" loading={itemBusy} disabled={isAnyBusy} onPress={() => handleUpdateItem(item, nextItemStatus)} style={styles.itemNextBtn}/>) : null}
                {item.status === 'Pending' ? (<Button title="Cancel" variant="danger" disabled={isAnyBusy} onPress={() => confirmCancelItem(item)} style={styles.itemCancelBtn}/>) : null}
              </View>) : null}
          </Card>);
        })}

      {allItemsPending ? (<Button title="Cancel Entire Order" variant="danger" icon="close-circle-outline" loading={cancellingOrder} disabled={isAnyBusy} onPress={confirmCancelWholeOrder}/>) : null}

      {canEditSchedule ? (<ScheduleEditorCard title="Edit Schedule Date & Time" helperText="Adjust the schedule date and time. Pending items will automatically recalculate their estimated ready date." dateOptions={dateOptions} dateLabel="Schedule Date (YYYY-MM-DD)" datePlaceholder="2026-12-12" dateValue={pickupDateInput} onChangeDate={(val) => {
                setPickupDateInput(val);
                clearError();
            }} timeLabel="Schedule Time (HH:MM or 2:00 PM)" timePlaceholder="14:00 or 2:00 PM" timeValue={pickupTimeInput} onChangeTime={(val) => {
                setPickupTimeInput(val);
                clearError();
            }} previewIso={previewPickupIso} previewPrefix="Selected Schedule" buttonTitle="Save Schedule Date & Time" buttonVariant="outline" loading={savingPickup} disabled={isAnyBusy} onSave={handleSaveSchedule}/>) : null}

      {canEditSchedule ? (<ScheduleEditorCard title="Custom Claim Date & Time (Optional)" helperText="Optionally set a specific pickup date and time note for the customer." dateOptions={dateOptions} dateLabel="Claim Date (YYYY-MM-DD)" datePlaceholder="2026-12-15" dateValue={dateInput} onChangeDate={(val) => {
                setDateInput(val);
                clearError();
            }} timeLabel="Claim Time (HH:MM or 2:00 PM)" timePlaceholder="14:00 or 2:00 PM" timeValue={timeInput} onChangeTime={(val) => {
                setTimeInput(val);
                clearError();
            }} previewIso={previewReadyIso} previewPrefix="Selected" buttonTitle="Save Claim Date & Time" buttonVariant="secondary" loading={savingSchedule} disabled={isAnyBusy} onSave={handleSaveReadySchedule}/>) : null}
    </Screen>);
}

function ScheduleEditorCard({ title, helperText, dateOptions, dateLabel, datePlaceholder, dateValue, onChangeDate, timeLabel, timePlaceholder, timeValue, onChangeTime, previewIso, previewPrefix, buttonTitle, buttonVariant, loading, disabled, onSave, }) {
    return (<Card style={styles.actionsCard}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.helperText}>{helperText}</Text>

      <Text style={styles.subLabel}>Quick Date</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
        {dateOptions.map((opt) => {
            const active = dateValue.trim() === opt.isoDate;
            return (<Pressable key={opt.isoDate} onPress={() => onChangeDate(opt.isoDate)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {opt.label}
              </Text>
            </Pressable>);
        })}
      </ScrollView>

      <Input label={dateLabel} placeholder={datePlaceholder} value={dateValue} onChangeText={onChangeDate}/>

      <Text style={styles.subLabel}>Quick Time</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
        {READY_TIME_SLOTS.map((slot) => {
            const active = timeValue.trim() === slot;
            return (<Pressable key={slot} onPress={() => onChangeTime(slot)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {formatTimeSlotLabel(slot)}
              </Text>
            </Pressable>);
        })}
      </ScrollView>

      <Input label={timeLabel} placeholder={timePlaceholder} value={timeValue} onChangeText={onChangeTime}/>

      {previewIso ? (<View style={styles.previewBox}>
          <Ionicons name="checkmark-circle-outline" size={16} color={Colors.primaryDark}/>
          <Text style={styles.previewText}>
            {previewPrefix}: {formatClaimDateTime(previewIso)}
          </Text>
        </View>) : null}

      <Button title={buttonTitle} variant={buttonVariant} icon="calendar-outline" loading={loading} disabled={disabled} onPress={onSave}/>
    </Card>);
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
    card: {
        gap: 5,
    },
    itemCard: {
        gap: Spacing.xs,
    },
    actionsCard: {
        gap: Spacing.sm,
    },
    rowBetween: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: Spacing.sm,
    },
    code: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.primary,
    },
    title: {
        fontSize: 19,
        fontWeight: '800',
        color: Colors.text,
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
    },
    notes: {
        fontSize: 13,
        color: Colors.primaryDark,
        backgroundColor: Colors.primaryLight,
        padding: Spacing.sm,
        borderRadius: Radius.sm,
        marginTop: Spacing.xs,
    },
    estDateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: Colors.primaryLight,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 5,
        borderRadius: Radius.sm,
        marginTop: 2,
    },
    estDateText: {
        flex: 1,
        fontSize: 12,
        fontWeight: '700',
        color: Colors.primaryDark,
    },
    deliveredText: {
        color: Colors.success,
    },
    itemActionsRow: {
        flexDirection: 'row',
        gap: Spacing.sm,
        marginTop: Spacing.xs,
    },
    itemNextBtn: {
        flex: 1,
        paddingVertical: 10,
    },
    itemCancelBtn: {
        paddingVertical: 10,
        paddingHorizontal: 14,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: Colors.text,
        marginBottom: 4,
    },
    helperText: {
        fontSize: 12,
        color: Colors.textSecondary,
        lineHeight: 18,
    },
    subLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.textSecondary,
    },
    chipsRow: {
        flexDirection: 'row',
        gap: Spacing.xs,
        paddingVertical: 2,
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: Radius.pill,
        borderWidth: 1,
        borderColor: Colors.border,
        backgroundColor: Colors.surfaceMuted,
    },
    chipActive: {
        backgroundColor: Colors.primary,
        borderColor: Colors.primary,
    },
    chipText: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.textSecondary,
    },
    chipTextActive: {
        color: Colors.white,
    },
    readyInfoBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xs,
        backgroundColor: Colors.primaryLight,
        padding: Spacing.sm,
        borderRadius: Radius.sm,
        marginTop: Spacing.xs,
    },
    readyInfoText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primaryDark,
    },
    previewBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xs,
        backgroundColor: Colors.primaryLight,
        padding: Spacing.sm,
        borderRadius: Radius.sm,
    },
    previewText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '700',
        color: Colors.primaryDark,
    },
});
