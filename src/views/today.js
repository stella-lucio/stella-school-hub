import { addDays, diffDays, formatKo, kstNow } from '../../shared/date.js';
import { buildDay } from '../../shared/day.js';
import { weatherEmoji } from '../../shared/weather.js';
import { CHILD_NAME } from '../config.js';
import { toDayData } from '../store/state.js';
import { today } from '../lib/today.js';
import { esc } from '../ui/dom.js';
import { bindSupplyChecks, deadlineRowHtml, familyEventsHtml, mealHtml, routeHtml, supplyListHtml } from './parts.js';

const DUST_CLASS = { 좋음: 'good', 보통: 'normal', 나쁨: 'bad', 매우나쁨: 'worst' };

function greeting() {
  const h = kstNow().getUTCHours();
  if (h < 5) return '늦은 밤이에요';
  if (h < 11) return '좋은 아침이에요';
  if (h < 17) return '좋은 오후예요';
  return '오늘도 수고했어요';
}

function heroWeatherHtml(w, air) {
  if (!w) return '<div class="hero-wx-empty">날씨 정보를 받아 오는 중이에요.</div>';
  const temp = Number.isFinite(w.morningTemp) ? Math.round(w.morningTemp) : w.max !== null ? Math.round(w.max) : null;
  const desc = w.rain || w.sky || '';
  const chips = [];
  if (w.min !== null && w.max !== null) chips.push(`<span class="wx-chip">최저 ${Math.round(w.min)}° · 최고 ${Math.round(w.max)}°</span>`);
  chips.push(`<span class="wx-chip ${w.pop >= 60 ? 'rain' : ''}">☂ 강수 ${w.pop ?? 0}%</span>`);
  if (air) {
    chips.push(`<span class="wx-chip dust ${DUST_CLASS[air.pm10Grade] || ''}">미세 ${esc(air.pm10Grade)}</span>`);
    chips.push(`<span class="wx-chip dust ${DUST_CLASS[air.pm25Grade] || ''}">초미세 ${esc(air.pm25Grade)}</span>`);
  }
  return `
    <div class="hero-wx-main">
      <span class="hero-wx-emoji" aria-hidden="true">${weatherEmoji(w)}</span>
      ${temp !== null ? `<span class="hero-temp">${temp}°</span>` : ''}
      <span class="hero-wx-desc">${esc(desc)}${temp !== null ? '<small>아침 8시 기준</small>' : ''}</span>
    </div>
    <div class="wx-chips">${chips.join('')}</div>`;
}

function tipsFor(day) {
  const tips = [];
  const w = day.weather;
  if (w?.rain || (w?.pop ?? 0) >= 60) tips.push('☔ 우산 챙기기');
  if (w && w.min !== null && w.min <= 0) tips.push('🧤 두꺼운 외투·장갑');
  if (day.air && ['나쁨', '매우나쁨'].includes(day.air.pm10Grade)) tips.push('😷 마스크');
  return tips;
}

