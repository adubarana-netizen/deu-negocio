/**
 * Envio de e-mail (opcional). Configure SMTP_* no .env.
 * Gmail: ative senha de app e use smtp.gmail.com:587
 */
const nodemailer = require('nodemailer');
const config = require('./config');

function smtpReady() {
  return Boolean(
    config.smtp?.host &&
      config.smtp?.user &&
      config.smtp?.pass &&
      config.smtp?.from
  );
}

async function sendMail({ to, subject, text, html }) {
  if (!smtpReady()) {
    return { ok: false, skipped: true, reason: 'SMTP não configurado' };
  }
  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: Number(config.smtp.port) || 587,
    secure: Boolean(config.smtp.secure),
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass,
    },
  });
  await transporter.sendMail({
    from: config.smtp.from,
    to,
    subject,
    text,
    html: html || text,
  });
  return { ok: true };
}

async function sendVerificationCode(to, code) {
  const subject = 'Deu Negócio — código de confirmação';
  const text = `Seu código de confirmação é: ${code}\n\nEle vale por 15 minutos.\nSe você não pediu isso, ignore este e-mail.`;
  const html = `<p>Seu código de confirmação é:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p><p>Válido por 15 minutos.</p>`;
  return sendMail({ to, subject, text, html });
}

module.exports = {
  smtpReady,
  sendMail,
  sendVerificationCode,
};
