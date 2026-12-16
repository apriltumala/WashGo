// Optional Supabase Edge Function: send-otp-sms
// Use this in production if you prefer keeping TEXTBEE_API_KEY strictly on the server.
// Set secrets:
//   supabase secrets set TEXTBEE_API_KEY=txb_... TEXTBEE_DEVICE_ID=...

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req: Request) => {
  try {
    const { phone } = (await req.json()) as { phone?: string };
    if (!phone) {
      return new Response(JSON.stringify({ error: 'Phone number is required.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const textbeeKey = Deno.env.get('TEXTBEE_API_KEY') ?? '';
    const textbeeDeviceId = Deno.env.get('TEXTBEE_DEVICE_ID') ?? '';

    const supabase = createClient(supabaseUrl, anonKey);
    const { data: code, error } = await supabase.rpc('request_phone_otp', {
      p_phone: phone,
    });

    if (error || !code) {
      return new Response(
        JSON.stringify({ error: error?.message ?? 'Could not generate OTP.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const smsRes = await fetch('https://api.textbee.dev/api/v1/gateway/send-sms', {
      method: 'POST',
      headers: {
        'x-api-key': textbeeKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        recipients: [phone],
        message: `Your WashGo OTP verification code is ${code}. Valid for 10 minutes.`,
        ...(textbeeDeviceId ? { deviceId: textbeeDeviceId } : {}),
      }),
    });

    if (!smsRes.ok) {
      const detail = await smsRes.text();
      return new Response(JSON.stringify({ error: `TextBee error: ${detail}` }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ sent: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
