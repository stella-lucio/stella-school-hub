import { addDays, diffDays, formatKo } from '../../shared/date.js';
import { buildDay } from '../../shared/day.js';
import { toDayData } from '../store/state.js';
import { today } from '../lib/today.js';
import { esc } from '../ui/dom.js';
import { bindSupplyChecks, deadlineRowHtml, mealHtml, routeHtml, supplyListHtml, weatherHtml } from './parts.js';

export function renderToday(root, { store }) {
  const { state } = store;
  const ymd = today();
  const data = toDayData(state);
  const day = buildDay(ymd, data);
  const tomorrow = buildDay(addDays(ymd, 1), data);
  const allergens = state.settings.allergens || [];

  const status = day.schoolDay
    ? `<span class="pill ok">등교일</span>`
    : `<span class="pill off">학교 안 가는 날</span>`;
  const events = day.events.map((e) => `<span class="pill ${e.offDay ? 'off' : 'event'}">${esc(e.name)}</span>`).join('');
  const tomorrowWarn = !tomorrow.schoolDay && day.schoolDay && tomorrow.events.some((e) => e.offDay)
    ? `<p class="notice">내일(${formatKo(tomorrow.ymd, { withWeekday: false })})은 ${esc(tomorrow.events.find((e) => e.offDay).name)}이에요.</p>` : '';

  root.innerHTML = `
    <section class="card hero">
      <div class="hero-date">${formatKo(ymd)}</div>
      <div class="hero-status">${status}${events}</div>
      <div class="hero-wx">${weatherHtml(day.weather, day.air)}</div>
      ${tomorrowWarn}
      ${day.note ? `<p class="note">📝 ${esc(day.note)}</p>` : ''}
    </section>

    ${day.overdue.length ? `<section class="card alert"><h3>지난 마감 ${day.overdue.length}건</h3>
      <ul class="deadlines">${day.overdue.map((d) => deadlineRowHtml({ ...d, dday: diffDays(ymd, d.due) })).join('')}</ul>
      <a class="link" href="#/deadlines">마감함에서 정리하기 →</a></section>` : ''}

    <section class="card">
      <h3>오늘 동선</h3>
      ${routeHtml(day)}
      ${day.timetable.length ? `<div class="periods">${day.timetable.map((s, i) => `<span><b>${i + 1}</b>${esc(s)}</span>`).join('')}</div>` : ''}
    </section>

    <section class="card">
      <h3>챙길 준비물</h3>
      ${supplyListHtml(day)}
      <a class="link" href="#/supplies/${day.ymd}">준비물 추가 →</a>
    </section>

    ${day.dueSoon.length ? `<section class="card">
      <h3>다가오는 마감</h3>
      <ul class="deadlines">${day.dueSoon.map(deadlineRowHtml).join('')}</ul>
    </section>` : ''}

    <section class="card">
      <h3>오늘 급식</h3>
      ${day.schoolDay ? mealHtml(day.meal, allergens) : '<p class="muted">학교 안 가는 날이에요.</p>'}
    </section>

    <a class="fab" href="#/add" aria-label="사진으로 등록">📷<span>사진으로 등록</span></a>
  `;
  bindSupplyChecks(root, store);
}
