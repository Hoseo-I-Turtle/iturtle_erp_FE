// @jemin6372
/**
 * 행 추가 폼에서 입력 중인 상세 코드 초안(코드 · 이름 · 참조 칸 5개)이다.
 * 공통코드 화면과 행 추가 폼(CodeAddForm)이 주고받는다.
 */
export type CodeDraft = { code: string; name: string; refs: string[] }
export const EMPTY_DRAFT: CodeDraft = { code: '', name: '', refs: ['', '', '', '', ''] }
