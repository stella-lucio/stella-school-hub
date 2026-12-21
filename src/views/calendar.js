import { addDays, dashToYmd, formatKo, diffDays } from '../../shared/date.js';
import { today } from '../lib/today.js';
import { busy, esc, sheet, toast } from '../ui/dom.js';
import { familyEventsHtml } from './parts.js';

export function renderCalendar(root, { store }) {
  const { state } = store;
  const t = today();
  const end = addDays(t, 120);
  const cal = state.feeds.calendar || {};
  const notes = state.calendarNotes || {};
  const fam = state.feeds.familyCalendar || {};
  const hasFamily = Object.keys(fam).length > 0;
  const filter = renderCalendar.filter || 'all';
  const show = { school: filter !== 'family', family: filter !== 'school' };
  const keys = [
    ...(show.school ? [...Object.keys(cal), ...Object.keys(notes)] : []),
    ...(show.family ? Object.keys(fam) : []),
  ];
  const dates = [...new Set(keys)]
    .filter((d) => d >= t && d <= end).sort();
  const isParent = state.me?.role === 'parent';

  root.innerHTML = `
    <section class="card">
      <h3>학교 · 가족 일정</h3>
      <p class="muted small">나이스 학사일정은 매일, 가족 Google 캘린더는 매시간 받아 와요. 행사마다 준비물이나 참관 여부를 메모해 두세요.</p>
      ${hasFamily ? `<div class="seg" role="group" aria-label="일정 보기">
        ${[['all', '전체'], ['school', '학교'], ['family', '가족']].map(([k, label]) => `<button class="${filter === k ? 'on' : ''}" data-filter="${k}">${label}</button>`).join('')}
      </div>` : ''}
      ${isParent ? '<button class="btn" data-add-note>날짜에 메모 추가</button>' : ''}
    </section>
    ${dates.length ? `<section class="card"><ul class="events">${dates.map((d) => {
      const evs = show.school ? cal[d] || [] : [];
      const fevs = show.family ? fam[d] || [] : [];
      const dd = diffDays(t, d);
      return `<li>
        <div class="ev-date"><strong>${formatKo(d)}</strong><span class="muted small">${dd === 0 ? '오늘' : `${dd}일 뒤`}</span></div>
        <div class="ev-body">
          ${evs.map((e) => `<span class="pill ${e.offDay ? 'off' : 'event'}">${esc(e.name)}${e.offDay ? ' · 등교 없음' : ''}</span>`).join('')}
          ${fevs.length ? familyEventsHtml(fevs) : ''}
          ${show.school && notes[d] ? `<p class="note">📝 ${esc(notes[d])}</p>` : ''}
          ${isParent && show.school ? `<button class="link" data-note="${d}">${notes[d] ? '메모 고치기' : '메모'}</button>` : ''}
        </div></li>`;
    }).join('')}</ul></section>`
    : '<section class="card"><p class="muted">앞으로 120일 안의 일정이 아직 없어요.</p></section>'}
  `;

  const openNote = (ymd) => {
    sheet(ymd ? `${formatKo(ymd)} 메모` : '메모 추가', `
      <form class="form" data-form>
        ${ymd ? '' : '<label>날짜<input type="date" name="date" required></label>'}
        <label>메모<textarea name="text" rows="3" placeholder="예) 도시락, 돗자리, 물병">${esc(ymd ? notes[ymd] || '' : '')}</textarea></label>
        <button class="btn primary" type="submit">저장</button>
      </form>`, (body, close) => {
      body.querySelector('[data-form]').addEventListener('submit', (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const target = ymd || dashToYmd(f.get('date'));
        busy(e.submitter, async () => {
          await store.saveCalendarNote(target, String(f.get('text') || ''));
          toast('메모를 저장했어요.');
          close();
        });
      });
    });
  };
  root.querySelector('[data-add-note]')?.addEventListener('click', () => openNote(null));
  root.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => {
    renderCalendar.filter = b.dataset.filter;
    renderCalendar(root, { store });
  }));
  root.querySelectorAll('[data-note]').forEach((b) => b.addEventListener('click', () => openNote(b.dataset.note)));
}
