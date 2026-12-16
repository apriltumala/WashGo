import { formatDateOnlyShort } from './format';
import { getCleanNotes } from './readySchedule';
import { supabase } from './supabase';

const ORDER_ITEMS_TAG_REGEX = /\n?\[ORDER_ITEMS:([^\]]+)\]/;
const PAYMENT_TAG_REGEX = /\n?\[PAYMENT:([^\]]+)\]/;

/** Return turnaround days for a service (>= 1), falling back from estimated_hours. */
export function getServiceTurnaroundDays(service) {
    const explicit = Number(service?.turnaround_days);
    if (Number.isFinite(explicit) && explicit >= 1) {
        return Math.round(explicit);
    }
    const hours = Number(service?.estimated_hours);
    if (Number.isFinite(hours) && hours > 0) {
        return Math.max(1, Math.ceil(hours / 24));
    }
    return 1;
}

/** Calculate local YYYY-MM-DD estimated delivery date = pickup date + turnaround_days. */
export function calculateEstimatedDeliveryDate(pickupIso, turnaroundDays) {
    const base = pickupIso ? new Date(pickupIso) : new Date();
    const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;
    const days = Math.max(1, Math.round(Number(turnaroundDays) || 1));
    const target = new Date(safeBase.getFullYear(), safeBase.getMonth(), safeBase.getDate() + days);
    const yr = target.getFullYear();
    const mo = String(target.getMonth() + 1).padStart(2, '0');
    const dy = String(target.getDate()).padStart(2, '0');
    return `${yr}-${mo}-${dy}`;
}

/** Normalize legacy booking/item statuses into the 2-level Store Pickup lifecycle. */
export function normalizeItemStatus(status) {
    if (status === 'Washing' || status === 'Drying')
        return 'Processing';
    if (status === 'Picked up')
        return 'Received';
    if (status === 'Ready' || status === 'Out for delivery')
        return 'Ready for Pickup';
    if (status === 'Delivered' || status === 'Completed')
        return 'Picked Up';
    return status || 'Pending';
}

/**
 * Derive order-level status from its items:
 * - All Cancelled -> Cancelled
 * - All active items Pending -> Pending
 * - All active items Picked Up -> Completed
 * - At least one Picked Up (and others still active) -> Partially Picked Up
 * - Otherwise -> In Progress
 */
export function deriveOrderStatus(items, fallbackStatus = 'Pending') {
    if (!Array.isArray(items) || items.length === 0) {
        if (fallbackStatus === 'Washing' || fallbackStatus === 'Drying' || fallbackStatus === 'Ready') {
            return 'In Progress';
        }
        return fallbackStatus || 'Pending';
    }

    const total = items.length;
    const cancelledCount = items.filter((it) => it.status === 'Cancelled').length;
    if (cancelledCount === total)
        return 'Cancelled';

    const activeItems = items.filter((it) => it.status !== 'Cancelled');
    const allPending = activeItems.every((it) => normalizeItemStatus(it.status) === 'Pending');
    if (allPending)
        return 'Pending';

    const pickedUpCount = activeItems.filter((it) => normalizeItemStatus(it.status) === 'Picked Up').length;
    if (pickedUpCount === activeItems.length)
        return 'Completed';
    if (pickedUpCount > 0)
        return 'Partially Picked Up';

    return 'In Progress';
}

export function isOrderCompleted(order) {
    const status = order?.derivedStatus ?? deriveOrderStatus(getOrderItems(order), order?.status);
    return status === 'Completed';
}

export function isOrderCancelled(order) {
    const status = order?.derivedStatus ?? deriveOrderStatus(getOrderItems(order), order?.status);
    return status === 'Cancelled';
}

export function isOrderActive(order) {
    const status = order?.derivedStatus ?? deriveOrderStatus(getOrderItems(order), order?.status);
    return status !== 'Completed' && status !== 'Cancelled';
}

/** Read embedded fallback [ORDER_ITEMS:...] from booking.notes if present. */
function parseFallbackItemsFromNotes(notes) {
    if (typeof notes !== 'string')
        return null;
    const match = ORDER_ITEMS_TAG_REGEX.exec(notes);
    if (!match || !match[1])
        return null;
    try {
        const raw = decodeURIComponent(match[1]);
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
        }
    }
    catch {
        try {
            const parsed = JSON.parse(match[1]);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed;
            }
        }
        catch {
            return null;
        }
    }
    return null;
}

