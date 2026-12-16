// @jbkim4040
import type { Candidate, Platform, ReleaseItem, ReleaseList, ReleaseState } from '../../../api/storeReleases'

export const storeNames = { ANDROID: 'Google Play', IOS: 'App Store' }
export const states: Record<ReleaseState, string> = {
  DRAFT: '점검 중', APPROVED: '제출 승인', STAGED: '출시 초안', SUBMITTED: '심사 중',
  REJECTED: '반려', ACCEPTED: '심사 통과', RELEASED: '출시 완료',
}
export const statuses = { PENDING: '미확인', IN_PROGRESS: '진행 중', DONE: '완료', BLOCKED: '차단', NA: '해당 없음' }
export const scopes = { REQUIRED: '필수', CONDITIONAL: '조건', INTERNAL: '내부' }
export const editable = (state: ReleaseState) => state === 'DRAFT' || state === 'REJECTED'
export const resolved = (item: ReleaseItem) =>
  (item.status === 'DONE' || (item.status === 'NA' && item.scope !== 'REQUIRED')) && !!item.evidence?.trim()

/** 출시 후 확인은 사전 승인에서 제외한다. 내부 점검도 차단으로 표시하면 해결해야 한다. */
export function progress(items: ReleaseItem[]) {
  const before = items.filter((item) => !item.postRelease)
  const required = before.filter((item) => item.scope !== 'INTERNAL')
  const pending = required.filter((item) => !resolved(item))
  const blocked = before.filter((item) => item.status === 'BLOCKED')
  return {
    done: required.length - pending.length,
    total: required.length,
    blocked: blocked.length,
    ready: required.some((item) => item.scope === 'REQUIRED') && !pending.length && !blocked.length,
  }
}

export function candidateError(candidate: Candidate) {
  if (!/^[0-9]{1,6}(\.[0-9]{1,6}){0,2}$/.test(candidate.version)) return '버전은 숫자와 마침표로 입력해 주세요. 예) 1.2.0'
  if (!/^[1-9][0-9]{0,9}$/.test(candidate.buildNumber)) return '빌드 번호는 0으로 시작하지 않는 10자리 이내의 양수여야 해요.'
  if (candidate.platform === 'ANDROID' && Number(candidate.buildNumber) > 2100000000) return 'Android 빌드 번호는 21억 이하여야 해요.'
  if (!/^[0-9a-f]{40}$/.test(candidate.commit)) return 'Git 커밋의 전체 SHA 40자리를 입력해 주세요.'
  return null
}

export function validQaRun(projectKey: string, value: string) {
  const prefix = `https://lab.iturtle.win/qa/projects/${encodeURIComponent(projectKey)}/runs/`
  const id = value.startsWith(prefix) ? value.slice(prefix.length) : value
  return /^[1-9][0-9]{0,17}$/.test(id)
}

/** URL에 특정 앱·빌드가 있으면 다른 후보로 대체하지 않는다. */
export function releaseSelection(list: ReleaseList, params: URLSearchParams) {
  const store = params.get('store')
  const platform: Platform = store === 'IOS' || store === 'ANDROID' ? store : list.releases[0]?.platform ?? list.apps[0]?.platform ?? 'ANDROID'
  const apps = list.apps.filter((app) => app.platform === platform)
  const preferred = params.get('app') ?? list.releases.find((release) => release.platform === platform)?.appId
  const app = preferred == null ? apps[0] : apps.find((a) => a.appId === preferred)
  const options = list.releases.filter((r) => r.platform === platform && r.appId === app?.appId)
  const selectedId = params.get('release')
  const release = selectedId == null ? options[0] : options.find((r) => String(r.id) === selectedId)
  const missing = (preferred != null && !app) || (selectedId != null && !release)
  return { platform, apps, app, options, release, missing }
}
