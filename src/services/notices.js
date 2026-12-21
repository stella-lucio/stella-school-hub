// 학교 앱 알림 읽기: 안드로이드가 모아 둔 알림을 가져와 Gemini로 마감·준비물을 뽑고,
// 마감함의 '확인 대기' 목록(suggestions)에 넣습니다. 부모 계정, 안드로이드 앱에서만 동작합니다.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { toYmd } from '../../shared/date.js';
import { CHILD_NAME } from '../config.js';

const SchoolNotices = registerPlugin('SchoolNotices');
const native = () => Capacitor.isNativePlatform();

/** 알림 문구로 만든 고정 ID. 아빠·엄마 폰이 같은 알림을 받아도 한 번만 처리합니다. */
export function noticeId(n) {
  const s = `${n.app}|${n.title}|${n.text}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `n_${h.toString(16).padStart(8, '0')}_${s.length}`;
}

/** 알림을 보낸 앱 이름 → 마감함의 출처 이름 */
export function sourceOf(app) {
  if (/하이클래스/.test(app)) return '하이클래스';
  if (/알리미/.test(app)) return 'e알리미';
  if (/키즈콜/.test(app)) return '키즈콜2';
  return '기타';
}

export async function noticeStatus() {
  if (!native()) return { available: false, enabled: false, pending: 0 };
  try {
    const r = await SchoolNotices.status();
    return { available: true, ...r };
  } catch {
    return { available: false, enabled: false, pending: 0 };
  }
}

export async function openNoticeSettings() {
  if (native()) await SchoolNotices.openSettings();
}

let running = null;

/**
 * 모인 알림을 분석해 확인 대기 목록에 넣습니다.
 * @returns {Promise<{ added: number, skipped?: string, error?: string }>}
 */
export function syncNotices(store) {
  if (running) return running;
  running = (async () => {
    if (!native() || store?.state.me?.role !== 'parent' || store.demo) return { added: 0, skipped: 'unavailable' };
    const st = await noticeStatus();
    if (!st.enabled) return { added: 0, skipped: 'disabled' };
    const { items = [] } = await SchoolNotices.getPending();
    if (!items.length) return { added: 0 };

    const known = new Set((store.state.suggestions || []).map((s) => s.id));
    const fresh = [];
    const done = [];
    for (const it of items) {
      const n = {
        nativeId: it.id,
        app: it.app || '학교 앱',
        title: it.title || '',
        text: it.text || '',
        ymd: toYmd(new Date(Number(it.time) || Date.now())),
        time: Number(it.time) || Date.now(),
      };
      n.id = noticeId(n);
      if (known.has(n.id) || fresh.some((f) => f.id === n.id)) done.push(it.id);
      else fresh.push(n);
    }

    let added = 0;
    const batch = fresh.slice(0, 15); // 한 번에 너무 많이 보내지 않습니다(무료 등급 한도).
    if (batch.length) {
      const { analyzeNotices, redactNotice } = await import('./analyze.js');
      const safe = batch.map((n) => ({
        app: n.app,
        ymd: n.ymd,
        title: redactNotice(n.title, CHILD_NAME),
        text: redactNotice(n.text, CHILD_NAME).slice(0, 1500),
      }));
      const results = await analyzeNotices(safe, toYmd());
      for (let i = 0; i < batch.length; i += 1) {
        const n = batch[i];
        const r = results[i];
        await store.saveSuggestion(n.id, {
          kind: 'notice',
          app: n.app,
          sourceApp: sourceOf(n.app),
          noticeTitle: n.title.slice(0, 200),
          noticeText: n.text.slice(0, 1500),
          receivedYmd: n.ymd,
          receivedAt: n.time,
          summary: r.summary,
          deadlines: r.deadlines,
          supplies: r.supplies,
          status: r.relevant ? 'pending' : 'ignored',
        });
        if (r.relevant) added += 1;
        done.push(n.nativeId);
      }
    }
    if (done.length) await SchoolNotices.ack({ ids: done });
    return { added, remaining: fresh.length - batch.length };
  })()
    .catch((err) => {
      console.warn('알림 분석 실패', err);
      return { added: 0, error: err?.message || String(err) };
    })
    .finally(() => {
      running = null;
    });
  return running;
}
