# <img src="./src/assets/logo.svg" alt="" height="40" /> larva-hq
CodingLarva Studio 픽셀 아트 사옥 관제 화면 (AI 에이전트 작업 상태 시각화, 프론트엔드 데모)

## 바로 보기

- 실시간 사옥: https://codinglarva.github.io/larva-hq/
- 데모 재생: https://codinglarva.github.io/larva-hq/?demo
- 모의 기록으로 보는 실시간 화면: https://codinglarva.github.io/larva-hq/?live=mock

## 내 Codex 세션을 사옥에 연결하기

Node.js 18 이상이 필요합니다. macOS, Linux, Windows에서 같은 명령을 씁니다.

1. Supabase 대시보드(Edge Functions → Secrets)에서 `INGEST_KEY`를 새 무작위 값으로 바꿉니다. 값은 `openssl rand -hex 32`로 만들 수 있습니다.
2. `node hooks/install-codex.mjs`를 실행하고 그 값을 입력합니다. 나중에 키를 바꾸면 다시 실행해 새 값을 입력합니다.
3. 이어서 사옥에 이름을 보일 프로젝트 폴더와 공개 별칭을 묻습니다. 폴더 경로를 입력하고, 별칭은 Enter를 누르면 폴더 이름을 씁니다. 여러 개를 적을 수 있고 폴더에서 Enter를 누르면 끝납니다. 적지 않은 폴더는 "비공개 프로젝트"로 나옵니다. 나중에 더하려면 설치 명령을 다시 실행합니다(키는 Enter로 유지). 지우거나 고치려면 `~/.config/larva-hq/config.json`(Windows는 `%USERPROFILE%\.config\larva-hq\config.json`)의 `projects`를 직접 편집합니다.
4. Codex를 열고 `/hooks`에서 새 훅을 신뢰합니다. 신뢰하지 않은 훅은 실행되지 않습니다.

그 뒤로는 평소대로 Codex를 쓰면 됩니다. `implementer`, `verifier` 같은 역할을 부를 때마다 해당 직원이 움직입니다. 메인 세션이 직접 한 작업은 나오지 않습니다. 훅은 역할, 상태, 별칭, 세션 해시만 보냅니다.

직원이 움직이지 않으면 `node hooks/doctor.mjs`를 실행합니다. Node 버전, 설정 파일, 수집 키 일치, Codex 훅 등록, 역할 파일(`.codex/agents/`), Codex가 마지막으로 넘긴 역할 이름과 전송 결과를 차례로 점검합니다. 점검은 사옥에 기록을 남기지 않고 수집 키를 출력하지 않습니다. 훅은 점검용으로 마지막 역할 이름과 전송 결과를 내 기기의 `last.json`에만 적어 둡니다.

## 실행

Node 20 이상이 필요합니다.

```bash
npm install
npm run dev        # 개발 서버
npm run typecheck  # 타입 검사
npm test           # 계산 함수 테스트
npm run build      # 배포용 빌드
```

주소 뒤에 `?demo`를 붙이면 데모 시나리오(09:00~11:12)가 자동으로 재생됩니다. 옵션이 없으면 실제 기록을 보입니다. 아래 막대에서 일시정지, 배속, 시각 이동을 할 수 있습니다. 주소 뒤에 `?t=45`를 붙이면 그 시각(분, 0~132)에서 시작하고, `&pause=1`을 더하면 멈춘 채 시작합니다.

위쪽에는 일하는 직원·대기 중·확인 필요(오류, 입력 대기, 상태 미확인)·진행 프로젝트 수가 나옵니다. 사옥의 직원이나 옆 목록을 누르면 그 직원의 현재 작업, 단계, 진행 중인 세션, 최근 기록이 열리고 Esc로 닫습니다. 화면 폭이 1320px보다 좁으면 목록은 위쪽 "직원" 버튼으로 엽니다.

## 구조

| 폴더 | 내용 |
|---|---|
| `src/assets` | 직원 스프라이트, 팔레트, 사옥 배치 좌표 |
| `src/domain` | 이벤트·상태 타입과 계산 함수 |
| `src/data` | 데모 이벤트와 데이터 공급 경계(`OfficeSource`) |
| `src/office` | PixiJS 사옥 장면 |
| `src/ui` | React + Tailwind 화면 |
