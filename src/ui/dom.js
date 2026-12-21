// 작은 화면 도우미: HTML 이스케이프, 토스트, 확인 창

export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function $$(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

let toastTimer;
export function toast(message) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

/** 바닥에서 올라오는 시트. content는 HTML 문자열, onMount(root, close) */
export function sheet(title, content, onMount) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-backdrop';
  wrap.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="닫기">✕</button></div>
      <div class="sheet-body">${content}</div>
    </div>`;
  const close = () => wrap.remove();
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || e.target.closest('[data-close]')) close();
  });
  document.body.append(wrap);
  onMount?.(wrap.querySelector('.sheet-body'), close);
  wrap.querySelector('input, select, textarea, button')?.focus();
  return close;
}

/**
 * 앱 스타일 확인 창. 확인을 누르면 true, 취소·바깥 누름·뒤로 가기면 false.
 * @param {string} message
 * @param {{ title?: string, ok?: string, cancel?: string, danger?: boolean }} [opts]
 */
export function confirmBox(message, { title = '', ok = '확인', cancel = '취소', danger = false } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'dialog-backdrop';
    wrap.innerHTML = `
      <div class="dialog" role="alertdialog" aria-modal="true" aria-label="${esc(title || message)}">
        ${title ? `<h2>${esc(title)}</h2>` : ''}
        <p>${esc(message)}</p>
        <div class="dialog-actions">
          <button class="btn" data-cancel>${esc(cancel)}</button>
          <button class="btn ${danger ? 'danger-fill' : 'primary'}" data-ok>${esc(ok)}</button>
        </div>
      </div>`;
    const done = (value) => {
      wrap.remove();
      resolve(value);
    };
    wrap.dismiss = () => done(false); // 뒤로 가기 버튼이 호출
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap || e.target.closest('[data-cancel]')) done(false);
      else if (e.target.closest('[data-ok]')) done(true);
    });
    document.body.append(wrap);
    wrap.querySelector('[data-ok]').focus();
  });
}

/** 열려 있는 확인 창이나 아래에서 올라온 시트를 닫습니다. 닫은 게 있으면 true. */
export function closeTopLayer() {
  const dialog = [...document.querySelectorAll('.dialog-backdrop')].pop();
  if (dialog) {
    dialog.dismiss?.();
    return true;
  }
  const sheetEl = [...document.querySelectorAll('.sheet-backdrop')].pop();
  if (sheetEl) {
    sheetEl.remove();
    return true;
  }
  return false;
}

/** 비동기 작업 중 버튼 잠그기 + 실패 시 토스트 */
export async function busy(button, task) {
  if (button) button.disabled = true;
  try {
    return await task();
  } catch (err) {
    console.error(err);
    toast(err?.message ? `실패: ${err.message}` : '실패했어요. 다시 시도해 주세요.');
    return undefined;
  } finally {
    if (button) button.disabled = false;
  }
}

export function ddayLabel(dday) {
  if (dday === 0) return '오늘';
  if (dday < 0) return `${-dday}일 지남`;
  return `D-${dday}`;
}

export function won(n) {
  return Number.isFinite(Number(n)) && n !== '' ? `${Number(n).toLocaleString('ko-KR')}원` : '';
}
