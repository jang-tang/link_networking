// 비밀번호 해시(PBKDF2)와 HMAC 서명 세션 쿠키
const encoder = new TextEncoder();
const ITERATIONS = 20000; // Workers CPU 한도 안에서 동작하도록 조정한 값
const SESSION_DAYS = 14;
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (text) => new Uint8Array(text.match(/../g).map((h) => parseInt(h, 16)));

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${hex(salt)}$${await pbkdf2(password, salt, ITERATIONS)}`;
}

export async function checkPassword(password, stored) {
  const [scheme, iter, salt, expected] = String(stored).split('$');
  if (scheme !== 'pbkdf2' || !expected) return false;
  return safeEqual(await pbkdf2(password, unhex(salt), Number(iter)), expected);
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
}

function cookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function readCookie(request, name) {
  const match = request.headers.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? match[1] : '';
}

// 비밀번호 해시의 일부를 서명에 섞어, 비밀번호가 바뀌면 기존 세션이 무효가 되게 한다.
export async function personCookie(env, person) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const sig = await hmac(env.SESSION_KEY, `p.${person.id}.${exp}.${person.pw.slice(-16)}`);
  return cookie('sid', `${person.id}.${exp}.${sig}`, SESSION_DAYS * 86400);
}

export async function sessionPerson(request, env) {
  const value = readCookie(request, 'sid');
  const [id, exp, sig] = value.split('.');
  if (!/^\d+$/.test(id || '') || !/^\d+$/.test(exp || '') || Number(exp) < Date.now() / 1000) return null;
  const person = await env.DB.prepare('SELECT * FROM person WHERE id=?').bind(Number(id)).first();
  if (!person) return null;
  const expected = await hmac(env.SESSION_KEY, `p.${person.id}.${exp}.${person.pw.slice(-16)}`);
  return safeEqual(expected, sig || '') ? person : null;
}

export async function adminCookie(env) {
  const exp = Math.floor(Date.now() / 1000) + 86400;
  return cookie('adm', `${exp}.${await hmac(env.SESSION_KEY, `admin.${exp}.${env.ADMIN_CODE}`)}`, 86400);
}

export async function isAdmin(request, env) {
  const [exp, sig] = readCookie(request, 'adm').split('.');
  if (!/^\d+$/.test(exp || '') || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(await hmac(env.SESSION_KEY, `admin.${exp}.${env.ADMIN_CODE}`), sig || '');
}

export const clearCookie = (name) => cookie(name, '', 0);

export function checkAdminCode(env, code) {
  return Boolean(env.ADMIN_CODE) && safeEqual(String(code), String(env.ADMIN_CODE));
}

export function randomToken(bytes = 9) {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}
