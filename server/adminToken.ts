/**
 * Token admin bertanda-tangan HMAC (Web Crypto) agar bisa dipakai di
 * Cloudflare Pages Functions maupun runtime Node (Vite dev).
 */

const encoder = new TextEncoder();

export type TokenEnv = Record<string, unknown>;

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomToken(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Rahasia penanda tangan. Gagal tertutup (null) jika tidak ada rahasia yang layak. */
export function getTokenSecret(env: TokenEnv): string | null {
  const candidates = [env.VOUCHER_TOKEN_SECRET, env.JWT_SECRET, env.ADMIN_PASSWORD];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.length >= 8) return candidate;
  }
  return null;
}

export async function hmacBase64Url(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return toBase64Url(new Uint8Array(signature));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

const ADMIN_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

export async function createAdminToken(secret: string, ttlMs = ADMIN_TOKEN_TTL_MS): Promise<string> {
  const expiresAt = Date.now() + ttlMs;
  const payload = `v1.${expiresAt}.${randomToken(9)}`;
  const signature = await hmacBase64Url(secret, `admin:${payload}`);
  return `${payload}.${signature}`;
}

export async function verifyAdminToken(secret: string, token: string): Promise<boolean> {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return false;
  const expiresAt = Number(parts[1]);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  const payload = `${parts[0]}.${parts[1]}.${parts[2]}`;
  const expected = await hmacBase64Url(secret, `admin:${payload}`);
  return timingSafeEqual(expected, parts[3]);
}
