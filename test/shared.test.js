import { describe, expect, it } from 'vitest';
import { addDays, diffDays, formatKo, mondayOf, toYmd, weekday } from '../shared/date.js';
import { isSchoolDay, neisRows, parseCalendar, parseDish, parseMeals, parseTimetable, splitDishes } from '../shared/neis.js';
import { dustGrade, latestBaseTime, latLonToGrid, parseAir, parseForecast } from '../shared/weather.js';
import { buildBriefing, buildDay, nextSchoolDay, routeLine } from '../shared/day.js';

describe('date', () => {
  it('KST 기준으로 날짜를 만든다', () => {
    // UTC 2026-12-20 16:00 = KST 12-21 01:00
    expect(toYmd(new Date('2026-12-20T16:00:00Z'))).toBe('20261221');
    expect(toYmd(new Date('2026-12-20T14:59:00Z'))).toBe('20261220');
  });
  it('요일과 날짜 계산', () => {
    expect(weekday('20261220')).toBe(0); // 일요일
    expect(weekday('20270302')).toBe(2); // 화요일
    expect(addDays('20261231', 1)).toBe('20270101');
    expect(diffDays('20261230', '20270102')).toBe(3);
    expect(mondayOf('20261220')).toBe('20261214');
    expect(formatKo('20270302')).toBe('3월 2일 (화)');
  });
});

describe('neis', () => {
  it('메뉴 이름과 알레르기 번호를 분리한다', () => {
    expect(parseDish('복숭아플리또1.2.5.11.13.')).toEqual({ name: '복숭아플리또', allergens: [1, 2, 5, 11, 13] });
    expect(parseDish('미역국 (5.6.9)')).toEqual({ name: '미역국', allergens: [5, 6, 9] });
    expect(parseDish('쌀밥')).toEqual({ name: '쌀밥', allergens: [] });
    expect(parseDish('사과주스100')).toEqual({ name: '사과주스100', allergens: [] });
    expect(parseDish('사과주스100.')).toEqual({ name: '사과주스100.', allergens: [] });
    expect(parseDish('우유2.')).toEqual({ name: '우유', allergens: [2] });
  });
  it('<br/>로 나뉜 급식 메뉴를 읽는다', () => {
    const dishes = splitDishes('쌀밥<br/>미역국5.6.9.<br/>돈육불고기5.6.10.13.<br />배추김치9.');
    expect(dishes.map((d) => d.name)).toEqual(['쌀밥', '미역국', '돈육불고기', '배추김치']);
    expect(dishes[2].allergens).toEqual([5, 6, 10, 13]);
  });
  it('급식 응답에서 중식만 날짜별로 모은다', () => {
    const json = {
      mealServiceDietInfo: [
        { head: [{ list_total_count: 2 }] },
        { row: [
          { MLSV_YMD: '20270302', MMEAL_SC_NM: '중식', DDISH_NM: '쌀밥<br/>우유2.', CAL_INFO: '512.3 Kcal' },
          { MLSV_YMD: '20270302', MMEAL_SC_NM: '석식', DDISH_NM: '라면', CAL_INFO: '600 Kcal' },
        ] },
      ],
    };
    const meals = parseMeals(neisRows(json, 'mealServiceDietInfo'));
    expect(meals['20270302'].dishes).toHaveLength(2);
    expect(meals['20270302'].kcal).toBe('512.3 Kcal');
  });
  it('데이터 없음 응답은 빈 배열, 오류는 예외', () => {
    expect(neisRows({ RESULT: { CODE: 'INFO-200', MESSAGE: '해당하는 데이터가 없습니다.' } }, 'x')).toEqual([]);
    expect(() => neisRows({ RESULT: { CODE: 'ERROR-290', MESSAGE: '인증키가 유효하지 않습니다.' } }, 'x')).toThrow(/ERROR-290/);
  });
  it('학사일정에서 휴업일을 구분한다', () => {
    const cal = parseCalendar([
      { AA_YMD: '20270302', EVENT_NM: '입학식', SBTR_DD_SC_NM: '해당없음', ONE_GRADE_EVENT_YN: 'Y' },
      { AA_YMD: '20270303', EVENT_NM: '재량휴업일', SBTR_DD_SC_NM: '휴업일' },
      { AA_YMD: '20270306', EVENT_NM: '토요휴업일', SBTR_DD_SC_NM: '휴업일' },
    ]);
    expect(cal['20270302'][0]).toEqual({ name: '입학식', offDay: false, holiday: false, grades: [1] });
    expect(cal['20270303'][0].holiday).toBe(false); // 재량휴업일은 공휴일 아님
    expect(cal['20270303'][0].offDay).toBe(true);
    expect(cal['20270306']).toBeUndefined();
    expect(isSchoolDay('20270302', cal, weekday)).toBe(true);
    expect(isSchoolDay('20270303', cal, weekday)).toBe(false);
    expect(isSchoolDay('20270306', cal, weekday)).toBe(false); // 토요일
  });
  it('시간표를 교시 순서로 만든다', () => {
    const tt = parseTimetable([
      { ALL_TI_YMD: '20270302', PERIO: '2', ITRT_CNTNT: '수학' },
      { ALL_TI_YMD: '20270302', PERIO: '1', ITRT_CNTNT: '국어' },
      { ALL_TI_YMD: '20270302', PERIO: '4', ITRT_CNTNT: '-즐거운 생활' },
    ]);
    expect(tt['20270302']).toEqual(['국어', '수학', '', '즐거운 생활']);
  });
});

