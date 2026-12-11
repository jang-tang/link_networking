// HTML 템플릿: 보간값은 기본으로 이스케이프하고, raw()로 감싼 값만 그대로 넣는다.
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value).replace(/[&<>"']/g, (ch) => entities[ch]);

class Raw {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}
export const raw = (text) => new Raw(String(text));

function render(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof Raw) return value.text;
  if (Array.isArray(value)) return value.map(render).join('');
  return esc(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((value, index) => { out += render(value) + strings[index + 1]; });
  return new Raw(out);
}

// 1억 2,500만원 / 3,000만원 / 5,000원
export function won(value) {
  const amount = Math.max(0, Math.trunc(Number(value) || 0));
  if (amount === 0) return '0원';
  const eok = Math.floor(amount / 1e8);
  const man = Math.floor((amount % 1e8) / 1e4);
  const rest = amount % 1e4;
  const parts = [];
  if (eok) parts.push(`${eok.toLocaleString('ko-KR')}억`);
  if (man) parts.push(`${man.toLocaleString('ko-KR')}만`);
  if (rest) parts.push(rest.toLocaleString('ko-KR'));
  return `${parts.join(' ')}원`;
}

// 쉼표·샵·줄바꿈으로 나눈 태그. 비교용 키는 공백·대소문자를 무시한다.
export function tags(text) {
  const seen = new Set();
  const out = [];
  for (const part of String(text || '').split(/[,#\n]/)) {
    const label = part.trim().slice(0, 20);
    const key = tagKey(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= 12) break;
  }
  return out;
}
export const tagKey = (label) => String(label).toLowerCase().replace(/[\s#·.\-_/]/g, '');

export function initials(name) {
  const text = String(name || '?').trim();
  return /^[a-zA-Z]/.test(text) ? text.slice(0, 2).toUpperCase() : text.slice(0, 1);
}

// 이름에서 안정적인 색상 인덱스(0~5)
export function hue(text) {
  let h = 0;
  for (const ch of String(text)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h % 6;
}

export function ago(epochSeconds, now = Date.now()) {
  const diff = Math.max(0, Math.floor(now / 1000 - epochSeconds));
  if (diff < 60) return '방금';
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  return `${Math.floor(diff / 86400)}일 전`;
}
