// 알림장·가정통신문 사진 분석 (Gemini, Firebase AI Logic)
// 무료 등급에서는 보낸 내용이 Google 제품 개선에 쓰이므로, 화면에서 이름·반을 가린 사진만 보냅니다.
import { GoogleAIBackend, Schema, getAI, getGenerativeModel } from 'firebase/ai';
import { GEMINI_MODEL } from '../config.js';
import { getApp } from './firebase.js';
import { addDays } from '../../shared/date.js';

const schema = Schema.object({
  properties: {
    summary: Schema.string({ description: '안내문 내용을 한두 문장으로 요약' }),
    supplies: Schema.array({
      items: Schema.object({
        properties: {
          name: Schema.string({ description: '준비물 이름 (예: 색연필, 줄넘기)' }),
          date: Schema.string({ description: '챙겨 가야 하는 날짜 YYYY-MM-DD. 모르면 빈 문자열' }),
        },
      }),
    }),
    deadlines: Schema.array({
      items: Schema.object({
        properties: {
          title: Schema.string({ description: '할 일 (예: 현장체험학습 동의서 제출)' }),
          due: Schema.string({ description: '마감 날짜 YYYY-MM-DD. 모르면 빈 문자열' }),
          needsReply: Schema.boolean({ description: '학부모 회신이나 제출이 필요한지' }),
        },
      }),
    }),
    events: Schema.array({
      items: Schema.object({
        properties: {
          date: Schema.string({ description: '행사 날짜 YYYY-MM-DD' }),
          title: Schema.string({ description: '행사 이름' }),
        },
      }),
    }),
  },
});

function prompt(todayYmd) {
  const t = `${todayYmd.slice(0, 4)}-${todayYmd.slice(4, 6)}-${todayYmd.slice(6, 8)}`;
  return [
    '초등학교 알림장 또는 가정통신문 이미지입니다. 오늘은', t, '입니다.',
    '학부모가 챙겨야 할 것만 뽑아 주세요.',
    '- supplies: 아이가 학교에 가져가야 하는 물건. "내일"은 오늘 다음 날로 계산하세요.',
    '- deadlines: 회신·제출·신청·납부처럼 학부모가 기한 안에 해야 하는 일.',
    '- events: 행사·휴업·체험학습 같은 날짜가 있는 일정.',
    '날짜에 연도가 없으면 오늘 이후의 가장 가까운 날짜로 정하세요. 이미지에 없는 내용은 만들지 마세요.',
  ].join('\n');
}

async function toBase64(blob) {
  const buf = await blob.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

const normDate = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.replaceAll('-', '') : '');

/** 모델 응답을 앱에서 쓰는 모양으로 정리 */
export function normalizeResult(raw, todayYmd) {
  const fallback = addDays(todayYmd, 1);
  return {
    summary: raw.summary || '',
    supplies: (raw.supplies || []).filter((s) => s.name).map((s) => ({ name: s.name.trim(), date: normDate(s.date) || fallback })),
    deadlines: (raw.deadlines || []).filter((d) => d.title).map((d) => ({ title: d.title.trim(), due: normDate(d.due), needsReply: Boolean(d.needsReply) })),
    events: (raw.events || []).filter((e) => e.title && normDate(e.date)).map((e) => ({ title: e.title.trim(), date: normDate(e.date) })),
  };
}

/**
 * @param {Blob} blob 가린 뒤의 이미지(JPEG) 또는 PDF
 * @param {string} todayYmd
 */
export async function analyzeNotice(blob, todayYmd) {
  const ai = getAI(getApp(), { backend: new GoogleAIBackend() });
  const model = getGenerativeModel(ai, {
    model: GEMINI_MODEL,
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.1 },
  });
  const result = await model.generateContent([
    prompt(todayYmd),
    { inlineData: { mimeType: blob.type || 'image/jpeg', data: await toBase64(blob) } },
  ]);
  return normalizeResult(JSON.parse(result.response.text()), todayYmd);
}

/** 데모 모드용 가짜 결과 */
export async function analyzeDemo(todayYmd) {
  await new Promise((r) => setTimeout(r, 900));
  return normalizeResult({
    summary: '다음 주 현장체험학습 안내와 준비물입니다.',
    supplies: [{ name: '도시락', date: '' }, { name: '돗자리', date: '' }],
    deadlines: [{ title: '현장체험학습 참가 동의서 제출', due: '', needsReply: true }],
    events: [],
  }, todayYmd);
}
