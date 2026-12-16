export function formatCurrency(amount) {
    const num = Number(amount);
    const safe = Number.isFinite(num) ? num : 0;
    return `₱${safe.toLocaleString('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}
export function formatDateTime(iso) {
    if (!iso)
        return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime()))
        return String(iso);
    return date.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}
export function formatClaimDateTime(iso) {
    if (!iso)
        return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime()))
        return String(iso);
    return date.toLocaleString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}
export function formatDateShort(iso) {
    if (!iso)
        return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime()))
        return String(iso);
    return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
    });
}
function parseLocalDateOnly(dateStr) {
    if (!dateStr)
        return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
    if (match) {
        const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
        if (!Number.isNaN(d.getTime()))
            return d;
    }
    const fallback = new Date(dateStr);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
}
export function formatDateOnlyShort(dateStr) {
    const date = parseLocalDateOnly(dateStr);
    if (!date)
        return dateStr ? String(dateStr) : '';
    return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
    });
}
export function formatDateOnlyFull(dateStr) {
    const date = parseLocalDateOnly(dateStr);
    if (!date)
        return dateStr ? String(dateStr) : '';
    return date.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}
export function formatTurnaroundDays(days) {
    const n = Math.max(1, Number(days) || 1);
    return n === 1 ? '1 day' : `${n} days`;
}
export function isSameLocalDay(iso, refDate = new Date()) {
    if (!iso)
        return false;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return false;
    return (d.getFullYear() === refDate.getFullYear() &&
        d.getMonth() === refDate.getMonth() &&
        d.getDate() === refDate.getDate());
}
export function getFriendlyErrorMessage(error) {
    if (!error)
        return 'Something went wrong. Please try again.';
    const message = typeof error === 'string'
        ? error
        : error instanceof Error
            ? error.message
            : error?.message ?? 'Unexpected error occurred.';
    const lower = message.toLowerCase();
    if (lower.includes('network request failed') ||
        lower.includes('failed to fetch') ||
        lower.includes('networkerror') ||
        lower.includes('timeout')) {
        return 'You appear to be offline or have a weak connection. Please check your internet and try again.';
    }
    if (lower.includes('invalid login credentials')) {
        return 'Invalid mobile number or password. Please check your credentials.';
    }
    if (lower.includes('user already registered')) {
        return 'An account with this mobile number already exists.';
    }
    return message;
}
export const SERVICE_CATEGORY_LABELS = {
    wash_fold: 'Wash & Fold',
    dry_clean: 'Dry Cleaning',
    ironing: 'Steam & Iron',
    express: 'Express',
    specialty: 'Specialty',
};
