// 다른 앱(하이클래스·e알리미·갤러리)에서 '공유하기'로 보낸 사진·PDF를 받습니다.
import { Capacitor } from '@capacitor/core';

let pending = null;
let handler = null;

export async function initShareTarget(onShared) {
  handler = onShared;
  if (!Capacitor.isNativePlatform()) return;
  const { CapacitorShareTarget } = await import('@capgo/capacitor-share-target');
  CapacitorShareTarget.addListener('shareReceived', async (event) => {
    const file = (event.files || []).find((f) => /^image\/|application\/pdf/.test(f.mimeType || ''));
    if (!file) return;
    const res = await fetch(Capacitor.convertFileSrc(file.uri));
    const blob = await res.blob();
    pending = new File([blob], file.name || 'shared', { type: file.mimeType || blob.type });
    handler?.(pending);
  });
}

/** 사진 등록 화면이 열릴 때 공유받은 파일을 한 번 가져갑니다. */
export function takePendingShare() {
  const f = pending;
  pending = null;
  return f;
}