function buildFallbackItemsNotes(existingNotes, items) {
    const rawWithoutItems = (typeof existingNotes === 'string' ? existingNotes : '')
        .replace(ORDER_ITEMS_TAG_REGEX, '')
        .trim();
    const encoded = encodeURIComponent(JSON.stringify(items));
    return rawWithoutItems ? `${rawWithoutItems}\n[ORDER_ITEMS:${encoded}]` : `[ORDER_ITEMS:${encoded}]`;
}

/** Return normalized OrderItems list for a booking (real order_items rows, fallback notes, or legacy single item). */
export function getOrderItems(booking) {
    if (!booking)
        return [];

    if (Array.isArray(booking.order_items) && booking.order_items.length > 0) {
        return [...booking.order_items]
            .sort((a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime())
            .map((it) => ({
            ...it,
            status: normalizeItemStatus(it.status),
            turnaround_days: getServiceTurnaroundDays(it),
            estimated_delivery_date: it.estimated_delivery_date ||
                calculateEstimatedDeliveryDate(booking.scheduled_at, getServiceTurnaroundDays(it)),
        }));
    }

    const fromNotes = parseFallbackItemsFromNotes(booking.notes);
    if (fromNotes) {
        return fromNotes.map((it, idx) => ({
            id: it.id || `${booking.id}-item-${idx}`,
            booking_id: booking.id,
            service_id: it.service_id || booking.service_id,
            service_name: it.service_name || booking.service_name,
            pricing_unit: it.pricing_unit || booking.pricing_unit,
            quantity: Number(it.quantity || 1),
            unit_price: Number(it.unit_price || 0),
            line_total: Number(it.line_total ?? Number(it.unit_price || 0) * Number(it.quantity || 1)),
            turnaround_days: getServiceTurnaroundDays(it),
            estimated_delivery_date: it.estimated_delivery_date ||
                calculateEstimatedDeliveryDate(booking.scheduled_at, getServiceTurnaroundDays(it)),
            status: normalizeItemStatus(it.status),
            delivered_at: it.delivered_at || null,
            created_at: it.created_at || booking.created_at,
        }));
    }

    const legacyStatus = normalizeItemStatus(booking.status);
    const legacyTurnaround = getServiceTurnaroundDays(booking);
    return [
        {
            id: `${booking.id}-legacy`,
            booking_id: booking.id,
            service_id: booking.service_id,
            service_name: booking.service_name,
            pricing_unit: booking.pricing_unit,
            quantity: Number(booking.quantity || 1),
            unit_price: Number(booking.unit_price || 0),
            line_total: Number(booking.total_price || 0),
            turnaround_days: legacyTurnaround,
            estimated_delivery_date: calculateEstimatedDeliveryDate(booking.scheduled_at, legacyTurnaround),
            status: legacyStatus,
            delivered_at: legacyStatus === 'Picked Up' ? booking.updated_at || booking.created_at : null,
            created_at: booking.created_at,
        },
    ];
}

export function getOrderPaymentMethod(booking) {
    if (booking?.payment_method)
        return booking.payment_method;
    if (typeof booking?.notes === 'string') {
        const match = PAYMENT_TAG_REGEX.exec(booking.notes);
        if (match && match[1])
            return match[1].trim();
    }
    return 'Cash at Store';
}

export function getOrderTotal(booking, items = null) {
    const list = items ?? getOrderItems(booking);
    if (list.length === 0)
        return Number(booking?.total_price || 0);
    const active = list.filter((it) => it.status !== 'Cancelled');
    const source = active.length > 0 ? active : list;
    return Number(source.reduce((sum, it) => sum + Number(it.line_total || 0), 0).toFixed(2));
}

export function formatOrderItemsTitle(items, fallbackName = 'Laundry Order') {
    if (!Array.isArray(items) || items.length === 0)
        return fallbackName;
    if (items.length === 1)
        return items[0].service_name || fallbackName;
    if (items.length === 2)
        return `${items[0].service_name} & ${items[1].service_name}`;
    return `${items[0].service_name} + ${items.length - 1} more`;
}

export function getOrderProgressSummary(booking, items = null) {
    const list = items ?? getOrderItems(booking);
    const derivedStatus = deriveOrderStatus(list, booking?.status);
    const activeItems = list.filter((it) => it.status !== 'Cancelled');
    const totalItems = activeItems.length || list.length;
    const pickedUpCount = activeItems.filter((it) => it.status === 'Picked Up').length;
    const unpickedDates = activeItems
        .filter((it) => it.status !== 'Picked Up' && it.estimated_delivery_date)
        .map((it) => String(it.estimated_delivery_date))
        .sort();
    const nextReadyDate = unpickedDates[0] || null;

    let badgeLabel = derivedStatus;
    let badgeTone = 'status';

    if (derivedStatus !== 'Completed' && derivedStatus !== 'Cancelled') {
        if (pickedUpCount > 0 && pickedUpCount < totalItems) {
            badgeLabel = `${pickedUpCount} of ${totalItems} picked up`;
            badgeTone = 'partiallyPickedUp';
        }
        else if (nextReadyDate) {
            badgeLabel = `Next ready: ${formatDateOnlyShort(nextReadyDate)}`;
            badgeTone = 'nextReady';
        }
    }

    return {
        derivedStatus,
        totalItems,
        pickedUpCount,
        deliveredCount: pickedUpCount,
        activeItemsCount: activeItems.length,
        nextReadyDate,
        nextDeliveryDate: nextReadyDate,
        badgeLabel,
        badgeTone,
    };
}

export function enrichOrder(booking) {
    if (!booking)
        return null;
    const items = getOrderItems(booking);
    const progressSummary = getOrderProgressSummary(booking, items);
    return {
        ...booking,
        cleanNotes: getCleanNotes(booking),
        items,
        derivedStatus: progressSummary.derivedStatus,
        orderTotal: getOrderTotal(booking, items),
        paymentMethod: getOrderPaymentMethod(booking),
        progressSummary,
        itemsTitle: formatOrderItemsTitle(items, booking.service_name),
    };
}

function isMissingOrderItemsSchemaError(err) {
    if (!err)
        return false;
    return (err.code === 'PGRST200' ||
        err.code === 'PGRST204' ||
        err.code === 'PGRST205' ||
        err.code === '42P01' ||
        /order_items/i.test(err.message || '') ||
        /payment_method/i.test(err.message || ''));
}

export async function fetchCustomerOrdersWithItems(customerId) {
    const primary = await supabase
        .from('bookings')
        .select('*, order_items(*)')
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false });

    if (!primary.error) {
        return (primary.data ?? []).map(enrichOrder);
    }

    if (!isMissingOrderItemsSchemaError(primary.error)) {
        throw primary.error;
    }

    const fallback = await supabase
        .from('bookings')
        .select('*')
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false });

    if (fallback.error)
        throw fallback.error;
    return (fallback.data ?? []).map(enrichOrder);
}

