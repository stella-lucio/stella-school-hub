import { WEEKDAY_KO } from '../../shared/date.js';
import { busy, confirmBox, esc, sheet, toast, won } from '../ui/dom.js';
import { KIND_LABEL } from './parts.js';

export function renderActivities(root, { store }) {
  const list = [...store.state.activities].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'afterschool' ? -1 : 1));
  const monthly = list.reduce((sum, a) => sum + (Number(a.fee) || 0), 0);

  root.innerHTML = `
    <section class="card">
      <div class="row-between"><h3>방과후 · 학원</h3><button class="btn primary" data-new>+ 추가</button></div>
      <p class="muted small">요일을 정해 두면 오늘 동선·주간 시간표·준비물에 자동으로 들어가요.${monthly ? ` 월 교육비 합계 ${won(monthly)}` : ''}</p>
    </section>
    ${list.length ? list.map((a) => `
      <section class="card activity">
        <button class="activity-main" data-edit="${a.id}">
          <div class="row-between"><strong>${esc(a.name)}</strong><span class="tag ${a.kind}">${KIND_LABEL[a.kind]}</span></div>
          <div>${(a.days || []).map((d) => WEEKDAY_KO[d]).join('·')} ${esc(a.start || '')}~${esc(a.end || '')}${a.place ? ` · ${esc(a.place)}` : ''}</div>
          <div class="muted small">${[
            a.pickup ? `픽업 ${esc(a.pickup)}` : '',
            a.shuttle ? '셔틀' : '',
            a.fee ? `${won(a.fee)}${a.payDay ? ` · 매월 ${esc(a.payDay)}일 결제` : ''}` : '',
            (a.supplies || []).length ? `준비물 ${esc(a.supplies.join(', '))}` : '',
          ].filter(Boolean).join(' · ')}</div>
        </button>
        ${a.phone ? `<a class="btn ghost small" href="tel:${esc(a.phone)}">📞 ${esc(a.phone)}</a>` : ''}
      </section>`).join('') : '<section class="card"><p class="muted">아직 등록한 방과후·학원이 없어요.</p></section>'}
  `;
  root.querySelector('[data-new]').addEventListener('click', () => editActivity(store, null));
  root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    editActivity(store, store.state.activities.find((a) => a.id === b.dataset.edit));
  }));
}

function editActivity(store, a) {
  const isNew = !a;
  const v = a || { kind: 'afterschool', name: '', days: [], start: '', end: '', place: '', pickup: '', supplies: [] };
  sheet(isNew ? '방과후·학원 추가' : `${v.name} 고치기`, `
    <form class="form" data-form>
      <fieldset class="chips"><legend>종류</legend>
        ${Object.entries(KIND_LABEL).map(([k, l]) => `<label class="chip"><input type="radio" name="kind" value="${k}" ${v.kind === k ? 'checked' : ''}>${l}</label>`).join('')}
      </fieldset>
      <label>이름<input name="name" required value="${esc(v.name)}" placeholder="예) 바이올린"></label>
      <fieldset class="chips"><legend>요일</legend>
        ${[1, 2, 3, 4, 5, 6].map((d) => `<label class="chip"><input type="checkbox" name="days" value="${d}" ${(v.days || []).includes(d) ? 'checked' : ''}>${WEEKDAY_KO[d]}</label>`).join('')}
      </fieldset>
      <div class="two">
        <label>시작<input type="time" name="start" required value="${esc(v.start)}"></label>
        <label>끝<input type="time" name="end" value="${esc(v.end || '')}"></label>
      </div>
      <label>장소<input name="place" value="${esc(v.place || '')}" placeholder="예) 음악실"></label>
      <label>픽업 담당<input name="pickup" value="${esc(v.pickup || '')}" placeholder="예) 엄마, 셔틀"></label>
      <label>준비물 (쉼표로 구분)<input name="supplies" value="${esc((v.supplies || []).join(', '))}" placeholder="예) 바이올린, 악보"></label>
      <details ${v.kind === 'academy' ? 'open' : ''}><summary>학원 정보</summary>
        <label class="inline"><input type="checkbox" name="shuttle" ${v.shuttle ? 'checked' : ''}> 셔틀 이용</label>
        <label>연락처<input name="phone" type="tel" value="${esc(v.phone || '')}"></label>
        <div class="two">
          <label>월 교육비(원)<input name="fee" type="number" min="0" step="1000" value="${esc(v.fee ?? '')}"></label>
          <label>결제일<input name="payDay" type="number" min="1" max="31" value="${esc(v.payDay ?? '')}"></label>
        </div>
      </details>
      <div class="row-between">
        ${isNew ? '<span></span>' : '<button class="btn danger" type="button" data-delete>삭제</button>'}
        <button class="btn primary" type="submit">저장</button>
      </div>
    </form>`, (body, close) => {
    body.querySelector('[data-form]').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const days = f.getAll('days').map(Number);
      if (!days.length) { toast('요일을 하나 이상 골라 주세요.'); return; }
      busy(e.submitter, async () => {
        await store.saveActivity({
          ...(a || {}),
          kind: String(f.get('kind')),
          name: String(f.get('name')).trim(),
          days,
          start: String(f.get('start')),
          end: String(f.get('end') || ''),
          place: String(f.get('place') || '').trim(),
          pickup: String(f.get('pickup') || '').trim(),
          supplies: String(f.get('supplies') || '').split(',').map((s) => s.trim()).filter(Boolean),
          shuttle: f.get('shuttle') === 'on',
          phone: String(f.get('phone') || '').trim(),
          fee: f.get('fee') ? Number(f.get('fee')) : null,
          payDay: f.get('payDay') ? Number(f.get('payDay')) : null,
        });
        toast('저장했어요.');
        close();
      });
    });
    body.querySelector('[data-delete]')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!(await confirmBox(`${a.name}을(를) 삭제할까요?`, { ok: '삭제', danger: true }))) return;
      busy(btn, async () => {
        await store.deleteActivity(a.id);
        toast('삭제했어요.');
        close();
      });
    });
  });
}
