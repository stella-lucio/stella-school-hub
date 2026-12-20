// 기상청 단기예보(동네예보) · 에어코리아 대기오염정보 파서.

/**
 * 위경도 → 기상청 격자 좌표 (Lambert Conformal Conic, 기상청 공식 변환식)
 * 서울시청(37.5665, 126.9780) → { nx: 60, ny: 127 }
 */
export function latLonToGrid(lat, lon) {
  const RE = 6371.00877; // 지구 반경(km)
  const GRID = 5.0; // 격자 간격(km)
  const SLAT1 = 30.0;
  const SLAT2 = 60.0;
  const OLON = 126.0;
  const OLAT = 38.0;
  const XO = 43;
  const YO = 136;
  const DEGRAD = Math.PI / 180.0;

  const re = RE / GRID;
  const slat1 = SLAT1 * DEGRAD;
  const slat2 = SLAT2 * DEGRAD;
  const olon = OLON * DEGRAD;
  const olat = OLAT * DEGRAD;

  let sn = Math.tan(Math.PI * 0.25 + slat2 * 0.5) / Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(sn);
  let sf = Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sf = (Math.pow(sf, sn) * Math.cos(slat1)) / sn;
  let ro = Math.tan(Math.PI * 0.25 + olat * 0.5);
  ro = (re * sf) / Math.pow(ro, sn);

  let ra = Math.tan(Math.PI * 0.25 + lat * DEGRAD * 0.5);
  ra = (re * sf) / Math.pow(ra, sn);
  let theta = lon * DEGRAD - olon;
  if (theta > Math.PI) theta -= 2.0 * Math.PI;
  if (theta < -Math.PI) theta += 2.0 * Math.PI;
  theta *= sn;

  return {
    nx: Math.floor(ra * Math.sin(theta) + XO + 0.5),
    ny: Math.floor(ro - ra * Math.cos(theta) + YO + 0.5),
  };
}

const BASE_HOURS = [2, 5, 8, 11, 14, 17, 20, 23];

/**
 * 단기예보 발표 시각 계산. 발표 후 약 10분 뒤부터 조회되므로 15분 여유를 둡니다.
 * @param {Date} now
 * @returns {{ baseDate: 'YYYYMMDD', baseTime: 'HHMM' }}
 */
export function latestBaseTime(now = new Date()) {
  const k = new Date(now.getTime() + 9 * 3600 * 1000 - 15 * 60 * 1000);
  let h = k.getUTCHours();
  let base = [...BASE_HOURS].reverse().find((b) => b <= h);
  if (base === undefined) {
    // 00:00~02:14 → 전날 23시 발표
    k.setUTCDate(k.getUTCDate() - 1);
    base = 23;
  }
  const y = k.getUTCFullYear();
  const m = String(k.getUTCMonth() + 1).padStart(2, '0');
  const d = String(k.getUTCDate()).padStart(2, '0');
  return { baseDate: `${y}${m}${d}`, baseTime: `${String(base).padStart(2, '0')}00` };
}

const SKY = { 1: '맑음', 3: '구름많음', 4: '흐림' };
const PTY = { 0: '', 1: '비', 2: '비/눈', 3: '눈', 4: '소나기' };

/**
 * 단기예보 items → 날짜별 요약
 * { 'YYYYMMDD': { min, max, pop, sky, rain, hourly: { '0800': { tmp, sky, pty, pop } } } }
 */
export function parseForecast(items) {
  const days = {};
  for (const it of items) {
    const d = (days[it.fcstDate] ||= { hourly: {} });
    const h = (d.hourly[it.fcstTime] ||= {});
    const v = it.fcstValue;
    switch (it.category) {
      case 'TMP': h.tmp = Number(v); break;
      case 'SKY': h.sky = Number(v); break;
      case 'PTY': h.pty = Number(v); break;
      case 'POP': h.pop = Number(v); break;
      case 'TMN': d.tmn = Number(v); break;
      case 'TMX': d.tmx = Number(v); break;
      default: break;
    }
  }
  const out = {};
  for (const [date, d] of Object.entries(days)) {
    const hours = Object.entries(d.hourly).sort(([a], [b]) => a.localeCompare(b));
    const temps = hours.map(([, h]) => h.tmp).filter((t) => Number.isFinite(t));
    // 등하교 시간대(07~18시) 기준 강수확률과 강수형태
    const dayHours = hours.filter(([t]) => t >= '0700' && t <= '1800').map(([, h]) => h);
    const pop = Math.max(0, ...dayHours.map((h) => h.pop ?? 0));
    const ptyCode = dayHours.map((h) => h.pty ?? 0).find((p) => p > 0) ?? 0;
    const morning = d.hourly['0800'] || dayHours[0] || hours[0]?.[1] || {};
    out[date] = {
      min: Number.isFinite(d.tmn) ? d.tmn : temps.length ? Math.min(...temps) : null,
      max: Number.isFinite(d.tmx) ? d.tmx : temps.length ? Math.max(...temps) : null,
      pop,
      sky: SKY[morning.sky] || '',
      rain: PTY[ptyCode] || '',
      morningTemp: morning.tmp ?? null,
    };
  }
  return out;
}

/** 미세먼지 등급 (환경부 기준) */
export function dustGrade(kind, value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return '정보 없음';
  const cuts = kind === 'pm25' ? [15, 35, 75] : [30, 80, 150];
  if (v <= cuts[0]) return '좋음';
  if (v <= cuts[1]) return '보통';
  if (v <= cuts[2]) return '나쁨';
  return '매우나쁨';
}

/** 에어코리아 측정소별 실시간 측정정보 items[0] → 요약 */
export function parseAir(items) {
  const it = items?.[0];
  if (!it) return null;
  const pm10 = Number(it.pm10Value);
  const pm25 = Number(it.pm25Value);
  return {
    time: it.dataTime,
    pm10: Number.isFinite(pm10) ? pm10 : null,
    pm25: Number.isFinite(pm25) ? pm25 : null,
    pm10Grade: dustGrade('pm10', it.pm10Value),
    pm25Grade: dustGrade('pm25', it.pm25Value),
  };
}

/** 날씨 한 줄 요약 */
export function weatherLine(day, air) {
  if (!day) return '날씨 정보 없음';
  const parts = [];
  if (day.rain) parts.push(day.rain);
  else if (day.sky) parts.push(day.sky);
  if (day.min !== null && day.max !== null) parts.push(`${Math.round(day.min)}~${Math.round(day.max)}℃`);
  if (day.pop >= 30) parts.push(`강수 ${day.pop}%`);
  if (air) parts.push(`미세먼지 ${air.pm10Grade}`);
  return parts.join(' · ');
}

export function weatherEmoji(day) {
  if (!day) return '❔';
  if (day.rain.includes('눈')) return '❄️';
  if (day.rain) return '☔';
  if (day.sky === '맑음') return '☀️';
  if (day.sky === '구름많음') return '⛅';
  return '☁️';
}