describe('weather', () => {
  it('위경도를 기상청 격자로 바꾼다', () => {
    expect(latLonToGrid(37.5665, 126.978)).toEqual({ nx: 60, ny: 127 }); // 서울시청
    expect(latLonToGrid(35.1796, 129.0756)).toEqual({ nx: 98, ny: 76 }); // 부산시청
  });
  it('최신 발표 시각을 고른다', () => {
    // KST 2026-12-21 07:40 → 05:00 발표
    expect(latestBaseTime(new Date('2026-12-20T22:40:00Z'))).toEqual({ baseDate: '20261221', baseTime: '0500' });
    // KST 2026-12-21 02:05 → 전날 23:00 발표 (02시 발표는 아직 조회 불가)
    expect(latestBaseTime(new Date('2026-12-20T17:05:00Z'))).toEqual({ baseDate: '20261220', baseTime: '2300' });
  });
  it('예보를 날짜별로 요약한다', () => {
    const items = [
      { fcstDate: '20261221', fcstTime: '0800', category: 'TMP', fcstValue: '-3' },
      { fcstDate: '20261221', fcstTime: '0800', category: 'SKY', fcstValue: '1' },
      { fcstDate: '20261221', fcstTime: '0800', category: 'PTY', fcstValue: '0' },
      { fcstDate: '20261221', fcstTime: '0800', category: 'POP', fcstValue: '10' },
      { fcstDate: '20261221', fcstTime: '1500', category: 'TMP', fcstValue: '4' },
      { fcstDate: '20261221', fcstTime: '1500', category: 'PTY', fcstValue: '3' },
      { fcstDate: '20261221', fcstTime: '1500', category: 'POP', fcstValue: '60' },
      { fcstDate: '20261221', fcstTime: '0600', category: 'TMN', fcstValue: '-5.0' },
    ];
    const day = parseForecast(items)['20261221'];
    expect(day).toMatchObject({ min: -5, max: 4, pop: 60, sky: '맑음', rain: '눈', morningTemp: -3 });
  });
  it('미세먼지 등급', () => {
    expect(dustGrade('pm10', 25)).toBe('좋음');
    expect(dustGrade('pm10', 81)).toBe('나쁨');
    expect(dustGrade('pm25', 36)).toBe('나쁨');
    expect(dustGrade('pm25', '-')).toBe('정보 없음');
    expect(parseAir([{ dataTime: '2026-12-21 08:00', pm10Value: '42', pm25Value: '18' }]))
      .toMatchObject({ pm10: 42, pm10Grade: '보통', pm25Grade: '보통' });
  });
});

