// 빌드할 때 .env 파일의 값이 들어갑니다. (.env.example 참고)
const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const FAMILY_ID = env.VITE_FAMILY_ID || 'family';

// Gemini 무료 등급에서 쓸 수 있는 Flash 계열 모델. 바꿀 때는 AI Studio의 무료 등급 모델 목록을 확인하세요.
export const GEMINI_MODEL = env.VITE_GEMINI_MODEL || 'gemini-flash-latest';

// 개발 중 App Check 디버그 토큰 사용 여부
export const APPCHECK_DEBUG = env.VITE_APPCHECK_DEBUG === 'true';

// Firebase 설정이 없거나 --mode demo 로 실행하면 데모 데이터로 동작합니다.
export const DEMO = env.MODE === 'demo' || !firebaseConfig.apiKey;

export const SOURCE_APPS = ['하이클래스', 'e알리미', '키즈콜2', '기타'];
export const CHILD_NAME = env.VITE_CHILD_NAME || '서윤';
