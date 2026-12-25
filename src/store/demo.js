// 데모 저장소: Firebase 없이 화면을 확인할 때 씁니다. 데이터는 메모리에만 있습니다.
import { addDays, mondayOf, weekday } from '../../shared/date.js';
import { createState } from './state.js';
import { today } from '../lib/today.js';

const MENUS = [
  ['쌀밥', '미역국5.6.9.', '돈육불고기5.6.10.13.', '시금치나물5.', '배추김치9.', '우유2.'],
  ['흑미밥', '감자국5.6.', '닭강정1.5.6.12.15.', '숙주나물', '깍두기9.', '딸기'],
  ['카레라이스2.5.6.10.', '유부된장국5.6.', '계란말이1.', '배추김치9.', '요구르트2.'],
  ['차조밥', '어묵국1.5.6.', '고등어구이7.', '멸치볶음5.6.', '배추김치9.', '바나나'],
  ['스파게티1.2.5.6.12.16.', '양송이수프2.5.6.', '마늘빵1.2.6.', '오이피클13.', '사과주스'],
];
const SUBJECTS = [
  ['국어', '국어', '수학', '바른 생활', '즐거운 생활'],
  ['수학', '국어', '슬기로운 생활', '즐거운 생활', '창체'],
  ['국어', '수학', '즐거운 생활', '즐거운 생활'],
  ['국어', '수학', '바른 생활', '슬기로운 생활', '창체'],
  ['국어', '수학', '즐거운 생활', '창체'],
];

function splitDish(raw) {
  const m = raw.match(/((?:\d{1,2}\.)+)$/);
  return m
    ? { name: raw.slice(0, m.index), allergens: m[1].split('.').filter(Boolean).map(Number) }
    : { name: raw, allergens: [] };
}

