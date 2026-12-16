const apiBaseUrl = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');

export const isOtpApiConfigured =
  Boolean(apiBaseUrl) && !apiBaseUrl.includes('your-vercel-app');

export async function requestOtpViaServer(phone) {
  if (!isOtpApiConfigured) {
    throw new Error(
      'OTP server is not configured. Set EXPO_PUBLIC_API_URL to your Vercel API URL.'
    );
  }

  const response = await fetch(`${apiBaseUrl}/api/send-otp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ phone }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = data?.error || data?.message || `HTTP ${response.status}`;
    throw new Error(`Failed to send OTP SMS (${detail}).`);
  }

  return {
    phone: data?.phone || phone,
  };
}
