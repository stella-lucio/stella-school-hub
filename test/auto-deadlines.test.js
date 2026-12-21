import { describe, expect, it } from 'vitest';
import { calendarDeadlines, deadlineId } from '../collector/auto-deadlines.mjs';

describe('calendarDeadlines', () => {
  const days = {
    20270104: [{ title: '방과후 신청 마감', allDay: true, cal: '엄마' }, { title: '치과', allDay: false, time: '15:00', cal: '엄마' }],
    20270105: [{ title: '체험학습 동의서 제출', allDay: false, time: '09:00', cal: '엄마' }],
    20270110: [{ title: '우유급식 신청', allDay: true, cal: '엄마' }],
    20270111: [{ title: '우유급식 신청', allDay: true, cal: '엄마' }],
    20270301: [{ title: '돌봄교실 접수', allDay: true, cal: '엄마' }],
    20261230: [{ title: '지난 신청', allDay: true, cal: '엄마' }],
  };
  const out = calendarDeadlines(days, { from: '20270101', to: '20270201' });

  it('마감 단어가 있는 일정만, 범위 안에서 고른다', () => {
    expect(out.map((d) => d.title)).toEqual(['방과후 신청 마감', '체험학습 동의서 제출', '우유급식 신청']);
  });

  it('여러 날 종일 일정은 마지막 날을 마감일로 한다', () => {
    expect(out.find((d) => d.title === '우유급식 신청').due).toBe('20270111');
  });

  it('출처와 고정 ID를 붙인다', () => {
    const d = out[0];
    expect(d).toMatchObject({ due: '20270104', sourceApp: '엄마 캘린더' });
    expect(d.id).toBe(deadlineId('엄마', '방과후 신청 마감', '20270104'));
    expect(d.id).toMatch(/^cal_[0-9a-f]{20}$/);
  });
});
