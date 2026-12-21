import { describe, expect, it } from 'vitest';
import { parseFamilyCalendar, parseSources } from '../collector/family-calendar.mjs';

// Google 캘린더 내보내기 형식을 줄인 예시
const ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Google Inc//Google Calendar 70.9054//EN
X-WR-TIMEZONE:Asia/Seoul
BEGIN:VTIMEZONE
TZID:Asia/Seoul
BEGIN:STANDARD
TZOFFSETFROM:+0900
TZOFFSETTO:+0900
TZNAME:KST
DTSTART:19700101T000000
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:once@test
DTSTART;TZID=Asia/Seoul:20261222T153000
DTEND;TZID=Asia/Seoul:20261222T163000
SUMMARY:치과 검진
LOCATION:수지 어린이치과
END:VEVENT
BEGIN:VEVENT
UID:utc@test
DTSTART:20261223T010000Z
DTEND:20261223T020000Z
SUMMARY:UTC로 저장된 일정
END:VEVENT
BEGIN:VEVENT
UID:allday@test
DTSTART;VALUE=DATE:20261224
DTEND;VALUE=DATE:20261226
SUMMARY:가족 여행
END:VEVENT
BEGIN:VEVENT
UID:weekly@test
DTSTART;TZID=Asia/Seoul:20261201T170000
DTEND;TZID=Asia/Seoul:20261201T180000
RRULE:FREQ=WEEKLY;BYDAY=TU
EXDATE;TZID=Asia/Seoul:20261229T170000
SUMMARY:수영
END:VEVENT
BEGIN:VEVENT
UID:weekly@test
RECURRENCE-ID;TZID=Asia/Seoul:20270105T170000
DTSTART;TZID=Asia/Seoul:20270105T180000
DTEND;TZID=Asia/Seoul:20270105T190000
SUMMARY:수영 (시간 변경)
END:VEVENT
BEGIN:VEVENT
UID:cancel@test
DTSTART;TZID=Asia/Seoul:20261222T090000
DTEND;TZID=Asia/Seoul:20261222T100000
STATUS:CANCELLED
SUMMARY:취소된 일정
END:VEVENT
BEGIN:VEVENT
UID:old@test
DTSTART;TZID=Asia/Seoul:20261101T090000
DTEND;TZID=Asia/Seoul:20261101T100000
SUMMARY:범위 밖
END:VEVENT
END:VCALENDAR`;

describe('parseFamilyCalendar', () => {
  const days = parseFamilyCalendar(ICS, { from: '20261221', to: '20270110', label: '엄마' });

  it('시간 일정은 한국 시간 시작·끝과 장소를 담는다', () => {
    expect(days['20261222'].find((e) => e.title === '치과 검진')).toEqual(
      { title: '치과 검진', cal: '엄마', place: '수지 어린이치과', allDay: false, time: '15:30', end: '16:30' },
    );
  });

  it('UTC로 저장된 일정을 한국 시간으로 바꾼다', () => {
    expect(days['20261223'][0]).toMatchObject({ title: 'UTC로 저장된 일정', time: '10:00', end: '11:00' });
  });

  it('하루 종일 일정은 끝 날짜를 빼고 날마다 넣는다', () => {
    expect(days['20261224'][0]).toMatchObject({ title: '가족 여행', allDay: true });
    expect(days['20261225'][0]).toMatchObject({ title: '가족 여행', allDay: true });
    expect(days['20261226']).toBeUndefined();
  });

  it('반복 일정을 펼치고, 제외일과 변경된 회차를 반영한다', () => {
    // 12/22는 화요일: 15:30 치과, 17:00 수영 순서로 정렬
    expect(days['20261222'].map((e) => `${e.time} ${e.title}`)).toEqual(['15:30 치과 검진', '17:00 수영']);
    expect(days['20261229']).toBeUndefined(); // EXDATE
    expect(days['20270105']).toEqual([expect.objectContaining({ title: '수영 (시간 변경)', time: '18:00' })]);
    expect(days['20261201']).toBeUndefined(); // 범위 밖
  });

  it('취소된 일정과 범위 밖 일정은 넣지 않는다', () => {
    const all = Object.values(days).flat().map((e) => e.title);
    expect(all).not.toContain('취소된 일정');
    expect(all).not.toContain('범위 밖');
  });
});

describe('parseSources', () => {
  it('이름|주소 형식과 주소만 있는 줄을 모두 읽는다', () => {
    expect(parseSources('엄마|https://calendar.google.com/a.ics\nhttps://x.test/b.ics\n\n잘못된 줄')).toEqual([
      { label: '엄마', url: 'https://calendar.google.com/a.ics' },
      { label: '가족', url: 'https://x.test/b.ics' },
    ]);
  });
});
