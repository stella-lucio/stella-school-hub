// 화면이 읽는 공통 상태와 변경 알림
export function createState() {
  const state = {
    ready: false,
    me: null, // { email, role: 'parent'|'child', name }
    family: { name: '', members: {} },
    settings: {},
    activities: [],
    supplies: {},
    deadlines: [],
    suggestions: [], // 학교 앱 알림에서 찾은 마감·준비물 후보 (부모 전용)
    calendarNotes: {},
    feeds: {},
  };
  const listeners = new Set();
  let queued = false;
  function emit() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      listeners.forEach((fn) => fn(state));
    });
  }
  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }
  return { state, emit, onChange };
}

/** state → shared/day.js 가 받는 data 형태 */
export function toDayData(state) {
  return {
    settings: state.settings,
    activities: state.activities,
    supplies: state.supplies,
    deadlines: state.deadlines,
    calendarNotes: state.calendarNotes,
    feeds: {
      meals: state.feeds.meals || {},
      calendar: state.feeds.calendar || {},
      timetable: state.feeds.timetable || {},
      weather: state.feeds.weather || {},
      familyCalendar: state.feeds.familyCalendar || {},
    },
  };
}
