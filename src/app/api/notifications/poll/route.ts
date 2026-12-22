import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

/**
 * GET /api/notifications/poll?since=<ISO_TIMESTAMP>
 * Safely fetches recent notifications and incoming messages for the authenticated user
 * bypassing client-side RLS issues.
 */
export async function GET(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ notifications: [], messages: [] });
    }

    const { searchParams } = new URL(req.url);
    const sinceParam = searchParams.get('since');
    const since =
      sinceParam && !isNaN(Date.parse(sinceParam))
        ? sinceParam
        : new Date(Date.now() - 15000).toISOString();

    const serviceClient = createServiceClient();

    const [notifsRes, msgsRes] = await Promise.all([
      serviceClient
        .from('notifications')
        .select('id, type, title, message, status, user_id, is_read, created_at')
        .eq('user_id', user.id)
        .gt('created_at', since)
        .order('created_at', { ascending: false })
        .limit(10),
      serviceClient
        .from('messages')
        .select('id, sender_id, content, created_at, sender:users!sender_id(name, role)')
        .eq('receiver_id', user.id)
        .eq('is_read', false)
        .gt('created_at', since)
        .order('created_at', { ascending: false })
        .limit(5),
    ]);

    return NextResponse.json({
      notifications: notifsRes.data || [],
      messages: msgsRes.data || [],
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[Notifications Poll] Error:', err);
    return NextResponse.json({ notifications: [], messages: [] });
  }
}
