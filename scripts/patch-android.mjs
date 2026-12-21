#!/usr/bin/env node
// `npx cap add android` 후 한 번 실행: AndroidManifest.xml에 알림 권한과 '공유하기' 받기 설정을 넣습니다.
import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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

// 학교 앱 알림 읽기 서비스 (사용자가 '알림 접근'을 직접 켜야 동작)
const service = `
        <!-- 학교생활 허브: 학교 앱(하이클래스·e알리미·키즈콜) 알림 읽기 -->
        <service
            android:name=".SchoolNoticeListener"
            android:label="학교생활 허브 - 학교 앱 알림 읽기"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"
            android:exported="true">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>
`;
if (!xml.includes('.SchoolNoticeListener')) {
  xml = xml.replace('</application>', `${service}    </application>`);
}
// 알림을 보낸 앱의 이름을 알아내려면 설치된 앱(런처 앱) 목록을 볼 수 있어야 합니다.
const queries = `
    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
    </queries>
`;
if (!xml.includes('<queries>')) {
  xml = xml.replace(/(<application[\s>])/, `${queries}\n    $1`);
}

writeFileSync(path, xml);

// 앱 전용 안드로이드 코드(알림 읽기 서비스·플러그인·MainActivity)를 복사합니다.
const here = dirname(fileURLToPath(import.meta.url));
const javaDir = 'android/app/src/main/java/com/stellafamily/schoolhub';
mkdirSync(javaDir, { recursive: true });
for (const f of ['MainActivity.java', 'SchoolNoticeListener.java', 'SchoolNoticesPlugin.java']) {
  copyFileSync(join(here, 'android', f), join(javaDir, f));
}
console.log('AndroidManifest.xml 패치 완료: 알림 권한 3개, 공유받기 2개, 학교 앱 알림 읽기 서비스, 자바 파일 3개');