export async function fetchAllOrdersWithItems() {
    const primary = await supabase
        .from('bookings')
        .select('*, customer:users!bookings_customer_id_fkey(id, full_name, phone, email), order_items(*)')
        .order('created_at', { ascending: false });

    if (!primary.error) {
        return (primary.data ?? []).map(enrichOrder);
    }

    if (!isMissingOrderItemsSchemaError(primary.error)) {
        throw primary.error;
    }

    const fallback = await supabase
        .from('bookings')
        .select('*, customer:users!bookings_customer_id_fkey(id, full_name, phone, email)')
        .order('created_at', { ascending: false });

    if (fallback.error)
        throw fallback.error;
    return (fallback.data ?? []).map(enrichOrder);
}

export async function fetchOrderWithItems(orderId, includeCustomer = false) {
    const selectPrimary = includeCustomer
        ? '*, customer:users!bookings_customer_id_fkey(id, full_name, phone, email), order_items(*)'
        : '*, order_items(*)';

    const primary = await supabase
        .from('bookings')
        .select(selectPrimary)
        .eq('id', orderId)
        .single();

    if (!primary.error) {
        return enrichOrder(primary.data);
    }

    if (!isMissingOrderItemsSchemaError(primary.error)) {
        throw primary.error;
    }

    const selectFallback = includeCustomer
        ? '*, customer:users!bookings_customer_id_fkey(id, full_name, phone, email)'
        : '*';

    const fallback = await supabase
        .from('bookings')
        .select(selectFallback)
        .eq('id', orderId)
        .single();

    if (fallback.error)
        throw fallback.error;
    return enrichOrder(fallback.data);
}

/**
 * Create ONE Order (bookings row) with multiple OrderItems (order_items rows),
 * snapshotting turnaround_days and computing estimated_delivery_date = pickup + turnaround_days per item.
 */