function demoData() {
  const base = today();
  const meals = {};
  const timetable = {};
  for (let i = -14; i <= 45; i += 1) {
    const d = addDays(base, i);
    const w = weekday(d);
    if (w === 0 || w === 6) continue;
    meals[d] = { dishes: MENUS[w - 1].map(splitDish), kcal: `${480 + w * 17}.4 Kcal` };
    timetable[d] = SUBJECTS[w - 1];
  }
  const mon = mondayOf(base);
  const calendar = {
    [addDays(mon, 2)]: [{ name: '학부모 공개수업', offDay: false, grades: [2] }],
    [addDays(mon, 9)]: [{ name: '재량휴업일', offDay: true, grades: [] }],
    [addDays(mon, 11)]: [{ name: '현장체험학습', offDay: false, grades: [2] }],
    [addDays(mon, 18)]: [{ name: '학부모 상담주간', offDay: false, grades: [] }],
    [addDays(mon, 25)]: [{ name: '운동회', offDay: false, grades: [] }],
  };
  const weatherDays = {};
  [[-2, 6, 10, '맑음', ''], [0, 8, 40, '구름많음', ''], [1, 5, 70, '흐림', '비'], [2, 7, 0, '맑음', '']]
    .forEach(([min, max, pop, sky, rain], i) => {
      weatherDays[addDays(base, i)] = { min, max, pop, sky, rain, morningTemp: min + 1 };
    });

  return {
    me: { email: 'dad@example.com', role: 'parent', name: '아빠' },
    family: {
      name: '서윤이네',
      members: {
        'dad@example.com': { role: 'parent', name: '아빠' },
        'mom@example.com': { role: 'parent', name: '엄마' },
        'seoyun@example.com': { role: 'child', name: '서윤' },
      },
    },
    settings: {
      school: { name: '스텔라초등학교', officeCode: 'B10', schoolCode: '7000000' },
      grade: 2,
      classNo: 3,
      dismissal: { 1: '13:40', 2: '14:30', 3: '13:40', 4: '14:30', 5: '13:40' },
      weather: { lat: 37.5665, lon: 126.978, nx: 60, ny: 127, airStation: '중구' },
      allergens: [1, 15],
      notify: { morning: '07:30', evening: '18:00' },
    },
    activities: [
      { id: 'violin', kind: 'afterschool', name: '바이올린', days: [1, 3], start: '14:00', end: '14:40', place: '음악실', pickup: '엄마', supplies: ['바이올린', '악보'] },
      { id: 'dance', kind: 'afterschool', name: '방송댄스', days: [2, 4], start: '14:40', end: '15:20', place: '강당', pickup: '', supplies: ['운동화'] },
      { id: 'english', kind: 'academy', name: '영어학원', schedule: { 1: { start: '16:00', end: '17:00' }, 3: { start: '16:00', end: '17:00' }, 5: { start: '16:30', end: '17:30' } }, place: '해피영어', shuttle: true, phone: '02-000-0000', fee: 280000, payDay: 25, pickup: '셔틀', supplies: [] },
      { id: 'math', kind: 'academy', name: '사고력 수학', schedule: { 2: { start: '15:30', end: '16:20' }, 4: { start: '16:00', end: '16:50' } }, startDate: addDays(mon, 0), endDate: addDays(mon, 84), place: '수지 수학교실', fee: 180000, payDay: 10, pickup: '아빠', supplies: ['수학 교재'] },
      { id: 'swim', kind: 'academy', name: '겨울 수영 특강', schedule: { 6: { start: '10:00', end: '11:00' } }, startDate: addDays(mon, -70), endDate: addDays(mon, -10), place: '수지체육공원', supplies: ['수영복', '수경'] },
    ],
    supplies: {
      [base]: { items: [{ id: 's1', name: '색연필', source: '하이클래스' }], checked: {} },
      [addDays(base, 1)]: { items: [{ id: 's2', name: '줄넘기', source: '하이클래스' }], checked: {} },
    },
    deadlines: [
      { id: 'd1', title: '현장체험학습 참가 동의서', due: addDays(base, 1), done: false, sourceApp: '하이클래스' },
      { id: 'd2', title: '방과후 2분기 신청', due: addDays(base, 3), done: false, sourceApp: 'e알리미' },
      { id: 'd3', title: '학부모 상담 희망 시간 회신', due: addDays(base, 8), done: false, sourceApp: 'e알리미' },
      { id: 'd4', title: '우유 급식 신청', due: addDays(base, -2), done: true, sourceApp: '하이클래스' },
    ],
    calendarNotes: { [addDays(mon, 11)]: '도시락, 돗자리, 물병 챙기기' },
    suggestions: [
      {
        id: 'n_demo1', kind: 'notice', app: '하이클래스', sourceApp: '하이클래스', status: 'pending',
        noticeTitle: '[2학년 3반] 알림장', noticeText: '내일 미술 시간에 사용할 색종이와 풀을 준비해 주세요. 체험학습 동의서는 금요일까지 회신 바랍니다.',
        receivedYmd: base, receivedAt: Date.now() - 3600e3,
        summary: '미술 준비물(색종이·풀)과 체험학습 동의서 회신 안내',
        deadlines: [{ title: '체험학습 동의서 회신', due: addDays(base, 4) }],
        supplies: [{ name: '색종이', date: addDays(base, 1) }, { name: '풀', date: addDays(base, 1) }],
      },
      {
        id: 'n_demo2', kind: 'notice', app: 'e알리미', sourceApp: 'e알리미', status: 'pending',
        noticeTitle: '토월초등학교', noticeText: '2027학년도 1학기 방과후학교 수강 신청을 3월 2일까지 받습니다.',
        receivedYmd: base, receivedAt: Date.now() - 7200e3,
        summary: '1학기 방과후학교 수강 신청 안내',
        deadlines: [{ title: '1학기 방과후학교 수강 신청', due: addDays(base, 6) }],
        supplies: [],
      },
    ],
    feeds: {
      meals,
      calendar,
      timetable,
      weather: { days: weatherDays, air: { time: '', pm10: 42, pm25: 21, pm10Grade: '보통', pm25Grade: '보통' } },
      familyCalendar: {
        [base]: [
          { title: '치과 정기검진', allDay: false, time: '17:30', end: '18:00', place: '수지 어린이치과', cal: '엄마' },
          { title: '엄마 회식', allDay: false, time: '19:00', cal: '엄마' },
        ],
        [addDays(base, 1)]: [{ title: '외할머니 생신', allDay: true, cal: '엄마' }],
        [addDays(base, 4)]: [{ title: '수영 체험', allDay: false, time: '10:00', end: '11:30', place: '수지체육공원', cal: '엄마' }],
        [addDays(mon, 11)]: [{ title: '현장체험학습 도시락 준비', allDay: true, cal: '엄마' }],
      },
    },
  };
}

