import { describe, expect, it } from 'vitest';
import { kstDate, planNotifications } from '../src/services/notify.js';

const state = {
  me: { email: 'mom@example.com', role: 'parent', name: '엄마' },
  family: { members: { 'mom@example.com': { role: 'parent', name: '엄마' } } },
  settings: {
    dismissal: { 1: '13:40', 2: '14:30', 3: '13:40', 4: '14:30', 5: '13:40' },
    notify: { morning: '07:30', evening: '18:00' },
  },
  activities: [{ id: 'v', kind: 'afterschool', name: '바이올린', days: [1], start: '14:00', supplies: ['바이올린'] }],
  supplies: {},
  deadlines: [],
  calendarNotes: {},
  feeds: {},
};

describe('notifications', () => {
  it('KST 시각을 정확한 UTC로 바꾼다', () => {
    expect(kstDate('20270308', '07:30').toISOString()).toBe('2027-03-07T22:30:00.000Z');
    expect(kstDate('20270308', '18:00').toISOString()).toBe('2027-03-08T09:00:00.000Z');
  });

  it('7일 치 아침·저녁 알림을 만들고 지난 시각은 뺀다', () => {
    // 2027-03-08(월) 12:00 KST 기준
    const now = new Date('2027-03-08T03:00:00Z');
    const plan = planNotifications(state, now, '20270308');
    const first = plan[0];
    expect(first.title).toBe('내일 준비물 체크'); // 월요일 아침은 이미 지남, 저녁 알림이 첫 번째
    expect(first.at.toISOString()).toBe('2027-03-08T09:00:00.000Z');
    // 일요일(3/14) 저녁 → 월요일 바이올린
    const sunEvening = plan.find((n) => n.at.toISOString() === '2027-03-14T09:00:00.000Z');
    expect(sunEvening.body).toBe('바이올린');
    // 토요일 아침에는 일정이 없어 아침 알림이 없다
    expect(plan.some((n) => n.at.toISOString() === '2027-03-12T22:30:00.000Z')).toBe(false);
  });

  it('알림을 끈 가족은 예약하지 않는다', () => {
    const off = { ...state, family: { members: { 'mom@example.com': { role: 'parent', notify: false } } } };
    expect(planNotifications(off, new Date('2027-03-08T03:00:00Z'), '20270308')).toEqual([]);
  });

  it('설정에서 바꾼 시각을 따른다', () => {
    const custom = { ...state, settings: { ...state.settings, notify: { morning: '07:00', evening: '20:30' } } };
    const plan = planNotifications(custom, new Date('2027-03-07T00:00:00Z'), '20270308');
    expect(plan[0].at.toISOString()).toBe('2027-03-07T22:00:00.000Z');
    expect(plan[1].at.toISOString()).toBe('2027-03-08T11:30:00.000Z');
  });
});