export async function createOrderWithItems({ customerId, items, scheduledAt, pickupAddress, notes, paymentMethod = 'Cash at Store', }) {
    if (!customerId || !Array.isArray(items) || items.length === 0) {
        throw new Error('Select at least one laundry service before submitting.');
    }

    const preparedItems = items.map(({ service, quantity }, idx) => {
        const qty = Number(quantity || 1);
        const unitPrice = Number(service.price_per_unit || 0);
        const turnaroundDays = getServiceTurnaroundDays(service);
        return {
            id: `item-${Date.now()}-${idx}`,
            service_id: service.id,
            service_name: service.name,
            pricing_unit: service.pricing_unit,
            quantity: qty,
            unit_price: unitPrice,
            line_total: Number((unitPrice * qty).toFixed(2)),
            turnaround_days: turnaroundDays,
            estimated_delivery_date: calculateEstimatedDeliveryDate(scheduledAt, turnaroundDays),
            status: 'Pending',
            delivered_at: null,
        };
    });

    const first = preparedItems[0];
    const grandTotal = Number(preparedItems.reduce((sum, it) => sum + it.line_total, 0).toFixed(2));
    const summaryTitle = formatOrderItemsTitle(preparedItems);

    const baseBookingPayload = {
        customer_id: customerId,
        service_id: first.service_id,
        service_name: summaryTitle,
        unit_price: first.unit_price,
        pricing_unit: first.pricing_unit,
        quantity: first.quantity,
        total_price: grandTotal,
        fulfillment_type: 'pickup',
        scheduled_at: scheduledAt,
        pickup_address: pickupAddress || null,
        payment_method: paymentMethod || 'Cash at Store',
        notes: notes || null,
    };

    let bookingRes = await supabase
        .from('bookings')
        .insert(baseBookingPayload)
        .select('*')
        .single();

    if (bookingRes.error && isMissingOrderItemsSchemaError(bookingRes.error)) {
        const cleanUserNotes = (notes || '').trim();
        const paymentTag = `[PAYMENT:${paymentMethod || 'Cash at Store'}]`;
        const fallbackNotes = buildFallbackItemsNotes(cleanUserNotes ? `${cleanUserNotes}\n${paymentTag}` : paymentTag, preparedItems);
        const { payment_method: _pm, ...legacyPayload } = baseBookingPayload;
        bookingRes = await supabase
            .from('bookings')
            .insert({
            ...legacyPayload,
            notes: fallbackNotes,
        })
            .select('*')
            .single();

        if (bookingRes.error)
            throw bookingRes.error;
        return enrichOrder(bookingRes.data);
    }

    if (bookingRes.error)
        throw bookingRes.error;

    const booking = bookingRes.data;
    const itemRows = preparedItems.map(({ id: _localId, ...row }) => ({
        ...row,
        booking_id: booking.id,
    }));

    const itemsRes = await supabase.from('order_items').insert(itemRows).select('*');
    if (itemsRes.error) {
        if (isMissingOrderItemsSchemaError(itemsRes.error)) {
            const fallbackNotes = buildFallbackItemsNotes(booking.notes, preparedItems);
            const patchRes = await supabase
                .from('bookings')
                .update({ notes: fallbackNotes })
                .eq('id', booking.id)
                .select('*')
                .single();
            if (patchRes.error)
                throw patchRes.error;
            return enrichOrder(patchRes.data);
        }
        throw itemsRes.error;
    }

    return enrichOrder({
        ...booking,
        order_items: itemsRes.data ?? itemRows,
    });
}