describe('day model & briefing', () => {
  const data = {
    settings: { dismissal: { 1: '13:40', 2: '14:30', 3: '13:40', 4: '14:30', 5: '13:40' } },
    activities: [
      { id: 'v', kind: 'afterschool', name: '바이올린', days: [1, 3], start: '14:00', end: '14:40', supplies: ['바이올린', '악보'] },
      { id: 'e', kind: 'academy', name: '영어학원', days: [1, 2, 3, 4, 5], start: '16:00', end: '17:00', supplies: [] },
    ],
    supplies: { 20270308: { items: [{ id: 'a1', name: '색연필', source: '하이클래스' }], checked: { 'act:v:악보': true } } },
    deadlines: [
      { id: 'd1', title: '현장체험학습 동의서', due: '20270310', done: false },
      { id: 'd2', title: '지난 마감', due: '20270301', done: false },
    ],
    feeds: {
      calendar: { 20270309: [{ name: '재량휴업일', offDay: true, grades: [] }] },
      meals: { 20270308: { dishes: [{ name: '쌀밥', allergens: [] }], kcal: '' } },
    },
  };

  it('월요일: 하교 → 바이올린 → 영어학원, 준비물과 마감', () => {
    const day = buildDay('20270308', data);
    expect(day.schoolDay).toBe(true);
    expect(routeLine(day)).toBe('13:40 하교 → 14:00 바이올린 → 16:00 영어학원');
    expect(day.supplies.map((s) => [s.name, s.checked])).toEqual([['바이올린', false], ['악보', true], ['색연필', false]]);
    expect(day.dueSoon.map((d) => [d.title, d.dday])).toEqual([['현장체험학습 동의서', 2]]);
    expect(day.overdue).toHaveLength(1);
  });

  it('휴업일: 방과후는 빠지고 학원은 남는다', () => {
    const day = buildDay('20270309', data);
    expect(day.schoolDay).toBe(false);
    expect(day.dismissal).toBeNull();
    expect(day.activities.map((a) => a.name)).toEqual(['영어학원']);
  });

  it('저녁 알림은 다음 날이 등교일일 때만 보낸다', () => {
    expect(buildBriefing('20270308', data).evening).toBeNull(); // 다음 날 재량휴업일
    const tue = buildBriefing('20270309', data);
    expect(tue.evening).toMatchObject({ title: '내일 준비물 체크', body: '바이올린, 악보', ymd: '20270310' });
    expect(nextSchoolDay('20270308', data.feeds.calendar)).toBe('20270310');
  });

  it('아이 알림에는 마감을 넣지 않는다', () => {
    const parent = buildBriefing('20270308', data, 'parent').morning;
    const child = buildBriefing('20270308', data, 'child').morning;
    expect(parent.body).toContain('마감: 현장체험학습 동의서(D-2)');
    expect(child.body).not.toContain('마감');
    expect(child.title).toContain('서윤');
  });
});

describe('학원·방과후 반복 설정', () => {
  const base = {
    settings: {},
    feeds: {
      calendar: {
        20270301: [{ name: '삼일절', offDay: true, holiday: true, grades: [] }],
        20270210: [{ name: '겨울방학', offDay: true, holiday: false, grades: [] }],
        20270505: [{ name: '어린이날', offDay: true, holiday: true, grades: [] }],
      },
    },
  };
  const names = (ymd, activities) => buildDay(ymd, { ...base, activities }).activities.map((a) => `${a.start} ${a.name}`);

  it('요일마다 다른 시간을 쓴다', () => {
    const acts = [{ id: 'm', kind: 'academy', name: '수학', schedule: { 1: { start: '15:00', end: '16:00' }, 3: { start: '16:30', end: '17:30' } } }];
    expect(names('20270308', acts)).toEqual(['15:00 수학']); // 월
    expect(names('20270310', acts)).toEqual(['16:30 수학']); // 수
    expect(names('20270309', acts)).toEqual([]); // 화
  });

  it('기간 밖에서는 빠진다', () => {
    const acts = [{ id: 'a', kind: 'afterschool', name: '방과후 과학', schedule: { 2: { start: '14:00', end: '14:40' } }, startDate: '20270309', endDate: '20270525' }];
    expect(names('20270302', acts)).toEqual([]); // 시작 전 화요일
    expect(names('20270309', acts)).toEqual(['14:00 방과후 과학']);
    expect(names('20270525', acts)).toEqual(['14:00 방과후 과학']); // 마지막 날 포함
    expect(names('20270601', acts)).toEqual([]);
  });

  it('학원은 공휴일에 쉬고, 방학에는 한다. 쉬지 않게도 할 수 있다', () => {
    const acts = [
      { id: 'e', kind: 'academy', name: '영어', schedule: { 1: { start: '16:00', end: '17:00' }, 3: { start: '16:00', end: '17:00' } } },
      { id: 'p', kind: 'academy', name: '피아노', skipHolidays: false, schedule: { 1: { start: '17:00', end: '17:40' } } },
    ];
    expect(names('20270301', acts)).toEqual(['17:00 피아노']); // 삼일절(월)
    expect(names('20270210', acts)).toEqual(['16:00 영어']); // 방학 중 수요일
    expect(names('20270505', acts)).toEqual([]); // 어린이날(수)
  });

  it('양력 고정 공휴일은 학사일정이 없어도 쉰다', () => {
    const acts = [{ id: 'e', kind: 'academy', name: '영어', schedule: { 3: { start: '16:00', end: '17:00' } } }];
    expect(names('20271006', acts)).toEqual(['16:00 영어']); // 평범한 수요일
    expect(buildDay('20270303', { settings: {}, feeds: {}, activities: acts }).activities).toHaveLength(1);
    expect(buildDay('20261225', { settings: {}, feeds: {}, activities: [{ ...acts[0], schedule: { 5: { start: '16:00', end: '17:00' } } }] }).activities).toHaveLength(0); // 성탄절(금)
  });

  it('예전 형식(days + start)도 그대로 동작한다', () => {
    expect(names('20270308', [{ id: 'o', kind: 'academy', name: '태권도', days: [1, 3], start: '17:00', end: '18:00' }])).toEqual(['17:00 태권도']);
  });
});
