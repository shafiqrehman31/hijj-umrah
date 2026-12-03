interface EmailRequestPayload {
  to?: string;
  recipientName?: string;
  subject?: string;
  text?: string;
  brandName?: string;
  replyTo?: string;
}

interface VercelLikeRequest {
  method?: string;
  body?: EmailRequestPayload | string;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (payload: unknown) => void;
}

function getEnvVar(key: string): string | undefined {
  const g = globalThis as unknown as {
    process?: { env?: Record<string, string | undefined> };
  };
  return g.process?.env?.[key];
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ delivered: false, error: 'Method not allowed' });
    return;
  }

  let body: EmailRequestPayload = {};
  try {
    body = typeof req.body === 'string' ? (JSON.parse(req.body) as EmailRequestPayload) : req.body || {};
  } catch {
    res.status(400).json({ delivered: false, error: 'Invalid JSON payload' });
    return;
  }

  const to = (body.to || '').trim();
  const subject = (body.subject || '').trim();
  const text = (body.text || '').trim();
  const brandName = (body.brandName || 'Hidayah Travels').trim();
  const replyTo = (body.replyTo || '').trim();

  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !text) {
    res.status(400).json({ delivered: false, error: 'Missing required email fields' });
    return;
  }

  const resendApiKey = getEnvVar('RESEND_API_KEY');
  if (!resendApiKey) {
    res.status(200).json({
      delivered: false,
      reason: 'email_provider_not_configured',
    });
    return;
  }

  const fromEmail =
    getEnvVar('FROM_EMAIL') || `${brandName} <onboarding@resend.dev>`;

  const htmlParagraphs = escapeHtml(text)
    .split('\n')
    .map((line) => (line.trim() ? `<p style="margin:0 0 10px 0;">${line}</p>` : '<br/>'))
    .join('');

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e7e5e4; border-radius: 12px; overflow: hidden; background: #ffffff;">
      <div style="background: #0B3B2E; color: #ffffff; padding: 24px 28px; border-bottom: 3px solid #C59B27;">
        <p style="margin: 0 0 4px 0; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #E5C158; font-weight: 700;">
          Instant Quote Confirmation
        </p>
        <h1 style="margin: 0; font-size: 22px; font-weight: 700; color: #ffffff;">
          ${escapeHtml(brandName)}
        </h1>
      </div>
      <div style="padding: 26px 28px; color: #1e293b; font-size: 14px; line-height: 1.65;">
        ${htmlParagraphs}
      </div>
      <div style="background: #FAFAF8; border-top: 1px solid #e7e5e4; padding: 16px 28px; font-size: 12px; color: #64748b;">
        Sent automatically by ${escapeHtml(brandName)} UK Pilgrim Advisory Desk.
      </div>
    </div>
  `;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [to],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject,
        text,
        html,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(200).json({
        delivered: false,
        reason: 'provider_error',
        detail: errText.slice(0, 200),
      });
      return;
    }

    const data = (await response.json()) as { id?: string };
    res.status(200).json({
      delivered: true,
      provider: 'resend',
      messageId: data.id || null,
    });
  } catch {
    res.status(200).json({ delivered: false, reason: 'network_error' });
  }
}
