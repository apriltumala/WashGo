import { supabase } from './supabase';

export const READY_TIME_SLOTS = [
    '08:00',
    '09:00',
    '10:00',
    '11:00',
    '12:00',
    '13:00',
    '14:00',
    '15:00',
    '16:00',
    '17:00',
    '18:00',
    '19:00',
    '20:00',
];

export const READY_AT_TAG_REGEX = /\n?\[READY_AT:([^\]]+)\]/;

/** Convert 24h 'HH:MM' into a 12h label like '2:00 PM'. */
export function formatTimeSlotLabel(hhmm) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    if (!match)
        return String(hhmm || '');
    const hour24 = Number(match[1]);
    const mins = match[2];
    if (!Number.isFinite(hour24) || hour24 < 0 || hour24 > 23)
        return String(hhmm || '');
    const period = hour24 >= 12 ? 'PM' : 'AM';
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${hour12}:${mins} ${period}`;
}

/** Build upcoming local date options starting today. */
export function buildReadyDateOptions(count = 7) {
    const days = [];
    const now = new Date();
    for (let i = 0; i < count; i++) {
        const d = new Date(now);
        d.setDate(now.getDate() + i);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const isoDate = `${year}-${month}-${day}`;
        const label = i === 0
            ? 'Today'
            : i === 1
                ? 'Tomorrow'
                : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
        days.push({ label, isoDate });
    }
    return days;
}

/** Extract claim timestamp from ready_at column or fallback tag in notes. */
export function getReadyAt(booking) {
    if (booking?.ready_at)
        return booking.ready_at;
    const notes = booking?.notes;
    if (typeof notes === 'string') {
        const match = READY_AT_TAG_REGEX.exec(notes);
        if (match && match[1]) {
            const parsed = new Date(match[1].trim());
            if (!Number.isNaN(parsed.getTime())) {
                return match[1].trim();
            }
        }
    }
    return null;
}

/** Return customer notes stripped of any embedded metadata fallback tags. */
export function getCleanNotes(booking) {
    const notes = typeof booking?.notes === 'string' ? booking.notes : '';
    return notes
        .replace(READY_AT_TAG_REGEX, '')
        .replace(/\n?\[ORDER_ITEMS:[^\]]+\]/g, '')
        .replace(/\n?\[PAYMENT:[^\]]+\]/g, '')
        .trim();
}

/** Merge clean customer notes with a ready_at fallback tag when needed. */
export function buildNotesWithReadyAt(existingNotes, readyAtIso) {
    const clean = (typeof existingNotes === 'string' ? existingNotes : '')
        .replace(READY_AT_TAG_REGEX, '')
        .trim();
    if (!readyAtIso) {
        return clean || null;
    }
    return clean ? `${clean}\n[READY_AT:${readyAtIso}]` : `[READY_AT:${readyAtIso}]`;
}

/** Convert an ISO timestamp to local YYYY-MM-DD and HH:MM input values. */
export function toLocalDateAndTimeInputs(iso) {
    if (!iso)
        return { dateStr: '', timeStr: '' };
    const date = new Date(iso);
    if (Number.isNaN(date.getTime()))
        return { dateStr: '', timeStr: '' };
    const yr = date.getFullYear();
    const mo = String(date.getMonth() + 1).padStart(2, '0');
    const dy = String(date.getDate()).padStart(2, '0');
    const hr = String(date.getHours()).padStart(2, '0');
    const mn = String(date.getMinutes()).padStart(2, '0');
    return {
        dateStr: `${yr}-${mo}-${dy}`,
        timeStr: `${hr}:${mn}`,
    };
}

/** Parse local YYYY-MM-DD date and 24h or 12h time string into ISO string, or null if invalid. */
export function parseLocalDateTimeToIso(dateStr, timeStr) {
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
    if (!dateMatch)
        return null;
    const yr = Number(dateMatch[1]);
    const mo = Number(dateMatch[2]);
    const dy = Number(dateMatch[3]);
    if (mo < 1 || mo > 12 || dy < 1 || dy > 31)
        return null;

    const cleanTime = String(timeStr || '').trim();
    const timeMatch = /^(\d{1,2}):(\d{2})(?:\s*([AaPp][Mm]))?$/.exec(cleanTime);
    if (!timeMatch)
        return null;

    let hr = Number(timeMatch[1]);
    const mn = Number(timeMatch[2]);
    const meridiem = timeMatch[3] ? timeMatch[3].toUpperCase() : null;

    if (mn < 0 || mn > 59)
        return null;

    if (meridiem) {
        if (hr < 1 || hr > 12)
            return null;
        if (meridiem === 'AM') {
            hr = hr === 12 ? 0 : hr;
        }
        else {
            hr = hr === 12 ? 12 : hr + 12;
        }
    }
    else if (hr < 0 || hr > 23) {
        return null;
    }

    const d = new Date(yr, mo - 1, dy, hr, mn, 0, 0);
    if (Number.isNaN(d.getTime()) ||
        d.getFullYear() !== yr ||
        d.getMonth() !== mo - 1 ||
        d.getDate() !== dy) {
        return null;
    }
    return d.toISOString();
}

/** Save ready_at on a booking, falling back to notes tag if ready_at column is not migrated yet. */
export async function saveBookingReadySchedule(booking, readyAtIso, extraUpdate = {}) {
    const primaryRes = await supabase
        .from('bookings')
        .update({
        ...extraUpdate,
        ready_at: readyAtIso,
    })
        .eq('id', booking.id);

    const err = primaryRes.error;
    if (!err) {
        return { error: null, usedFallback: false };
    }

    const isMissingColumn = err.code === 'PGRST204' ||
        err.code === '42703' ||
        /ready_at/i.test(err.message || '');

    if (!isMissingColumn) {
        return { error: err, usedFallback: false };
    }

    const fallbackRes = await supabase
        .from('bookings')
        .update({
        ...extraUpdate,
        notes: buildNotesWithReadyAt(booking.notes, readyAtIso),
    })
        .eq('id', booking.id);

    return { error: fallbackRes.error || null, usedFallback: true };
}
