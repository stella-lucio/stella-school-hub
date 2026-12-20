import { toYmd } from '../../shared/date.js';
import { DEMO } from '../config.js';

/** 오늘 날짜(KST). 데모 모드에서는 주소에 ?date=YYYYMMDD 를 붙여 다른 날을 볼 수 있습니다. */
export function today() {
  if (DEMO && typeof location !== 'undefined') {
    const d = new URLSearchParams(location.search).get('date');
    if (/^\d{8}$/.test(d || '')) return d;
  }
  return toYmd();
}
