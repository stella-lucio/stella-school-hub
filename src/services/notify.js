// 아침·저녁 알림: 서버 없이 휴대폰 안에서 예약합니다.
// 데이터가 바뀌거나 앱을 열 때마다 앞으로 7일 치를 그날 내용으로 다시 예약합니다.
import { Capacitor } from '@capacitor/core';
import { addDays, fromYmd } from '../../shared/date.js';
import { buildBriefing } from '../../shared/day.js';
import { toDayData } from '../store/state.js';
import { today } from '../lib/today.js';

const ID_BASE = 7000; // 7000~7013: 7일 × (아침, 저녁)
const DAYS = 7;
export const DEFAULT_TIMES = { morning: '07:30', evening: '18:00' };

let LocalNotifications;
async function plugin() {
  if (!Capacitor.isNativePlatform()) return null;
  if (!LocalNotifications) ({ LocalNotifications } = await import('@capacitor/local-notifications'));
  return LocalNotifications;
}

/** 'YYYYMMDD' + 'HH:MM'(KST) → Date */
export function kstDate(ymd, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const base = fromYmd(ymd); // 정오 KST
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), h - 9, m));
}

/** 앞으로 7일 치 알림 목록 (순수 함수, 테스트 가능) */
export function planNotifications(state, now = new Date(), startYmd = today()) {
  const me = state.me || {};
  const member = state.family?.members?.[me.email] || {};
  if (member.notify === false) return [];
  const times = { ...DEFAULT_TIMES, ...(state.settings?.notify || {}) };
  const data = toDayData(state);
  const list = [];
  for (let i = 0; i < DAYS; i += 1) {
    const ymd = addDays(startYmd, i);
    const { morning, evening } = buildBriefing(ymd, data, me.role);
    if (morning && times.morning) {
      list.push({ id: ID_BASE + i * 2, at: kstDate(ymd, times.morning), title: morning.title, body: morning.body, extra: { route: '#/today' } });
    }
    if (evening && times.evening) {
      list.push({ id: ID_BASE + i * 2 + 1, at: kstDate(ymd, times.evening), title: evening.title, body: evening.body, extra: { route: `#/supplies/${evening.ymd}` } });
    }
  }
  return list.filter((n) => n.at > now);
}

export async function ensurePermission() {
  const ln = await plugin();
  if (!ln) return { display: 'web', exact: 'web' };
  let { display } = await ln.checkPermissions();
  if (display !== 'granted') ({ display } = await ln.requestPermissions());
  let exact = 'granted';
  try {
    ({ exact_alarm: exact } = await ln.checkExactNotificationSetting());
  } catch { /* 안드로이드 12 미만 */ }
  return { display, exact };
}

export async function openExactAlarmSetting() {
  const ln = await plugin();
  if (ln) await ln.changeExactNotificationSetting();
}

let lastSignature = '';
export async function rescheduleAll(state) {
  const ln = await plugin();
  const plan = planNotifications(state);
  const signature = JSON.stringify(plan.map((n) => [n.id, +n.at, n.body]));
  if (!ln || signature === lastSignature) return plan;
  lastSignature = signature;

  const ids = Array.from({ length: DAYS * 2 }, (_, i) => ({ id: ID_BASE + i }));
  await ln.cancel({ notifications: ids }).catch(() => {});
  if (!plan.length) return plan;
  await ln.schedule({
    notifications: plan.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      largeBody: n.body,
      extra: n.extra,
      schedule: { at: n.at, allowWhileIdle: true },
      channelId: 'school',
    })),
  });
  return plan;
}

export async function initNotifications(onOpenRoute) {
  const ln = await plugin();
  if (!ln) return;
  await ln.createChannel({ id: 'school', name: '학교생활 알림', importance: 4, visibility: 1 }).catch(() => {});
  ln.addListener('localNotificationActionPerformed', (e) => {
    const route = e.notification?.extra?.route;
    if (route) onOpenRoute(route);
  });
}

export async function sendTest(title, body) {
  const ln = await plugin();
  if (!ln) return false;
  await ln.schedule({
    notifications: [{ id: 7999, title, body, largeBody: body, schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true }, channelId: 'school' }],
  });
  return true;
}
