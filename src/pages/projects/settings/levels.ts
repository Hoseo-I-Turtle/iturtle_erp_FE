import type { JenkinsLevel, VaultLevel } from '../../../api/projects'

export const VAULT: Record<VaultLevel, string> = { NONE: '없음', READ: '읽기', WRITE: '쓰기' }
export const JENKINS: Record<JenkinsLevel, string> = { NONE: '없음', READ: '읽기', BUILD: '빌드' }
// @jemin6372
/** 수준 이름표(코드 → 이름)를 셀렉트 선택지(value · label) 목록으로 바꾼다. */
export const opts = <T extends string>(m: Record<T, string>) => (Object.keys(m) as T[]).map((v) => ({ value: v, label: m[v] }))

export const SYNC_TEXT = {
  VAULT: { ok: '정책 · 그룹 만들어짐', fail: '정책 · 그룹 만들기 실패', pending: '정책 · 그룹 만드는 중' },
  JENKINS: { ok: '항목 역할 만들어짐', fail: '항목 역할 만들기 실패', pending: '항목 역할 만드는 중' },
}

/**
 * 프로비저닝 상태를 따로 보여 주는 서비스(Vault · Jenkins) 종류다.
 * 프로젝트 설정 화면 · 서비스 권한 카드 · 프로비저닝 상태 표시가 쓴다.
 */
export type SyncService = 'VAULT' | 'JENKINS'
