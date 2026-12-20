// 서윤이 모드: 큰 글씨로 오늘 시간표·급식·방과후·준비물만
import { addDays, formatKo } from '../../shared/date.js';
import { buildDay } from '../../shared/day.js';
import { weatherEmoji } from '../../shared/weather.js';
import { CHILD_NAME } from '../config.js';
import { toDayData } from '../store/state.js';
import { today } from '../lib/today.js';
import { esc } from '../ui/dom.js';
import { bindSupplyChecks, supplyListHtml } from './parts.js';

let showTomorrow = false;

function clothesTip(w) {
  if (!w || w.min === null) return '';
  if (w.rain) return '우산 챙기자!';
  if (w.min <= 0) return '패딩이랑 장갑 꼭!';
  if (w.min <= 8) return '따뜻한 겉옷 입자';
  if (w.max >= 28) return '시원하게 입고 물 많이 마시기';
  return '';
}

export function renderKid(root, { store, rerender }) {
  const t = today();
  const ymd = showTomorrow ? addDays(t, 1) : t;
  const day = buildDay(ymd, toDayData(store.state));
  const w = day.weather;
  const allDone = day.supplies.length && day.supplies.every((s) => s.checked);
  const dust = day.air?.pm10Grade;

  root.innerHTML = `
    <div class="kid">
      <div class="kid-switch">
        <button class="${showTomorrow ? '' : 'on'}" data-day="0">오늘</button>
        <button class="${showTomorrow ? 'on' : ''}" data-day="1">내일</button>
      </div>

      <section class="kid-card kid-hello">
        <div class="kid-emoji" aria-hidden="true">${weatherEmoji(w)}</div>
        <div>
          <div class="kid-date">${formatKo(ymd)}</div>
          <div class="kid-big">${showTomorrow ? '내일' : '오늘'}은 ${day.schoolDay ? '학교 가는 날!' : '학교 안 가는 날 🎉'}</div>
          ${w ? `<div>${w.min !== null ? `${Math.round(w.min)}도 ~ ${Math.round(w.max)}도` : ''} ${esc(clothesTip(w))}</div>` : ''}
          ${dust === '나쁨' || dust === '매우나쁨' ? '<div>😷 미세먼지 나빠요. 마스크!</div>' : ''}
          ${day.events.map((e) => `<div class="kid-event">📣 ${esc(e.name)}</div>`).join('')}
        </div>
      </section>

      ${day.schoolDay && day.timetable.length ? `
      <section class="kid-card">
        <h2>📚 시간표</h2>
        <ol class="kid-periods">${day.timetable.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        ${day.dismissal ? `<p class="kid-big">🏫 ${esc(day.dismissal)} 끝나요</p>` : ''}
      </section>` : day.dismissal ? `<section class="kid-card"><p class="kid-big">🏫 ${esc(day.dismissal)} 끝나요</p></section>` : ''}

      ${day.activities.length ? `
      <section class="kid-card">
        <h2>🎻 끝나고 가는 곳</h2>
        <ul class="kid-list">${day.activities.map((a) => `<li><b>${esc(a.start)}</b> ${esc(a.name)}${a.place ? ` <span class="muted">(${esc(a.place)})</span>` : ''}</li>`).join('')}</ul>
      </section>` : ''}

      <section class="kid-card ${allDone ? 'kid-done' : ''}">
        <h2>🎒 ${showTomorrow ? '내일' : '오늘'} 챙길 것</h2>
        ${supplyListHtml(day, { big: true })}
        ${allDone ? `<p class="kid-big">다 챙겼어! 최고야 ${esc(CHILD_NAME)} 👍</p>` : ''}
      </section>

      ${day.schoolDay && day.meal ? `
      <section class="kid-card">
        <h2>🍚 급식</h2>
        <ul class="kid-list">${day.meal.dishes.map((d) => `<li>${esc(d.name)}</li>`).join('')}</ul>
      </section>` : ''}
    </div>`;

  bindSupplyChecks(root, store);
  root.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
    showTomorrow = b.dataset.day === '1';
    rerender();
  }));
}

/** 저녁 알림을 누르고 들어오면 내일을 보여 줍니다. */
export function kidShowTomorrow(value) {
  showTomorrow = value;
}
