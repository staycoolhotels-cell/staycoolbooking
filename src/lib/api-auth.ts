import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase-server';

/**
 * Guards internal setup, migration, and debug API routes:
 * - Always blocked in production (403)
 * - Requires an authenticated admin user in non-production environments (401/403)
 */
export async function requireInternalAdminAccess(): Promise<NextResponse | null> {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { error: 'This internal endpoint is disabled in production.' },
      { status: 403 }
    );
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const role = user.user_metadata?.role;
    if (role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    return null;
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}
