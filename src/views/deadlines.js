import { dashToYmd, diffDays, formatKo, ymdToDash } from '../../shared/date.js';
import { SOURCE_APPS } from '../config.js';
import { today } from '../lib/today.js';
import { busy, confirmBox, ddayLabel, esc, sheet, toast } from '../ui/dom.js';

export function renderDeadlines(root, { store }) {
  const t = today();
  const all = store.state.deadlines.map((d) => ({ ...d, dday: d.due ? diffDays(t, d.due) : null }));
  const open = all.filter((d) => !d.done).sort((a, b) => (a.dday ?? 999) - (b.dday ?? 999));
  const done = all.filter((d) => d.done).sort((a, b) => (b.due || '').localeCompare(a.due || ''));

  const row = (d) => `
    <li class="deadline ${d.done ? 'done' : d.dday !== null && d.dday < 0 ? 'late' : d.dday !== null && d.dday <= 1 ? 'soon' : ''}">
      <label class="dl-check"><input type="checkbox" data-done="${d.id}" ${d.done ? 'checked' : ''} aria-label="완료"></label>
      <button class="dl-main" data-edit="${d.id}">
        <span class="dday">${d.dday === null ? '날짜 없음' : ddayLabel(d.dday)}</span>
        <span class="dl-title">${esc(d.title)}</span>
        <span class="muted small">${[d.due ? formatKo(d.due) : '', d.sourceApp].filter(Boolean).map(esc).join(' · ')}</span>
      </button>
      ${d.link ? `<a class="icon-btn" href="${esc(d.link)}" target="_blank" rel="noopener" aria-label="원문 열기">↗</a>` : ''}
    </li>`;

  root.innerHTML = `
    <section class="card">
      <div class="row-between"><h3>마감함</h3><button class="btn primary" data-new>+ 추가</button></div>
      <p class="muted small">통신문 회신·방과후 신청·체험학습 서류를 마감 순서로 모아요. 사진으로 등록하면 자동으로 들어와요.</p>
    </section>
    <section class="card">
      ${open.length ? `<ul class="deadlines editable">${open.map(row).join('')}</ul>` : '<p class="muted">남은 마감이 없어요. 🎉</p>'}
    </section>
    ${done.length ? `<details class="card"><summary>완료 ${done.length}건</summary><ul class="deadlines editable">${done.map(row).join('')}</ul></details>` : ''}
    <a class="fab" href="#/add" aria-label="사진으로 등록">📷<span>사진으로 등록</span></a>
  `;

  root.querySelectorAll('[data-done]').forEach((el) => el.addEventListener('change', () => {
    busy(null, () => store.setDeadlineDone(el.dataset.done, el.checked));
  }));
  root.querySelector('[data-new]').addEventListener('click', () => editDeadline(store, null));
  root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    editDeadline(store, store.state.deadlines.find((d) => d.id === b.dataset.edit));
  }));
}

export function editDeadline(store, d) {
  const isNew = !d;
  const v = d || { title: '', due: '', sourceApp: '하이클래스', link: '' };
  sheet(isNew ? '마감 추가' : '마감 고치기', `
    <form class="form" data-form>
      <label>할 일<input name="title" required value="${esc(v.title)}" placeholder="예) 현장체험학습 동의서 제출"></label>
      <label>마감일<input type="date" name="due" value="${v.due ? ymdToDash(v.due) : ''}"></label>
      <fieldset class="chips"><legend>어디서 왔나요?</legend>
        ${SOURCE_APPS.map((s) => `<label class="chip"><input type="radio" name="sourceApp" value="${esc(s)}" ${v.sourceApp === s ? 'checked' : ''}>${esc(s)}</label>`).join('')}
      </fieldset>
      <label>원문 링크 (선택)<input name="link" type="url" value="${esc(v.link || '')}" placeholder="https://"></label>
      <div class="row-between">
        ${isNew ? '<span></span>' : '<button class="btn danger" type="button" data-delete>삭제</button>'}
        <button class="btn primary" type="submit">저장</button>
      </div>
    </form>`, (body, close) => {
    body.querySelector('[data-form]').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      busy(e.submitter, async () => {
        await store.saveDeadline({
          ...(d || {}),
          title: String(f.get('title')).trim(),
          due: dashToYmd(String(f.get('due') || '')),
          sourceApp: String(f.get('sourceApp') || ''),
          link: String(f.get('link') || '').trim(),
        });
        toast('저장했어요.');
        close();
      });
    });
    body.querySelector('[data-delete]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!(await confirmBox('이 마감을 삭제할까요?', { ok: '삭제', danger: true }))) return;
      busy(btn, async () => {
        await store.deleteDeadline(d.id);
        toast('삭제했어요.');
        close();
      });
    });
  });
}
