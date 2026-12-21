#!/usr/bin/env node
// 공공 데이터 수집기 — GitHub Actions에서 실행합니다.
// 학교 설정(학교 코드·학년·반·격자 좌표·측정소)은 앱 설정 화면에서 저장한 Firestore 값을 읽습니다.
//
// 환경 변수
//   FIREBASE_SERVICE_ACCOUNT  Firebase 서비스 계정 JSON 전체 (GitHub Secret)
//   FAMILY_ID                 Firestore families/{FAMILY_ID}
//   NEIS_KEY                  나이스 교육정보 개방 포털 인증키
//   DATA_GO_KR_KEY            공공데이터포털 인증키 (디코딩 키)
//
// 사용법
//   node collect.mjs school    급식·학사일정·시간표 (매일 새벽)
//   node collect.mjs weather   날씨·미세먼지 (등하교 시간대 매시)
//   node collect.mjs all

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { addDays, mondayOf, toYmd } from '../shared/date.js';
import { neisRows, parseCalendar, parseMeals, parseTimetable } from '../shared/neis.js';
import { latestBaseTime, parseAir, parseForecast } from '../shared/weather.js';
import { parseFamilyCalendar, parseSources } from './family-calendar.mjs';
import { calendarDeadlines } from './auto-deadlines.mjs';

const NEIS_BASE = 'https://open.neis.go.kr/hub';
const KMA_URL = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst';
const AIR_URL = 'https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getMsrstnAcctoRltmMesureDnsty';

function env(name) {
  const v = process.env[name];
  if (!v) throw new Error(`환경 변수 ${name}이(가) 없습니다.`);
  return v;
}

const run = promisify(execFile);

/**
 * URL 내용을 받습니다. Node fetch가 연결 단계에서 실패하면 curl로 다시 시도합니다.
 * (GitHub 서버에서 apis.data.go.kr로의 연결이 Node fetch에서만 시간 초과되는 경우가 있습니다.)
 * NEIS는 accept 헤더를 붙이면 HTTP 500을 돌려주므로 헤더를 붙이지 않습니다.
 */
async function download(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
    return { status: res.status, text: await res.text() };
  } catch (err) {
    const { stdout } = await run('curl', ['-sS', '-m', '40', '--retry', '2', '-w', '\n%{http_code}', url], { maxBuffer: 20 * 1024 * 1024 });
    const cut = stdout.lastIndexOf('\n');
    return { status: Number(stdout.slice(cut + 1)), text: stdout.slice(0, cut) };
  }
}

async function getJson(url, label) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const { status, text } = await download(url);
      if (status < 200 || status >= 300) throw new Error(`${label} HTTP ${status}: ${text.slice(0, 200)}`);
      try {
        return JSON.parse(text);
      } catch {
        // 공공데이터포털은 키 오류 등을 XML로 돌려줍니다.
        throw new Error(`${label} JSON 아님: ${text.slice(0, 200)}`);
      }
    } catch (err) {
      if (attempt === 3) {
        const cause = err.cause ? ` (${err.cause.code || err.cause.name || ''} ${err.cause.message || ''})` : '';
        throw new Error(`${err.message}${cause}`);
      }
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  return null;
}

async function neis(service, params) {
  const qs = new URLSearchParams({ KEY: env('NEIS_KEY'), Type: 'json', pIndex: '1', pSize: '1000', ...params });
  return neisRows(await getJson(`${NEIS_BASE}/${service}?${qs}`, `NEIS ${service}`), service);
}

/** 학년도: 3월~다음 해 2월 */
function academicYear(ymd) {
  const y = Number(ymd.slice(0, 4));
  return Number(ymd.slice(4, 6)) >= 3 ? y : y - 1;
}

