import nodemailer from 'nodemailer';

export const DEFAULT_SENDER_EMAIL = 'info@hidayahtravels.co.uk';
export const DEFAULT_ADMIN_NOTIFY_EMAILS = [
  'info@hidayahtravels.co.uk',
  'nabeel@hidayahtravels.co.uk',
];

interface InquirySummaryInput {
  referenceId?: unknown;
  customerName?: unknown;
  customerEmail?: unknown;
  phone?: unknown;
  departureDate?: unknown;
  departureAirport?: unknown;
  adults?: unknown;
  children?: unknown;
  infants?: unknown;
  packageTitle?: unknown;
  nights?: unknown;
  estimatedTotalGbp?: unknown;
  notes?: unknown;
  agencyPhone?: unknown;
  agencyWhatsapp?: unknown;
  agencyAddress?: unknown;
  domainName?: unknown;
}

interface EmailRequestPayload {
  to?: unknown;
  recipientName?: unknown;
  subject?: unknown;
  text?: unknown;
  brandName?: unknown;
  replyTo?: unknown;
  summary?: InquirySummaryInput;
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

function parseSummaryBulletsFromText(text: string): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('•')) {
      const clean = trimmed.replace(/^•\s*/, '');
      const colonIdx = clean.indexOf(':');
      if (colonIdx > 0) {
        rows.push({
          label: clean.slice(0, colonIdx).trim(),
          value: clean.slice(colonIdx + 1).trim(),
        });
      }
    }
  }
  return rows;
}

