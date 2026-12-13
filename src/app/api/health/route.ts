import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

/**
 * GET /api/health
 * Uptime & database connectivity health check for load balancers / UptimeRobot.
 */
export async function GET() {
  const startedAt = Date.now();

  try {
    const supabase = createServiceClient();
    const { error } = await supabase.from('properties').select('id').limit(1);

    const latencyMs = Date.now() - startedAt;

    if (error) {
      return NextResponse.json(
        {
          status: 'degraded',
          database: 'unreachable',
          latencyMs,
          timestamp: new Date().toISOString(),
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      status: 'ok',
      database: 'connected',
      latencyMs,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        status: 'error',
        database: 'error',
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
