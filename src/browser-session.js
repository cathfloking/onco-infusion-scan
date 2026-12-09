const COOKIE = '__Host-oncoscan-session';
const LIFETIME = 12 * 60 * 60 * 1000;

export async function hash(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function browserToken(request) {
  return request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-oncoscan-session=([^;]*)/)?.[1];
}

export function browserCookie(token) {
  return `${COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000`;
}

const validToken = token => /^[0-9a-f]{64}$/.test(token);
const tokenHash = (token, env) => hash(JSON.stringify([token, env.APP_USER, env.APP_PASSWORD]));

export async function browserAuthorized(token, env) {
  if (!validToken(token)) return false;
  const session = await env.DB.prepare('SELECT 1 FROM browser_sessions WHERE token_hash=? AND expires_at>?')
    .bind(await tokenHash(token, env), Date.now()).first();
  return Boolean(session);
}

export async function startBrowserSession(previous, env) {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
  const now = Date.now();
  const prune = validToken(previous)
    ? env.DB.prepare('DELETE FROM browser_sessions WHERE expires_at<=? OR token_hash=?').bind(now, await tokenHash(previous, env))
    : env.DB.prepare('DELETE FROM browser_sessions WHERE expires_at<=?').bind(now);
  await env.DB.batch([
    prune,
    env.DB.prepare('INSERT INTO browser_sessions (token_hash,expires_at) VALUES (?,?)')
      .bind(await tokenHash(token, env), now + LIFETIME)
  ]);
  return token;
}

export async function endBrowserSession(token, env) {
  if (!validToken(token)) return;
  await env.DB.prepare('DELETE FROM browser_sessions WHERE token_hash=?')
    .bind(await tokenHash(token, env)).run();
}
