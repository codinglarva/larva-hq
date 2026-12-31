/**
 * 프로젝트 ID → 사옥에 보일 이름. 여기에 없는 프로젝트는 "GitHub A7F2"처럼 익명으로 나온다.
 *
 * ID는 프로젝트 폴더에서 `node hooks/doctor.mjs --local`을 실행하면 나온다.
 * 이 파일은 공개 저장소에 올라가므로 공개해도 되는 이름만 적는다. 회사 프로젝트("비공개 프로젝트")에는 이름을 붙일 수 없다.
 * `lo1_`로 시작하는 로컬 프로젝트의 ID는 기기마다 달라 기기별로 적는다.
 */
export const PROJECT_NAMES: Record<string, string> = {
  // gh1_0123456789abcdef0123456789abcdef: 'my-harness',
}
