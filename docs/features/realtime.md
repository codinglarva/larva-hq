# 실시간 연동

상태: 슬라이스 1(화면의 실시간 소스), 2(수집 서버), 3(화면을 Supabase에 연결)까지 구현했다. Supabase 프로젝트는 `wiyjolrsxeenmsutdbxl`이다. 4(Codex 훅)는 구현했고 실제 Codex 세션에서의 확인이 남았다. 5(Claude Code 훅)는 구현 전이다.

## 목표

내 Claude Code·Codex 세션에서 하네스 역할이 일하는 상태를 몇 초 안에 Larva HQ 사옥에 반영한다. 누구나 [Pages 주소](https://codinglarva.github.io/larva-hq/)에서 볼 수 있다. 데모 재생은 남긴다.

## 제외

- 화면에서 에이전트에 명령을 보내는 원격 제어
- 로그인, 다중 사용자
- 지난 날짜의 상세 기록 및 프로젝트별 통계
- Devin 세션 연동

## 확정한 결정

| 결정 | 선택 | 이유 |
|---|---|---|
| 수집·저장·전달 | Supabase 무료 프로젝트 하나 | 사용자 선택. DB와 실시간 전달이 함께 있다 |
| 열람 범위 | 누구나 | 다른 기기에서 로그인 없이 본다 |
| 공개 내용 | 역할, 상태, 익명 ID, 프로젝트 값, 신호별 수신 시각 | 작업 내용과 폴더 이름은 기기에 남긴다 |
| 보관 | 상세 기록은 당일만 공개하고 날짜별 활동 횟수는 누적한다 | 지난 날짜의 프로젝트와 활동 시각을 가린다 |
| 메인 세션 | 명시적으로 켠 기기의 사장님 신호는 사장실과 근무일지에 반영한다 | 사용자 선택 |
| 첫 도구 | Codex, 다음 Claude Code | 사용자가 가장 많이 쓰는 도구다. 둘 다 훅이 서브에이전트 이름(`agent_type`)을 준다 |

## 동작

### 흐름

1. 내 PC의 훅 스크립트가 훅 입력에서 필요한 값만 골라 Supabase Edge Function `ingest`로 보낸다.
2. `ingest`가 수집 키와 값 형식을 검사하고 `events` 테이블에 넣는다.
3. 화면은 공개 키로 오늘 기록을 읽고, 새 기록을 Realtime으로 받는다.

### 직원 훅이 보내는 값

| 값 | 내용 |
|---|---|
| `session` | `SubagentStart`마다 새로 만드는 32자리 16진수 무작위 호출 ID. 갱신과 종료까지 같은 값을 쓴다 |
| `role` | `analyst`, `architect`, `designer`, `implementer`, `verifier`, `reviewer` 중 하나 |
| `status` | `working`, `review`, `waiting`, `done` 중 하나 |
| `project` | 회사 폴더면 `비공개 프로젝트`. 허용한 계정의 GitHub·GitLab 저장소면 `gh1_`·`gl1_` + 32자리 익명 ID. 원격 없는 개인 폴더면 `lo1_` + 32자리 익명 ID. 그 밖은 보내지 않는다 |

한국 시각 기준 오늘의 모든 신호와 DB 수신 시각은 누구나 조회할 수 있다. 갱신 시각으로 도구 사용 시점을 짐작할 수 있다. 도구 이름, 인수, 결과, 프롬프트, 경로는 전송하지 않는다.

부모 세션 ID와 에이전트 ID의 해시는 로컬 상태 파일을 찾는 데 쓴다. 구버전에서 시작해 호출 ID가 없는 경우에만 종료까지 기존 해시를 전송한다.

### 사장님 신호

기기에서 `node hooks/install-codex.mjs --owner`로 켜고 `--no-owner`로 끈다. 옵션 없이 갱신하면 선택을 유지한다. 직원용 설정과 같은 폴더 분류를 통과해야 하고 서브에이전트는 제외한다. 마지막 전송 결과는 기기 내 `last-owner.json`에만 남긴다.

| Codex 훅 | 전송 상태 | 화면 |
|---|---|---|
| `UserPromptSubmit` | `working` | 자리가 비어 있으면 입장하고, 지시 후 노트북을 사용한다 |
| `UserPromptSubmit`에서 Guide 명시 | `guide` | 책을 펼친다 |
| `Stop` 또는 `Interrupt` | `done` | 짧은 동작을 마치고 약 2분간 커피를 마신 뒤 퇴장한다 |

`role`은 `owner`, `project`는 항상 `null`이다. `session`은 프로젝트용 키와 세션·턴 ID로 만든 요청별 HMAC의 앞 32자리다. 원래 ID가 없으면 건너뛴다. 훅은 프롬프트 안에서 명시적 `$harness-guide`, `$codinglarva-studio:harness-guide`와 해당 스킬 링크만 로컬에서 확인한다. 본문과 프로젝트 식별자는 전송하지 않는다.

[화면 동작 계산](../../src/data/owner.ts)은 같은 턴의 신호만 짝짓는다. 진행 중인 요청이 겹치면 가장 최근 요청을 우선한다. 종료가 유실되면 시작부터 최대 10분만 동작을 보여 준다. 이 시간은 실제 작업의 종료를 판정하지 않는다. 애니메이션 계산에는 최근 15분의 신호만 쓴다. 근무일지와 공개 API에서는 한국 시각 당일 전체 신호가 보인다. 직원 수와 프로젝트에는 사장님을 포함하지 않는다.

### 직원 훅과 상태

| 훅 | 상태 |
|---|---|
| `SubagentStart` | `working` (`verifier`, `reviewer`는 `review`) |
| `PermissionRequest` | `waiting` |
| `PostToolUse` | 시작 또는 직전 갱신 후 3분 이상 지났을 때만 `working` 또는 `review`를 다시 보낸다. 입력 대기 뒤에는 첫 `PostToolUse`에서 즉시 보낸다 |
| `SubagentStop` | `done`. 잠시 뒤 화면이 휴식으로 넘긴다 |

- 도구 실행이 끝나지 않으면 갱신 신호도 없다. [실시간 화면](../../src/domain/liveSignals.ts)은 마지막 수신 후 작업·검토는 15분, 입력 대기는 60분이 지나면 **상태 미확인**(`unknown`)으로 표시한다. 다음 신호가 오면 상태를 갱신하고, 종료한 호출의 늦은 신호는 무시한다.
- 근무일지는 같은 역할·호출·프로젝트에서 같은 상태가 이어지면 첫 시각에 한 줄만 남긴다. 입력 대기에서 작업·검토로 돌아올 때만 재개로 표시한다. 추정 근무 시간은 작업·검토 구간을 합산하며 미확인 구간은 신호가 돌아와도 더하지 않는다.
- 한 직원이 여러 호출을 맡으면 오류, 입력 대기, 검토, 작업, 상태 미확인, 완료 순으로 대표 상태를 고른다.

### 화면

- [현재 탭 제목](../../src/ui/tabTitle.ts)은 데모, 연결 중, 연결 끊김을 우선 표시한다. 연결되면 오류와 입력 대기를 함께 표시하고, 둘 다 없으면 상태 미확인, 근무 중, 기본 제목(`Larva HQ`) 순으로 표시한다. 직원별 대표 상태로 한 번씩만 세며 이름, 프로젝트, 작업 내용, ID는 넣지 않는다.
- 실시간 시계는 1초마다 갱신한다. [오늘 다시보기](../../src/data/desk.ts)는 열 때까지 받은 당일 직원·사장님 신호와 마지막 시각을 고정한다. 재생 위치 이전의 원본으로 직원 상태와 사장님 동작을 다시 계산한다. 같은 상태의 연속 갱신은 장면 목록에 한 번만 표시한다.
- 다시보기 중에도 실시간 수신과 탭 제목 갱신을 유지한다. 재생, 복귀 요약, 신문 읽음은 새 신호를 만들지 않는다. 한국 시각 자정에 재생을 종료하고 전날 복귀 요약도 비운다.
- 사장실 메뉴의 호출등은 직원 상세, 책갈피는 Guide 필터, 탁상시계는 오늘 다시보기, 접힌 신문은 애벌레일보를 연다. 스피커는 집중 모드와 외부 음악을 지원한다. [사용법](../../README.md#사옥-둘러보기)을 참고한다.
- 벽시계와 창밖 풍경은 실제 시각을 따른다. 화면의 하루와 시각은 기기 시간대와 무관하게 한국 시각이다.
- 오늘 기록이 없으면 데모가 아니라 빈 사옥(모두 휴식)을 보인다.
- 기본 주소에서는 첫 연결에 실패해도 실시간 사옥을 유지하고 연결 끊김을 표시한다.
- 사장님 이름표는 표시하지 않는다. 동작 메뉴는 데모 재생 막대에서만 열린다. 실제 사옥과 모의 실시간 화면은 수신한 신호로만 동작을 정한다.
- 주소 옵션: 없으면 실제 기록, `?demo`와 데모 재생 옵션(`?t`, `?pause`)은 데모, `?live=mock`은 모의 기록, `?live=manual`은 빈 실시간 화면이다.
- 화면은 공개 키(`src/data/supabaseFeed.ts`)로 읽기만 한다. 구독 준비 알림이 올 때마다(처음과 다시 붙었을 때) 오늘 기록을 다시 읽고, 기록 번호로 중복을 거른다.
- 연결이 끊기면 마지막으로 받은 기록을 표시하고, 다시 연결되면 놓친 기록을 읽는다.
- 메인 세션 상황판, 옆 패널의 메인 세션 줄, 근무일지의 "메인 세션" 필터는 실시간 모드에서 숨긴다.
- 작업 내용 칸은 상태 문구로 채운다.
- 프로젝트 단계는 마지막으로 일한 역할까지만 표시한다. 역할로는 "완료"를 알 수 없다.

### 예외

- 직원 훅은 전송을 최대 3초 기다린다. 네트워크나 Supabase에 문제가 있어도 에이전트는 작업을 이어간다.
- Supabase 무료 프로젝트는 7일간 DB 활동이 적으면 멈춘다. 프로젝트가 멈춘 경우 대시보드에서 직접 재개한다.
- 사장님 신호는 선택한 기기에서만 전송한다. 전송에 실패한 활동은 통계에서도 빠진다.

## 수집 서버 (슬라이스 2)

- 테이블과 권한: [`supabase/migrations/20261228000000_events.sql`](../../supabase/migrations/20261228000000_events.sql). 공개 키는 한국 시각으로 오늘 기록만 읽는다. 기존 00:05 삭제 작업은 일일 통계 적용 후 집계에 성공한 날짜의 상세 기록만 지운다.
- 수집 함수: [`supabase/functions/ingest`](../../supabase/functions/ingest/index.ts). 검사 규칙은 [`validate.ts`](../../supabase/functions/ingest/validate.ts)에 있다.
- 시각은 훅이 보내지 않고 DB가 받은 때로 적는다.
- Realtime 구독은 채널이 `SUBSCRIBED`가 된 뒤에도 `Subscribed to PostgreSQL` 알림이 오기 전(실측 수 초)에는 기록을 전달하지 않는다. 화면은 그 알림 뒤에 오늘 기록을 한 번 더 읽어야 한다(슬라이스 3).

요청:

```
POST https://<프로젝트 ID>.supabase.co/functions/v1/ingest
x-ingest-key: <수집 키>
content-type: application/json

{"session":"a3f1c29b7d504e68","role":"implementer","status":"working","project":"비공개 프로젝트"}
```

| 응답 | 뜻 |
|---|---|
| 201 | 저장했다 |
| 400 | JSON이 아니거나, 정해지지 않은 필드가 있거나, 값이 규칙에 맞지 않는다 |
| 401 | 수집 키가 없거나 틀리다 |
| 405, 413 | POST가 아니다, 본문이 1KB를 넘는다 |

- `session`: 16~64자 16진수. `project`: 글자·숫자·공백·`.`·`_`·`-`로 1~40자, 생략할 수 있다.

### 일일 통계 적용

사장님 신호를 이미 배포한 서버는 Supabase SQL Editor에서 [일일 통계 마이그레이션](../../supabase/migrations/20261231080553_daily_activity.sql) 전체를 기존 `larva-hq-purge` 작업 소유자로 한 번에 실행한다. 이 경로에서는 수집 함수 재배포나 키 교체가 필요 없다. 기존 작업을 찾지 못하면 다른 작업을 새로 만들지 않고 중단한다. 대시보드에서 직접 적용한 경우 나중에 CLI를 쓰기 전 마이그레이션 이력을 확인한다.

- 저장 전 트리거가 기존 별칭과 새 별칭을 `비공개 프로젝트`로 바꾼다. 회사 폴더는 기기에서 먼저 가린다. 직원의 유효한 개인 익명 ID는 유지한다. 사장님의 프로젝트는 반드시 null이다.
- 한국 시각 자정이 지나면 전날 상세는 공개 조회에서 빠진다. 00시 05분에 `larva_internal.close_days()`가 전날까지 미집계 날짜를 처리한다. 같은 트랜잭션에서 집계한 날짜의 원본을 지운다. 실패하면 원본이 남아 다음 실행 때 재처리된다.
- `daily_activity`는 날짜와 역할당 한 행이다. 사장님은 `working` 또는 `guide`인 서로 다른 요청 수와 그중 Guide 수, 직원은 `working` 또는 `review`가 있었던 고유 세션 수를 센다. 일자는 DB 수신 시각 기준이다. 자정 후 종료만 온 세션은 다음 날에 더하지 않는다. 활동이 없던 날도 0으로 남긴다.
- [사옥의 최근 활동](../../src/ui/SidePanel.tsx)은 당일 근무일지에서 사장님을 포함한 최신 6건의 시각, 역할, 동작만 보여준다. 직원 수는 여섯 역할로 계산한다.
- [근무일지](../../src/ui/LogView.tsx)는 [오늘 기록](../../src/data/ownerLog.ts)과 [날짜별 통계](../../src/ui/DailyStats.tsx)를 나눠 보여준다. 공개 키로 `daily_activity`의 `day, role, activity_count, guide_count`만 읽고 오늘은 수신한 신호로 계산한다. 데이터 조회 실패 시 오늘만 표시하고 다시 조회할 수 있다.
- 적용 직후 `select jobname, schedule, command from cron.job where jobname = 'larva-hq-purge';` 결과가 한 행이고 실행 명령이 `select larva_internal.close_days()`인지 확인한다. [회귀 테스트](../../supabase/tests/daily_activity.sql)는 격리된 로컬 DB에서만 실행한다.

### 사장님 신호 배포

GitHub Pages는 `main`을 푸시하면 자동으로 바뀐다. Supabase 서버는 프로젝트 관리 계정으로 저장소 루트에서 한 번만 갱신한다. 수집 키는 교체하지 않는다.

```powershell
npx supabase login
npx supabase link --project-ref wiyjolrsxeenmsutdbxl
npx supabase db push --dry-run
```

직원 전용 서버에서 업그레이드하면 [사장님 신호 마이그레이션](../../supabase/migrations/20261231000000_owner_signals.sql)과 일일 통계 마이그레이션 순으로 적용한다. 기존 `events` 생성 파일이 다시 보이면 먼저 프로젝트와 마이그레이션 이력을 대조한다. DB를 적용한 다음 수집 함수를 올린다. 기존 `config.toml`의 수집 키 검증 설정을 유지한다.

```powershell
npx supabase db push
npx supabase functions deploy ingest --project-ref wiyjolrsxeenmsutdbxl --use-api
```

서버 반영 후 기기별로 [사장님 동작 켜기](../../README.md#사장님-동작-켜기)를 따른다. 실제 대화 뒤 `node hooks/doctor.mjs --local`의 사장님 전송 결과가 201이면 수집 성공이다. 400이면 수집 함수의 버전과 입력 형식, 401이면 수집 키, 502이면 DB 반영 여부를 확인한다.

## Codex 훅 (슬라이스 4)

기존 기기는 [직원 훅 갱신 절차](../../README.md#기존-기기에서-직원-훅-갱신하기)를 따른다. 신호 갱신에 서버 변경은 필요 없다.

- 훅 스크립트: [`hooks/report.mjs`](../../hooks/report.mjs). Node.js 기본 기능만 쓴다. 직원 신호는 `agent_type`, `agent_id`, `session_id`, `cwd`, `hook_event_name`을 사용한다. 사장님 신호는 `turn_id`와 명시적 Guide 호출 여부도 확인한다. 실패해도 출력 없이 0으로 끝난다.
- 설치: [`hooks/install-codex.mjs`](../../hooks/install-codex.mjs). 스크립트를 `~/.config/larva-hq/report.mjs`로 복사하고, `~/.codex/hooks.json`에 직원 훅 4개와 선택한 경우 사장님 훅 3개를 백그라운드(`async`)로 등록한다. 기존 훅은 건드리지 않는다.
- 점검: [`hooks/doctor.mjs`](../../hooks/doctor.mjs). 설정 파일, 수집 키 일치, 훅 등록, 역할 파일, 마지막으로 받은 역할 이름과 전송 결과를 확인한다. 키는 빈 본문을 보내 확인하므로(맞으면 400, 틀리면 401) 기록이 남지 않는다. 훅은 점검용으로 마지막 훅 이름, 역할 이름, 전송 결과를 `~/.config/larva-hq/last.json`에만 적고 밖으로 보내지 않는다. 한 번의 역할 호출은 시작할 때 정한 분류를 `state/<세션 해시>.project`에 적어 완료까지 쓰고 지운다(회사 폴더는 언제나 먼저). 설치하면 `doctor.mjs`도 설정 폴더에 복사된다.
- 설정: `~/.config/larva-hq/config.json`(권한 600). `url`, `key`(수집 키), `projectKey`(프로젝트용 키), `company`(회사 폴더), `accounts`(허용한 계정·그룹), `personal`(개인 폴더), `owner`(사장님 훅 활성화). 예전의 `projects`(폴더 → 별칭)는 읽지 않는다.
- 프로젝트 분류: [`hooks/project.mjs`](../../hooks/project.mjs). DB에서는 별칭 노출을 한 번 더 막는다.
  1. 작업 폴더가 `company` 안이면 Git을 읽지 않고 `비공개 프로젝트`. 링크를 푼 경로와 풀지 않은 경로 중 하나라도 안이면 회사로 본다.
  2. 가장 가까운 `.git`의 설정 파일에서 `origin` 주소를 직접 읽는다(`git` 명령을 실행하지 않는다). 워크트리와 서브모듈은 `.git` 파일이 가리키는 곳을 따라간다. 읽지 못하거나, Git이 받지 않는 줄이 있거나, 실제 원격을 알 수 없으면(`include`, `url.*.insteadOf`, 워크트리 전용 설정 `config.worktree`의 원격) 보내지 않는다(`git-error`). 사용자 전체 설정(`~/.gitconfig`)은 읽지 않는다. `.git`이 회사 폴더 안의 저장소를 가리키는 워크트리도 회사로 본다. `origin` 없이 다른 원격만 있으면 보내지 않는다.
  3. 주소를 `호스트/소유자…/저장소`로 정리한다. 소문자로 통일하고 인증 정보, 포트, 끝의 `.git`과 `/`를 뗀다. `github.com`, `gitlab.com`(과 두 서비스의 443 SSH 호스트)만 받는다. `accounts`의 항목과 경로 단위로 앞부분이 같아야 하며, 아니면 보내지 않는다.
  4. ID는 `HMAC-SHA-256(projectKey, 정리한 주소)`의 앞 32자리에 `gh1_`·`gl1_`을 붙인다.
  5. 원격이 하나도 없으면 `personal` 안일 때만 `lo1_` ID를 만든다. 대상은 저장소 폴더, 저장소가 없으면 `personal` 바로 아래 폴더의 실제 경로다.
- 표시 이름: [`src/data/projectNames.ts`](../../src/data/projectNames.ts)에 있으면 그 이름, 없으면 `GitHub A7F2`·`GitLab C920`·`로컬 A7F2`. 앞 네 자리가 겹치면 자릿수를 늘린다. 예전 별칭은 `비공개 프로젝트`로 통합한다.

- `agent_type`이 여섯 역할에 속하고 `agent_id`가 있는 직원만 [직원 훅과 상태](#직원-훅과-상태) 표에 따라 전송한다.
- `error`를 내는 훅은 아직 없다.
- 하네스의 역할 이름이 `agent_type`에 그대로 오는지는 실제 Codex 세션으로 확인해야 한다. 문서와 훅 입력 스키마만 확인했다.

## 슬라이스와 통과 기준

| # | 내용 | 통과 기준 |
|---|---|---|
| 1 | 화면의 실시간 소스: 구독할 수 있는 소스 계약, 초 단위 시계, 빈 사옥, 끊김 표시 | 모의 이벤트를 흘리면 3초 안에 직원의 상태 표시가 바뀌고 이동을 시작한다. 끊으면 끊김 표시가 뜬다. 주소 옵션으로 데모와 실시간을 바꾼다. 기존 테스트가 통과한다 |
| 2 | Supabase 테이블, 권한, `ingest` 함수, 일일 삭제 | 수집 키가 없거나 틀린 POST는 401. 공개 키로 넣기·고치기·지우기는 거부. `/`나 `\`가 든 값과 허용 목록 밖 역할·상태는 거부. 올바른 POST는 Realtime으로 도착한다 |
| 3 | Pages 화면을 Supabase에 연결 | 휴대폰에서 Pages 주소를 열면 PC에서 보낸 이벤트가 3초 안에 상태 표시에 반영된다. 늦게 연 기기에도 오늘 기록과 현재 상태가 나온다 |
| 4 | Codex 훅과 설치 스크립트 | 실제 세션에서 `implementer`를 부르면 개발 선임이 일한다. 서브에이전트의 권한 요청에 벨이 뜬다. `events`의 모든 열에 `/`, `\`가 없고 `project`는 익명 ID이거나 `비공개 프로젝트`다. 네트워크를 끊어도 세션이 막히지 않는다 |
| 5 | Claude Code 훅 | 4와 같은 장면이 Claude Code 세션에서 재현된다 |

## 관련 코드

- 이벤트 형식: [`src/domain/types.ts`](../../src/domain/types.ts) `SessionEvent`
- 데이터 공급 경계: [`src/data/source.ts`](../../src/data/source.ts) `OfficeSource`
- 상태 계산: [`src/domain/derive.ts`](../../src/domain/derive.ts)
- 재생 시계: [`src/ui/usePlayback.ts`](../../src/ui/usePlayback.ts)

## 검토 기록

구현자와 분리된 검토자가 코드와 공식 문서(Claude Code 훅, Codex 훅, Supabase)를 읽고 이 계획을 검토했다. 실행 검증은 하지 않았다. 검토에서 나온 높음 5건(메인 세션 여러 개, 서브에이전트 세션 키, 끝난 직원이 남는 문제, 분 단위 시계, 입력 대기 오탐)은 위 설계에 반영했다.
