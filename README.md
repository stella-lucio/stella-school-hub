# 학교생활 허브

서윤이 학교생활(시간표·급식·학사일정·방과후·학원·준비물·마감)을 한 화면에 모으는 **우리 가족 전용 안드로이드 앱**입니다.

- 앱: Vite + Capacitor 9 + Firebase(Auth·Firestore·AI Logic·App Check)
- 공공 데이터 수집: GitHub Actions → Firestore (나이스·기상청·에어코리아)
- 배포: Google Play 내부 테스트 (아빠·엄마·서윤이 3명)
- 요금: Firebase Spark(무료) + Gemini 무료 등급 + GitHub Actions 무료 분량

## 폴더 구성

| 경로 | 내용 |
| --- | --- |
| `src/` | 앱 화면 (오늘·시간표·급식·일정·마감·학원·준비물·사진 등록·설정·서윤이 화면) |
| `shared/` | 앱과 수집기가 같이 쓰는 파서·계산 (날짜, 나이스, 날씨, 하루 모델, 알림 문구) |
| `collector/` | GitHub Actions에서 도는 공공 데이터 수집기와 학교 코드 검색 |
| `.github/workflows/collect.yml` | 수집 일정 (학교 데이터 매일 05:00, 날씨 06:10~21:10 매시) |
| `firestore.rules` | 가족만 읽고 쓰는 보안 규칙 (아이 계정은 준비물 체크만) |
| `scripts/patch-android.mjs` | 안드로이드 프로젝트에 알림 권한·공유받기 설정 추가 |
| `test/` | 파서·알림 단위 테스트 (`npm test`) |

## 0. 데모로 먼저 보기

```bash
npm install
npm run demo
```

브라우저에서 `http://localhost:5173/?date=20270308` 을 열면 데모 데이터로 모든 화면을 볼 수 있습니다. `?date=` 로 원하는 날을 지정합니다. 설정 화면의 '서윤이 화면 미리보기'로 아이 화면도 볼 수 있습니다.

## 1. Firebase 프로젝트 만들기 (Spark 요금제 유지)

