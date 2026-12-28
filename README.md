# larva-hq
CodingLarva Studio 픽셀 아트 사옥 관제 화면 (AI 에이전트 작업 상태 시각화, 프론트엔드 데모)

## 실행

Node 20 이상이 필요합니다.

```bash
npm install
npm run dev        # 개발 서버
npm run typecheck  # 타입 검사
npm test           # 계산 함수 테스트
npm run build      # 배포용 빌드
```

지금은 데모 데이터의 한 시각만 보여줍니다. 주소 뒤에 `?t=45`처럼 분 단위 값을 붙이면 다른 시각의 상태를 볼 수 있습니다(0~132).

## 구조

| 폴더 | 내용 |
|---|---|
| `src/assets` | 직원 스프라이트, 팔레트, 사옥 배치 좌표 |
| `src/domain` | 이벤트·상태 타입과 계산 함수 |
| `src/data` | 데모 이벤트와 데이터 공급 경계(`OfficeSource`) |
| `src/office` | PixiJS 사옥 장면 |
| `src/ui` | React + Tailwind 화면 |
