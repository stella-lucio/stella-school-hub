// 가족 캘린더 일정 중 마감처럼 보이는 것을 마감함 항목으로 바꿉니다.
import { createHash } from 'node:crypto';

// 제목에 이 단어가 있으면 마감으로 봅니다.
export const DEADLINE_WORDS = /(마감|제출|신청|회신|납부|접수|동의서|신청서|기한|까지)/;

/** 같은 일정이면 항상 같은 문서 ID가 나오도록 합니다. */
export function deadlineId(cal, title, ymd) {
  return `cal_${createHash('sha1').update(`${cal}|${title}|${ymd}`).digest('hex').slice(0, 20)}`;
}

/**
 * @param {Record<string, Array<{title:string, cal?:string}>>} days 가족 캘린더 날짜별 일정
 * @param {{ from: string, to: string }} range YYYYMMDD (포함)
 * @returns {Array<{ id:string, title:string, due:string, sourceApp:string }>}
 */
export function calendarDeadlines(days, { from, to }) {
  const out = [];
  const seen = new Set();
  for (const [ymd, list] of Object.entries(days || {})) {
    if (ymd < from || ymd > to) continue;
    for (const e of list) {
      if (!DEADLINE_WORDS.test(e.title || '')) continue;
      const cal = e.cal || '가족';
      const id = deadlineId(cal, e.title, ymd);
      // 여러 날 걸친 종일 일정은 마지막 날이 마감입니다. 같은 제목은 마지막 날짜만 남깁니다.
      const key = `${cal}|${e.title}`;
      if (e.allDay && seen.has(key)) {
        const prev = out.findIndex((d) => `${d.cal}|${d.title}` === key);
        if (prev >= 0 && out[prev].due < ymd) out.splice(prev, 1);
        else continue;
      }
      seen.add(key);
      out.push({ id, title: e.title, due: ymd, sourceApp: `${cal} 캘린더`, cal });
    }
  }
  return out
    .map(({ cal, ...d }) => ({ ...d, id: deadlineId(cal, d.title, d.due) }))
    .sort((a, b) => a.due.localeCompare(b.due));
}
