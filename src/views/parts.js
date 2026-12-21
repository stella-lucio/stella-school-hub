// 여러 화면에서 같이 쓰는 조각
import { ALLERGENS } from '../../shared/neis.js';
import { weatherEmoji, weatherLine } from '../../shared/weather.js';
import { ddayLabel, esc } from '../ui/dom.js';

export function mealHtml(meal, highlight = [], { chips = false } = {}) {
  if (!meal) return '<p class="muted">급식 정보가 없어요.</p>';
  if (chips) {
    const items = meal.dishes.map((d) => {
      const hit = d.allergens.filter((a) => highlight.includes(a));
      return `<li class="${hit.length ? 'warn' : ''}">${esc(d.name)}${hit.length ? ` <small>⚠ ${esc(hit.map((a) => ALLERGENS[a]).join('·'))}</small>` : ''}</li>`;
    }).join('');
    return `<ul class="meal-chips">${items}</ul>${meal.kcal ? `<p class="muted small">${esc(meal.kcal)}</p>` : ''}`;
  }
  const items = meal.dishes.map((d) => {
    const hit = d.allergens.filter((a) => highlight.includes(a));
    const title = d.allergens.length ? d.allergens.map((a) => ALLERGENS[a]).join(', ') : '';
    return `<li class="${hit.length ? 'warn' : ''}" title="${esc(title)}">${esc(d.name)}${
      hit.length ? ` <span class="badge warn">${esc(hit.map((a) => ALLERGENS[a]).join('·'))}</span>` : ''}</li>`;
  }).join('');
  return `<ul class="meal">${items}</ul>${meal.kcal ? `<p class="muted small">${esc(meal.kcal)}</p>` : ''}`;
}

export function weatherHtml(day, air) {
  return `<span class="wx-emoji" aria-hidden="true">${weatherEmoji(day)}</span><span>${esc(weatherLine(day, air))}</span>`;
}

export function supplyListHtml(day, { big = false } = {}) {
  if (!day.supplies.length) return '<p class="muted">챙길 준비물이 없어요.</p>';
  return `<ul class="checklist ${big ? 'big' : ''}">${day.supplies.map((s) => `
    <li>
      <label>
        <input type="checkbox" data-supply="${esc(s.key)}" data-ymd="${day.ymd}" ${s.checked ? 'checked' : ''}>
        <span class="check-name">${esc(s.name)}</span>
        ${s.source && !big ? `<span class="muted small">${esc(s.source)}</span>` : ''}
      </label>
    </li>`).join('')}</ul>`;
}

/** 준비물 체크박스 연결 */
export function bindSupplyChecks(root, store) {
  root.querySelectorAll('input[data-supply]').forEach((el) => {
    el.addEventListener('change', () => {
      store.setSupplyChecked(el.dataset.ymd, el.dataset.supply, el.checked).catch((err) => {
        console.error(err);
        el.checked = !el.checked;
      });
    });
  });
}

export function deadlineRowHtml(d) {
  const cls = d.dday < 0 ? 'late' : d.dday <= 1 ? 'soon' : '';
  return `<li class="deadline ${cls}">
    <span class="dday">${ddayLabel(d.dday)}</span>
    <span class="dl-title">${esc(d.title)}</span>
    ${d.sourceApp ? `<span class="muted small">${esc(d.sourceApp)}</span>` : ''}
  </li>`;
}

export const KIND_LABEL = { afterschool: '방과후', academy: '학원' };

export function routeHtml(day) {
  const rows = [];
  if (day.dismissal) rows.push({ time: day.dismissal, label: '하교', sub: '' , kind: 'school' });
  for (const a of day.activities) {
    rows.push({
      time: a.start,
      label: a.name,
      sub: [a.end ? `~${a.end}` : '', a.place, a.pickup ? `픽업 ${a.pickup}` : ''].filter(Boolean).join(' · '),
      kind: a.kind,
    });
  }
  if (!rows.length) return '<p class="muted">오늘은 정해진 일정이 없어요.</p>';
  return `<ol class="route">${rows.map((r) => `
    <li class="route-${r.kind}">
      <span class="route-time">${esc(r.time)}</span>
      <span class="route-label">${esc(r.label)}${r.kind !== 'school' ? ` <span class="badge">${KIND_LABEL[r.kind] || ''}</span>` : ''}</span>
      ${r.sub ? `<span class="route-sub muted small">${esc(r.sub)}</span>` : ''}
    </li>`).join('')}</ol>`;
}

/** 가족 캘린더 일정 목록 (Google 캘린더에서 가져옴) */
export function familyEventsHtml(list) {
  return `<ul class="family-events">${list.map((e) => `
    <li>
      <span class="fe-time">${e.allDay ? '종일' : esc(e.time)}${!e.allDay && e.end ? `<small>~${esc(e.end)}</small>` : ''}</span>
      <span class="fe-body"><span class="fe-title">${esc(e.title)}</span>${e.place ? `<span class="muted small">📍 ${esc(e.place)}</span>` : ''}</span>
      ${e.cal ? `<span class="fe-cal">${esc(e.cal)}</span>` : ''}
    </li>`).join('')}</ul>`;
}
