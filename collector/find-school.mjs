#!/usr/bin/env node
// 학교 이름으로 나이스 교육청 코드·학교 코드를 찾습니다.
//   NEIS_KEY=발급받은키 node find-school.mjs 서울초등학교
// 찾은 코드를 앱 설정 화면의 '학교' 항목에 넣으세요.

import { neisRows, parseSchools } from '../shared/neis.js';

const name = process.argv.slice(2).join(' ').trim();
if (!name) {
  console.error('사용법: NEIS_KEY=... node find-school.mjs 학교이름');
  process.exit(1);
}
const key = process.env.NEIS_KEY || '';
const qs = new URLSearchParams({ Type: 'json', pIndex: '1', pSize: '50', SCHUL_NM: name });
if (key) qs.set('KEY', key);

const res = await fetch(`https://open.neis.go.kr/hub/schoolInfo?${qs}`);
const schools = parseSchools(neisRows(await res.json(), 'schoolInfo'));
if (!schools.length) {
  console.log('검색 결과가 없습니다.');
} else {
  for (const s of schools) {
    console.log(`${s.name} (${s.kind}) · ${s.address}`);
    console.log(`  교육청 코드: ${s.officeCode} (${s.officeName})   학교 코드: ${s.schoolCode}\n`);
  }
}
