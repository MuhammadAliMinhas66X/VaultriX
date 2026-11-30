// Email sending through Brevo's HTTPS API (https://developers.brevo.com).
// It is a plain fetch call: no SMTP, no extra package, and it works on hosts
// that block outbound SMTP ports (Railway free/hobby plans do).
//
// Env vars:
//   BREVO_API_KEY  API key from Brevo -> SMTP & API -> API keys (starts "xkeysib-")
//   BREVO_FROM     Sender you verified in Brevo -> Senders,
//                  e.g. "Vaultrix <you@gmail.com>"

export const brevoConfigured = () => Boolean(process.env.BREVO_API_KEY);

// "Vaultrix <me@example.com>" or just "me@example.com".
const parseFrom = (raw) => {
  const value = (raw || '').trim();
  if (!value) return null;
  const match = value.match(/^"?([^"<]*?)"?\s*<([^>]+)>$/);
  if (match) return { name: match[1].trim() || 'Vaultrix', email: match[2].trim() };
  return { name: 'Vaultrix', email: value };
};

const sendViaBrevo = async ({ to, subject, text, html }) => {
  const sender = parseFrom(process.env.BREVO_FROM);
  if (!sender) throw new Error('BREVO_FROM must be set to a sender you verified in Brevo');

  const payload = { sender, to: [{ email: to }], subject };
  if (html) payload.htmlContent = html;
  if (text) payload.textContent = text;
  if (!html && !text) payload.textContent = subject;

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Brevo error ${res.status}: ${detail.slice(0, 300)}`);
  }
};

export const sendMail = async ({ to, subject, text, html }) => {
  if (!brevoConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Email is not configured (set BREVO_API_KEY and BREVO_FROM)');
    }
    console.log(`\n[mail preview] to: ${to}\nsubject: ${subject}\n${text}\n`);
    return;
  }

  await sendViaBrevo({ to, subject, text, html });
};
