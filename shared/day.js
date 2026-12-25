// 하루 단위 화면·알림에 쓰는 데이터 모델.
// '오늘' 카드, 서윤이 모드, 아침·저녁 알림이 모두 이 함수 하나로 같은 내용을 봅니다.

import { addDays, diffDays, toMinutes, weekday } from './date.js';
import { isHoliday, isSchoolDay } from './neis.js';

/**
 * 활동의 요일별 시간표. 예전 형식(days + start/end)도 같은 모양으로 바꿔 줍니다.
 * @returns {Record<number, { start: string, end: string }>}  0=일 … 6=토
 */
export function activitySchedule(a) {
  if (a.schedule && Object.keys(a.schedule).length) return a.schedule;
  const out = {};
  for (const d of a.days || []) out[d] = { start: a.start || '', end: a.end || '' };
  return out;
}

/**
 * 그날 활동이 있으면 { start, end }, 없으면 null.
 * - 요일별 시간(schedule), 기간(startDate~endDate)
 * - 방과후: 학교 쉬는 날(방학·휴업일·공휴일) 없음
 * - 학원: 공휴일엔 쉼(skipHolidays가 false면 그대로)
 */
export function activitySlot(a, ymd, w, { schoolDay, holiday }) {
  const slot = activitySchedule(a)[w];
  if (!slot) return null;
  if (a.startDate && ymd < a.startDate) return null;
  if (a.endDate && ymd > a.endDate) return null;
  if (a.kind !== 'academy' && !schoolDay) return null;
  if (a.kind === 'academy' && holiday && a.skipHolidays !== false) return null;
  return slot;
}

/** 준비물 체크 키. Firestore 필드 경로에 점(.)을 쓸 수 없어 밑줄로 바꿉니다. */
export const safeKey = (key) => String(key).replaceAll('.', '_');

/**
 * @param {string} ymd 'YYYYMMDD'
 * @param {object} data { settings, activities, supplies, deadlines, feeds, calendarNotes }
 *   - activities: [{ id, kind: 'afterschool'|'academy', name,
 *                    schedule: { 1: { start:'HH:MM', end:'HH:MM' }, 3: {...} },  (예전 형식: days + start/end)
 *                    startDate?, endDate? ('YYYYMMDD'), skipHolidays? (학원, 기본 true),
 *                    place, pickup, supplies:['바이올린'], ... }]
 *   - supplies:   { 'YYYYMMDD': { items: [{ id, name, source }], checked: { [key]: true } } }
 *   - deadlines:  [{ id, title, due:'YYYYMMDD', done, sourceApp }]
 *   - feeds:      { meals, calendar, timetable, weather: { days, air }, familyCalendar }
 *                 familyCalendar: { 'YYYYMMDD': [{ title, allDay, time, end, place, cal }] } (가족 Google 캘린더)
 */
export function buildDay(ymd, data) {
  const { settings = {}, activities = [], supplies = {}, deadlines = [], feeds = {}, calendarNotes = {} } = data;
  const calendar = feeds.calendar || {};
  const schoolDay = isSchoolDay(ymd, calendar, weekday);
  const w = weekday(ymd);

  const holiday = isHoliday(ymd, calendar);
  const todaysActivities = activities
    .map((a) => {
      const slot = activitySlot(a, ymd, w, { schoolDay, holiday });
      return slot ? { ...a, start: slot.start, end: slot.end } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (toMinutes(a.start) ?? 0) - (toMinutes(b.start) ?? 0));

  const dismissal = schoolDay ? settings.dismissal?.[w] || null : null;

  // 준비물: 반복 활동의 준비물 + 그 날짜에 직접/사진으로 등록한 준비물
  const day = supplies[ymd] || { items: [], checked: {} };
  const items = [];
  for (const a of todaysActivities) {
    for (const s of a.supplies || []) {
      items.push({ key: safeKey(`act:${a.id}:${s}`), name: s, source: a.name });
    }
  }
  for (const it of day.items || []) {
    items.push({ key: safeKey(`item:${it.id}`), name: it.name, source: it.source || '' });
  }
  const supplyList = items.map((it) => ({ ...it, checked: Boolean(day.checked?.[it.key]) }));

  const dueSoon = deadlines
    .filter((d) => !d.done && d.due && diffDays(ymd, d.due) >= 0 && diffDays(ymd, d.due) <= 3)
    .map((d) => ({ ...d, dday: diffDays(ymd, d.due) }))
    .sort((a, b) => a.dday - b.dday);

  const overdue = deadlines.filter((d) => !d.done && d.due && diffDays(ymd, d.due) < 0);

  return {
    ymd,
    weekday: w,
    schoolDay,
    events: calendar[ymd] || [],
    family: feeds.familyCalendar?.[ymd] || [],
    note: calendarNotes[ymd] || '',
    dismissal,
    activities: todaysActivities,
    timetable: feeds.timetable?.[ymd] || [],
    meal: feeds.meals?.[ymd] || null,
    weather: feeds.weather?.days?.[ymd] || null,
    air: feeds.weather?.air || null,
    supplies: supplyList,
    dueSoon,
    overdue,
  };
}

/** 다음 등교일 (오늘 제외, 최대 14일 탐색) */
export function nextSchoolDay(ymd, calendar) {
  for (let i = 1; i <= 14; i += 1) {
    const d = addDays(ymd, i);
    if (isSchoolDay(d, calendar, weekday)) return d;
  }
  return null;
}

/** 하교 후 동선 한 줄: '13:40 하교 → 14:00 바이올린 → 15:30 영어학원' */
export function routeLine(day) {
  const parts = [];
  if (day.dismissal) parts.push(`${day.dismissal} 하교`);
  for (const a of day.activities) parts.push(`${a.start} ${a.name}`);
  return parts.join(' → ');
}

/**
 * 알림 문구. role: 'parent' | 'child'
 * - 아침: 오늘 동선·준비물·마감 (아이에게는 마감 제외)
 * - 저녁: 내일 준비물 체크 (다음 날이 등교일이 아니면 null)
 */
export function buildBriefing(ymd, data, role = 'parent') {
  const today = buildDay(ymd, data);
  const tomorrowYmd = addDays(ymd, 1);
  const tomorrow = buildDay(tomorrowYmd, data);
  const kid = role === 'child';

  let morning = null;
  if (today.schoolDay || today.activities.length) {
    const lines = [];
    const route = routeLine(today);
    if (route) lines.push(route);
    if (today.supplies.length) lines.push(`준비물: ${today.supplies.map((s) => s.name).join(', ')}`);
    if (!kid && today.family?.length) {
      lines.push(`가족 일정: ${today.family.slice(0, 3).map((e) => (e.allDay ? e.title : `${e.time} ${e.title}`)).join(', ')}`);
    }
    if (!kid && today.dueSoon.length) {
      lines.push(`마감: ${today.dueSoon.map((d) => `${d.title}(${d.dday === 0 ? '오늘' : `D-${d.dday}`})`).join(', ')}`);
    }
    morning = {
      title: kid ? '서윤아, 좋은 아침! ☀️' : '오늘 학교 일정',
      body: lines.join('\n') || '오늘 일정을 확인해 보세요.',
    };
  }

  let evening = null;
  if (tomorrow.schoolDay) {
    const names = tomorrow.supplies.map((s) => s.name);
    evening = {
      title: kid ? '내일 가방 챙기자! 🎒' : '내일 준비물 체크',
      body: names.length ? names.join(', ') : '내일은 따로 챙길 준비물이 없어요.',
      ymd: tomorrowYmd,
    };
  }

  return { morning, evening };
}
