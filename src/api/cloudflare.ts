import { api } from './client'
import { useResource } from './useResource'

// @jemin6372
/** Cloudflare 정책에 들어 있는 이메일 한 줄. memberId 가 없으면 손으로 넣은 이메일이다. 관리 › Cloudflare 화면(ERP-37 · 38)이 쓴다. */
export type CloudflareEmail = { email: string; memberId: number | null; memberName: string | null; loginId: string | null }
/** 이메일이 없어 Cloudflare 정책에 넣지 못한 구성원 한 줄. */
export type CloudflareMissing = { memberId: number; name: string; loginId: string; memberType: string }

/** Cloudflare 정책 대상: MEMBERS 는 Access 정책 iturtle-members, VPN · SSH 는 Gateway 방화벽 규칙이다(ERP-38). */
export type CloudflareTarget = 'MEMBERS' | 'VPN' | 'SSH'
/**
 * Cloudflare 정책 하나의 이름 · 동기화 결과 · 이메일 목록. 관리 › Cloudflare 화면이 정책 카드로 그린다.
 * 설정에서 이름을 비웠으면 name 이 null, 토큰이 없거나 이름이 비었으면 enabled 가 false 다.
 */
export type CloudflarePolicy = {
  target: CloudflareTarget
  kind: 'ACCESS' | 'GATEWAY'
  name: string | null
  enabled: boolean
  lastRunAt: string | null
  lastSucceededAt: string | null
  lastError: string | null
  lastChanges: number
  loadError: string | null
  emails: CloudflareEmail[]
}

/**
 * SSH 허용 목록 한 줄(ERP-38). Gateway 규칙 lab_server_ssh 에 이메일을 넣을 구성원이다.
 * applied 는 비활성이 아니고 이메일이 있어 지금 규칙에 들어가는 사람인지 나타낸다.
 */
export type SshMember = {
  memberId: number
  memberName: string | null
  loginId: string | null
  email: string | null
  memberType: string | null
  applied: boolean
  grantedAt: string
  grantedById: number | null
  grantedByName: string | null
}

/**
 * 관리 › Cloudflare 화면 전체 응답(GET /members/cloudflare-access). enabled 가 false 면 토큰이 없어 동기화가 꺼져 있다.
 * policyName ~ emails 는 MEMBERS 정책(policies[0])과 같고, policies 는 MEMBERS · VPN · SSH 순이며 예전 백엔드면 없다.
 */
export type CloudflareAccess = {
  enabled: boolean
  policyName: string
  lastRunAt: string | null
  lastSucceededAt: string | null
  lastError: string | null
  lastChanges: number
  loadError: string | null
  emails: CloudflareEmail[]
  missingEmailMembers: CloudflareMissing[]
  policies?: CloudflarePolicy[]
  sshMembers?: SshMember[]
}

const MOCK_EMAILS: CloudflareEmail[] = [
  { email: 'guest@gmail.com', memberId: null, memberName: null, loginId: null },
  { email: 'jihoon@hoseo.edu', memberId: 3, memberName: '박지훈', loginId: 'jihoon' },
  { email: 'minseo@hoseo.edu', memberId: 2, memberName: '김민서', loginId: 'minseo' },
]
const MOCK_RUN = new Date(Date.now() - 3 * 60_000).toISOString()

const MOCK: CloudflareAccess = {
  enabled: true,
  policyName: 'iturtle-members',
  lastRunAt: MOCK_RUN,
  lastSucceededAt: MOCK_RUN,
  lastError: null,
  lastChanges: 1,
  loadError: null,
  emails: MOCK_EMAILS,
  missingEmailMembers: [{ memberId: 6, name: '한유진', loginId: 'yujin', memberType: 'INTERN' }],
  policies: [
    { target: 'MEMBERS', kind: 'ACCESS', name: 'iturtle-members', enabled: true, lastRunAt: MOCK_RUN, lastSucceededAt: MOCK_RUN,
      lastError: null, lastChanges: 1, loadError: null, emails: MOCK_EMAILS },
    { target: 'VPN', kind: 'GATEWAY', name: 'lab-vpn-members-only', enabled: true, lastRunAt: MOCK_RUN, lastSucceededAt: MOCK_RUN,
      lastError: null, lastChanges: 0, loadError: null, emails: MOCK_EMAILS },
    { target: 'SSH', kind: 'GATEWAY', name: 'lab_server_ssh', enabled: true, lastRunAt: MOCK_RUN, lastSucceededAt: MOCK_RUN,
      lastError: null, lastChanges: 0, loadError: null,
      emails: [
        { email: 'ops@hoseo.edu', memberId: null, memberName: null, loginId: null },
        { email: 'jihoon@hoseo.edu', memberId: 3, memberName: '박지훈', loginId: 'jihoon' },
      ] },
  ],
  sshMembers: [
    { memberId: 3, memberName: '박지훈', loginId: 'jihoon', email: 'jihoon@hoseo.edu', memberType: 'STUDENT', applied: true,
      grantedAt: MOCK_RUN, grantedById: 1, grantedByName: '박제민' },
  ],
}

const PATH = '/members/cloudflare-access'

/** Cloudflare 정책 상태와 SSH 허용 목록을 불러온다. 목업 모드면 예시 값을 돌려준다. */
export function useCloudflareAccess() {
  return useResource<CloudflareAccess>('cloudflare-access', () => MOCK, () => api<CloudflareAccess>(PATH))
}

/** 지금 Cloudflare 정책을 ERP 구성원과 맞추고 새 상태를 돌려준다. 실패해도 정책마다 lastError 에 사유가 담겨 온다. */
export const syncCloudflare = () => api<CloudflareAccess>(`${PATH}/sync`, { method: 'POST' })

/** SSH 허용 목록을 바꾼 뒤 돌려받는 전체 목록. */
type SshMembersResponse = { members: SshMember[] }

/** 구성원을 SSH 허용 목록에 넣고(3-16, 이미 있으면 그대로) 바뀐 목록을 돌려준다. 규칙에는 30초 안에 들어간다. */
export const grantSsh = (memberId: number) =>
  api<SshMembersResponse>(`${PATH}/ssh-members/${memberId}`, { method: 'PUT' }).then((r) => r.members)

/** 구성원을 SSH 허용 목록에서 빼고(3-17) 바뀐 목록을 돌려준다. */
export const revokeSsh = (memberId: number) =>
  api<SshMembersResponse>(`${PATH}/ssh-members/${memberId}`, { method: 'DELETE' }).then((r) => r.members)
