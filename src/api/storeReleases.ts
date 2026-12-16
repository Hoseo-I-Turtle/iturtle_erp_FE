// @jbkim4040
import { api } from './client'
import { useResource } from './useResource'

export type Platform = 'ANDROID' | 'IOS'
export type ReleaseState = 'DRAFT' | 'APPROVED' | 'STAGED' | 'SUBMITTED' | 'WAITING_FOR_REVIEW' | 'IN_REVIEW' | 'REJECTED' | 'ACCEPTED' | 'RELEASED'
export type CheckStatus = 'PENDING' | 'IN_PROGRESS' | 'DONE' | 'BLOCKED' | 'NA'
export type ReleaseItem = {
  id: string
  phase: string
  scope: 'REQUIRED' | 'CONDITIONAL' | 'INTERNAL'
  title: string
  criteria: string
  evidenceHint: string
  owner: string
  postRelease: boolean
  sources: { label: string; url: string }[]
  status: CheckStatus
  evidence: string | null
}
export type ReleaseProfile = { id: string; label: string }
export type AppRegistration = { platform: Platform; appId: string; repository: string; profile: string }
export type StoreApp = AppRegistration & {
  id: number
  storeVersion?: string | null
  storeBuildNumber?: string | null
  storeState?: string | null
  storeCheckedAt?: string | null
}
export type Candidate = { appId: string; platform: Platform; version: string; buildNumber: string; commit: string }
export type StoreRelease = Candidate & Pick<StoreApp, 'repository' | 'profile'> & {
  id: number
  state: ReleaseState
  revision: number
  checklistRevision: string
  qaEvidence: string | null
  approvedBy: number | null
  reservedUntil?: string | null
  createdAt: string
  updatedAt: string
  items: ReleaseItem[]
  history: { state: ReleaseState; actorId: number | null; taskKey?: string | null; note: string | null; createdAt: string }[]
}
export type ReleaseList = {
  canEdit: boolean
  canApprove: boolean
  repositories: string[]
  profiles: ReleaseProfile[]
  apps: StoreApp[]
  releases: StoreRelease[]
}
type PolicySources = {
  revision: string
  checkedAt: string | null
  sources: {
    id: string
    title: string
    url: string
    status: 'PENDING' | 'UNCHANGED' | 'CHANGED' | 'UNAVAILABLE'
    items: string[]
  }[]
}

const base = (key: string) => `/projects/${encodeURIComponent(key)}/store-releases`

export function useStoreReleases(key: string) {
  return useResource<ReleaseList>(base(key), () => ({ canEdit: false, canApprove: false, repositories: [], profiles: [], apps: [], releases: [] }), () => api(base(key)))
}

export function usePolicySources(key: string) {
  const path = `${base(key)}/policy-sources`
  return useResource<PolicySources>(path, () => ({ revision: '', checkedAt: null, sources: [] }), () => api(path))
}

export const registerStoreApp = (key: string, app: AppRegistration) =>
  api<StoreApp>(`${base(key)}/apps`, { method: 'POST', body: app })

export const createCandidate = (key: string, candidate: Candidate) =>
  api<StoreRelease>(base(key), { method: 'POST', body: candidate })

export const saveItem = (key: string, release: StoreRelease, id: string, status: CheckStatus, evidence: string) =>
  api<StoreRelease>(`${base(key)}/${release.id}/items/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: { revision: release.revision, status, evidence },
  })

export const approveRelease = (key: string, release: StoreRelease, qaEvidence: string) =>
  api<StoreRelease>(`${base(key)}/${release.id}/approve`, { method: 'POST', body: { revision: release.revision, qaEvidence } })

export const revokeRelease = (key: string, release: StoreRelease, note: string) =>
  api<StoreRelease>(`${base(key)}/${release.id}/revoke`, { method: 'POST', body: { revision: release.revision, note } })
