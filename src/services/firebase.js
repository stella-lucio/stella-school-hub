// Firebase 초기화: 인증(Google 로그인), Firestore(오프라인 캐시), App Check, Gemini(Firebase AI Logic)
import { Capacitor } from '@capacitor/core';
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, indexedDBLocalPersistence, initializeAuth, onAuthStateChanged,
  signInWithCredential, signInWithPopup, signOut, browserPopupRedirectResolver,
} from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentSingleTabManager } from 'firebase/firestore';
import { CustomProvider, initializeAppCheck } from 'firebase/app-check';
import { APPCHECK_DEBUG, firebaseConfig } from '../config.js';

let app;
let auth;
let db;

export function initFirebase() {
  if (app) return { app, auth, db };
  app = initializeApp(firebaseConfig);

  if (Capacitor.isNativePlatform()) {
    // 안드로이드: Play Integrity로 받은 App Check 토큰을 웹 SDK에 넘겨 줍니다.
    initNativeAppCheck(app);
  }

  auth = initializeAuth(app, {
    persistence: indexedDBLocalPersistence,
    popupRedirectResolver: Capacitor.isNativePlatform() ? undefined : browserPopupRedirectResolver,
  });
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentSingleTabManager() }),
  });
  return { app, auth, db };
}

function initNativeAppCheck(firebaseApp) {
  let ready;
  const provider = new CustomProvider({
    getToken: async () => {
      const { FirebaseAppCheck } = await import('@capacitor-firebase/app-check');
      ready ||= FirebaseAppCheck.initialize({ debugToken: APPCHECK_DEBUG, isTokenAutoRefreshEnabled: true });
      await ready;
      const { token, expireTimeMillis } = await FirebaseAppCheck.getToken();
      return { token, expireTimeMillis: expireTimeMillis ?? Date.now() + 30 * 60 * 1000 };
    },
  });
  initializeAppCheck(firebaseApp, { provider, isTokenAutoRefreshEnabled: true });
}

export function watchUser(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle() {
  if (Capacitor.isNativePlatform()) {
    // 네이티브 Google 로그인 → 받은 idToken으로 웹 SDK에 로그인
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    const result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
    const idToken = result.credential?.idToken;
    if (!idToken) throw new Error('Google 로그인 토큰을 받지 못했습니다.');
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  } else {
    await signInWithPopup(auth, new GoogleAuthProvider());
  }
}

export async function logOut() {
  if (Capacitor.isNativePlatform()) {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    await FirebaseAuthentication.signOut().catch(() => {});
  }
  await signOut(auth);
}

export function getApp() {
  return app;
}
