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

import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { addDays, mondayOf, toYmd } from '../shared/date.js';
import { neisRows, parseCalendar, parseMeals, parseTimetable } from '../shared/neis.js';
import { latestBaseTime, parseAir, parseForecast } from '../shared/weather.js';

const NEIS_BASE = 'https://open.neis.go.kr/hub';
const KMA_URL = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst';
const AIR_URL = 'https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getMsrstnAcctoRltmMesureDnsty';

function env(name) {
  const v = process.env[name];
  if (!v) throw new Error(`환경 변수 ${name}이(가) 없습니다.`);
  return v;
}

async function getJson(url, label) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/json' } });
      const text = await res.text();
      if (!res.ok) throw new Error(`${label} HTTP ${res.status}: ${text.slice(0, 200)}`);
      try {
        return JSON.parse(text);
      } catch {
        // 공공데이터포털은 키 오류 등을 XML로 돌려줍니다.
        throw new Error(`${label} JSON 아님: ${text.slice(0, 200)}`);
      }
    } catch (err) {
      if (attempt === 3) throw err;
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
    const qs = new URLSearchParams({
      serviceKey: key, pageNo: '1', numOfRows: '1000', dataType: 'JSON',
      base_date: baseDate, base_time: baseTime, nx: String(w.nx), ny: String(w.ny),
    });
    const json = await getJson(`${KMA_URL}?${qs}`, '기상청 단기예보');
    const header = json?.response?.header;
    if (header && header.resultCode !== '00') throw new Error(`기상청 오류 ${header.resultCode} ${header.resultMsg}`);
    const items = json?.response?.body?.items?.item || [];
    out.days = parseForecast(items);
    out.base = `${baseDate} ${baseTime}`;
    console.log(`날씨 ${Object.keys(out.days).length}일 (${out.base} 발표)`);
  } else {
    console.log('날씨 격자 좌표가 없어 날씨를 건너뜁니다.');
  }
  if (w.airStation) {
    const qs = new URLSearchParams({
      serviceKey: key, returnType: 'json', numOfRows: '1', pageNo: '1',
      stationName: w.airStation, dataTerm: 'DAILY', ver: '1.0',
    });
    const json = await getJson(`${AIR_URL}?${qs}`, '에어코리아');
    out.air = parseAir(json?.response?.body?.items || []);
    console.log(`미세먼지 ${out.air ? `${out.air.pm10Grade} (${out.air.time})` : '정보 없음'}`);
  }
  return out;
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
      if (w.days || w.air) await feeds.doc('weather').set({ ...w, ...stamp }, { merge: true });
    } catch (err) {
      failed = true;
      console.error('날씨 수집 실패:', err.message);
    }
  }
  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
