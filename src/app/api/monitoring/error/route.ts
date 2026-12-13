import { NextResponse } from 'next/server';
import { reportError } from '@/lib/error-logger';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const message = typeof body?.message === 'string' ? body.message.slice(0, 500) : 'Unknown client error';
    const path = typeof body?.path === 'string' ? body.path.slice(0, 200) : undefined;
    const digest = typeof body?.digest === 'string' ? body.digest.slice(0, 100) : undefined;
    const source = typeof body?.source === 'string' ? body.source.slice(0, 100) : 'client-boundary';

    await reportError(new Error(message), {
      source,
      path,
      digest,
    });

    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ received: false }, { status: 400 });
  }
}
