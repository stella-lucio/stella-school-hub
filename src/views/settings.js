import { WEEKDAY_KO } from '../../shared/date.js';
import { ALLERGENS } from '../../shared/neis.js';
import { latLonToGrid } from '../../shared/weather.js';
import { DEFAULT_TIMES, ensurePermission, openExactAlarmSetting, planNotifications, sendTest } from '../services/notify.js';
import { busy, confirmBox, esc, toast } from '../ui/dom.js';
import { noticeStatus, openNoticeSettings, syncNotices } from '../services/notices.js';

export function renderSettings(root, { store, logout, rerender }) {
  const { state } = store;
  const s = state.settings || {};
  const isParent = state.me?.role === 'parent';
  const notify = { ...DEFAULT_TIMES, ...(s.notify || {}) };
  const members = state.family.members || {};
  const myMember = members[state.me?.email] || {};
  const plan = planNotifications(state);

  root.innerHTML = `
    <section class="card">
      <h3>${esc(state.family.name || '우리 가족')}</h3>
      <p class="muted small">${esc(state.me?.name || '')} · ${esc(state.me?.email || '')} · ${isParent ? '부모' : '아이'}</p>
      ${store.demo ? `<p class="notice">데모 모드예요. Firebase 설정(.env)을 넣고 빌드하면 실제 데이터로 동작해요.</p>
        <div class="row-between">
          <button class="btn" data-preview="child">서윤이 화면 미리보기</button>
          <button class="btn ghost" data-preview="parent">부모 화면</button>
        </div>` : '<button class="btn ghost" data-logout>로그아웃</button>'}
    </section>

    <section class="card">
      <h3>알림</h3>
      <form class="form" data-notify>
        <div class="two">
          <label>아침 알림 (오늘 일정)<input type="time" name="morning" value="${esc(notify.morning)}" ${isParent ? '' : 'disabled'}></label>
          <label>저녁 알림 (내일 준비물)<input type="time" name="evening" value="${esc(notify.evening)}" ${isParent ? '' : 'disabled'}></label>
        </div>
        <label class="inline"><input type="checkbox" name="mine" ${myMember.notify === false ? '' : 'checked'} ${isParent ? '' : 'disabled'}> 이 계정(${esc(state.me?.name || '')})으로 알림 받기</label>
        ${isParent ? '<button class="btn primary" type="submit">알림 저장</button>' : ''}
      </form>
      <p class="muted small">예약된 알림 ${plan.length}개 · 다음: ${plan[0] ? esc(`${plan[0].at.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} ${plan[0].title}`) : '없음'}</p>
      <div class="row-between">
        <button class="btn ghost" data-perm>알림 권한 확인</button>
        <button class="btn ghost" data-test>테스트 알림</button>
      </div>
      <p class="muted small" data-perm-status></p>
    </section>

    ${isParent ? `
    <section class="card">
      <h3>학교 앱 알림 읽기</h3>
      <p class="muted small">하이클래스·e알리미·키즈콜 알림이 오면 이 폰에 잠시 모아 두었다가, 앱을 열 때 Gemini로 마감·준비물을 찾아 마감함 '확인 대기'에 넣어요. 다른 앱 알림은 읽지 않아요.</p>
      <p class="muted small">Gemini 무료 등급은 보낸 내용을 Google이 서비스 개선에 쓸 수 있어요. 보내기 전에 아이 이름과 전화번호는 가려요.</p>
      <p class="small" data-notice-status>상태 확인 중…</p>
      <div class="row-between">
        <button class="btn" data-notice-open>알림 접근 설정 열기</button>
        <button class="btn ghost" data-notice-sync>지금 확인</button>
      </div>
      <details class="small"><summary>설정이 회색으로 막혀 있다면</summary>
        <p class="muted">APK로 직접 설치한 앱은 안드로이드가 '제한된 설정'으로 막아요. <b>설정 → 애플리케이션 → 학교생활 허브 → 오른쪽 위 ⋮ → 제한된 설정 허용</b>을 누른 뒤 다시 켜 주세요. Play에서 설치하면 이 단계가 없어요.</p>
      </details>
    </section>

    <section class="card">
      <h3>학교</h3>
      <form class="form" data-school>
        <label>학교 이름<input name="schoolName" value="${esc(s.school?.name || '')}" placeholder="예) 스텔라초등학교"></label>
        <div class="two">
          <label>교육청 코드<input name="officeCode" value="${esc(s.school?.officeCode || '')}" placeholder="예) B10"></label>
          <label>학교 코드<input name="schoolCode" value="${esc(s.school?.schoolCode || '')}" placeholder="예) 7010000"></label>
        </div>
        <p class="muted small">코드는 설정 가이드의 'find-school' 명령으로 찾을 수 있어요.</p>
        <div class="two">
          <label>학년<input type="number" name="grade" min="1" max="6" value="${esc(s.grade ?? '')}"></label>
          <label>반<input type="number" name="classNo" min="1" max="20" value="${esc(s.classNo ?? '')}"></label>
        </div>
        <fieldset><legend>요일별 하교 시각</legend>
          <div class="dismissal">${[1, 2, 3, 4, 5].map((d) => `<label>${WEEKDAY_KO[d]}<input type="time" name="dis${d}" value="${esc(s.dismissal?.[d] || '')}"></label>`).join('')}</div>
        </fieldset>
        <fieldset><legend>날씨·미세먼지 위치</legend>
          <div class="two">
            <label>위도<input name="lat" inputmode="decimal" value="${esc(s.weather?.lat ?? '')}" placeholder="37.5665"></label>
            <label>경도<input name="lon" inputmode="decimal" value="${esc(s.weather?.lon ?? '')}" placeholder="126.9780"></label>
          </div>
          <p class="muted small">학교 위치의 위경도를 넣으면 기상청 격자(nx, ny)를 계산해요. 지금: ${s.weather?.nx ? `${s.weather.nx}, ${s.weather.ny}` : '미설정'}</p>
          <label>미세먼지 측정소 이름<input name="airStation" value="${esc(s.weather?.airStation || '')}" placeholder="예) 중구 (에어코리아 측정소명)"></label>
        </fieldset>
        <button class="btn primary" type="submit">학교 설정 저장</button>
      </form>
    </section>

    <section class="card">
      <h3>급식 알레르기 강조</h3>
      <form class="form" data-allergy>
        <div class="chips wrap">${Object.entries(ALLERGENS).map(([n, name]) => `
          <label class="chip"><input type="checkbox" name="a" value="${n}" ${(s.allergens || []).includes(Number(n)) ? 'checked' : ''}>${n}. ${esc(name)}</label>`).join('')}</div>
        <button class="btn primary" type="submit">저장</button>
      </form>
    </section>

    <section class="card">
      <h3>가족 구성원</h3>
      <ul class="members">${Object.entries(members).map(([email, m]) => `
        <li><strong>${esc(m.name || '')}</strong> <span class="tag ${m.role === 'child' ? 'academy' : 'school'}">${m.role === 'child' ? '아이' : '부모'}</span>
        <span class="muted small">${esc(email)}${m.notify === false ? ' · 알림 끔' : ''}</span></li>`).join('')}</ul>
      <p class="muted small">구성원 추가·삭제는 Firebase 콘솔에서 해요 (설정 가이드 참고).</p>
    </section>` : ''}
  `;

  root.querySelectorAll('[data-preview]').forEach((b) => b.addEventListener('click', async () => {
    await store.setPreviewRole(b.dataset.preview);
    location.hash = b.dataset.preview === 'child' ? '#/kid' : '#/today';
    rerender();
  }));
  root.querySelector('[data-logout]')?.addEventListener('click', () => logout());

  root.querySelector('[data-notify]').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    busy(e.submitter, async () => {
      await store.saveSettings({ ...s, notify: { morning: String(f.get('morning') || ''), evening: String(f.get('evening') || '') } });
      const wants = f.get('mine') === 'on';
      if ((myMember.notify !== false) !== wants) {
        await store.saveMembers({ ...members, [state.me.email]: { ...myMember, notify: wants } });
      }
      toast('알림 시각을 저장했어요. 휴대폰 알림이 다시 예약돼요.');
    });
  });

  const noticeEl = root.querySelector('[data-notice-status]');
  if (noticeEl) {
    const showNotice = async () => {
      const st = await noticeStatus();
      noticeEl.textContent = !st.available
        ? '안드로이드 앱에서만 쓸 수 있어요.'
        : st.enabled ? `켜짐 · 분석 대기 알림 ${st.pending}개` : '꺼짐 · 아래 버튼으로 "학교생활 허브"를 허용해 주세요.';
    };
    showNotice();
    root.querySelector('[data-notice-open]').addEventListener('click', async () => {
      await openNoticeSettings();
      toast('목록에서 "학교생활 허브"를 켜고 돌아오세요.');
    });
    root.querySelector('[data-notice-sync]').addEventListener('click', (e) => busy(e.currentTarget, async () => {
      const r = await syncNotices(store);
      if (r.error) toast(`분석 실패: ${r.error}`);
      else if (r.skipped === 'disabled') toast('알림 접근이 꺼져 있어요.');
      else if (r.skipped) toast('안드로이드 앱에서만 쓸 수 있어요.');
      else toast(r.added ? `확인할 항목 ${r.added}건을 마감함에 넣었어요.` : '새로 찾은 항목이 없어요.');
      await showNotice();
    }));
  }

  root.querySelector('[data-perm]').addEventListener('click', async () => {
    const r = await ensurePermission();
    const el = root.querySelector('[data-perm-status]');
    if (r.display === 'web') { el.textContent = '웹에서는 알림을 예약하지 않아요. 안드로이드 앱에서 확인하세요.'; return; }
    el.textContent = `알림 권한: ${r.display === 'granted' ? '허용' : '거부'} · 정확한 시각 알림: ${r.exact === 'granted' ? '허용' : '꺼짐'}`;
    if (r.exact !== 'granted' && await confirmBox('정확한 시각 알림이 꺼져 있어 알림이 늦게 올 수 있어요. 설정을 열까요?', { ok: '설정 열기' })) {
      await openExactAlarmSetting();
    }
  });
  root.querySelector('[data-test]').addEventListener('click', async () => {
    const next = plan[0];
    const ok = await sendTest(next?.title || '학교생활 허브', next?.body || '알림이 잘 와요!');
    toast(ok ? '3초 뒤에 테스트 알림이 와요.' : '웹에서는 알림을 보낼 수 없어요.');
  });

  root.querySelector('[data-school]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const lat = parseFloat(f.get('lat'));
    const lon = parseFloat(f.get('lon'));
    const grid = Number.isFinite(lat) && Number.isFinite(lon) ? latLonToGrid(lat, lon) : {};
    const dismissal = {};
    [1, 2, 3, 4, 5].forEach((d) => { const v = String(f.get(`dis${d}`) || ''); if (v) dismissal[d] = v; });
    busy(e.submitter, async () => {
      await store.saveSettings({
        ...s,
        school: { name: String(f.get('schoolName') || '').trim(), officeCode: String(f.get('officeCode') || '').trim().toUpperCase(), schoolCode: String(f.get('schoolCode') || '').trim() },
        grade: Number(f.get('grade')) || null,
        classNo: Number(f.get('classNo')) || null,
        dismissal,
        weather: {
          ...(s.weather || {}),
          ...(Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon, ...grid } : {}),
          airStation: String(f.get('airStation') || '').trim(),
        },
      });
      toast('학교 설정을 저장했어요. 다음 수집 때 반영돼요.');
    });
  });

  root.querySelector('[data-allergy]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const list = new FormData(e.target).getAll('a').map(Number);
    busy(e.submitter, async () => {
      await store.saveSettings({ ...s, allergens: list });
      toast('저장했어요.');
    });
  });
}
