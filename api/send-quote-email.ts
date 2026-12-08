import nodemailer from 'nodemailer';

export const DEFAULT_SENDER_EMAIL = 'info@hidayahtravels.co.uk';
export const DEFAULT_ADMIN_NOTIFY_EMAILS = [
  'info@hidayahtravels.co.uk',
  'nabeel@hidayahtravels.co.uk',
];

interface EmailRequestPayload {
  to?: unknown;
  recipientName?: unknown;
  subject?: unknown;
  text?: unknown;
  brandName?: unknown;
  replyTo?: unknown;
}

export interface ApiRequestLike {
  method?: string;
  body?: unknown;
}

export interface ApiResponseLike {
  status: (code: number) => ApiResponseLike;
  json: (payload: unknown) => void;
}

function getEnvVar(key: string): string | undefined {
  return process.env[key]?.trim() || undefined;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeaderString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function extractAddress(fromHeader: string): string {
  const match = fromHeader.match(/<([^<>]+)>/);
  return (match ? match[1] : fromHeader).trim();
}

function isValidEmail(email: string): boolean {
  return Boolean(email) && email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export default async function handler(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ delivered: false, error: 'Method not allowed' });
    return;
  }

  let body: EmailRequestPayload = {};
  try {
    body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body) as EmailRequestPayload)
        : ((req.body as EmailRequestPayload) || {});
  } catch {
    res.status(400).json({ delivered: false, error: 'Invalid JSON payload' });
    return;
  }

  const to = sanitizeHeaderString(body.to, 160);
  const recipientName = sanitizeHeaderString(body.recipientName, 120);
  const subject = sanitizeHeaderString(body.subject, 200);
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 8000) : '';
  const brandName = sanitizeHeaderString(body.brandName, 100) || 'Hidayah Travels';
  const requestedReplyTo = sanitizeHeaderString(body.replyTo, 160);

  if (!isValidEmail(to) || !subject || !text) {
    res.status(400).json({ delivered: false, error: 'Missing or invalid email fields' });
    return;
  }

  // Enforce verified sender identity strictly on the server
  const configuredFrom = getEnvVar('FROM_EMAIL') || DEFAULT_SENDER_EMAIL;
  const senderAddress = extractAddress(configuredFrom);
  const fromHeader = configuredFrom.includes('<')
    ? configuredFrom
    : `${brandName} <${senderAddress}>`;
  const replyToAddress = isValidEmail(requestedReplyTo)
    ? requestedReplyTo
    : senderAddress;
  const envNotifyRaw = getEnvVar('ADMIN_NOTIFY_EMAIL') || '';
  const parsedEnvEmails = envNotifyRaw
    .split(/[,;]+/)
    .map((item) => sanitizeHeaderString(item, 160))
    .filter((item) => isValidEmail(item));

  const bccUniqueMap = new Map<string, string>();
  for (const addr of [...DEFAULT_ADMIN_NOTIFY_EMAILS, ...parsedEnvEmails]) {
    const lower = addr.toLowerCase();
    if (lower !== to.toLowerCase() && !bccUniqueMap.has(lower)) {
      bccUniqueMap.set(lower, addr);
    }
  }
  const bccList =
    bccUniqueMap.size > 0 ? Array.from(bccUniqueMap.values()) : undefined;

  const htmlParagraphs = escapeHtml(text)
    .split('\n')
    .map((line) => (line.trim() ? `<p style="margin:0 0 10px 0;">${line}</p>` : '<br/>'))
    .join('');

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 620px; margin: 0 auto; border: 1px solid #e7e5e4; border-radius: 14px; overflow: hidden; background: #ffffff;">
      <div style="background: #0B3B2E; color: #ffffff; padding: 26px 28px; border-bottom: 3px solid #C59B27;">
        <p style="margin: 0 0 4px 0; font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: #E5C158; font-weight: 700;">
          Instant Booking &amp; Quote Notification
        </p>
        <h1 style="margin: 0; font-size: 23px; font-weight: 700; color: #ffffff;">
          ${escapeHtml(brandName)}
        </h1>
      </div>
      <div style="padding: 28px; color: #1e293b; font-size: 14px; line-height: 1.68;">
        ${htmlParagraphs}
      </div>
      <div style="background: #FAFAF8; border-top: 1px solid #e7e5e4; padding: 16px 28px; font-size: 12px; color: #475569;">
        <p style="margin: 0 0 4px 0; font-weight: 600; color: #0B3B2E;">
          ${escapeHtml(brandName)} · UK Pilgrim Advisory Desk
        </p>
        <p style="margin: 0; color: #64748b;">
          Need to update your travel dates? Simply reply directly to ${escapeHtml(replyToAddress)}.
        </p>
      </div>
    </div>
  `;

  // 1. Direct SMTP (cPanel / Zoho / Hostinger / Microsoft 365 / Google Workspace for info@hidayahtravels.co.uk)
  const smtpHost = getEnvVar('SMTP_HOST');
  const smtpUser = getEnvVar('SMTP_USER');
  const smtpPass = getEnvVar('SMTP_PASS');

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const portNum = Number(getEnvVar('SMTP_PORT') || 465);
      const secureFlag = getEnvVar('SMTP_SECURE')?.toLowerCase();
      const secure =
        secureFlag !== undefined
          ? ['true', '1', 'yes', 'ssl'].includes(secureFlag)
          : portNum === 465;

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number.isFinite(portNum) ? portNum : 465,
        secure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 7000,
        greetingTimeout: 7000,
        socketTimeout: 7000,
      });

      const info = await transporter.sendMail({
        from: fromHeader,
        to: recipientName ? `${recipientName} <${to}>` : to,
        ...(bccList ? { bcc: bccList } : {}),
        replyTo: replyToAddress,
        subject,
        text,
        html,
      });

      res.status(200).json({
        delivered: true,
        provider: 'smtp',
        from: senderAddress,
        messageId: info.messageId || null,
      });
      return;
    } catch (err) {
      console.error(
        'SMTP delivery failed:',
        err instanceof Error ? err.message : 'unknown error'
      );
    }
  }

  // 2. Resend API (when domain hidayahtravels.co.uk is verified in Resend)
  const resendApiKey = getEnvVar('RESEND_API_KEY');
  if (resendApiKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [to],
          ...(bccList ? { bcc: bccList } : {}),
          reply_to: replyToAddress,
          subject,
          text,
          html,
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as { id?: string };
        res.status(200).json({
          delivered: true,
          provider: 'resend',
          from: senderAddress,
          messageId: data.id || null,
        });
        return;
      }

      const errText = await response.text();
      console.error('Resend API failed:', response.status, errText.slice(0, 160));
    } catch (err) {
      console.error(
        'Resend network error:',
        err instanceof Error ? err.message : 'unknown error'
      );
    }
  }

  // 3. Brevo (Sendinblue) Transactional Email API
  const brevoApiKey = getEnvVar('BREVO_API_KEY');
  if (brevoApiKey) {
    try {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: {
            name: brandName,
            email: senderAddress,
          },
          to: [
            {
              email: to,
              ...(recipientName ? { name: recipientName } : {}),
            },
          ],
          ...(bccList
            ? { bcc: bccList.map((emailAddr) => ({ email: emailAddr })) }
            : {}),
          replyTo: {
            email: replyToAddress,
            name: brandName,
          },
          subject,
          textContent: text,
          htmlContent: html,
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as { messageId?: string };
        res.status(200).json({
          delivered: true,
          provider: 'brevo',
          from: senderAddress,
          messageId: data.messageId || null,
        });
        return;
      }

      const errText = await response.text();
      console.error('Brevo API failed:', response.status, errText.slice(0, 160));
    } catch (err) {
      console.error(
        'Brevo network error:',
        err instanceof Error ? err.message : 'unknown error'
      );
    }
  }

  const hasAnyProvider = Boolean((smtpHost && smtpUser && smtpPass) || resendApiKey || brevoApiKey);
  res.status(200).json({
    delivered: false,
    from: senderAddress,
    reason: hasAnyProvider ? 'provider_error' : 'email_provider_not_configured',
  });
}
