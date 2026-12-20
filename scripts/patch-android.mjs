#!/usr/bin/env node
// `npx cap add android` 후 한 번 실행: AndroidManifest.xml에 알림 권한과 '공유하기' 받기 설정을 넣습니다.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const path = 'android/app/src/main/AndroidManifest.xml';
if (!existsSync(path)) {
  console.error(`${path} 가 없습니다. 먼저 npx cap add android 를 실행하세요.`);
  process.exit(1);
}
let xml = readFileSync(path, 'utf8');

const permissions = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.RECEIVE_BOOT_COMPLETED',
];
for (const p of permissions) {
  if (!xml.includes(p)) {
    xml = xml.replace('</manifest>', `    <uses-permission android:name="${p}" />\n</manifest>`);
  }
}

const filters = `
            <!-- 학교생활 허브: 다른 앱에서 사진·PDF 공유받기 -->
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="image/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/pdf" />
            </intent-filter>
`;
if (!xml.includes('학교생활 허브: 다른 앱에서')) {
  // MainActivity의 첫 번째 intent-filter(LAUNCHER) 앞에 넣습니다.
  xml = xml.replace(/(<activity[\s\S]*?android:name="\.MainActivity"[\s\S]*?>)/, `$1${filters}`);
}

writeFileSync(path, xml);
console.log('AndroidManifest.xml 패치 완료: 알림 권한 3개, 공유받기 2개');
