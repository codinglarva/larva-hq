# <img src="./src/assets/logo.svg" alt="" height="40" /> larva-hq
CodingLarva Studio 픽셀 아트 사옥 관제 화면 (AI 에이전트 작업 상태 시각화, 프론트엔드 데모)

## 바로 보기

- 실시간 사옥: https://codinglarva.github.io/larva-hq/
- 데모 재생: https://codinglarva.github.io/larva-hq/?demo
- 모의 기록으로 보는 실시간 화면: https://codinglarva.github.io/larva-hq/?live=mock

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
