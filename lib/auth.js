import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

export const SESSION_DAYS = 7;
export const MIN_PASSWORD = 10;

export function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}:${scryptSync(password, salt, 64).toString('base64')}`;
}

const DUMMY = hashPassword(randomBytes(16).toString('hex'));

/** Takes the same time whether or not the account exists. */
export function checkPassword(password, stored) {
  const [salt, key] = (stored || DUMMY).split(':').map((x) => Buffer.from(x, 'base64'));
  return timingSafeEqual(scryptSync(password, salt, 64), key) && Boolean(stored);
}

export const sha = (s) => createHash('sha256').update(s).digest('base64url');
export const sameSecret = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

export const cookie = (value, secure, maxAge = SESSION_DAYS * 86400) =>
  `mq_session=${value}; Path=/admin; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

export const readCookie = (req) => String(req.headers.cookie || '').match(/(?:^|;\s*)mq_session=([\w-]+)/)?.[1] || '';
