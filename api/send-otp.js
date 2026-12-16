const { createClient } = require('@supabase/supabase-js');

const TEXTBEE_API_URL = 'https://api.textbee.dev/api/v1/gateway/send-sms';

function normalizeMobileNumber(input) {
  if (!input) return null;
  const trimmed = String(input).trim();
  if (!trimmed) return null;

  const cleaned = trimmed.replace(/[\s\-().]/g, '');

  if (/^09\d{9}$/.test(cleaned)) {
    return `+63${cleaned.slice(1)}`;
  }
  if (/^9\d{9}$/.test(cleaned)) {
    return `+63${cleaned}`;
  }
  if (/^639\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^\+[1-9]\d{9,14}$/.test(cleaned)) {
    return cleaned;
  }

  return null;
}

function parseJsonBody(rawBody) {
  if (!rawBody) return {};
  if (typeof rawBody === 'object') return rawBody;
  if (typeof rawBody === 'string') {
    return JSON.parse(rawBody);
  }
  return {};
}

function mapRpcErrorStatus(message) {
  const lower = String(message || '').toLowerCase();
  if (lower.includes('already exists')) return 409;
  if (lower.includes('wait 45 seconds')) return 429;
  if (lower.includes('valid mobile number')) return 400;
  return 500;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  let body;
  try {
    body = parseJsonBody(req.body);
  } catch {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  const normalizedPhone = normalizeMobileNumber(body && body.phone);
  if (!normalizedPhone) {
    return res.status(400).json({
      error: 'Please enter a valid mobile number (e.g., 0917 123 4567).',
    });
  }

  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const textbeeApiKey = (process.env.TEXTBEE_API_KEY || '').trim();
  const textbeeDeviceId = (process.env.TEXTBEE_DEVICE_ID || '').trim();

  if (!supabaseUrl || !serviceRoleKey || !textbeeApiKey) {
    return res.status(500).json({ error: 'OTP service is not configured on the server.' });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: code, error: rpcError } = await supabaseAdmin.rpc('request_phone_otp', {
    p_phone: normalizedPhone,
  });

  if (rpcError || !code) {
    const message = (rpcError && rpcError.message) || 'Failed to generate OTP.';
    return res.status(mapRpcErrorStatus(message)).json({ error: message });
  }

  const payload = {
    recipients: [normalizedPhone],
    message: `Your WashGo OTP verification code is ${String(code)}. Valid for 10 minutes.`,
  };

  if (textbeeDeviceId) {
    payload.deviceId = textbeeDeviceId;
  }

  let smsRes;
  try {
    smsRes = await fetch(TEXTBEE_API_URL, {
      method: 'POST',
      headers: {
        'x-api-key': textbeeApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    const detail = (err && err.message) || 'Network error';
    return res.status(502).json({ error: `Failed to send OTP SMS (${detail}).` });
  }

  if (!smsRes.ok) {
    let detail = `HTTP ${smsRes.status}`;
    try {
      const data = await smsRes.json();
      detail = (data && (data.message || data.error)) || detail;
    } catch {
      // ignore non-JSON error body
    }
    return res.status(502).json({ error: `Failed to send OTP SMS (${detail}).` });
  }

  return res.status(200).json({
    ok: true,
    phone: normalizedPhone,
  });
};
