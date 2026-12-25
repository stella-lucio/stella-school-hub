import { WEEKDAY_KO, formatKo } from '../../shared/date.js';
import { activitySchedule } from '../../shared/day.js';
import { today } from '../lib/today.js';
import { busy, confirmBox, esc, sheet, toast, won } from '../ui/dom.js';
import { KIND_LABEL } from './parts.js';

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월 … 토, 일
const toDash = (ymd) => (ymd ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}` : '');
const fromDash = (v) => (v ? String(v).replaceAll('-', '') : '');

/** '월·수 15:00~16:00 · 금 16:30~17:30' 처럼 같은 시간끼리 묶어서 보여 줍니다. */
export function scheduleText(a) {
  const sched = activitySchedule(a);
  const groups = [];
  for (const d of WEEK_ORDER) {
    const s = sched[d];
    if (!s) continue;
    const time = `${s.start || ''}${s.end ? `~${s.end}` : ''}`;
    const g = groups.find((x) => x.time === time);
    if (g) g.days.push(d);
    else groups.push({ time, days: [d] });
  }
  return groups.map((g) => `${g.days.map((d) => WEEKDAY_KO[d]).join('·')} ${g.time}`).join(' · ');
}

function periodText(a) {
  const short = (ymd) => formatKo(ymd, { withWeekday: false });
  if (a.startDate && a.endDate) return `${short(a.startDate)}~${short(a.endDate)}`;
  if (a.startDate) return `${short(a.startDate)}부터`;
  if (a.endDate) return `${short(a.endDate)}까지`;
  return '';
}

function phase(a, ymd) {
  if (a.endDate && a.endDate < ymd) return 'ended';
  if (a.startDate && a.startDate > ymd) return 'upcoming';
  return 'active';
}

function cardHtml(a, ymd) {
  const p = phase(a, ymd);
  const period = periodText(a);
  return `
    <section class="card activity ${p}">
      <button class="activity-main" data-edit="${a.id}">
        <div class="row-between"><strong>${esc(a.name)}</strong>
          <span>${p === 'ended' ? '<span class="tag off">종료</span> ' : p === 'upcoming' ? '<span class="tag soon">시작 전</span> ' : ''}<span class="tag ${a.kind}">${KIND_LABEL[a.kind]}</span></span>
        </div>
        <div class="act-sched">${esc(scheduleText(a))}${a.place ? ` · ${esc(a.place)}` : ''}</div>
        ${period || (a.kind === 'academy' && a.skipHolidays === false) ? `<div class="muted small">${[
          period ? `📅 ${esc(period)}` : '',
          a.kind === 'academy' && a.skipHolidays === false ? '공휴일에도 수업' : '',
        ].filter(Boolean).join(' · ')}</div>` : ''}
        <div class="muted small">${[
          a.pickup ? `픽업 ${esc(a.pickup)}` : '',
          a.shuttle ? '셔틀' : '',
          a.fee ? `${won(a.fee)}${a.payDay ? ` · 매월 ${esc(a.payDay)}일 결제` : ''}` : '',
          (a.supplies || []).length ? `준비물 ${esc(a.supplies.join(', '))}` : '',
        ].filter(Boolean).join(' · ')}</div>
      </button>
      ${a.phone ? `<a class="btn ghost small" href="tel:${esc(a.phone)}">📞 ${esc(a.phone)}</a>` : ''}
    </section>`;
}

export function renderActivities(root, { store }) {
  const ymd = today();
  const byKind = (a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'afterschool' ? -1 : 1);
  const all = [...store.state.activities];
  const current = all.filter((a) => phase(a, ymd) !== 'ended').sort(byKind);
  const ended = all.filter((a) => phase(a, ymd) === 'ended').sort(byKind);
  const monthly = current.filter((a) => phase(a, ymd) === 'active').reduce((sum, a) => sum + (Number(a.fee) || 0), 0);

  root.innerHTML = `
    <section class="card">
      <div class="row-between"><h3>방과후 · 학원</h3><button class="btn primary" data-new>+ 추가</button></div>
      <p class="muted small">요일·시간·기간을 정해 두면 오늘 동선·주간 시간표·준비물에 자동으로 들어가요. 방과후는 학교 쉬는 날, 학원은 공휴일에 빠져요.${monthly ? ` 이번 달 교육비 합계 ${won(monthly)}` : ''}</p>
    </section>
    ${current.length ? current.map((a) => cardHtml(a, ymd)).join('') : '<section class="card"><p class="muted">아직 등록한 방과후·학원이 없어요.</p></section>'}
    ${ended.length ? `<details class="card"><summary>끝난 수업 ${ended.length}개</summary>${ended.map((a) => cardHtml(a, ymd)).join('')}</details>` : ''}
  `;
  root.querySelector('[data-new]').addEventListener('click', () => editActivity(store, null));
  root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    editActivity(store, store.state.activities.find((a) => a.id === b.dataset.edit));
  }));
}

function editActivity(store, a) {
  const isNew = !a;
  const v = a || { kind: 'afterschool', name: '', place: '', pickup: '', supplies: [] };
  const sched = a ? activitySchedule(a) : {};
  const times = Object.values(sched);
  const sameTime = times.every((t) => t.start === times[0]?.start && t.end === times[0]?.end);
  const first = times[0] || { start: '', end: '' };

  sheet(isNew ? '방과후·학원 추가' : `${v.name} 고치기`, `
    <form class="form" data-form>
      <fieldset class="chips"><legend>종류</legend>
        ${Object.entries(KIND_LABEL).map(([k, l]) => `<label class="chip"><input type="radio" name="kind" value="${k}" ${v.kind === k ? 'checked' : ''}>${l}</label>`).join('')}
      </fieldset>
      <label>이름<input name="name" required value="${esc(v.name)}" placeholder="예) 바이올린"></label>
      <fieldset class="chips"><legend>요일</legend>
        ${WEEK_ORDER.map((d) => `<label class="chip"><input type="checkbox" name="days" value="${d}" ${sched[d] ? 'checked' : ''}>${WEEKDAY_KO[d]}</label>`).join('')}
      </fieldset>
      <label class="inline"><input type="checkbox" name="perDay" ${sameTime ? '' : 'checked'}> 요일마다 시간이 달라요</label>
      <div class="two" data-common>
        <label>시작<input type="time" name="start" value="${esc(first.start)}"></label>
        <label>끝<input type="time" name="end" value="${esc(first.end || '')}"></label>
      </div>
      <div class="per-day" data-perday></div>
      <fieldset class="period"><legend>기간 <span class="muted small">(비워 두면 계속)</span></legend>
        <div class="two">
          <label>시작일<input type="date" name="startDate" value="${esc(toDash(v.startDate))}"></label>
          <label>종료일<input type="date" name="endDate" value="${esc(toDash(v.endDate))}"></label>
        </div>
      </fieldset>
      <label class="inline" data-holiday><input type="checkbox" name="skipHolidays" ${v.skipHolidays === false ? '' : 'checked'}> 공휴일에는 쉬어요</label>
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
    const form = body.querySelector('[data-form]');
    const perDayBox = form.querySelector('[data-perday]');
    const draft = { ...sched }; // 요일별 입력값을 화면을 다시 그려도 유지

    const checkedDays = () => WEEK_ORDER.filter((d) => form.querySelector(`input[name=days][value="${d}"]`).checked);
    const saveDraft = () => perDayBox.querySelectorAll('[data-day]').forEach((row) => {
      draft[row.dataset.day] = { start: row.querySelector('[name=dstart]').value, end: row.querySelector('[name=dend]').value };
    });
    const refresh = () => {
      saveDraft();
      const perDay = form.perDay.checked;
      form.querySelector('[data-common]').hidden = perDay;
      form.start.required = !perDay;
      const days = checkedDays();
      perDayBox.hidden = !perDay;
      perDayBox.innerHTML = perDay ? (days.length ? days.map((d) => {
        const t = draft[d] || { start: form.start.value, end: form.end.value };
        return `<div class="per-day-row" data-day="${d}"><b>${WEEKDAY_KO[d]}</b>
          <input type="time" name="dstart" required value="${esc(t.start || '')}" aria-label="${WEEKDAY_KO[d]}요일 시작">
          <span>~</span>
          <input type="time" name="dend" value="${esc(t.end || '')}" aria-label="${WEEKDAY_KO[d]}요일 끝"></div>`;
      }).join('') : '<p class="muted small">요일을 먼저 골라 주세요.</p>') : '';
      form.querySelector('[data-holiday]').hidden = form.querySelector('input[name=kind]:checked')?.value !== 'academy';
    };
    form.addEventListener('change', (e) => {
      if (['days', 'perDay', 'kind'].includes(e.target.name)) refresh();
    });
    refresh();

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      saveDraft();
      const f = new FormData(form);
      const days = checkedDays();
      if (!days.length) { toast('요일을 하나 이상 골라 주세요.'); return; }
      const perDay = f.get('perDay') === 'on';
      const schedule = {};
      for (const d of days) {
        schedule[d] = perDay
          ? { start: draft[d]?.start || '', end: draft[d]?.end || '' }
          : { start: String(f.get('start')), end: String(f.get('end') || '') };
      }
      const startDate = fromDash(f.get('startDate'));
      const endDate = fromDash(f.get('endDate'));
      if (startDate && endDate && endDate < startDate) { toast('종료일이 시작일보다 빨라요.'); return; }
      const kind = String(f.get('kind'));
      busy(e.submitter, async () => {
        const { days: _d, start: _s, end: _e, ...rest } = a || {}; // 예전 형식 필드는 지웁니다
        await store.saveActivity({
          ...rest,
          kind,
          name: String(f.get('name')).trim(),
          schedule,
          startDate: startDate || null,
          endDate: endDate || null,
          skipHolidays: kind === 'academy' ? f.get('skipHolidays') === 'on' : true,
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