1. [Firebase 콘솔](https://console.firebase.google.com/)에서 새 프로젝트를 만듭니다. Google Analytics는 꺼도 됩니다. **결제 계정은 연결하지 않습니다.**
2. **Authentication** → 로그인 방법 → **Google** 사용 설정.
3. **Firestore Database** → 데이터베이스 만들기 → 위치 `asia-northeast3 (서울)` → 프로덕션 모드.
4. Firestore → **규칙** 탭에 `firestore.rules` 내용을 붙여 넣고 게시합니다.
5. 프로젝트 설정 → 내 앱 → **웹 앱** 추가 → 나오는 `firebaseConfig` 값을 `.env`에 넣습니다 (`.env.example` 복사).
6. 프로젝트 설정 → 내 앱 → **Android 앱** 추가
   - 패키지 이름: `com.stellafamily.schoolhub`
   - `google-services.json` 을 내려받아 두었다가 6단계에서 `android/app/` 에 넣습니다.
   - **SHA-1 지문**을 등록해야 Google 로그인이 됩니다. 디버그 키, 업로드 키, Play 앱 서명 키(7단계 후 Play Console에서 확인) 세 가지를 모두 추가하세요.

## 2. 가족 문서 만들기

Firestore 콘솔에서 컬렉션 `families`, 문서 ID는 `.env`의 `VITE_FAMILY_ID`(예: `seoyun-family`)로 만듭니다.

| 필드 | 타입 | 값 |
| --- | --- | --- |
| `name` | string | `서윤이네` |
| `members` | map | 아래처럼 Gmail 주소를 키로 |
| `settings` | map | 비워 두면 앱 설정 화면에서 채웁니다 |

```
members
  아빠@gmail.com : { role: "parent", name: "아빠" }
  엄마@gmail.com : { role: "parent", name: "엄마" }
  서윤@gmail.com : { role: "child",  name: "서윤" }
```

이메일은 Google 계정과 정확히 같아야 합니다. `role: child` 계정으로 로그인하면 자동으로 서윤이 화면만 열립니다.

## 3. Gemini(AI Logic)와 App Check

1. Firebase 콘솔 → **AI Logic** → 시작하기 → **Gemini Developer API** 선택. 무료 등급은 Spark에서 쓸 수 있습니다.
2. 사용할 모델은 `.env`의 `VITE_GEMINI_MODEL` (기본 `gemini-flash-latest`). [AI Studio](https://aistudio.google.com/)의 무료 등급 모델 목록에서 확인하세요.
3. **App Check** → Android 앱에 **Play Integrity** 등록. Play Console의 앱 무결성 메뉴에서 Cloud 프로젝트를 연결해야 합니다.
4. 앱이 정상 동작하는 것을 확인한 뒤 App Check에서 **AI Logic 적용(Enforce)** 을 켭니다.
5. 내부 테스트 전 로컬 기기로 시험할 때는 `.env`에 `VITE_APPCHECK_DEBUG=true` 로 빌드하고, `adb logcat | grep DebugAppCheckProvider` 로 나온 토큰을 App Check → 디버그 토큰 관리에 등록합니다. **Play에 올리는 빌드는 반드시 false**로 하세요.

> 무료 등급에서는 보낸 사진과 응답이 Google 제품 개선에 쓰입니다. 앱은 사진을 보내기 전에 이름·반·연락처를 검은 상자로 가리는 단계를 거치고, 원본 사진은 저장하지 않습니다.

## 4. 공공 데이터 인증키

| 키 | 신청하는 곳 |
| --- | --- |
| `NEIS_KEY` | [나이스 교육정보 개방 포털](https://open.neis.go.kr/) → 인증키 신청 |
| `DATA_GO_KR_KEY` | [공공데이터포털](https://www.data.go.kr/)에서 아래 두 API 활용신청 후 **일반 인증키(Decoding)** |

- 기상청_단기예보 조회서비스 (`VilageFcstInfoService_2.0`)
- 한국환경공단_에어코리아_대기오염정보 (`ArpltnInforInqireSvc`)

학교 코드 찾기:

```bash
cd collector
npm install
NEIS_KEY=발급받은키 node find-school.mjs 학교이름
```

나온 **교육청 코드**와 **학교 코드**를 앱 설정 화면에 넣습니다. 학교 위치의 위도·경도를 넣으면 기상청 격자 좌표가 자동 계산되고, 미세먼지 측정소 이름은 [에어코리아](https://www.airkorea.or.kr/)에서 학교와 가까운 측정소를 고르면 됩니다.

## 5. GitHub 저장소와 자동 수집

1. 이 폴더를 **비공개(private)** GitHub 저장소에 올립니다. 학교 정보가 담기므로 공개 저장소로 두지 마세요.
2. 저장소 Settings → Secrets and variables → Actions → **Secrets**에 아래 4개를 등록합니다.

| Secret | 값 |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Firebase 콘솔 → 프로젝트 설정 → 서비스 계정 → 새 비공개 키 생성 → JSON 파일 **내용 전체** |
| `FAMILY_ID` | `seoyun-family` (2단계 문서 ID) |
| `NEIS_KEY` | 나이스 인증키 |
| `DATA_GO_KR_KEY` | 공공데이터포털 디코딩 인증키 |

3. Actions 탭 → **공공 데이터 수집** → Run workflow → `all` 로 한 번 실행해 로그를 확인합니다.
4. 이후 자동으로 하루 17번(학교 1번, 날씨 16번) 실행됩니다. 비공개 저장소 무료 분량(월 2,000분) 안에서 월 약 510분을 씁니다.

## 6. 안드로이드 앱 빌드

필요한 것: **Node.js 24 이상**, Android Studio (Android SDK 37).

```bash
npm install
cp .env.example .env        # 1단계 값 채우기, VITE_APPCHECK_DEBUG=false
npm run build
npx cap add android
node scripts/patch-android.mjs
cp ~/Downloads/google-services.json android/app/
npx cap sync android
npx cap open android
```

Android Studio에서 **Build → Generate Signed App Bundle** 로 `.aab` 를 만듭니다. 이때 만든 **업로드 키(keystore)** 는 꼭 따로 백업하세요. 코드를 고친 뒤에는 `npm run android:sync` 후 다시 빌드합니다.

### Android Studio 없이 GitHub에서 빌드하기

1. 업로드 키를 한 번 만듭니다 (Java가 있는 PC에서, 비밀번호는 직접 정해 입력):
   ```bash
   keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   base64 -w0 upload.jks > upload.jks.b64      # macOS: base64 -i upload.jks -o upload.jks.b64
   ```
   `upload.jks` 와 비밀번호는 안전한 곳에 백업하세요. 잃어버리면 Play 업로드 키 재설정을 요청해야 합니다.
2. 저장소 Secrets에 추가: `FIREBASE_WEB_CONFIG`(.env 내용 전체), `GOOGLE_SERVICES_JSON`(파일 내용 전체), `UPLOAD_KEYSTORE_BASE64`(upload.jks.b64 내용), `UPLOAD_KEYSTORE_PASSWORD`, `UPLOAD_KEY_ALIAS`(`upload`), `UPLOAD_KEY_PASSWORD`.
3. Actions → **안드로이드 앱 빌드** → Run workflow (버전 코드는 올릴 때마다 1씩 올리기) → 끝나면 Artifacts에서 `.aab` 를 내려받아 Play Console에 올립니다.
4. 업로드 키의 SHA-1(`keytool -list -v -keystore upload.jks`)도 Firebase Android 앱에 추가하세요.

## 7. Google Play 내부 테스트로 배포

1. Play Console → 앱 만들기 → **테스트 → 내부 테스트** → 테스터 목록에 아빠·엄마·서윤 Gmail 추가.
2. 새 버전 만들기 → `.aab` 업로드 → 출시.
3. 테스터 참여 링크를 각 기기에서 열어 설치합니다.
4. Play Console → 앱 무결성 → **앱 서명 키 인증서의 SHA-1** 을 Firebase Android 앱에 추가합니다. 빠뜨리면 Play에서 설치한 앱에서 Google 로그인이 실패합니다.

## 8. 첫 실행 체크리스트

- [ ] 부모 계정으로 로그인 → 설정에서 학교 코드·학년·반·요일별 하교 시각·위경도·측정소 저장
- [ ] Actions에서 수집 다시 실행 → 오늘·급식·일정 화면에 데이터 확인
- [ ] 학원 탭에서 바이올린·방송댄스·학원 요일과 준비물 등록
- [ ] 설정 → 알림 권한 확인 → **정확한 시각 알림 허용** → 테스트 알림
- [ ] 휴대폰 설정에서 이 앱의 **배터리 최적화 제외** (알림이 늦게 오는 것 방지)
- [ ] 서윤이 기기에서 서윤이 계정으로 로그인 → 서윤이 화면 확인
- [ ] 하이클래스 화면 캡처 → 공유하기 → 학교생활 허브 → 가리기 → 분석 → 저장

## 문제 해결

| 증상 | 확인할 것 |
| --- | --- |
| Google 로그인 실패 | Firebase Android 앱에 SHA-1 세 개(디버그·업로드·Play 앱 서명)가 모두 있는지, `google-services.json` 이 최신인지 |
| "가족 목록에 없는 계정" | `members` 키의 이메일 철자, `VITE_FAMILY_ID` 와 문서 ID가 같은지 |
| 급식·일정이 비어 있음 | Actions 로그, 설정의 교육청·학교 코드, 나이스 키 |
| 기상청·에어코리아 오류 | 공공데이터포털 키를 **디코딩** 키로 넣었는지, 활용신청 승인 후 1시간이 지났는지 |
| 사진 분석 실패 | AI Logic 시작 여부, App Check 적용 후라면 Play에서 설치했거나 디버그 토큰을 등록했는지 |
| 알림이 늦게 옴 | 정확한 시각 알림 권한, 배터리 최적화 제외 |

## 개발 명령

```bash
npm run demo      # 데모 데이터로 개발 서버
npm run dev       # .env 의 Firebase 로 개발 서버 (브라우저에서는 알림·공유받기 없음)
npm test          # 단위 테스트
npm run build     # dist/ 빌드
```

## 가족 Google 캘린더 연동 (선택)

학교 일정 화면과 오늘 화면에 가족 Google 캘린더 일정을 함께 보여 줍니다. 수집기가 매시간 iCal 주소를 읽어 Firestore `feeds/familyCalendar`에 저장합니다.

1. 컴퓨터 브라우저에서 Google 캘린더 → 왼쪽 캘린더 이름의 ⋮ → **설정 및 공유**
2. 아래쪽 **캘린더 통합 → iCal 형식의 비공개 주소**를 복사합니다.
3. GitHub Secret `FAMILY_CALENDARS`에 한 줄에 하나씩 `이름|주소` 형식으로 넣습니다.
   ```
   엄마|https://calendar.google.com/calendar/ical/.../private-.../basic.ics
   ```
- 비공개 주소는 그 캘린더 전체를 읽을 수 있는 열쇠입니다. 대화나 메신저에 붙여 넣지 마세요. 노출되면 같은 화면에서 **재설정**하면 이전 주소는 바로 막힙니다.
- 아이 계정도 이 일정을 볼 수 있으니, 개인 일정이 많은 캘린더보다 가족용 캘린더(예: "서윤이네")를 따로 만들어 쓰는 것을 권합니다.
