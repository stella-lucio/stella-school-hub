// 특정 날짜 준비물 보기·추가 (저녁 알림을 누르면 여기로 옵니다)
import { addDays, formatKo } from '../../shared/date.js';
import { buildDay } from '../../shared/day.js';
import { toDayData } from '../store/state.js';
import { today } from '../lib/today.js';
import { busy, esc, toast } from '../ui/dom.js';
import { bindSupplyChecks, supplyListHtml } from './parts.js';

export function renderSupplies(root, { store, params }) {
  const ymd = /^\d{8}$/.test(params[0] || '') ? params[0] : addDays(today(), 1);
  const day = buildDay(ymd, toDayData(store.state));
  const isParent = store.state.me?.role === 'parent';
  const manual = store.state.supplies[ymd]?.items || [];
  const done = day.supplies.filter((s) => s.checked).length;

  root.innerHTML = `
    <section class="card">
      <div class="row-between">
        <a class="btn ghost" href="#/supplies/${addDays(ymd, -1)}">←</a>
        <h3>${formatKo(ymd)} 준비물</h3>
        <a class="btn ghost" href="#/supplies/${addDays(ymd, 1)}">→</a>
      </div>
      ${day.supplies.length ? `<p class="muted small">${done}/${day.supplies.length} 챙김</p>` : ''}
      ${supplyListHtml(day)}
    </section>
    ${isParent ? `<section class="card">
      <form class="form inline-form" data-add>
        <input name="name" placeholder="준비물 추가 (예: 줄넘기)" required>
        <button class="btn primary" type="submit">추가</button>
      </form>
      ${manual.length ? `<ul class="removable">${manual.map((m) => `<li>${esc(m.name)} <span class="muted small">${esc(m.source || '')}</span>
        <button class="icon-btn" data-remove="${esc(m.id)}" aria-label="${esc(m.name)} 삭제">✕</button></li>`).join('')}</ul>` : ''}
      <p class="muted small">방과후·학원 준비물은 '학원' 탭에서 요일별로 정해 두면 자동으로 들어가요.</p>
    </section>` : ''}
  `;
  bindSupplyChecks(root, store);
  root.querySelector('[data-add]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = String(new FormData(e.target).get('name')).trim();
    if (!name) return;
    busy(e.submitter, async () => {
      await store.addSupplies(ymd, [name], '직접 입력');
      toast(`${name} 추가`);
    });
  });
  root.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => {
    const item = manual.find((m) => m.id === b.dataset.remove);
    busy(b, () => store.removeSupply(ymd, item));
  }));
}