export function createDemoStore() {
  const { state, emit, onChange } = createState();
  const id = () => Math.random().toString(36).slice(2, 10);

  let previewRole = null;
  try {
    previewRole = localStorage.getItem('demo-role');
  } catch { /* 저장소를 못 쓰면 기본 역할 */ }

  function start() {
    Object.assign(state, demoData(), { ready: true });
    if (previewRole === 'child') state.me = { email: 'seoyun@example.com', role: 'child', name: '서윤' };
    emit();
  }

  const done = () => { emit(); return Promise.resolve(); };

  return {
    state,
    onChange,
    start,
    stop() {},
    demo: true,

    setPreviewRole(role) {
      try { localStorage.setItem('demo-role', role); } catch { /* 무시 */ }
      state.me = role === 'child'
        ? { email: 'seoyun@example.com', role: 'child', name: '서윤' }
        : { email: 'dad@example.com', role: 'parent', name: '아빠' };
      return done();
    },
    saveSettings(settings) { state.settings = settings; return done(); },
    saveMembers(members) { state.family.members = members; return done(); },
    saveActivity(a) {
      if (a.id) state.activities = state.activities.map((x) => (x.id === a.id ? a : x));
      else state.activities = [...state.activities, { ...a, id: id() }];
      return done();
    },
    deleteActivity(aid) { state.activities = state.activities.filter((a) => a.id !== aid); return done(); },
    saveDeadline(d) {
      const { dday, ...clean } = d;
      if (clean.id) state.deadlines = state.deadlines.map((x) => (x.id === clean.id ? clean : x));
      else state.deadlines = [...state.deadlines, { done: false, ...clean, id: id() }];
      return done();
    },
    setDeadlineDone(did, isDone) {
      state.deadlines = state.deadlines.map((x) => (x.id === did ? { ...x, done: isDone } : x));
      return done();
    },
    deleteDeadline(did) { state.deadlines = state.deadlines.filter((x) => x.id !== did); return done(); },
    addSupplies(ymd, names, source = '') {
      const s = state.supplies[ymd] || { items: [], checked: {} };
      state.supplies = { ...state.supplies, [ymd]: { ...s, items: [...s.items, ...names.map((name) => ({ id: id(), name, source }))] } };
      return done();
    },
    removeSupply(ymd, item) {
      const s = state.supplies[ymd];
      if (s) state.supplies = { ...state.supplies, [ymd]: { ...s, items: s.items.filter((i) => i.id !== item.id) } };
      return done();
    },
    setSupplyChecked(ymd, key, checked) {
      const s = state.supplies[ymd] || { items: [], checked: {} };
      state.supplies = { ...state.supplies, [ymd]: { ...s, checked: { ...s.checked, [key]: checked } } };
      return done();
    },
    saveCalendarNote(ymd, text) {
      const notes = { ...state.calendarNotes };
      if (text.trim()) notes[ymd] = text.trim(); else delete notes[ymd];
      state.calendarNotes = notes;
      return done();
    },
    saveSuggestion(sid, data) {
      if (!state.suggestions.some((x) => x.id === sid)) state.suggestions = [{ id: sid, ...data }, ...state.suggestions];
      return done();
    },
    setSuggestionStatus(sid, status) {
      state.suggestions = state.suggestions.map((x) => (x.id === sid ? { ...x, status } : x));
      return done();
    },
    logInbox() { return Promise.resolve(); },
  };
}