async function collectSchool(settings) {
  const school = settings.school || {};
  if (!school.officeCode || !school.schoolCode) {
    console.log('학교 코드가 설정되지 않아 급식·학사일정·시간표를 건너뜁니다.');
    return {};
  }
  const base = { ATPT_OFCDC_SC_CODE: school.officeCode, SD_SCHUL_CODE: school.schoolCode };
  const today = toYmd();
  const out = {};

  // 급식: 지난 7일 ~ 앞으로 45일
  const mealRows = await neis('mealServiceDietInfo', {
    ...base, MLSV_FROM_YMD: addDays(today, -7), MLSV_TO_YMD: addDays(today, 45),
  });
  out.meals = parseMeals(mealRows);
  console.log(`급식 ${Object.keys(out.meals).length}일`);

  // 학사일정: 지난 30일 ~ 앞으로 180일
  const calRows = await neis('SchoolSchedule', {
    ...base, AA_FROM_YMD: addDays(today, -30), AA_TO_YMD: addDays(today, 180),
  });
  out.calendar = parseCalendar(calRows);
  console.log(`학사일정 ${Object.keys(out.calendar).length}일`);

  // 시간표: 이번 주 월요일 ~ 다음 주 금요일
  if (settings.grade && settings.classNo) {
    const from = mondayOf(today);
    const ttRows = await neis('elsTimetable', {
      ...base,
      AY: String(academicYear(today)),
      GRADE: String(settings.grade),
      CLASS_NM: String(settings.classNo),
      TI_FROM_YMD: from,
      TI_TO_YMD: addDays(from, 11),
    });
    out.timetable = parseTimetable(ttRows);
    console.log(`시간표 ${Object.keys(out.timetable).length}일`);
  }
  return out;
}

async function collectWeather(settings) {
  const key = env('DATA_GO_KR_KEY');
  const w = settings.weather || {};
  const out = {};
  if (w.nx && w.ny) {
    const { baseDate, baseTime } = latestBaseTime();
    // 한 번에 1000건을 받으면 응답이 멈추는 경우가 있어 300건씩 나눠 받습니다.
    const PAGE = 300;
    const items = [];
    for (let page = 1; page <= 6; page += 1) {
      const qs = new URLSearchParams({
        serviceKey: key, pageNo: String(page), numOfRows: String(PAGE), dataType: 'JSON',
        base_date: baseDate, base_time: baseTime, nx: String(w.nx), ny: String(w.ny),
      });
      const json = await getJson(`${KMA_URL}?${qs}`, '기상청 단기예보');
      const header = json?.response?.header;
      if (header && header.resultCode !== '00') throw new Error(`기상청 오류 ${header.resultCode} ${header.resultMsg}`);
      const body = json?.response?.body || {};
      items.push(...(body.items?.item || []));
      if (items.length >= Number(body.totalCount || 0)) break;
    }
    out.days = parseForecast(items);
    out.base = `${baseDate} ${baseTime}`;
    console.log(`날씨 ${Object.keys(out.days).length}일 (${out.base} 발표)`);
  } else {
    console.log('날씨 격자 좌표가 없어 날씨를 건너뜁니다.');
  }
  if (w.airStation) {
    // 미세먼지가 실패해도 날씨 예보는 저장되도록 따로 처리합니다.
    try {
      const qs = new URLSearchParams({
        serviceKey: key, returnType: 'json', numOfRows: '1', pageNo: '1',
        stationName: w.airStation, dataTerm: 'DAILY', ver: '1.0',
      });
      const json = await getJson(`${AIR_URL}?${qs}`, '에어코리아');
      out.air = parseAir(json?.response?.body?.items || []);
      console.log(`미세먼지 ${out.air ? `${out.air.pm10Grade} (${out.air.time})` : '정보 없음'}`);
    } catch (err) {
      out.airError = err.message.slice(0, 200);
      console.error('미세먼지 수집 실패:', out.airError);
    }
  }
  return out;
}

/** 가족 캘린더(iCal 비공개 주소)를 읽어 지난 7일 ~ 앞으로 120일 일정을 모읍니다. */
async function collectFamilyCalendar() {
  const sources = parseSources(process.env.FAMILY_CALENDARS);
  if (!sources.length) return null;
  const today = toYmd();
  const range = { from: addDays(today, -7), to: addDays(today, 120) };
  const days = {};
  const labels = [];
  for (const src of sources) {
    const { status, text } = await download(src.url);
    if (status < 200 || status >= 300 || !text.includes('BEGIN:VCALENDAR')) {
      throw new Error(`${src.label} 캘린더를 읽지 못했습니다 (HTTP ${status}). 주소가 바뀌었는지 확인해 주세요.`);
    }
    const one = parseFamilyCalendar(text, { ...range, label: src.label });
    for (const [ymd, list] of Object.entries(one)) (days[ymd] ||= []).push(...list);
    labels.push(src.label);
  }
  for (const list of Object.values(days)) {
    list.sort((a, b) => (a.allDay === b.allDay ? (a.time || '').localeCompare(b.time || '') : a.allDay ? -1 : 1));
  }
  const count = Object.values(days).reduce((n, l) => n + l.length, 0);
  console.log(`가족 캘린더 ${labels.join(', ')}: 일정 ${count}건`);
  return { days, sources: labels };
}

