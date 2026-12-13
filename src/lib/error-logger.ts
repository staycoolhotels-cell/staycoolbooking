/**
 * Centralized structured error logger with optional webhook alerting.
 * Set ERROR_ALERT_WEBHOOK_URL (Slack/Discord/generic JSON webhook) in .env for real-time alerts.
 */

export interface ErrorContext {
  source: string;
  userId?: string;
  path?: string;
  digest?: string;
  extra?: Record<string, unknown>;
}

export async function reportError(error: unknown, context: ErrorContext): Promise<void> {
  const errObj = error instanceof Error ? error : new Error(String(error));

  const payload = {
    level: 'error',
    timestamp: new Date().toISOString(),
    source: context.source,
    message: errObj.message,
    name: errObj.name,
    digest: context.digest,
    path: context.path,
    userId: context.userId,
    stack: process.env.NODE_ENV !== 'production' ? errObj.stack : errObj.stack?.split('\n').slice(0, 5).join('\n'),
    extra: context.extra,
  };

  console.error('[ERROR_MONITOR]', JSON.stringify(payload));

  const webhookUrl = process.env.ERROR_ALERT_WEBHOOK_URL?.trim();
  if (!webhookUrl) return;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);

    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: `🚨 *[StayCool Error]* (${context.source})\n*Message:* ${errObj.message}\n*Path:* ${context.path || 'N/A'}\n*Time:* ${payload.timestamp}`,
        content: `🚨 **[StayCool Error]** (${context.source})\n**Message:** ${errObj.message}\n**Path:** ${context.path || 'N/A'}`,
        ...payload,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeout);
  } catch {
    // Never let alerting failure crash the application
  }
}
