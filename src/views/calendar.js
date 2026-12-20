import { addDays, dashToYmd, formatKo, diffDays } from '../../shared/date.js';
import { today } from '../lib/today.js';
import { busy, esc, sheet, toast } from '../ui/dom.js';

export function renderCalendar(root, { store }) {
  const { state } = store;
  const t = today();
  const end = addDays(t, 120);
  const cal = state.feeds.calendar || {};
  const notes = state.calendarNotes || {};
  const dates = [...new Set([...Object.keys(cal), ...Object.keys(notes)])]
    .filter((d) => d >= t && d <= end).sort();
  const isParent = state.me?.role === 'parent';

  root.innerHTML = `
    <section class="card">
      <h3>학교 일정</h3>
      <p class="muted small">나이스 학사일정을 매일 받아 와요. 행사마다 준비물이나 참관 여부를 메모해 두세요.</p>
      ${isParent ? '<button class="btn" data-add-note>날짜에 메모 추가</button>' : ''}
    </section>
    ${dates.length ? `<section class="card"><ul class="events">${dates.map((d) => {
      const evs = cal[d] || [];
      const dd = diffDays(t, d);
      return `<li>
        <div class="ev-date"><strong>${formatKo(d)}</strong><span class="muted small">${dd === 0 ? '오늘' : `${dd}일 뒤`}</span></div>
        <div class="ev-body">
          ${evs.map((e) => `<span class="pill ${e.offDay ? 'off' : 'event'}">${esc(e.name)}${e.offDay ? ' · 등교 없음' : ''}</span>`).join('')}
          ${notes[d] ? `<p class="note">📝 ${esc(notes[d])}</p>` : ''}
          ${isParent ? `<button class="link" data-note="${d}">${notes[d] ? '메모 고치기' : '메모'}</button>` : ''}
        </div></li>`;
    }).join('')}</ul></section>`
    : '<section class="card"><p class="muted">앞으로 120일 안의 학사일정이 아직 없어요.</p></section>'}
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
  root.querySelectorAll('[data-note]').forEach((b) => b.addEventListener('click', () => openNote(b.dataset.note)));
}
