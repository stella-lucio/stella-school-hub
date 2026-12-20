import { formatKo } from '../../shared/date.js';
import { ALLERGENS } from '../../shared/neis.js';
import { today } from '../lib/today.js';
import { esc } from '../ui/dom.js';
import { mealHtml } from './parts.js';

export function renderMeals(root, { store }) {
  const meals = store.state.feeds.meals || {};
  const highlight = store.state.settings.allergens || [];
  const t = today();
  const dates = Object.keys(meals).filter((d) => d >= t).sort().slice(0, 25);

  root.innerHTML = `
    <section class="card">
      <h3>급식표</h3>
      <p class="muted small">${highlight.length
        ? `강조하는 알레르기: ${esc(highlight.map((a) => ALLERGENS[a]).join(', '))} (설정에서 바꿀 수 있어요)`
        : '설정에서 알레르기 번호를 고르면 해당 메뉴를 강조해요.'}</p>
    </section>
    ${dates.length ? dates.map((d) => `
      <section class="card ${d === t ? 'is-today' : ''}">
        <h4>${formatKo(d)}${d === t ? ' <span class="pill ok">오늘</span>' : ''}</h4>
        ${mealHtml(meals[d], highlight)}
      </section>`).join('') : '<section class="card"><p class="muted">아직 받은 급식 정보가 없어요. 수집기가 매일 새벽 5시에 받아 와요.</p></section>'}
  `;
}
