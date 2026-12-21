// 사진으로 등록: 사진 고르기(또는 공유받기) → 이름·반 가리기 → Gemini 분석 → 확인 후 저장
import { dashToYmd, ymdToDash } from '../../shared/date.js';
import { SOURCE_APPS } from '../config.js';
import { takePendingShare } from '../services/share.js';
import { today } from '../lib/today.js';
import { busy, confirmBox, esc, toast } from '../ui/dom.js';

const MAX_SIDE = 1600;

export function renderAdd(root, ctx) {
  const shared = takePendingShare();
  root.innerHTML = `
    <section class="card">
      <h3>사진으로 등록</h3>
      <ol class="steps"><li class="on">사진 고르기</li><li>이름 가리기</li><li>확인 후 저장</li></ol>
      <p class="muted small">하이클래스·e알리미 화면 캡처나 가정통신문 사진을 고르세요. 다른 앱에서 '공유하기 → 학교생활 허브'로 보내도 돼요.</p>
      <label class="btn primary file-btn">📷 사진 고르기
        <input type="file" accept="image/*,application/pdf" data-file hidden>
      </label>
    </section>
    <div data-stage></div>
  `;
  const stage = root.querySelector('[data-stage]');
  root.querySelector('[data-file]').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) startWith(file, stage, ctx);
  });
  if (shared) startWith(shared, stage, ctx);
}

function setStep(n) {
  document.querySelectorAll('.steps li').forEach((li, i) => li.classList.toggle('on', i <= n));
}

async function startWith(file, stage, ctx) {
  if (file.type === 'application/pdf') {
    stage.innerHTML = `
      <section class="card">
        <p><strong>${esc(file.name)}</strong> (PDF)</p>
        <p class="notice">PDF는 화면에서 가릴 수 없어요. 이름·반·연락처가 들어 있다면 캡처한 사진으로 보내 주세요.</p>
        <button class="btn primary" data-send>그래도 분석하기</button>
      </section>`;
    stage.querySelector('[data-send]').addEventListener('click', (e) => analyze(file, stage, ctx, e.target));
    return;
  }
  setStep(1);
  const img = await loadImage(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  stage.innerHTML = `
    <section class="card">
      <h3>이름·반·연락처 가리기</h3>
      <p class="muted small">손가락으로 끌어서 가릴 부분에 검은 상자를 그리세요. 가린 사진만 Gemini로 보내고, 원본은 저장하지 않아요.</p>
      <div class="mask-wrap"><canvas data-canvas width="${w}" height="${h}"></canvas></div>
      <div class="row-between">
        <button class="btn ghost" data-undo>되돌리기</button>
        <button class="btn primary" data-send>가린 사진 분석하기</button>
      </div>
    </section>`;
  const canvas = stage.querySelector('[data-canvas]');
  const g = canvas.getContext('2d');
  const boxes = [];
  let drag = null;

  const draw = () => {
    g.drawImage(img, 0, 0, w, h);
    g.fillStyle = '#000';
    for (const b of boxes) g.fillRect(b.x, b.y, b.w, b.h);
    if (drag) {
      g.fillStyle = 'rgba(0,0,0,.6)';
      g.fillRect(drag.x, drag.y, drag.w, drag.h);
    }
  };
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = point(e);
    drag = { sx: p.x, sy: p.y, x: p.x, y: p.y, w: 0, h: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = point(e);
    Object.assign(drag, { x: Math.min(drag.sx, p.x), y: Math.min(drag.sy, p.y), w: Math.abs(p.x - drag.sx), h: Math.abs(p.y - drag.sy) });
    draw();
  });
  canvas.addEventListener('pointerup', () => {
    if (drag && drag.w > 4 && drag.h > 4) boxes.push({ x: drag.x, y: drag.y, w: drag.w, h: drag.h });
    drag = null;
    draw();
  });
  stage.querySelector('[data-undo]').addEventListener('click', () => { boxes.pop(); draw(); });
  stage.querySelector('[data-send]').addEventListener('click', async (e) => {
    const sendBtn = e.currentTarget;
    if (!boxes.length && !(await confirmBox('가린 부분이 없어요. 이름·반이 안 보이는 사진이면 그대로 보낼까요?', { ok: '그대로 보내기' }))) return;
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    analyze(blob, stage, ctx, sendBtn);
  });
  draw();
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => reject(new Error('사진을 열 수 없어요.'));
    img.src = url;
  });
}

