import { describe, expect, it } from 'vitest';
import { noticeId, sourceOf } from '../src/services/notices.js';
import { normalizeNoticeResults, redactNotice } from '../src/services/analyze.js';

describe('학교 앱 알림', () => {
  it('같은 알림은 어느 폰에서 받아도 같은 ID', () => {
    const a = noticeId({ app: '하이클래스', title: '알림장', text: '색종이 준비' });
    const b = noticeId({ app: '하이클래스', title: '알림장', text: '색종이 준비' });
    const c = noticeId({ app: '하이클래스', title: '알림장', text: '풀 준비' });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^n_[0-9a-f]{8}_\d+$/);
  });

  it('앱 이름을 마감함 출처로 바꾼다', () => {
    expect(sourceOf('하이클래스')).toBe('하이클래스');
    expect(sourceOf('스마트 공지시스템 e알리미')).toBe('e알리미');
    expect(sourceOf('키즈콜2 - 학교')).toBe('키즈콜2');
    expect(sourceOf('카카오톡')).toBe('기타');
  });

  it('보내기 전에 아이 이름과 전화번호를 가린다', () => {
    expect(redactNotice('서윤 학생 보호자님, 010-1234-5678로 연락 주세요', '서윤'))
      .toBe('(아이) 학생 보호자님, (전화번호)로 연락 주세요');
  });

  it('모델 결과를 알림 순서에 맞추고, 챙길 게 없으면 relevant=false', () => {
    const notices = [{ ymd: '20270302' }, { ymd: '20270303' }, { ymd: '20270304' }];
    const raw = { results: [
      { index: 1, relevant: true, summary: '준비물', supplies: [{ name: '색종이', date: '' }], deadlines: [] },
      { index: 0, relevant: true, summary: '신청', deadlines: [{ title: '방과후 신청', due: '2027-03-05' }], supplies: [] },
      { index: 2, relevant: true, summary: '하교 알림', deadlines: [], supplies: [] },
    ] };
    const out = normalizeNoticeResults(raw, notices);
    expect(out[0]).toMatchObject({ relevant: true, deadlines: [{ title: '방과후 신청', due: '20270305' }] });
    expect(out[1].supplies).toEqual([{ name: '색종이', date: '20270304' }]); // 날짜 없으면 받은 다음 날
    expect(out[2].relevant).toBe(false);
  });
});