export function renderToday(root, { store }) {
  const { state } = store;
  const ymd = today();
  const data = toDayData(state);
  const day = buildDay(ymd, data);
  const tomorrow = buildDay(addDays(ymd, 1), data);
  const allergens = state.settings.allergens || [];

  const checked = day.supplies.filter((s) => s.checked).length;
  const supplyPct = day.supplies.length ? Math.round((checked / day.supplies.length) * 100) : 0;
  const scheduleCount = day.activities.length + day.family.length + (day.dismissal ? 1 : 0);
  const tips = tipsFor(day);
  const pendingCount = (state.suggestions || []).filter((x) => x.status === 'pending').length;

  const status = day.schoolDay
    ? '<span class="hero-pill">🏫 등교일</span>'
    : '<span class="hero-pill off">🌿 학교 안 가는 날</span>';
  const events = day.events.map((e) => `<span class="hero-pill event">📣 ${esc(e.name)}</span>`).join('');
  const offTomorrow = day.schoolDay && !tomorrow.schoolDay && tomorrow.events.find((e) => e.offDay);

  root.innerHTML = `
    <section class="hero2 ${day.schoolDay ? '' : 'is-off'}">
      <div class="hero2-top">
        <div>
          <div class="hero2-greet">${greeting()} 👋</div>
          <div class="hero2-date">${formatKo(ymd)}</div>
        </div>
        <div class="hero2-badges">${status}${events}</div>
      </div>
      <div class="hero2-wx">${heroWeatherHtml(day.weather, day.air)}</div>
      ${tips.length ? `<div class="hero2-tips">${tips.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      ${offTomorrow ? `<p class="hero2-notice">내일은 ${esc(offTomorrow.name)}이에요.</p>` : ''}
      ${day.note ? `<p class="hero2-notice">📝 ${esc(day.note)}</p>` : ''}
    </section>

    <section class="stat-row" aria-label="오늘 요약">
      <a class="stat" href="#/supplies/${day.ymd}">
        <span class="stat-icon" aria-hidden="true">🎒</span>
        <span class="stat-num">${day.supplies.length ? `${checked}/${day.supplies.length}` : '0'}</span>
        <span class="stat-label">준비물</span>
        ${day.supplies.length ? `<span class="stat-bar"><i style="width:${supplyPct}%"></i></span>` : ''}
      </a>
      <a class="stat ${day.dueSoon.length || day.overdue.length ? 'hot' : ''}" href="#/deadlines">
        <span class="stat-icon" aria-hidden="true">⏰</span>
        <span class="stat-num">${day.dueSoon.length + day.overdue.length}</span>
        <span class="stat-label">마감 임박</span>
      </a>
      <a class="stat" href="#/calendar">
        <span class="stat-icon" aria-hidden="true">🗓️</span>
        <span class="stat-num">${scheduleCount}</span>
        <span class="stat-label">오늘 일정</span>
      </a>
    </section>

    ${pendingCount ? `<a class="today-banner" href="#/deadlines"><span aria-hidden="true">🔔</span>
      <span>학교 앱 알림에서 챙길 일 <b>${pendingCount}건</b>을 찾았어요</span><span>확인 →</span></a>` : ''}

    ${day.overdue.length ? `<section class="card alert"><h3 class="sec-title">🚨 지난 마감 ${day.overdue.length}건</h3>
      <ul class="deadlines">${day.overdue.map((d) => deadlineRowHtml({ ...d, dday: diffDays(ymd, d.due) })).join('')}</ul>
      <a class="link" href="#/deadlines">마감함에서 정리하기 →</a></section>` : ''}

    <section class="card">
      <h3 class="sec-title"><span class="sec-icon route-ic" aria-hidden="true">🧭</span>${esc(CHILD_NAME)}이 동선</h3>
      ${routeHtml(day)}
      ${day.timetable.length ? `<div class="periods">${day.timetable.map((s, i) => `<span><b>${i + 1}</b>${esc(s)}</span>`).join('')}</div>` : ''}
    </section>

    ${day.family.length ? `<section class="card">
      <h3 class="sec-title"><span class="sec-icon fam-ic" aria-hidden="true">👨‍👩‍👧</span>가족 일정</h3>
      ${familyEventsHtml(day.family)}
    </section>` : ''}

    <section class="card">
      <div class="row-between">
        <h3 class="sec-title"><span class="sec-icon bag-ic" aria-hidden="true">🎒</span>챙길 준비물</h3>
        ${day.supplies.length ? `<span class="muted small">${checked}/${day.supplies.length} 완료</span>` : ''}
      </div>
      ${day.supplies.length ? `<div class="progress"><i style="width:${supplyPct}%"></i></div>` : ''}
      ${supplyListHtml(day)}
      <a class="link" href="#/supplies/${day.ymd}">준비물 추가 →</a>
    </section>

    ${day.dueSoon.length ? `<section class="card">
      <h3 class="sec-title"><span class="sec-icon due-ic" aria-hidden="true">⏰</span>다가오는 마감</h3>
      <ul class="deadlines">${day.dueSoon.map(deadlineRowHtml).join('')}</ul>
    </section>` : ''}

    <section class="card">
      <h3 class="sec-title"><span class="sec-icon meal-ic" aria-hidden="true">🍚</span>오늘 급식</h3>
      ${day.schoolDay ? mealHtml(day.meal, allergens, { chips: true }) : '<p class="muted">학교 안 가는 날이에요.</p>'}
    </section>

    <section class="card tomorrow">
      <h3 class="sec-title"><span class="sec-icon tmr-ic" aria-hidden="true">🌙</span>내일 미리 보기</h3>
      <div class="tmr-row">
        <span class="tmr-emoji" aria-hidden="true">${weatherEmoji(tomorrow.weather)}</span>
        <div class="tmr-body">
          <strong>${formatKo(tomorrow.ymd)}</strong>
          <span class="muted small">${tomorrow.schoolDay ? '등교일' : '학교 안 가는 날'}${tomorrow.weather && tomorrow.weather.min !== null ? ` · ${Math.round(tomorrow.weather.min)}~${Math.round(tomorrow.weather.max)}°` : ''}${tomorrow.supplies.length ? ` · 준비물 ${tomorrow.supplies.length}개` : ''}${tomorrow.family.length ? ` · 가족 일정 ${tomorrow.family.length}건` : ''}</span>
        </div>
        <a class="btn small" href="#/supplies/${tomorrow.ymd}">준비물</a>
      </div>
    </section>

    <a class="fab" href="#/add" aria-label="사진으로 등록">📷<span>사진으로 등록</span></a>
  `;
  bindSupplyChecks(root, store);
}
