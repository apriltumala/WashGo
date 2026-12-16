// Supabase Edge Function: push-status-notification
// Triggered by a Database Webhook on INSERT into public.notifications.
// Sends an Expo Push Notification to the customer's registered expo_push_token.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface WebhookPayload {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  record: {
    id: string;
    user_id: string;
    booking_id: string | null;
    title: string;
    body: string;
  };
}

Deno.serve(async (req: Request) => {
  try {
    const payload = (await req.json()) as WebhookPayload;
    const record = payload?.record;

    if (!record?.user_id) {
      return new Response(JSON.stringify({ skipped: 'Missing user_id' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: user, error: userError } = await supabase
      .from('users')
      .select('expo_push_token')
      .eq('id', record.user_id)
      .single();

    if (userError || !user?.expo_push_token) {
      return new Response(JSON.stringify({ skipped: 'No expo_push_token registered' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const expoResponse = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: user.expo_push_token,
        sound: 'default',
        title: record.title,
        body: record.body,
        data: {
          bookingId: record.booking_id,
          notificationId: record.id,
        },
      }),
    });

    const result = await expoResponse.json();
    return new Response(JSON.stringify({ sent: true, result }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
