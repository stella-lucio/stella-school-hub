import './styles.css';
import { CHILD_NAME, DEMO, FAMILY_ID } from './config.js';
import { createDemoStore } from './store/demo.js';
import { closeTopLayer, confirmBox, esc, toast } from './ui/dom.js';
import { initAppResume, initBackButton } from './services/back.js';
import { syncNotices } from './services/notices.js';
import { initNotifications, rescheduleAll } from './services/notify.js';
import { initShareTarget } from './services/share.js';
import { renderToday } from './views/today.js';
import { renderWeek } from './views/week.js';
import { renderMeals } from './views/meals.js';
import { renderCalendar } from './views/calendar.js';
import { renderDeadlines } from './views/deadlines.js';
import { renderActivities } from './views/activities.js';
import { renderSupplies } from './views/supplies.js';
import { renderAdd } from './views/add.js';
import { renderSettings } from './views/settings.js';
import { kidShowTomorrow, renderKid } from './views/kid.js';

const app = document.getElementById('app');

const TABS = [
  { path: 'today', label: '오늘', icon: '🏠' },
  { path: 'week', label: '시간표', icon: '🗓️' },
  { path: 'meals', label: '급식', icon: '🍚' },
  { path: 'calendar', label: '일정', icon: '📣' },
  { path: 'deadlines', label: '마감', icon: '⏰' },
  { path: 'activities', label: '학원', icon: '🎻' },
];

const ROUTES = {
  today: { view: renderToday, title: '오늘' },
  week: { view: renderWeek, title: '주간 시간표' },
  meals: { view: renderMeals, title: '급식' },
  calendar: { view: renderCalendar, title: '학교 · 가족 일정' },
  deadlines: { view: renderDeadlines, title: '마감함', parentOnly: true },
  activities: { view: renderActivities, title: '방과후 · 학원' },
  supplies: { view: renderSupplies, title: '준비물' },
  // static: 데이터가 바뀌어도 다시 그리지 않음 (사진 가리기·입력 중인 화면 보호)
  add: { view: renderAdd, title: '사진으로 등록', parentOnly: true, static: true },
  settings: { view: renderSettings, title: '설정', static: true },
  kid: { view: renderKid, title: `${CHILD_NAME}이 화면` },
};

let store;
let logout = async () => {};