async function analyze(blob, stage, ctx, button) {
  const t = today();
  const result = await busy(button, async () => {
    button.textContent = '분석 중…';
    const { analyzeDemo, analyzeNotice } = await import('../services/analyze.js');
    return ctx.store.demo ? analyzeDemo(t) : analyzeNotice(blob, t);
  });
  button.textContent = '다시 분석하기';
  if (result) showResult(result, stage, ctx);
}

function showResult(result, stage, { store, navigate }) {
  setStep(2);
  const empty = !result.supplies.length && !result.deadlines.length && !result.events.length;
  stage.innerHTML = `
    <section class="card">
      <h3>이렇게 읽었어요</h3>
      ${result.summary ? `<p>${esc(result.summary)}</p>` : ''}
      ${empty ? '<p class="muted">챙길 내용을 찾지 못했어요. 다른 사진으로 다시 해 보세요.</p>' : ''}
      <form class="form" data-confirm>
        ${result.supplies.length ? `<h4>준비물</h4>${result.supplies.map((s, i) => `
          <div class="confirm-row">
            <input type="checkbox" name="s${i}" checked aria-label="${esc(s.name)} 저장">
            <input name="sname${i}" value="${esc(s.name)}" aria-label="준비물 이름">
            <input type="date" name="sdate${i}" value="${ymdToDash(s.date)}" aria-label="챙길 날짜">
          </div>`).join('')}` : ''}
        ${result.deadlines.length ? `<h4>마감</h4>${result.deadlines.map((d, i) => `
          <div class="confirm-row">
            <input type="checkbox" name="d${i}" checked aria-label="${esc(d.title)} 저장">
            <input name="dtitle${i}" value="${esc(d.title)}" aria-label="할 일">
            <input type="date" name="ddue${i}" value="${d.due ? ymdToDash(d.due) : ''}" aria-label="마감일">
          </div>`).join('')}` : ''}
        ${result.events.length ? `<h4>일정 메모</h4>${result.events.map((ev, i) => `
          <div class="confirm-row">
            <input type="checkbox" name="e${i}" checked aria-label="${esc(ev.title)} 저장">
            <input name="etitle${i}" value="${esc(ev.title)}" aria-label="일정">
            <input type="date" name="edate${i}" value="${ymdToDash(ev.date)}" aria-label="날짜">
          </div>`).join('')}` : ''}
        ${empty ? '' : `
          <fieldset class="chips"><legend>어디서 왔나요?</legend>
            ${SOURCE_APPS.map((s, i) => `<label class="chip"><input type="radio" name="source" value="${esc(s)}" ${i === 0 ? 'checked' : ''}>${esc(s)}</label>`).join('')}
          </fieldset>
          <p class="muted small">날짜가 맞는지 확인한 뒤 저장하세요.</p>
          <button class="btn primary" type="submit">저장</button>`}
      </form>
    </section>`;

  stage.querySelector('[data-confirm]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const source = String(f.get('source') || '');
    busy(e.submitter, async () => {
      const byDate = {};
      result.supplies.forEach((_, i) => {
        if (!f.get(`s${i}`)) return;
        const date = dashToYmd(String(f.get(`sdate${i}`) || ''));
        const name = String(f.get(`sname${i}`) || '').trim();
        if (date && name) (byDate[date] ||= []).push(name);
      });
      for (const [date, names] of Object.entries(byDate)) await store.addSupplies(date, names, source);

      let deadlines = 0;
      for (const [i] of result.deadlines.entries()) {
        if (!f.get(`d${i}`)) continue;
        const title = String(f.get(`dtitle${i}`) || '').trim();
        if (!title) continue;
        await store.saveDeadline({ title, due: dashToYmd(String(f.get(`ddue${i}`) || '')), sourceApp: source, link: '' });
        deadlines += 1;
      }
      for (const [i] of result.events.entries()) {
        if (!f.get(`e${i}`)) continue;
        const date = dashToYmd(String(f.get(`edate${i}`) || ''));
        const title = String(f.get(`etitle${i}`) || '').trim();
        if (!date || !title) continue;
        const prev = store.state.calendarNotes[date];
        await store.saveCalendarNote(date, prev ? `${prev} / ${title}` : title);
      }
      await store.logInbox({ source, summary: result.summary, result });
      const supplyCount = Object.values(byDate).flat().length;
      toast(`준비물 ${supplyCount}개, 마감 ${deadlines}개를 저장했어요.`);
      navigate(supplyCount && !deadlines ? `#/supplies/${Object.keys(byDate)[0]}` : '#/today');
    });
  });
}

