// Google 캘린더 등 iCal(.ics) 주소를 읽어 날짜별 일정으로 바꿉니다.
// 반복 일정(RRULE), 반복 일정의 예외·취소, 하루 종일·여러 날 일정을 처리합니다.
import ICAL from 'ical.js';

const TZ = 'Asia/Seoul';
const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

const ymdOf = (date) => dateFmt.format(date).replaceAll('-', '');
const hmOf = (date) => timeFmt.format(date);
const ymdOfIcalDate = (t) => `${t.year}${String(t.month).padStart(2, '0')}${String(t.day).padStart(2, '0')}`;

function addDaysYmd(ymd, n) {
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) + n));
  return d.toISOString().slice(0, 10).replaceAll('-', '');
}

/** ICAL.Time 한 건(시작·끝)을 날짜별 항목으로 바꿉니다. */
function toEntries({ start, end, summary, location }, label) {
  const title = (summary || '(제목 없음)').trim();
  const base = { title, cal: label };
  if (location) base.place = String(location).trim().slice(0, 80);
  if (start.isDate) {
    // 하루 종일: 끝 날짜는 포함하지 않습니다(DTEND = 다음 날).
    const first = ymdOfIcalDate(start);
    const last = end ? addDaysYmd(ymdOfIcalDate(end), -1) : first;
    const out = [];
    for (let d = first; d <= last && out.length < 31; d = addDaysYmd(d, 1)) {
      out.push([d, { ...base, allDay: true }]);
    }
    return out;
  }
  const s = start.toJSDate();
  const e = end ? end.toJSDate() : null;
  const entry = { ...base, allDay: false, time: hmOf(s) };
  if (e && ymdOf(e) === ymdOf(s)) entry.end = hmOf(e);
  return [[ymdOf(s), entry]];
}

/**
 * @param {string} text  .ics 파일 내용
 * @param {{ from: string, to: string, label?: string }} opts  from·to: YYYYMMDD (포함)
 * @returns {Record<string, Array<{title:string, allDay:boolean, time?:string, end?:string, place?:string, cal:string}>>}
 */
export function parseFamilyCalendar(text, { from, to, label = '가족' }) {
  const root = new ICAL.Component(ICAL.parse(text));
  for (const vtz of root.getAllSubcomponents('vtimezone')) {
    const tz = new ICAL.Timezone(vtz);
    if (!ICAL.TimezoneService.has(tz.tzid)) ICAL.TimezoneService.register(tz.tzid, tz);
  }

  const events = root.getAllSubcomponents('vevent').map((v) => new ICAL.Event(v));
  const masters = new Map();
  for (const ev of events) if (!ev.isRecurrenceException()) masters.set(ev.uid, ev);
  for (const ev of events) {
    if (ev.isRecurrenceException() && masters.has(ev.uid)) masters.get(ev.uid).relateException(ev);
  }

  // 범위 판단은 한국 시간 기준 날짜로 하되, 시차를 고려해 앞뒤로 하루씩 여유를 둡니다.
  const rangeStart = ICAL.Time.fromDateString(`${from.slice(0, 4)}-${from.slice(4, 6)}-${from.slice(6, 8)}`);
  rangeStart.adjust(-1, 0, 0, 0);
  const rangeEnd = ICAL.Time.fromDateString(`${to.slice(0, 4)}-${to.slice(4, 6)}-${to.slice(6, 8)}`);
  rangeEnd.adjust(2, 0, 0, 0);

  const days = {};
  const push = ([ymd, entry]) => {
    if (ymd < from || ymd > to) return;
    (days[ymd] ||= []).push(entry);
  };
  const cancelled = (item) => String(item.component.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED';

  for (const ev of masters.values()) {
    if (cancelled(ev)) continue;
    if (!ev.isRecurring()) {
      if (ev.endDate && ev.endDate.compare(rangeStart) < 0) continue;
      if (ev.startDate.compare(rangeEnd) > 0) continue;
      toEntries({ start: ev.startDate, end: ev.endDate, summary: ev.summary, location: ev.location }, label).forEach(push);
      continue;
    }
    const it = ev.iterator();
    for (let next = it.next(), guard = 0; next && guard < 2000; next = it.next(), guard += 1) {
      if (next.compare(rangeEnd) > 0) break;
      const occ = ev.getOccurrenceDetails(next);
      if (occ.endDate && occ.endDate.compare(rangeStart) < 0) continue;
      if (cancelled(occ.item)) continue;
      toEntries({ start: occ.startDate, end: occ.endDate, summary: occ.item.summary, location: occ.item.location }, label).forEach(push);
    }
  }

  for (const list of Object.values(days)) {
    list.sort((a, b) => (a.allDay === b.allDay ? (a.time || '').localeCompare(b.time || '') : a.allDay ? -1 : 1));
  }
  return days;
}

/** "엄마|https://...ics" 형식(한 줄에 하나)의 설정을 읽습니다. 이름을 빼면 '가족'으로 표시합니다. */
export function parseSources(raw) {
  return String(raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const i = line.indexOf('|');
      return i > 0 && !line.slice(0, i).includes('://')
        ? { label: line.slice(0, i).trim(), url: line.slice(i + 1).trim() }
        : { label: '가족', url: line };
    })
    .filter((s) => /^https?:\/\//.test(s.url));
}