function parseHash() {
  const [path, ...params] = (location.hash.replace(/^#\/?/, '') || 'today').split('/');
  return { path, params };
}

function navigate(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function shell(content, { title, kid, path }) {
  const isParent = store.state.me?.role === 'parent';
  app.innerHTML = `
    <header class="topbar ${kid ? 'kid-top' : ''}">
      <h1>${esc(title)}</h1>
      ${kid && isParent ? '<a class="btn ghost small" href="#/today">부모 화면</a>' : ''}
      ${!kid ? `<div class="top-actions">
        ${isParent ? `<a class="icon-btn" href="#/kid" aria-label="${esc(CHILD_NAME)}이 화면 보기">🧒</a>` : ''}
        <a class="icon-btn" href="#/settings" aria-label="설정">⚙️</a></div>` : ''}
    </header>
    ${store.demo ? '<div class="demo-banner">데모 모드 · 실제 데이터 아님</div>' : ''}
    <main id="view" class="${kid ? 'kid-main' : ''}"></main>
    ${kid ? '' : `<nav class="tabbar">${TABS.filter((t) => isParent || !ROUTES[t.path].parentOnly).map((t) => `
      <a href="#/${t.path}" class="${t.path === path ? 'on' : ''}" ${t.path === path ? 'aria-current="page"' : ''}>
        <span aria-hidden="true">${t.icon}</span>${t.label}</a>`).join('')}</nav>`}
  `;
  const view = app.querySelector('#view');
  content(view);
}

function onDataChange() {
  const { path } = parseHash();
  const role = store?.state.me?.role;
  if (role !== 'child' && ROUTES[path]?.static && app.dataset.path === path) return;
  render();
}

function render() {
  if (!store?.state.ready) return;
  const role = store.state.me?.role;
  let { path, params } = parseHash();

  // 아이 계정은 서윤이 화면만 봅니다.
  if (role === 'child' && path !== 'kid') {
    if (path === 'supplies') kidShowTomorrow(true);
    path = 'kid';
  }
  let route = ROUTES[path] || ROUTES.today;
  if (route.parentOnly && role !== 'parent') route = ROUTES.today;

  const scrollY = window.scrollY;
  const samePage = app.dataset.path === path;
  app.dataset.path = path;
  shell((view) => {
    route.view(view, { store, params, navigate, rerender: render, logout });
  }, { title: route.title, kid: path === 'kid', path });
  window.scrollTo(0, samePage ? scrollY : 0);
}

function screen(html) {
  app.innerHTML = `<div class="center-screen">${html}</div>`;
}

async function startReal() {
  const { initFirebase, logOut, signInWithGoogle, watchUser } = await import('./services/firebase.js');
  const { createFirestoreStore } = await import('./store/firestore.js');
  const { db } = initFirebase();
  logout = async () => {
    store?.stop();
    await logOut();
  };

  watchUser((user) => {
    store?.stop();
    store = null;
    if (!user) {
      screen(`
        <div class="login">
          <div class="login-logo" aria-hidden="true">🎒</div>
          <h1>학교생활 허브</h1>
          <p class="muted">가족 Google 계정으로 로그인하세요.</p>
          <button class="btn primary big" data-login>Google로 로그인</button>
        </div>`);
      app.querySelector('[data-login]').addEventListener('click', async (e) => {
        e.target.disabled = true;
        try {
          await signInWithGoogle();
        } catch (err) {
          console.error(err);
          toast(`로그인 실패: ${err.message || err}`);
          e.target.disabled = false;
        }
      });
      return;
    }
    screen('<p class="muted">불러오는 중…</p>');
    store = createFirestoreStore(db, user);
    let noticeChecked = false;
    store.onChange(() => {
      onDataChange();
      rescheduleAll(store.state).catch((err) => console.warn('알림 예약 실패', err));
      // 처음 데이터가 들어오면 모아 둔 학교 앱 알림을 한 번 분석합니다.
      if (!noticeChecked && store.state.ready && store.state.me?.role === 'parent') {
        noticeChecked = true;
        setTimeout(() => runNoticeSync(), 1500);
      }
    });
    store.start({
      onDenied: (reason) => {
        screen(`
          <div class="login">
            <h1>가족 목록에 없는 계정이에요</h1>
            <p class="muted">${esc(user.email)}</p>
            <p class="muted small">${reason === 'missing' ? `Firestore에 families/${esc(FAMILY_ID)} 문서가 없어요.` : '부모 계정으로 Firebase 콘솔에서 이 이메일을 가족 구성원에 추가해 주세요.'}</p>
            <button class="btn" data-out>다른 계정으로 로그인</button>
          </div>`);
        app.querySelector('[data-out]').addEventListener('click', () => logOut());
      },
    });
  });
}

function startDemo() {
  store = createDemoStore();
  store.onChange(() => onDataChange());
  store.start();
}

window.addEventListener('hashchange', render);

async function runNoticeSync() {
  if (!store || store.demo || store.state.me?.role !== 'parent') return;
  const r = await syncNotices(store);
  if (r.added) toast(`학교 앱 알림에서 챙길 일 ${r.added}건을 찾았어요.`);
}

// 앱으로 돌아올 때마다 새로 온 학교 앱 알림을 확인합니다.
initAppResume(() => runNoticeSync());

// 안드로이드 뒤로 가기: 열린 창 닫기 → 이전 화면 → 첫 화면이면 종료 확인
initBackButton(async ({ canGoBack, exit }) => {
  if (closeTopLayer()) return;
  const role = store?.state.me?.role;
  const home = role === 'child' ? 'kid' : 'today';
  const { path } = parseHash();
  const signedIn = Boolean(store?.state.ready);
  if (signedIn && path !== home && role !== 'child') {
    if (canGoBack) history.back();
    else navigate(`#/${home}`);
    return;
  }
  const ok = await confirmBox('학교생활 허브를 종료할까요?', { title: '앱 종료', ok: '종료', cancel: '취소' });
  if (ok) exit();
});

initNotifications((route) => navigate(route));
initShareTarget(() => {
  if (store?.state.me?.role === 'parent') navigate('#/add');
});

if (DEMO) startDemo();
else startReal();
