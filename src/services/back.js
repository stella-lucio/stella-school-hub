// 안드로이드 하드웨어 뒤로 가기 버튼 연결. 웹(데모)에서는 아무 일도 하지 않습니다.
import { Capacitor } from '@capacitor/core';

/**
 * @param {(ctx: { canGoBack: boolean, exit: () => void }) => void} handler
 */
export async function initBackButton(handler) {
  if (!Capacitor.isNativePlatform()) return;
  const { App } = await import('@capacitor/app');
  // 이 리스너를 등록하면 기본 동작(바로 종료)이 꺼지고 handler가 대신 처리합니다.
  App.addListener('backButton', ({ canGoBack }) => {
    handler({ canGoBack, exit: () => App.exitApp() });
  });
}

/** 앱이 다시 앞으로 올 때 호출됩니다. */
export async function initAppResume(handler) {
  if (!Capacitor.isNativePlatform()) return;
  const { App } = await import('@capacitor/app');
  App.addListener('resume', () => handler());
}
