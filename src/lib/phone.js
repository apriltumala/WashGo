const MOBILE_EMAIL_DOMAIN = 'mobile.washgo.app';

/**
 * Normalizes a mobile number into E.164 format (defaulting 09XXXXXXXXX / 9XXXXXXXXX to +63).
 * Returns null if the input is not a valid mobile number.
 */
export function normalizeMobileNumber(input) {
  if (!input) return null;
  const trimmed = String(input).trim();
  if (!trimmed) return null;

  const cleaned = trimmed.replace(/[\s\-().]/g, '');

  // Philippine local formats: 09XXXXXXXXX (11 digits) or 9XXXXXXXXX (10 digits)
  if (/^09\d{9}$/.test(cleaned)) {
    return `+63${cleaned.slice(1)}`;
  }
  if (/^9\d{9}$/.test(cleaned)) {
    return `+63${cleaned}`;
  }
  if (/^639\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }

  // Standard E.164: + followed by 10 to 15 digits
  if (/^\+[1-9]\d{9,14}$/.test(cleaned)) {
    return cleaned;
  }

  return null;
}

export function mobileToAuthEmail(normalizedPhone) {
  const digits = String(normalizedPhone).replace(/^\+/, '');
  return `${digits}@${MOBILE_EMAIL_DOMAIN}`;
}

export function toAuthEmail(input) {
  const trimmed = String(input ?? '').trim();
  if (!trimmed) return null;

  // Support legacy email sign-in if an email address is explicitly entered
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }

  const normalized = normalizeMobileNumber(trimmed);
  return normalized ? mobileToAuthEmail(normalized) : null;
}

export function formatMobileDisplay(phone, email) {
  if (phone && String(phone).trim()) {
    return String(phone).trim();
  }
  const rawEmail = String(email ?? '').trim();
  if (rawEmail.endsWith(`@${MOBILE_EMAIL_DOMAIN}`)) {
    return `+${rawEmail.split('@')[0]}`;
  }
  return rawEmail;
}