/**
 * 가족 캘린더에서 '마감·제출·신청·회신' 같은 일정을 마감함에 자동으로 넣습니다.
 * - 이미 있는 항목은 건드리지 않습니다(완료·삭제 표시 유지).
 * - 캘린더에서 사라진 일정은, 아직 안 끝났고 사람이 고치지 않은 경우에만 지웁니다.
 */
async function syncCalendarDeadlines(familyRef, days) {
  const today = toYmd();
  const wanted = calendarDeadlines(days, { from: today, to: addDays(today, 60) });
  const col = familyRef.collection('deadlines');
  const existing = await col.where('auto', '==', 'calendar').get();
  const have = new Map(existing.docs.map((d) => [d.id, d.data()]));
  let added = 0;
  let removed = 0;
  for (const { id, ...d } of wanted) {
    if (have.has(id)) continue;
    await col.doc(id).set({ ...d, done: false, auto: 'calendar', createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    added += 1;
  }
  const wantedIds = new Set(wanted.map((d) => d.id));
  for (const [id, d] of have) {
    if (wantedIds.has(id) || d.done || d.dismissed || d.edited || (d.due && d.due < today)) continue;
    await col.doc(id).delete();
    removed += 1;
  }
  console.log(`캘린더 마감 자동 등록: 후보 ${wanted.length}건, 새로 ${added}건, 정리 ${removed}건`);
}

async function main() {
  const mode = process.argv[2] || 'all';
  const account = JSON.parse(env('FIREBASE_SERVICE_ACCOUNT').trim());
  initializeApp({ credential: cert(account) });
  const db = getFirestore();
  const familyId = env('FAMILY_ID').trim();
  console.log(`Firebase 프로젝트: ${account.project_id} / 가족 문서: families/${familyId} (${familyId.length}자)`);
  const familyRef = db.collection('families').doc(familyId);
  const family = await familyRef.get();
  if (!family.exists) {
    throw new Error(`families/${familyId} 문서가 ${account.project_id} 프로젝트에 없습니다. FAMILY_ID와 서비스 계정 키의 프로젝트를 확인해 주세요.`);
  }
  const settings = family.data().settings || {};
  const feeds = familyRef.collection('feeds');
  const stamp = { updatedAt: FieldValue.serverTimestamp() };
  let failed = false;

  if (mode === 'school' || mode === 'all') {
    try {
      const s = await collectSchool(settings);
      if (s.meals) await feeds.doc('meals').set({ days: s.meals, ...stamp });
      if (s.calendar) await feeds.doc('calendar').set({ days: s.calendar, ...stamp });
      if (s.timetable) await feeds.doc('timetable').set({ days: s.timetable, ...stamp });
    } catch (err) {
      failed = true;
      console.error('학교 데이터 수집 실패:', err.message);
    }
  }
  if (mode === 'weather' || mode === 'all') {
    try {
      const w = await collectWeather(settings);
      const { airError, ...data } = w;
      if (data.days || data.air) await feeds.doc('weather').set({ ...data, ...stamp }, { merge: true });
      if (airError) failed = true;
    } catch (err) {
      failed = true;
      console.error('날씨 수집 실패:', err.message);
    }
  }
  // 가족 캘린더는 매 수집마다 함께 갱신합니다(설정한 경우만).
  try {
    const fc = await collectFamilyCalendar();
    if (fc) {
      await feeds.doc('familyCalendar').set({ ...fc, ...stamp });
      await syncCalendarDeadlines(familyRef, fc.days);
    }
  } catch (err) {
    failed = true;
    console.error('가족 캘린더 수집 실패:', err.message);
  }
  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
