const te = new TextEncoder();

function toHex(buf) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toBase64Url(bytes) {
  const arr = typeof bytes === 'string' ? te.encode(bytes) : bytes;
  return Buffer.from(arr)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

async function hashPassword(password) {
  const saltBytes = crypto.getRandomValues(new Uint8Array(8));
  const salt = 'smartmart_v1_' + toHex(saltBytes.buffer).slice(0, 8);
  const digest = await crypto.subtle.digest('SHA-256', te.encode(`${salt}:${password}`));
  return `sha256$${salt}$${toHex(digest)}`;
}

async function verifyPassword(password, storedHash) {
  if (!storedHash) return false;
  if (storedHash.startsWith('sha256$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const salt = parts[1];
    const expectedHex = parts[2];
    const digest = await crypto.subtle.digest('SHA-256', te.encode(`${salt}:${password}`));
    return toHex(digest) === expectedHex;
  }
  return password === storedHash;
}

async function getHmacKey(secret) {
  const rawHash = await crypto.subtle.digest('SHA-256', te.encode(`smartmart-jwt:${secret}`));
  return crypto.subtle.importKey('raw', rawHash, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function signJwt(payload, secret, ttlSeconds = 86400 * 7) {
  const now = Math.floor(Date.now() / 1000);
  const headerB64 = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const bodyB64 = toBase64Url(JSON.stringify({ ...payload, iat: now, exp: now + ttlSeconds }));
  const data = `${headerB64}.${bodyB64}`;
  const key = await getHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, te.encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyJwt(token, secret) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, bodyB64, sigB64] = parts;
    const key = await getHmacKey(secret);
    const valid = await crypto.subtle.verify('HMAC', key, fromBase64Url(sigB64), te.encode(`${headerB64}.${bodyB64}`));
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(bodyB64)));
    if (payload.exp && Number(payload.exp) < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

module.exports = { hashPassword, verifyPassword, signJwt, verifyJwt };