function buildProminentHtmlEmail(opts: {
  brandName: string;
  to: string;
  recipientName: string;
  replyToAddress: string;
  text: string;
  summary?: InquirySummaryInput;
}): string {
  const s = opts.summary || {};
  const customerName =
    sanitizeHeaderString(s.customerName, 120) || opts.recipientName || 'Valued Pilgrim';
  const customerEmail = sanitizeHeaderString(s.customerEmail, 160) || opts.to;
  const phone = sanitizeHeaderString(s.phone, 40);
  const departureDate = sanitizeHeaderString(s.departureDate, 40);
  const departureAirport = sanitizeHeaderString(s.departureAirport, 120);
  const referenceId = sanitizeHeaderString(s.referenceId, 80);
  const packageTitle = sanitizeHeaderString(s.packageTitle, 160);
  const notes = sanitizeHeaderString(s.notes, 400);
  const agencyPhone = '+44 203 642 3999';
  const rawWaDigits = sanitizeHeaderString(s.agencyWhatsapp, 24).replace(/\D/g, '');
  const agencyWhatsappDigits = rawWaDigits.startsWith('00')
    ? rawWaDigits.slice(2)
    : rawWaDigits.startsWith('0') && rawWaDigits.length >= 10
      ? `44${rawWaDigits.slice(1)}`
      : rawWaDigits || '442036423999';
  const agencyAddress =
    sanitizeHeaderString(s.agencyAddress, 200) || 'London, United Kingdom';
  const domainName = sanitizeHeaderString(s.domainName, 100) || 'hidayahtravels.co.uk';

  const adults = typeof s.adults === 'number' && Number.isFinite(s.adults) ? s.adults : null;
  const children =
    typeof s.children === 'number' && Number.isFinite(s.children) ? s.children : 0;
  const infants = typeof s.infants === 'number' && Number.isFinite(s.infants) ? s.infants : 0;
  const nights = typeof s.nights === 'number' && Number.isFinite(s.nights) ? s.nights : null;
  const estimatedTotal =
    typeof s.estimatedTotalGbp === 'number' && Number.isFinite(s.estimatedTotalGbp)
      ? s.estimatedTotalGbp
      : null;

  const summaryRows: Array<{ label: string; value: string; highlight?: boolean }> = [];

  if (opts.summary) {
    summaryRows.push({ label: 'Customer Name', value: customerName, highlight: true });
    summaryRows.push({ label: 'Email Address', value: customerEmail });
    if (phone) summaryRows.push({ label: 'Contact Number', value: phone });
    if (packageTitle) {
      summaryRows.push({
        label: 'Selected Package',
        value: nights ? `${packageTitle} (${nights} Nights)` : packageTitle,
      });
    }
    if (estimatedTotal !== null) {
      summaryRows.push({
        label: 'Estimated Total',
        value: `£${estimatedTotal.toLocaleString()}`,
        highlight: true,
      });
    }
    if (departureDate) summaryRows.push({ label: 'Departure Date', value: departureDate });
    if (departureAirport) summaryRows.push({ label: 'Departure Airport', value: departureAirport });
    if (adults !== null) {
      summaryRows.push({
        label: 'Travellers',
        value: `${adults} Adult(s), ${children} Child(ren), ${infants} Infant(s)`,
      });
    }
    if (notes) summaryRows.push({ label: 'Special Requests', value: notes });
    if (referenceId) summaryRows.push({ label: 'Reference ID', value: referenceId, highlight: true });
  } else {
    // Fallback parse from plain text + guarantee Customer Name & Email Address appear first
    const parsed = parseSummaryBulletsFromText(opts.text);
    const hasName = parsed.some((r) => r.label.toLowerCase().includes('customer name'));
    const hasEmail = parsed.some((r) => r.label.toLowerCase().includes('email'));
    if (!hasName) {
      summaryRows.push({ label: 'Customer Name', value: customerName, highlight: true });
    }
    if (!hasEmail) {
      summaryRows.push({ label: 'Email Address', value: customerEmail });
    }
    for (const r of parsed) {
      summaryRows.push({
        label: r.label,
        value: r.value,
        highlight: r.label.toLowerCase().includes('reference'),
      });
    }
  }

  const refBadge =
    referenceId ||
    summaryRows.find((r) => r.label.toLowerCase().includes('reference'))?.value ||
    '';

  const tableRowsHtml = summaryRows
    .map((row, idx) => {
      const rowBg = idx % 2 === 0 ? '#FFFFFF' : '#FAF8F3';
      const valColor = row.highlight ? '#0B3B2E' : '#0F172A';
      return `
        <tr style="background-color:${rowBg};">
          <td style="padding:12px 16px; border-bottom:1px solid #EAE6DC; width:38%; font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#64748B; vertical-align:top;">
            ${escapeHtml(row.label)}
          </td>
          <td style="padding:12px 16px; border-bottom:1px solid #EAE6DC; font-size:14px; font-weight:700; color:${valColor}; vertical-align:top; word-break:break-word;">
            ${escapeHtml(row.value)}
          </td>
        </tr>
      `;
    })
    .join('');

  const telHref = `tel:${agencyPhone.replace(/[^+\d]/g, '')}`;
  const waHref = agencyWhatsappDigits
    ? `https://wa.me/${agencyWhatsappDigits}`
    : `mailto:${encodeURIComponent(opts.replyToAddress)}`;

  return `
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(opts.brandName)} — Inquiry Confirmation</title>
</head>
<body style="margin:0; padding:0; background-color:#F3F1EC; font-family:'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif; color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F3F1EC; padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:640px; background-color:#FFFFFF; border:1px solid #E5E0D5; border-radius:16px; overflow:hidden; box-shadow:0 12px 32px rgba(11,59,46,0.10);">

          <!-- Top Gold Ribbon -->
          <tr>
            <td style="height:5px; background-color:#C59B27; font-size:0; line-height:0;">&nbsp;</td>
          </tr>

          <!-- Prominent Deep Emerald Header -->
          <tr>
            <td style="background-color:#0B3B2E; padding:30px 30px 26px 30px; border-bottom:3px solid #C59B27;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:top;">
                    <span style="display:inline-block; padding:5px 12px; border-radius:999px; background-color:#134D3C; border:1px solid #C59B27; color:#E5C158; font-size:11px; font-weight:700; letter-spacing:0.12em; text-transform:uppercase; margin-bottom:12px;">
                      &#10003; Inquiry Confirmed &amp; Received
                    </span>
                    <h1 style="margin:0 0 6px 0; font-size:26px; line-height:1.2; font-weight:800; color:#FFFFFF; letter-spacing:-0.01em;">
                      ${escapeHtml(opts.brandName)}
                    </h1>
                    <p style="margin:0; font-size:13px; color:#D6D3CD;">
                      UK Hajj &amp; Umrah Pilgrimage Specialists &middot; Project of Aqdas Travel Ltd (ATOL 12834)
                    </p>
                  </td>
                </tr>
                ${
                  refBadge
                    ? `
                <tr>
                  <td style="padding-top:16px;">
                    <div style="display:inline-block; background-color:#07271E; border:1px solid rgba(229,193,88,0.45); border-radius:8px; padding:8px 14px;">
                      <span style="font-size:11px; text-transform:uppercase; letter-spacing:0.08em; color:#D6D3CD;">Reference ID:&nbsp;</span>
                      <strong style="font-size:13px; color:#E5C158; font-family:monospace;">${escapeHtml(refBadge)}</strong>
                    </div>
                  </td>
                </tr>
                `
                    : ''
                }
              </table>
            </td>
          </tr>

          <!-- Greeting & Intro -->
          <tr>
            <td style="padding:28px 30px 18px 30px;">
              <p style="margin:0 0 10px 0; font-size:18px; font-weight:700; color:#0B3B2E;">
                Assalamu Alaikum ${escapeHtml(customerName)},
              </p>
              <p style="margin:0; font-size:14px; line-height:1.68; color:#334155;">
                JazakAllahu Khayran for contacting <strong>${escapeHtml(opts.brandName)}</strong>. Our senior UK pilgrimage specialists are reviewing live flight fares${
                  departureAirport ? ` from <strong>${escapeHtml(departureAirport)}</strong>` : ''
                } and Haram-distance Makkah &amp; Madinah hotel availability for your preferred dates.
              </p>
            </td>
          </tr>

          <!-- Prominent Summary of Your Inquiry Table -->
          <tr>
            <td style="padding:6px 30px 24px 30px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:2px solid #0B3B2E; border-radius:12px; overflow:hidden;">
                <tr>
                  <td colspan="2" style="background-color:#0B3B2E; padding:12px 16px; color:#E5C158; font-size:12px; font-weight:800; letter-spacing:0.12em; text-transform:uppercase;">
                    Summary of Your Inquiry
                  </td>
                </tr>
                ${tableRowsHtml}
              </table>
            </td>
          </tr>

          <!-- What Happens Next Steps -->
          <tr>
            <td style="padding:0 30px 24px 30px;">
              <div style="background-color:#FAF8F3; border:1px solid #E8E2D5; border-radius:12px; padding:18px 20px;">
                <p style="margin:0 0 10px 0; font-size:13px; font-weight:800; text-transform:uppercase; letter-spacing:0.08em; color:#0B3B2E;">
                  What Happens Next
                </p>
                <p style="margin:0 0 6px 0; font-size:13px; line-height:1.6; color:#334155;">
                  <strong style="color:#0B3B2E;">1. Live Availability Check:</strong> Our UK desk verifies current airline seat allocations and closest Haram room options.
                </p>
                <p style="margin:0 0 6px 0; font-size:13px; line-height:1.6; color:#334155;">
                  <strong style="color:#0B3B2E;">2. Tailored Best-Price Quote:</strong> You will receive curated 3&#9733;, 4&#9733;, or 5&#9733; options by email &amp; WhatsApp.
                </p>
                <p style="margin:0; font-size:13px; line-height:1.6; color:#334155;">
                  <strong style="color:#0B3B2E;">3. Zero Obligation:</strong> Customize nights in Makkah &amp; Madinah freely before confirming.
                </p>
              </div>
            </td>
          </tr>

          <!-- Prominent CTA Buttons -->
          <tr>
            <td style="padding:0 30px 28px 30px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="center" style="padding:4px;">
                    <a href="${escapeHtml(telHref)}" style="display:inline-block; background-color:#C59B27; color:#071913; text-decoration:none; font-size:13px; font-weight:800; padding:13px 22px; border-radius:8px; white-space:nowrap; margin:4px;">
                      Call UK Desk: ${escapeHtml(agencyPhone)}
                    </a>
                    ${
                      agencyWhatsappDigits
                        ? `<a href="${escapeHtml(waHref)}" style="display:inline-block; background-color:#0B3B2E; color:#FFFFFF; text-decoration:none; font-size:13px; font-weight:700; padding:13px 22px; border-radius:8px; border:1px solid #0B3B2E; white-space:nowrap; margin:4px;">WhatsApp Our Team</a>`
                        : ''
                    }
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Branded Footer -->
          <tr>
            <td style="background-color:#071913; padding:22px 30px; color:#D6D3CD; font-size:12px; line-height:1.6;">
              <p style="margin:0 0 4px 0; font-weight:700; color:#E5C158; font-size:13px;">
                ${escapeHtml(opts.brandName)} &middot; UK Pilgrim Advisory Desk
              </p>
              <p style="margin:0 0 6px 0; color:#D6D3CD;">
                ${escapeHtml(domainName)} &middot; ${escapeHtml(agencyAddress)}
              </p>
              <p style="margin:0; color:#94A3B8; font-size:11px;">
                Project of Aqdas Travel Ltd &middot; ATOL Number 12834 &middot; Reply directly to ${escapeHtml(opts.replyToAddress)} for instant assistance.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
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

  const html = buildProminentHtmlEmail({
    brandName,
    to,
    recipientName,
    replyToAddress,
    text,
    summary: body.summary,
  });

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
