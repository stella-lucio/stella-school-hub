// 날짜 유틸리티. 모든 날짜는 한국 시간(KST, UTC+9) 기준의 'YYYYMMDD' 문자열로 다룹니다.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 지금 한국 시각을 담은 Date (UTC 필드에 KST 값이 들어 있음) */
export function kstNow(now = new Date()) {
  return new Date(now.getTime() + KST_OFFSET_MS);
}

/** Date → 'YYYYMMDD' (KST 기준) */
export function toYmd(date = new Date()) {
  const k = kstNow(date);
  const y = k.getUTCFullYear();
  const m = String(k.getUTCMonth() + 1).padStart(2, '0');
  const d = String(k.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/** 'YYYYMMDD' → 그 날 정오(KST)의 Date. 날짜 계산용 */
export function fromYmd(ymd) {
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(4, 6)) - 1;
  const d = Number(ymd.slice(6, 8));
  return new Date(Date.UTC(y, m, d, 12 - 9));
}

export function addDays(ymd, days) {
  const d = fromYmd(ymd);
  d.setUTCDate(d.getUTCDate() + days);
  return toYmd(d);
}

/** 0=일 ~ 6=토 */
export function weekday(ymd) {
  return kstNow(fromYmd(ymd)).getUTCDay();
}

export const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];

export function isWeekend(ymd) {
  const w = weekday(ymd);
  return w === 0 || w === 6;
}

/** 두 날짜 사이의 일수 (b - a) */
export function diffDays(a, b) {
  return Math.round((fromYmd(b) - fromYmd(a)) / 86400000);
}

/** 'YYYYMMDD' → '3월 4일 (화)' */
export function formatKo(ymd, { withWeekday = true } = {}) {
  const m = Number(ymd.slice(4, 6));
  const d = Number(ymd.slice(6, 8));
  return withWeekday ? `${m}월 ${d}일 (${WEEKDAY_KO[weekday(ymd)]})` : `${m}월 ${d}일`;
}

/** 'YYYY-MM-DD' ↔ 'YYYYMMDD' */
export const dashToYmd = (s) => (s || '').replaceAll('-', '');
export const ymdToDash = (ymd) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;

/** 그 주 월요일 */
export function mondayOf(ymd) {
  const w = weekday(ymd);
  return addDays(ymd, w === 0 ? -6 : 1 - w);
}

/** 'HH:MM' → 분 */
export function toMinutes(hhmm) {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}