/** Advance or cancel a single OrderItem and let parent booking status derive automatically. */
export async function updateOrderItemStatus({ order, itemId, nextStatus, staffId }) {
    if (!order || !itemId || !nextStatus)
        return;

    const hasRealItems = Array.isArray(order.order_items) && order.order_items.length > 0;
    if (hasRealItems) {
        const patch = { status: nextStatus };
        if (nextStatus === 'Picked Up') {
            patch.delivered_at = new Date().toISOString();
        }
        const { error: itemErr } = await supabase
            .from('order_items')
            .update(patch)
            .eq('id', itemId);
        if (itemErr)
            throw itemErr;

        if (staffId) {
            await supabase
                .from('bookings')
                .update({ assigned_staff_id: staffId })
                .eq('id', order.id);
        }
        return;
    }

    const updatedItems = getOrderItems(order).map((it) => {
        if (it.id !== itemId)
            return it;
        return {
            ...it,
            status: nextStatus,
            delivered_at: nextStatus === 'Picked Up' ? it.delivered_at || new Date().toISOString() : it.delivered_at,
        };
    });

    const updatedNotes = buildFallbackItemsNotes(order.notes, updatedItems);
    const bookingUpdate = {
        notes: updatedNotes,
        ...(staffId ? { assigned_staff_id: staffId } : {}),
    };

    const { error } = await supabase
        .from('bookings')
        .update(bookingUpdate)
        .eq('id', order.id);
    if (error)
        throw error;

    // Best-effort sync of legacy bookings.status when order_items table isn't migrated yet
    const targetDerived = deriveOrderStatus(updatedItems, order.status);
    let legacyTarget = null;
    if (targetDerived === 'Cancelled') {
        legacyTarget = 'Cancelled';
    }
    else if (targetDerived === 'Completed') {
        legacyTarget = 'Completed';
    }
    else if (targetDerived === 'In Progress' || targetDerived === 'Partially Picked Up') {
        const hasReadyOrBeyond = updatedItems.some((it) => it.status === 'Ready for Pickup' || it.status === 'Picked Up');
        legacyTarget = hasReadyOrBeyond ? 'Ready' : 'Washing';
    }

    const LEGACY_CHAIN = ['Pending', 'Washing', 'Drying', 'Ready', 'Completed'];
    const curLegacy = order.status || 'Pending';
    try {
        if (legacyTarget === 'Cancelled' && curLegacy === 'Pending') {
            await supabase.from('bookings').update({ status: 'Cancelled' }).eq('id', order.id);
        }
        else if (legacyTarget &&
            legacyTarget !== curLegacy &&
            LEGACY_CHAIN.includes(legacyTarget) &&
            LEGACY_CHAIN.includes(curLegacy)) {
            const fromIdx = LEGACY_CHAIN.indexOf(curLegacy);
            const toIdx = LEGACY_CHAIN.indexOf(legacyTarget);
            for (let i = fromIdx + 1; i <= toIdx; i++) {
                const { error: stepErr } = await supabase
                    .from('bookings')
                    .update({ status: LEGACY_CHAIN[i] })
                    .eq('id', order.id);
                if (stepErr)
                    break;
            }
        }
    }
    catch {
        // Fallback items in notes already hold authoritative item statuses
    }
}

/** Update pickup date/time on the Order and recalculate estimated delivery dates for Pending items. */
export async function updateOrderPickupSchedule({ order, newScheduledAt, staffId }) {
    if (!order || !newScheduledAt)
        return;

    const hasRealItems = Array.isArray(order.order_items) && order.order_items.length > 0;
    if (hasRealItems) {
        const { error: bookingErr } = await supabase
            .from('bookings')
            .update({
            scheduled_at: newScheduledAt,
            ...(staffId ? { assigned_staff_id: staffId } : {}),
        })
            .eq('id', order.id);
        if (bookingErr)
            throw bookingErr;

        const pendingItems = order.order_items.filter((it) => normalizeItemStatus(it.status) === 'Pending');
        for (const item of pendingItems) {
            const newEst = calculateEstimatedDeliveryDate(newScheduledAt, getServiceTurnaroundDays(item));
            const { error: itemErr } = await supabase
                .from('order_items')
                .update({ estimated_delivery_date: newEst })
                .eq('id', item.id);
            if (itemErr)
                throw itemErr;
        }
        return;
    }

    const updatedItems = getOrderItems(order).map((it) => {
        if (normalizeItemStatus(it.status) !== 'Pending')
            return it;
        return {
            ...it,
            estimated_delivery_date: calculateEstimatedDeliveryDate(newScheduledAt, getServiceTurnaroundDays(it)),
        };
    });

    const hadTag = Boolean(parseFallbackItemsFromNotes(order.notes));
    const bookingUpdate = {
        scheduled_at: newScheduledAt,
        ...(staffId ? { assigned_staff_id: staffId } : {}),
        ...(hadTag ? { notes: buildFallbackItemsNotes(order.notes, updatedItems) } : {}),
    };

    const { error } = await supabase
        .from('bookings')
        .update(bookingUpdate)
        .eq('id', order.id);
    if (error)
        throw error;
}
