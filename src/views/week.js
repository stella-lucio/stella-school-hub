import { addDays, formatKo, mondayOf } from '../../shared/date.js';
import { buildDay } from '../../shared/day.js';
import { toDayData } from '../store/state.js';
import { today } from '../lib/today.js';
import { esc } from '../ui/dom.js';
import { KIND_LABEL } from './parts.js';

let offsetWeeks = 0;

export function renderWeek(root, { store, rerender }) {
  const base = addDays(mondayOf(today()), offsetWeeks * 7);
  const data = toDayData(store.state);
  // 월~금은 항상, 토·일은 수업이 있을 때만 보여 줍니다.
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => buildDay(addDays(base, i), data))
    .filter((d) => (d.weekday !== 6 && d.weekday !== 0) || d.activities.length);
  const todayYmd = today();

  root.innerHTML = `
    <div class="week-nav">
      <button class="btn ghost" data-week="-1">← 지난주</button>
      <strong>${formatKo(base, { withWeekday: false })} 주</strong>
      <button class="btn ghost" data-week="1">다음 주 →</button>
    </div>
    ${days.map((d) => `
      <section class="card day ${d.ymd === todayYmd ? 'is-today' : ''} ${d.schoolDay ? '' : 'is-off'}">
        <div class="day-head">
          <strong>${formatKo(d.ymd)}</strong>
          ${d.events.map((e) => `<span class="pill ${e.offDay ? 'off' : 'event'}">${esc(e.name)}</span>`).join('')}
        </div>
        ${d.schoolDay ? `
          <div class="day-row"><span class="tag school">학교</span>
            <span>${d.timetable.length ? d.timetable.map((s, i) => `${i + 1}.${esc(s)}`).join(' ') : '시간표 정보 없음'}</span></div>
          ${d.dismissal ? `<div class="day-row"><span class="tag school">하교</span><span>${esc(d.dismissal)}</span></div>` : ''}
        ` : ''}
        ${d.activities.map((a) => `
          <div class="day-row"><span class="tag ${a.kind}">${KIND_LABEL[a.kind]}</span>
            <span>${esc(a.start)}~${esc(a.end || '')} ${esc(a.name)}${a.pickup ? ` <span class="muted small">픽업 ${esc(a.pickup)}</span>` : ''}</span></div>`).join('')}
        ${!d.schoolDay && !d.activities.length ? '<p class="muted small">일정 없음</p>' : ''}
      </section>`).join('')}
  `;
  root.querySelectorAll('[data-week]').forEach((b) => b.addEventListener('click', () => {
    offsetWeeks += Number(b.dataset.week);
    rerender();
  }));
}
