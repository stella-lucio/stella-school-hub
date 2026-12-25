// 나이스(NEIS) 교육정보 개방 포털 응답 파서.
// API: https://open.neis.go.kr/hub/{mealServiceDietInfo|SchoolSchedule|elsTimetable|schoolInfo}

export const ALLERGENS = {
  1: '난류', 2: '우유', 3: '메밀', 4: '땅콩', 5: '대두', 6: '밀', 7: '고등어',
  8: '게', 9: '새우', 10: '돼지고기', 11: '복숭아', 12: '토마토', 13: '아황산류',
  14: '호두', 15: '닭고기', 16: '쇠고기', 17: '오징어', 18: '조개류', 19: '잣',
};

/**
 * 나이스 응답 JSON에서 행(row) 배열을 꺼냅니다.
 * 성공: { [service]: [ { head: [...] }, { row: [...] } ] }
 * 데이터 없음: { RESULT: { CODE: 'INFO-200', ... } }
 */
export function neisRows(json, service) {
  if (!json) return [];
  const block = json[service];
  if (!Array.isArray(block)) {
    const code = json.RESULT?.CODE;
    if (code && code !== 'INFO-200') {
      throw new Error(`NEIS ${service} 오류: ${code} ${json.RESULT?.MESSAGE ?? ''}`);
    }
    return [];
  }
  const rowPart = block.find((b) => Array.isArray(b.row));
  return rowPart ? rowPart.row : [];
}

/**
 * 메뉴 한 줄에서 이름과 알레르기 번호를 분리합니다.
 * 예) '복숭아플리또1.2.5.11.13.' → { name: '복숭아플리또', allergens: [1,2,5,11,13] }
 *     '미역국 (5.6.9)'           → { name: '미역국', allergens: [5,6,9] }
 *     '사과주스100'              → 숫자만 있고 점·괄호가 없으면 이름으로 둡니다.
 */
export function parseDish(raw) {
  const text = String(raw).replace(/&amp;/g, '&').trim();
  const m = text.match(/\s*(\(\s*[\d.\s]+\)|(?:\d{1,2}\.)+\d{0,2})\s*$/);
  // '사과주스100.' 처럼 숫자가 이름에 붙어 있으면 알레르기 표기로 보지 않습니다.
  if (!m || (m.index > 0 && /\d/.test(text[m.index - 1]))) return { name: text, allergens: [] };
  const nums = m[1].match(/\d{1,2}/g) || [];
  const allergens = [...new Set(nums.map(Number).filter((n) => n >= 1 && n <= 19))].sort((a, b) => a - b);
  const name = text.slice(0, m.index).trim();
  if (!name) return { name: text, allergens: [] };
  return { name, allergens };
}

export function splitDishes(ddish) {
  return String(ddish || '')
    .split(/<br\s*\/?>|\n/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(parseDish);
}

/** 급식 행 → { 'YYYYMMDD': { dishes: [...], kcal: '512.3 Kcal' } } (중식만 사용) */
export function parseMeals(rows) {
  const out = {};
  for (const r of rows) {
    const kind = r.MMEAL_SC_NM || '';
    if (kind && kind !== '중식') continue;
    out[r.MLSV_YMD] = {
      dishes: splitDishes(r.DDISH_NM),
      kcal: (r.CAL_INFO || '').trim(),
    };
  }
  return out;
}

const OFF_DAY_TYPES = ['휴업일', '공휴일'];
const HOLIDAY_NAMES = /(신정|설날|삼일절|3[·.]?1절|어린이날|부처님\s?오신\s?날|석가탄신일|현충일|광복절|추석|개천절|한글날|성탄절|크리스마스|대체\s?공휴일|임시\s?공휴일|선거일)/;

// 양력 고정 공휴일 (MMDD). 음력 공휴일·대체공휴일은 나이스 학사일정의 '공휴일'로 판단합니다.
const SOLAR_HOLIDAYS = ['0101', '0301', '0505', '0606', '0815', '1003', '1009', '1225'];

/** 공휴일인지: 양력 고정 공휴일 또는 학사일정에 공휴일로 표시된 날 */
export function isHoliday(ymd, calendar) {
  if (SOLAR_HOLIDAYS.includes(ymd.slice(4))) return true;
  return (calendar?.[ymd] || []).some((e) => e.holiday);
}

/** 학사일정 행 → { 'YYYYMMDD': [{ name, offDay, grades }] } */
export function parseCalendar(rows) {
  const out = {};
  for (const r of rows) {
    const name = (r.EVENT_NM || '').trim();
    if (!name || name === '토요휴업일') continue;
    const grades = [];
    const keys = ['ONE_GRADE_EVENT_YN', 'TW_GRADE_EVENT_YN', 'THREE_GRADE_EVENT_YN',
      'FR_GRADE_EVENT_YN', 'FIV_GRADE_EVENT_YN', 'SIX_GRADE_EVENT_YN'];
    keys.forEach((k, i) => { if (r[k] === 'Y') grades.push(i + 1); });
    const kind = (r.SBTR_DD_SC_NM || '').trim();
    const entry = {
      name,
      offDay: OFF_DAY_TYPES.includes(kind) || /방학|휴업|개교기념일/.test(name),
      // 공휴일: 학원도 쉬는 날 (방학·재량휴업일과 구분)
      holiday: kind === '공휴일' || HOLIDAY_NAMES.test(name),
      grades,
    };
    (out[r.AA_YMD] ||= []).push(entry);
  }
  return out;
}

/** 초등 시간표 행 → { 'YYYYMMDD': ['국어', '수학', ...] } (교시 순) */
export function parseTimetable(rows) {
  const byDay = {};
  for (const r of rows) {
    const ymd = r.ALL_TI_YMD;
    const period = Number(r.PERIO);
    const subject = (r.ITRT_CNTNT || '').replace(/^-/, '').trim();
    if (!ymd || !period || !subject) continue;
    (byDay[ymd] ||= [])[period - 1] = subject;
  }
  for (const k of Object.keys(byDay)) {
    byDay[k] = Array.from(byDay[k], (s) => s || '');
  }
  return byDay;
}

/** 학교 검색 결과 행 → 표시용 */
export function parseSchools(rows) {
  return rows.map((r) => ({
    name: r.SCHUL_NM,
    officeCode: r.ATPT_OFCDC_SC_CODE,
    officeName: r.ATPT_OFCDC_SC_NM,
    schoolCode: r.SD_SCHUL_CODE,
    kind: r.SCHUL_KND_SC_NM,
    address: r.ORG_RDNMA,
  }));
}

/** 그 날이 학교 가는 날인지: 주말·휴업일·방학이면 false */
export function isSchoolDay(ymd, calendar, weekdayFn) {
  const w = weekdayFn(ymd);
  if (w === 0 || w === 6) return false;
  const events = calendar?.[ymd] || [];
  return !events.some((e) => e.offDay);
}
