import { NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase-server';
import { getUnreadCounts } from '@/lib/chat-actions';

export const dynamic = 'force-dynamic';

/**
 * GET /api/host/unread-summary
 * Returns accurate unread counts for Host sidebar red-dot indicators.
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({
        unreadNotifications: 0,
        guestUnreadCount: 0,
        adminUnreadCount: 0,
        pendingBookingsCount: 0,
      });
    }

    const serviceClient = createServiceClient();

    const [notifRes, bookingNotifRes, msgCounts, hostPropsRes] = await Promise.all([
      serviceClient
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false),
      serviceClient
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('type', 'booking')
        .eq('is_read', false),
      getUnreadCounts(user.id),
      serviceClient
        .from('properties')
        .select('id')
        .eq('host_id', user.id),
    ]);

    let pendingBookingsCount = 0;
    let recentConfirmedCount = 0;
    const propIds = (hostPropsRes.data || []).map((p: any) => p.id).filter(Boolean);
    if (propIds.length > 0) {
      const yesterdayIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const [pendingRes, recentRes] = await Promise.all([
        serviceClient
          .from('bookings')
          .select('id', { count: 'exact', head: true })
          .in('property_id', propIds)
          .eq('status', 'pending'),
        serviceClient
          .from('bookings')
          .select('id', { count: 'exact', head: true })
          .in('property_id', propIds)
          .eq('status', 'confirmed')
          .gte('created_at', yesterdayIso),
      ]);
      pendingBookingsCount = pendingRes.count ?? 0;
      recentConfirmedCount = recentRes.count ?? 0;
    }

    const unreadBookingAlertsCount = bookingNotifRes.count ?? 0;

    return NextResponse.json({
      unreadNotifications: notifRes.count ?? 0,
      unreadBookingAlertsCount,
      recentConfirmedCount,
      guestUnreadCount: msgCounts.guestUnreadCount,
      adminUnreadCount: msgCounts.adminUnreadCount,
      pendingBookingsCount,
    });
  } catch (err) {
    console.error('[Host Unread Summary] Error:', err);
    return NextResponse.json({
      unreadNotifications: 0,
      guestUnreadCount: 0,
      adminUnreadCount: 0,
      pendingBookingsCount: 0,
    });
  }
}
