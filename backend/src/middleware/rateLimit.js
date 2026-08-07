/**
 * Rate limit simples em memória (login/register/verify).
 */
const buckets = new Map();

function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const k = String(key || 'anon');
  let b = buckets.get(k);
  if (!b || now - b.start > windowMs) {
    b = { start: now, count: 0 };
    buckets.set(k, b);
  }
  b.count += 1;
  if (b.count > max) {
    return { ok: false, retryAfterMs: Math.max(0, windowMs - (now - b.start)) };
  }
  return { ok: true };
}

function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip')
    .split(',')[0]
    .trim();
}

module.exports = { rateLimit, clientIp };
