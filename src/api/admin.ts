import { api, ApiError, serverRoot } from './client'
import { ago, dotDate, fetchEveryPage, type MemberRef, type PageResponse } from './types'
import { useResource } from './useResource'
import { mockMyPhotoUrl } from './members'
import { getApiBase, getDataMode } from '../lib/dataMode'
import { MEMBER_TYPE_NAME, ME_ID, members as mockMembers, type MemberType } from '../mocks/members'
import {
  adminMembers,
  openTasksOf,
  presets as mockPresets,
  ROLES,
  signupRequests,
  type AdminMember,
  type Preset,
  type Role,
  type RoleGroup,
  type SignupRequest,
} from '../mocks/admin'
import {
  auditLogs,
  codeGroups,
  codeRows,
  githubCleanup,
  githubMembers,
  githubStats,
  ROLE_REQUEST_TOTALS,
  roleRequests,
  webhooks,
  type AuditCategory,
  type AuditLog,
  type CodeGroup,
  type RoleRequest,
} from '../mocks/adminOps'

// @jemin6372 @jbkim4040 @gaeul2854
/** 데이터 모드가 실서버(live)면 true 를 돌려준다. */
export const isLive = () => getDataMode() === 'live'

export const ADMIN_TAB_AUTHORITIES: Record<string, string[]> = {
  members: ['member-manage', 'role-manage'],
  presets: ['role-manage'],
  signups: ['member-manage'],
  'role-requests': ['role-manage'],
  audit: ['audit-read'],
  codes: ['code-manage'],
  github: ['github-manage'],
  cloudflare: ['member-manage'],
}
/**
 * 내 역할(1-1 roles)이 그 관리 탭에 필요한 역할(백엔드 @PreAuthorize 와 같음) 중 하나라도 가지면 true 를 돌려준다.
 * 관리 탭 · 사이드바가 메뉴를 숨길 때 쓰며, 프로젝트 관리자의 권한 신청 검토는 역할로 알 수 없어 따로 본다.
 */
export const canSeeAdminTab = (tab: string, myRoles: readonly string[]) =>
  (ADMIN_TAB_AUTHORITIES[tab] ?? []).some((r) => myRoles.includes(r))

/** 서버가 준 ApiError 문구가 있으면 그대로, 아니면 기본 실패 문구를 돌려준다. */
export const errorText = (e: unknown, fallback = '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.') =>
  e instanceof ApiError ? e.message : fallback

/** 화면에 보이는 구성원 구분 이름(교수 · 학생 · 인턴). */
type TypeLabel = AdminMember['memberType']
const TYPE_LABEL = MEMBER_TYPE_NAME as Record<MemberType, TypeLabel>
const TYPE_CODE: Record<TypeLabel, MemberType> = { 교수: 'PROFESSOR', 학생: 'STUDENT', 인턴: 'INTERN' }
/** 화면 구분 이름을 백엔드 MemberType 코드로 바꾼다. */
export const typeCode = (label: TypeLabel) => TYPE_CODE[label]

const LEVEL_NAME: Record<string, string> = { NONE: '없음', READ: '읽기', WRITE: '쓰기', BUILD: '빌드' }
const SERVICE_NAME: Record<string, string> = { VAULT: 'Vault', JENKINS: 'Jenkins' }

const KST = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
})
/** 날짜를 서울 시각 기준 연 · 월 · 일 · 시 · 분 · 요일 조각으로 나눠 돌려준다. */
function kst(d: Date) {
  const p: Record<string, string> = {}
  for (const x of KST.formatToParts(d)) p[x.type] = x.value
  return p
}
/** ISO 시각을 서울 기준 '11/17 10:42' 로 바꾼다. */
const kstShort = (iso: string) => {
  const p = kst(new Date(iso))
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`
}
/** ISO 시각을 서울 기준 '11/17(월) 08:40' 으로 바꾼다. */
const kstWithDay = (iso: string) => {
  const p = kst(new Date(iso))
  return `${p.month}/${p.day}(${p.weekday}) ${p.hour}:${p.minute}`
}
/** ISO 시각을 서울 기준 '10:42' 로 바꾼다. */
const kstTime = (iso: string) => {
  const p = kst(new Date(iso))
  return `${p.hour}:${p.minute}`
}
/** 서울 기준 오늘 날짜를 '2026-11-19' 모양으로 돌려준다. */
export const todayKst = () => {
  const p = kst(new Date())
  return `${p.year}-${p.month}-${p.day}`
}
/** ISO 시각이 서울 기준 오늘(같은 날짜이고 24시간 안)인지 본다. */
const isTodayKst = (iso: string) => kst(new Date(iso)).day === kst(new Date()).day && Date.now() - new Date(iso).getTime() < 86400000
/** 'YYYY-MM-DD' 에서 n 일 앞 날짜를 같은 모양으로 돌려준다. */
const minusDays = (day: string, n: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() - n * 86400000).toISOString().slice(0, 10)
/** '2026-11-24' 를 '11/24' 로 줄인다. */
const md = (day: string) => day.slice(5).replace('-', '/')

/** 서버가 준 '/api/v1/files/…' 같은 상대 주소를 API 서버 루트 기준 주소로 바꾼다. 비었으면 null. */
export const resolveUrl = (u: string | null | undefined) => (u ? (u.startsWith('/') ? serverRoot() + u : u) : null)

/** Blob 을 임시 링크로 만들어 브라우저가 그 이름으로 내려받게 한다. */
function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const el = document.createElement('a')
  el.href = url
  el.download = name
  el.click()
  URL.revokeObjectURL(url)
}

/** 백엔드가 주는 역할 요약(코드 · 이름 · 분류). */
type RoleRef = { code: string; name: string; category: RoleGroup }
/** 역할 목록(4-1) 한 줄. 설명과 신청 가능 여부가 붙는다. */
type RoleDto = RoleRef & { description: string | null; requestable: boolean }
/** 구성원이 가진 역할 한 줄. 어디서 받았는지(직접 · 프리셋 · 신청)와 만료 시각이 붙는다. */
type MemberRole = RoleRef & { source: 'DIRECT' | 'PRESET' | 'REQUEST'; presetId: number | null; expiresAt: string | null }

/** 역할 목록(GET /members/roles)을 받아 화면 Role 모양으로 바꾼다. */
const fetchRoles = async (): Promise<Role[]> =>
  (await api<RoleDto[]>('/members/roles')).map((r) => ({ code: r.code, desc: r.description ?? r.name, group: r.category }))

/** 권한 프리셋 응답(5-1). 적용한 구성원은 수만 온다. */
type PresetDto = {
  presetId: number
  name: string
  description: string | null
  defaultMemberType: MemberType | null
  enabled: boolean
  roles: RoleRef[]
  appliedMemberCount: number
}
/**
 * 목업 Preset 에 적용한 구성원 수를 더한 프리셋 화면 모양. 실서버는 이름 목록 대신 숫자만 준다.
 * 관리 · 권한 프리셋 화면(PresetsPage · PresetList)과 구성원 추가가 쓴다.
 */
export type PresetView = Preset & { appliedCount: number }

/** 프리셋 응답을 화면 PresetView 로 바꾼다. 적용한 구성원 이름은 비우고 수만 담는다. */
const toPreset = (p: PresetDto): PresetView => ({
  id: String(p.presetId),
  name: p.name,
  desc: p.description ?? '',
  defaultFor: p.defaultMemberType ? TYPE_LABEL[p.defaultMemberType] : null,
  roles: p.roles.map((r) => r.code),
  applied: [],
  active: p.enabled,
  appliedCount: p.appliedMemberCount,
})
/** 목업 프리셋에 적용한 구성원 수를 붙여 PresetView 목록으로 만든다. */
const mockPresetViews = (): PresetView[] => mockPresets.map((p) => ({ ...p, appliedCount: p.applied.length }))
/** 프리셋 목록(5-1)을 받아 PresetView 로 바꾼다. includeDisabled 면 사용 안 하는 프리셋도 받는다. */
const fetchPresets = async (includeDisabled: boolean) =>
  (await api<PresetDto[]>('/role-presets', { query: { includeDisabled } })).map(toPreset)

/** 백엔드 MemberStatus. 휴학(ON_LEAVE)을 포함하며 types.ts 의 MemberRef 에는 아직 없다. */
type MemberStatus = 'ACTIVE' | 'ON_LEAVE' | 'GRADUATED' | 'LEFT'
/** 구성원 목록(2-1) 한 줄. 계정 상태 · 로그인 기록 · 역할 수 · 적용 프리셋이 붙는다. */
type MemberListItem = Omit<MemberRef, 'status'> & {
  status: MemberStatus
  studentNumber: string
  loginId: string
  email?: string | null
  joinedOn: string
  leftOn: string | null
  enabled?: boolean
  locked?: boolean
  failedLoginCount?: number
  lastLoginAt?: string | null
  roleCount?: number
  appliedPresets?: { presetId: number; name: string }[]
}
/** 구성원 목록 응답. 묶음별 수와 한 페이지가 오며, disabled · locked 수는 member-manage 일 때만 온다. */
type MembersResponse = {
  counts: { active: number; onLeave: number; alumni: number; disabled?: number; locked?: number }
  page: PageResponse<MemberListItem>
}
/** 구성원 상세(2-2) 응답. 역할 · 프리셋 적용 기록 · 잠금 · 비밀번호 변경 필요 여부가 붙는다. */
type MemberDetailDto = MemberListItem & {
  lockedUntil?: string | null
  passwordChangeRequired?: boolean
  roles?: MemberRole[]
  presetApplications?: { preset: { presetId: number; name: string }; appliedAt: string; appliedBy: string }[]
}
/** 구성원의 GitHub 연결과 조직 상태(G-3). 연결 안 했으면 null 이다. */
type GithubAccountDto = {
  memberId: number
  githubUserId: number
  githubLogin: string
  linkedAt: string
  orgStatus?: 'NONE' | 'INVITED' | 'MEMBER' | 'REMOVE_PENDING' | 'REMOVE_FAILED' | 'REMOVED'
  orgTeam?: string | null
  orgError?: string | null
} | null

/** enabled · locked 값으로 계정 상태(비활성 · 잠김 · 정상)를 정한다. */
const accountState = (x: { enabled?: boolean; locked?: boolean }): AdminMember['state'] =>
  x.enabled === false ? 'DISABLED' : x.locked ? 'LOCKED' : 'ACTIVE'

/**
 * 관리 · 구성원 표 한 줄. 목업 AdminMember 에 역할 수(목록 응답에는 코드 없이 숫자만 온다) · 휴학 여부 ·
 * Cloudflare 가입 이메일과 그 없음 표시(ERP-35 · 37)를 더했다. AdminMembersPage · MemberTable · MemberDetailCard 가 쓴다.
 */
export type AdminRow = AdminMember & {
  roleCount: number
  onLeave?: boolean
  email?: string | null
  noEmail?: boolean
}

/** 구성원 목록 한 줄을 관리 표 한 줄로 바꾼다. 졸업 · 퇴실(ALUMNI)은 졸업생, 휴학은 재실 탭에 두고 따로 표시한다. */
const toAdminRow = (x: MemberListItem): AdminRow => ({
  memberId: x.memberId,
  name: x.name,
  loginId: x.loginId,
  memberNo: x.studentNumber,
  memberType: TYPE_LABEL[x.memberType],
  state: accountState(x),
  graduated: x.status === 'GRADUATED' || x.status === 'LEFT',
  onLeave: x.status === 'ON_LEAVE',
  email: x.email ?? null,
  noEmail: !x.email,
  presets: (x.appliedPresets ?? []).map((p) => p.name),
  roles: [],
  roleCount: x.roleCount ?? 0,
  lastLogin: x.lastLoginAt ? ago(x.lastLoginAt) : '기록 없음',
  failCount: x.failedLoginCount ?? 0,
})

/** 프리셋 고르기 칸의 선택지(id · 이름 · 역할 코드). */
export type PresetOption = { id: string; name: string; roles: string[] }
/** 관리 · 구성원 화면 데이터: 재실 + 졸업생 전체, 졸업생 수, 역할 · 프리셋 목록. */
export type AdminMembersData = { members: AdminRow[]; graduatedTotal: number; roles: Role[]; presets: PresetOption[] }

/**
 * 관리 · 구성원 화면의 구성원 전체(한 번에 100명씩 페이지를 끝까지 돌며 재실 + 졸업생)와 역할 · 프리셋 목록을 불러온다.
 * 필터 · 검색은 화면이 거르고, 프리셋을 볼 권한이 없으면 프리셋 목록만 비운다.
 */
export function useAdminMembers() {
  return useResource<AdminMembersData>(
    'admin-members',
    () => ({ members: adminMembers.map((m) => ({ ...m, roleCount: m.roles.length })), graduatedTotal: 24, roles: ROLES, presets: mockPresets }),
    async () => {
      const [{ first: res, content: rows }, roles, presets] = await Promise.all([
        fetchEveryPage((page) => api<MembersResponse>('/members', { query: { group: 'ALL', page, size: 100 } }), (r) => r.page),
        fetchRoles(),
        fetchPresets(false).catch((): PresetView[] => []),
      ])
      return { members: rows.map(toAdminRow), graduatedTotal: res.counts.alumni, roles, presets }
    },
  )
}

/** 고른 구성원의 역할 · 프리셋 · 계정 상태 · GitHub 를 담은 관리 상세 카드 데이터. */
export type AdminDetail = Pick<AdminMember, 'roles' | 'presets' | 'state' | 'failCount' | 'tempPassword' | 'github'> & {
  presetIds: number[]
}

/** 고른 구성원의 역할 · 적용 프리셋(중복 기록은 하나로) · 계정 상태 · GitHub 를 불러온다. 목업이면 목록 값 그대로다. */
export function useAdminMemberDetail(row: AdminRow | undefined) {
  return useResource<AdminDetail>(
    ['admin-member', row?.memberId],
    () => ({
      roles: row?.roles ?? [],
      presets: row?.presets ?? [],
      presetIds: [],
      state: row?.state ?? 'ACTIVE',
      failCount: row?.failCount ?? 0,
      tempPassword: row?.tempPassword,
      github: row?.github,
    }),
    async () => {
      if (!row) return { roles: [], presets: [], presetIds: [], state: 'ACTIVE', failCount: 0 }
      const [d, gh] = await Promise.all([
        api<MemberDetailDto>(`/members/${row.memberId}`),
        api<GithubAccountDto>(`/github/accounts/${row.memberId}`).catch(() => null),
      ])
      const history = d.presetApplications?.map((p) => p.preset) ?? d.appliedPresets ?? []
      const applied = history.filter((p, i) => history.findIndex((x) => x.presetId === p.presetId) === i)
      return {
        roles: (d.roles ?? []).map((r) => r.code),
        presets: applied.map((p) => p.name),
        presetIds: applied.map((p) => p.presetId),
        state: accountState(d),
        failCount: d.failedLoginCount ?? 0,
        tempPassword: d.passwordChangeRequired,
        github: gh?.githubLogin,
      }
    },
  )
}

/** 구성원 역할을 통째로 저장하고(3-4) 저장 뒤 역할 코드를 돌려준다. */
export const saveMemberRoles = (memberId: number, roleCodes: string[]) =>
  api<{ roles: MemberRole[] }>(`/members/${memberId}/roles`, { method: 'PUT', body: { roleCodes } }).then((r) => r.roles.map((x) => x.code))

/**
 * 프리셋을 적용해(3-5, role-manage) 역할을 프리셋의 역할로 덮어쓴다. 프리셋에 없는 역할은 빠진다(ERP-51).
 * 같은 프리셋을 다시 적용해 빠진 역할을 채울 수 있고, 더한 역할과 저장 뒤 역할 코드를 돌려준다.
 */
export const applyPreset = (memberId: number, presetId: number) =>
  api<{ addedRoleCodes?: string[]; roles: MemberRole[] }>(`/members/${memberId}/preset-applications`, {
    method: 'POST',
    body: { presetId },
  }).then((r) => ({ added: r.addedRoleCodes ?? [], roles: r.roles.map((x) => x.code) }))

/** 구성원 정보(구분 · 이메일)를 바꾼다(3-3). applyDefaultPreset 을 보내지 않아 권한은 그대로다. */
export const patchMember = (memberId: number, body: { memberType?: MemberType; email?: string }) =>
  api<MemberDetailDto>(`/members/${memberId}`, { method: 'PATCH', body })

/** 계정을 비활성화 · 다시 활성화 · 잠금 해제한다(3-6). */
export const accountAction = (memberId: number, action: 'disable' | 'enable' | 'unlock') =>
  api<null>(`/members/${memberId}/${action}`, { method: 'POST' })

/** 임시 비밀번호를 다시 발급하고(3-6) 한 번만 보이는 값을 돌려준다. */
export const resetPassword = (memberId: number) =>
  api<{ memberId: number; loginId: string; temporaryPassword: string }>(`/members/${memberId}/reset-password`, { method: 'POST' }).then(
    (r) => r.temporaryPassword,
  )

/** 인수인계 확인 응답(P-9a). 프로젝트마다 역할 · 마지막 관리자 여부 · 서비스 권한 · 열린 작업 · 넘겨받을 후보가 온다. */
type HandoverDto = {
  projects: {
    project: { projectKey: string; name: string }
    projectRole: 'MANAGER' | 'MEMBER'
    lastManager: boolean
    serviceAccess: { vault: string | null; jenkins: string | null } | null
    openTasks: { taskKey: string; title: string; status: string }[]
    candidates: MemberRef[]
  }[]
}
/** 졸업 처리 창의 고르기 선택지(값 · 이름). */
export type Option = { value: string; label: string }
/** 졸업 처리 확인 화면(GraduateModal) 데이터: 회수할 역할 · 프로젝트 서비스 권한, 넘길 프로젝트 · 작업과 후보, GitHub 계정. */
export type HandoverView = {
  revoke: string[]
  projects: { key: string; label: string; lastManager: boolean; candidates: Option[] }[]
  tasks: { key: string; title: string; candidates: Option[]; initial: string }[]
  github: string | null
}

/** 졸업 처리 확인 화면 데이터를 불러온다. 후보 값은 목업이면 담당자 이름, 실서버면 구성원 ID 다. */
export function useHandover(member: AdminRow, others: string[]) {
  return useResource<HandoverView>(
    ['handover', member.memberId],
    () => ({
      revoke: [...member.roles.filter((r) => r === 'penpot-member'), 'DEFME · Vault 쓰기', 'DEFME · Jenkins 빌드'],
      projects: [
        { key: 'DEFME', label: 'DEFME 백엔드 · 프로젝트 관리자', lastManager: false, candidates: [] },
        { key: 'SEMINAR', label: '11월 기술 세미나 · 참여자', lastManager: false, candidates: [] },
      ],
      tasks: openTasksOf(member.name).map((t, i) => ({
        key: t.key,
        title: t.title,
        candidates: others.map((n) => ({ value: n, label: n })),
        initial: i < 2 ? '김민서' : '',
      })),
      github: member.github ?? null,
    }),
    async () => {
      const [h, d, gh] = await Promise.all([
        api<HandoverDto>('/projects/handover', { query: { memberId: member.memberId } }),
        api<MemberDetailDto>(`/members/${member.memberId}`),
        api<GithubAccountDto>(`/github/accounts/${member.memberId}`).catch(() => null),
      ])
      const level = (key: string, svc: string, v: string | null | undefined) =>
        v && v !== 'NONE' ? [`${key} · ${svc} ${LEVEL_NAME[v] ?? v}`] : []
      const opts = (cs: MemberRef[]) => cs.map((c) => ({ value: String(c.memberId), label: c.name }))
      return {
        revoke: [
          ...(d.roles ?? []).filter((r) => r.category === 'SERVICE').map((r) => r.code),
          ...h.projects.flatMap((p) => [
            ...level(p.project.projectKey, 'Vault', p.serviceAccess?.vault),
            ...level(p.project.projectKey, 'Jenkins', p.serviceAccess?.jenkins),
          ]),
        ],
        projects: h.projects.map((p) => ({
          key: p.project.projectKey,
          label: `${p.project.name} · ${p.projectRole === 'MANAGER' ? '프로젝트 관리자' : '참여자'}`,
          lastManager: p.lastManager,
          candidates: opts(p.candidates),
        })),
        tasks: h.projects.flatMap((p) =>
          p.openTasks.map((t) => ({ key: t.taskKey, title: t.title, candidates: opts(p.candidates), initial: '' })),
        ),
        github: gh?.githubLogin ?? null,
      }
    },
  )
}

/**
 * 졸업 · 퇴실 처리 본문(6-2). kind 는 백엔드 DepartureKind 이며 휴학(MILITARY_LEAVE · LEAVE_OF_ABSENCE)은 지금 화면에 없다.
 * expectedReturnOn 은 휴학일 때만 쓰는 복학 예정일이다.
 */
export type DepartureBody = {
  kind: 'GRADUATED' | 'LEFT' | 'MILITARY_LEAVE' | 'LEAVE_OF_ABSENCE'
  departedOn: string
  expectedReturnOn?: string | null
  taskReassignments: { taskKey: string; assigneeMemberId: number | null }[]
  projectManagerHandovers: { projectKey: string; newManagerMemberId: number }[]
}
/** 구성원을 졸업 · 퇴실 처리하고(6-2) 작업 · 관리자를 넘긴 뒤 회수한 역할 코드를 돌려준다. */
export const departMember = (memberId: number, body: DepartureBody) =>
  api<{ departureId: number; revokedRoleCodes: string[] }>(`/members/${memberId}/departures`, { method: 'POST', body }).then(
    (r) => r.revokedRoleCodes,
  )

/** 관리 · 권한 프리셋 화면 데이터: 사용 안 하는 것까지 포함한 프리셋과 역할 목록. */
export type PresetsData = { presets: PresetView[]; roles: Role[] }

/** 관리 · 권한 프리셋 화면의 프리셋(사용 안 함 포함)과 역할 목록을 불러온다. */
export function usePresetsAdmin() {
  return useResource<PresetsData>(
    'admin-presets',
    () => ({ presets: mockPresetViews(), roles: ROLES }),
    async () => {
      const [presets, roles] = await Promise.all([fetchPresets(true), fetchRoles()])
      return { presets, roles }
    },
  )
}

/** 프리셋 반영 미리보기의 구성원 한 줄과 그 역할 코드. */
export type PresetMember = { memberId: number; name: string; roles: string[] }

/**
 * 이 프리셋을 적용한 재실 구성원과 그 역할을 불러온다(5-3 대로 GET /members?presetId=, role-manage 만 가능).
 * 목록(2-1)에는 역할 코드가 없어 구성원 상세(2-2)를 한 명씩 부른다.
 */
export function usePresetMembers(preset: PresetView) {
  return useResource<PresetMember[]>(
    ['preset-members', preset.id],
    () =>
      preset.applied.map((n) => {
        const m = adminMembers.find((x) => x.name === n)
        return { memberId: m?.memberId ?? -1, name: n, roles: m?.roles ?? [] }
      }),
    async () => {
      if (!/^\d+$/.test(preset.id)) return []
      const { content: presetMembers } = await fetchEveryPage(
        (page) => api<MembersResponse>('/members', { query: { presetId: Number(preset.id), group: 'ACTIVE', page, size: 100 } }),
        (r) => r.page,
      )
      const details = await Promise.all(presetMembers.map((m) => api<MemberDetailDto>(`/members/${m.memberId}`)))
      return details.map((d) => ({ memberId: d.memberId, name: d.name, roles: (d.roles ?? []).map((r) => r.code) }))
    },
  )
}

/** 프리셋 만들기 · 바꾸기 본문(5-2 · 5-3). 바뀐 칸만 담고 propagateToMemberIds 로 적용한 구성원에게 반영한다. */
export type PresetBody = {
  name?: string
  description?: string | null
  defaultMemberType?: MemberType | null
  roleCodes?: string[]
  enabled?: boolean
  propagateToMemberIds?: number[]
}
/** 저장된 프리셋과 비교해 화면에서 바뀐 칸만 프리셋 본문으로 만든다. 새 프리셋이면 모든 칸을 담는다. */
export function presetBody(draft: Preset, saved: Preset | null): PresetBody {
  const b: PresetBody = {}
  if (!saved || draft.name !== saved.name) b.name = draft.name
  if (!saved || draft.desc !== saved.desc) b.description = draft.desc || null
  if (!saved || draft.defaultFor !== saved.defaultFor) b.defaultMemberType = draft.defaultFor ? TYPE_CODE[draft.defaultFor as TypeLabel] : null
  if (!saved || JSON.stringify(draft.roles) !== JSON.stringify(saved.roles)) b.roleCodes = draft.roles
  if (saved && draft.active !== saved.active) b.enabled = draft.active
  return b
}
/** 프리셋을 만들고(5-2) 화면 모양으로 돌려준다. */
export const createPreset = (body: PresetBody) => api<PresetDto>('/role-presets', { method: 'POST', body }).then(toPreset)
/** 프리셋을 바꾸거나 사용 안 함 · 반영하고(5-3) 바뀐 프리셋을 화면 모양으로 돌려준다. */
export const updatePreset = (presetId: string, body: PresetBody) =>
  api<{ preset: PresetDto; propagated?: { memberId: number; addedRoleCodes: string[] }[] }>(`/role-presets/${presetId}`, {
    method: 'PATCH',
    body,
  }).then((r) => toPreset(r.preset))

/** 가입 신청 상태(대기 · 승인 · 거절). */
type SignupStatus = SignupRequest['status']
/** 가입 신청 응답(8-2) 한 줄. 원하는 로그인 ID · 학번이 이미 쓰이는지 함께 온다. */
type SignupDto = {
  applicationId: number
  name: string
  studentNumber: string | null
  desiredLoginId: string
  email: string | null
  phone: string
  reason: string
  memberType: MemberType
  privacyAgreedAt: string
  desiredLoginIdTaken: boolean
  studentNumberTaken: boolean
  status: SignupStatus
  rejectReason: string | null
  createdAt: string
}
/** 가입 신청 목록 응답: 상태별 수와 한 페이지. */
type SignupsResponse = { counts: Record<SignupStatus, number>; page: PageResponse<SignupDto> }

/** 가입 신청 응답을 화면 SignupRequest 로 바꾼다. */
const toSignup = (x: SignupDto): SignupRequest => ({
  id: x.applicationId,
  name: x.name,
  type: TYPE_LABEL[x.memberType] ?? '인턴',
  wantedId: x.desiredLoginId,
  ago: ago(x.createdAt),
  appliedAt: kstWithDay(x.createdAt),
  studentNo: x.studentNumber,
  email: x.email,
  phone: x.phone,
  reason: x.reason,
  status: x.status,
  idTaken: x.desiredLoginIdTaken,
})

/** 관리 · 가입 신청 화면 데이터: 신청 목록, 받아 온 목록에 없는 상태별 건수(탭 숫자에 더함), 프리셋 선택지. */
export type SignupsData = {
  requests: SignupRequest[]
  extra: Record<SignupStatus, number>
  presets: PresetOption[]
}
const SIGNUP_STATUSES: SignupStatus[] = ['PENDING', 'APPROVED', 'REJECTED']

/** 상태 탭마다 페이지를 끝까지 돌며 가입 신청을 모두 받고 프리셋 선택지와 함께 돌려준다. 목업은 지난 기록 수를 더한다. */
export function useSignups() {
  return useResource<SignupsData>(
    'admin-signups',
    () => ({
      requests: signupRequests,
      extra: { PENDING: 0, APPROVED: 11, REJECTED: 1 },
      presets: mockPresets,
    }),
    async () => {
      const [lists, presets] = await Promise.all([
        Promise.all(
          SIGNUP_STATUSES.map((status) =>
            fetchEveryPage((page) => api<SignupsResponse>('/signup-applications', { query: { status, page, size: 100 } }), (r) => r.page),
          ),
        ),
        fetchPresets(false),
      ])
      const counts = lists[0].first.counts
      const requests = lists.flatMap((l) => l.content.map(toSignup))
      const extra = Object.fromEntries(
        SIGNUP_STATUSES.map((s) => [s, Math.max(0, (counts[s] ?? 0) - requests.filter((r) => r.status === s).length)]),
      ) as Record<SignupStatus, number>
      return { requests, extra, presets }
    },
  )
}

/** 로그인 ID 확인 결과(형식이 맞는지 · 쓸 수 있는지). 목업이면 null 이다. */
export type IdCheck = { valid: boolean; available: boolean } | null

/** 로그인 ID 가 형식에 맞고 쓸 수 있는지 확인한다(3-2). 목업은 null 을 돌려줘 화면이 목업 규칙으로 판단한다. */
export function useLoginIdCheck(loginId: string) {
  return useResource<IdCheck>(
    ['login-id-check', loginId],
    () => null,
    async () => {
      if (!loginId) return null
      const r = await api<{ loginId: { value: string; valid: boolean; available: boolean } | null }>('/members/identifier-check', {
        query: { loginId },
      })
      return r.loginId ? { valid: r.loginId.valid, available: r.loginId.available } : null
    },
  )
}

/** 가입 신청 승인 · 거절 본문(8-3). 승인이면 계정에 쓸 로그인 ID · 학번 · 들어온 날 · 프리셋 · 역할을 담는다. */
export type SignupReviewBody =
  | { decision: 'REJECT'; reason: string }
  | { decision: 'APPROVE'; loginId: string; studentNumber: string | null; joinedOn: string; presetIds: number[]; roleCodes: string[] }

/** 가입 신청을 승인하거나 거절하고(8-3) 바뀐 신청과, 승인이면 임시 비밀번호를 돌려준다. */
export const reviewSignup = (applicationId: number, body: SignupReviewBody) =>
  api<{ application: SignupDto; account: { memberId: number; loginId: string; temporaryPassword: string } | null }>(
    `/signup-applications/${applicationId}/review`,
    { method: 'POST', body },
  ).then((r) => ({ request: toSignup(r.application), temporaryPassword: r.account?.temporaryPassword ?? null }))

/** 권한 신청 상태. 화면 상태에 취소(CANCELLED)가 더해진다. */
type AccessStatus = RoleRequest['status'] | 'CANCELLED'
/** 권한 신청 응답(7-3) 한 줄. 프로젝트 서비스 권한이나 연구실 역할 신청이며, 내가 검토할 수 있는지(canReview)가 붙는다. */
type AccessRequestDto = {
  requestId: number
  requester: MemberRef
  targetKind: 'PROJECT_SERVICE' | 'LAB_ROLE'
  project: { projectKey: string; name: string } | null
  service: string | null
  level: string | null
  currentLevel: string | null
  role: RoleRef | null
  reason: string
  expiresOn: string | null
  status: AccessStatus
  approverLabel: string
  canReview: boolean
  reviewer: MemberRef | null
  reviewedAt: string | null
  rejectReason: string | null
  createdAt: string
}

/**
 * 권한 신청 화면 한 줄. 목업 RoleRequest 에 승인할 수 있는지 · 승인할 사람 · 신청한 기한 · 내 신청인지(자기 승인 금지 A013)를 더했다.
 * RoleRequestsPage 가 쓴다.
 */
export type ReviewRequest = RoleRequest & { canReview: boolean; approverLabel: string; expiresOn: string | null; own: boolean }

/** 권한 신청 응답을 화면 한 줄로 바꾼다. 대상 이름과 상태별 비고(만료일 · 거절 사유)를 만든다. */
const toRoleRequest = (x: AccessRequestDto, meId?: number): ReviewRequest => {
  const status = x.status as RoleRequest['status']
  const target =
    x.targetKind === 'PROJECT_SERVICE'
      ? `${x.project?.projectKey ?? ''} · ${SERVICE_NAME[x.service ?? ''] ?? x.service} ${LEVEL_NAME[x.level ?? ''] ?? x.level}`
      : (x.role?.code ?? '')
  const note =
    status === 'APPROVED'
      ? x.expiresOn
        ? `${md(x.expiresOn)} 만료`
        : '기한 없음'
      : status === 'REJECTED'
        ? (x.rejectReason ?? '')
        : status === 'EXPIRED'
          ? `${x.expiresOn ? md(x.expiresOn) + ' ' : ''}기한 만료`
          : undefined
  return {
    id: x.requestId,
    who: x.requester.name,
    ago: ago(x.createdAt),
    target,
    reason: x.reason,
    period: x.expiresOn ? dotDate(x.expiresOn) : '기한 없음',
    project: x.project?.name ?? '',
    status,
    note,
    handledBy: x.reviewer?.name ?? (status === 'EXPIRED' ? '시스템' : undefined),
    canReview: x.canReview,
    approverLabel: x.approverLabel,
    expiresOn: x.expiresOn,
    own: meId !== undefined && x.requester.memberId === meId,
  }
}

/** 관리 · 권한 신청 화면 데이터: 신청 목록과 받아 온 목록에 없는 상태별 건수. */
export type RoleRequestsData = { requests: ReviewRequest[]; extra: Record<RoleRequest['status'], number> }
const REQUEST_STATUSES: RoleRequest['status'][] = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED']

/**
 * 내가 검토할 권한 신청(REVIEW 범위)을 페이지 끝까지 받는다. 취소한 신청은 탭이 없어 빼고,
 * 목업은 지난 처리 건수를 더해 시안 숫자(승인 8 · 거절 1 · 만료 3)를 맞춘다.
 */
export function useRoleRequests() {
  return useResource<RoleRequestsData>(
    'admin-role-requests',
    () => ({
      requests: roleRequests.map((r) => ({ ...r, canReview: true, approverLabel: '', expiresOn: null, own: false })),
      extra: Object.fromEntries(
        REQUEST_STATUSES.map((t) => [t, t === 'PENDING' ? 0 : ROLE_REQUEST_TOTALS[t] - roleRequests.filter((r) => r.status === t).length]),
      ) as Record<RoleRequest['status'], number>,
    }),
    async () => {
      const [{ first: res, content: all }, me] = await Promise.all([
        fetchEveryPage(
          (page) =>
            api<{ counts: Record<AccessStatus, number>; page: PageResponse<AccessRequestDto> }>('/auth/access-requests', {
              query: { scope: 'REVIEW', page, size: 100 },
            }),
          (r) => r.page,
        ),
        api<{ memberId: number }>('/members/me'),
      ])
      const requests = all.filter((x) => x.status !== 'CANCELLED').map((x) => toRoleRequest(x, me.memberId))
      const extra = Object.fromEntries(
        REQUEST_STATUSES.map((t) => [t, Math.max(0, (res.counts[t] ?? 0) - requests.filter((r) => r.status === t).length)]),
      ) as Record<RoleRequest['status'], number>
      return { requests, extra }
    },
  )
}

/** 권한 신청을 승인하거나 거절하고(7-5) 바뀐 신청을 돌려준다. */
export const reviewAccessRequest = (
  requestId: number,
  body: { decision: 'APPROVE'; expiresOn: string | null } | { decision: 'REJECT'; reason: string },
) => api<AccessRequestDto>(`/auth/access-requests/${requestId}/review`, { method: 'POST', body }).then((x) => toRoleRequest(x))

/** 감사 로그 거르기 값: 기간 · 행위자(실서버는 로그인 ID) · 분류 · 대상 · 1부터 세는 페이지. AuditPage 가 쓴다. */
export type AuditFilter = {
  period: string
  actor: string
  actorLoginId?: string
  cat: string
  target: string
  page: number
}
/** 감사 로그 분류. 목업 분류에 백엔드에만 있는 가입 · 외부 · 회계를 더했다. */
export type AuditCategoryView = AuditCategory | '가입' | '외부' | '회계'
/** 감사 로그 표 한 줄. 행위자 로그인 ID 가 붙는다. */
export type AuditRow = Omit<AuditLog, 'category'> & { category: AuditCategoryView; loginId: string | null }
/** 감사 로그 한 페이지와 전체 페이지 수. */
export type AuditData = { logs: AuditRow[]; totalPages: number }

const PERIOD_DAYS: Record<string, number> = { 오늘: 0, '최근 7일': 6, '최근 30일': 29, '최근 1년': 364 }
const CAT_CODE: Record<AuditCategoryView, string> = {
  구성원: 'MEMBER',
  권한: 'ROLE',
  가입: 'SIGNUP',
  운영: 'OPERATION',
  프로젝트: 'PROJECT',
  콘텐츠: 'CONTENT',
  외부: 'EXTERNAL',
  회계: 'LEDGER',
  로그인: 'LOGIN',
}
export const AUDIT_CATEGORIES = Object.keys(CAT_CODE) as AuditCategoryView[]
const CAT_LABEL = Object.fromEntries(Object.entries(CAT_CODE).map(([label, code]) => [code, label])) as Record<string, AuditCategoryView>

const TARGET_CODE: Record<string, string> = {
  구성원: 'MEMBER',
  역할: 'ROLE',
  프리셋: 'ROLE_PRESET',
  '가입 신청': 'SIGNUP_APPLICATION',
  '권한 신청': 'ACCESS_REQUEST',
  공통코드: 'COMMON_CODE',
  서비스: 'SSO_APP',
  프로젝트: 'PROJECT',
  작업: 'TASK',
  공지: 'NOTICE',
  자료: 'DOCUMENT',
  댓글: 'COMMENT',
  일정: 'CALENDAR_EVENT',
  회의록: 'MEETING_MINUTE',
  GitHub: 'GITHUB_ACCOUNT',
  파일: 'FILE',
  '감사 로그': 'AUDIT_LOG',
}
export const AUDIT_TARGETS = Object.keys(TARGET_CODE)

const ACTION_LABEL: Record<string, string> = {
  MEMBER_CREATED: '구성원 생성',
  MEMBER_UPDATED: '구성원 변경',
  MEMBER_DISABLED: '비활성화',
  MEMBER_ENABLED: '다시 활성화',
  MEMBER_UNLOCKED: '잠금 해제',
  TEMPORARY_PASSWORD_ISSUED: '임시 비밀번호',
  MEMBER_DEPARTED: '졸업 · 퇴실',
  MEMBER_REINSTATED: '재실로 되돌림',
  ROLE_CHANGED: '역할 변경',
  ROLE_UPDATED: '역할 설정 변경',
  PRESET_CREATED: '프리셋 생성',
  PRESET_UPDATED: '프리셋 변경',
  PRESET_APPLIED: '프리셋 반영',
  ACCESS_REQUESTED: '권한 신청',
  ACCESS_REQUEST_APPROVED: '권한 신청 승인',
  ACCESS_REQUEST_REJECTED: '권한 신청 거절',
  ACCESS_REQUEST_CANCELLED: '권한 신청 취소',
  ACCESS_EXPIRED: '권한 기한 만료',
  SIGNUP_RECEIVED: '가입 신청',
  SIGNUP_APPROVED: '가입 승인',
  SIGNUP_REJECTED: '가입 거절',
  COMMON_CODE_CHANGED: '공통코드 변경',
  CACHE_EVICTED: '캐시 비우기',
  CLIENT_SECRET_ISSUED: 'client secret 발급',
  AUDIT_EXPORTED: '감사 로그 내려받기',
  PROJECT_CREATED: '프로젝트 생성',
  PROJECT_UPDATED: '프로젝트 변경',
  PROJECT_ARCHIVED: '프로젝트 보관',
  PROJECT_UNARCHIVED: '프로젝트 보관 해제',
  PROJECT_DELETED: '프로젝트 삭제',
  PROJECT_MEMBER_CHANGED: '참여자 변경',
  PROJECT_LINK_ADDED: '연동 추가',
  PROJECT_LINK_CHANGED: '연동 변경',
  PROJECT_LINK_REMOVED: '연동 삭제',
  PROJECT_SERVICE_LEVEL_CHANGED: '서비스 권한 변경',
  PROVISION_RESULT: '서비스 반영 결과',
  PROVISION_DRIFT: '서비스 권한 어긋남',
  VAULT_PATH_REVIEWED: 'Vault 경로 검토',
  CONTENT_UPDATED: '콘텐츠 수정',
  CONTENT_DELETED: '콘텐츠 삭제',
  CONTENT_RESTORED: '콘텐츠 복구',
  GITHUB_LINKED: 'GitHub 연결',
  GITHUB_UNLINKED: 'GitHub 해제',
  GITHUB_ORG_SYNCED: 'GitHub 조직 동기화',
  GITHUB_ORG_INVITED: 'GitHub 조직 초대',
  GITHUB_ORG_REMOVED: 'GitHub 조직에서 뺌',
  CLOUDFLARE_ACCESS_ADDED: 'Cloudflare 정책에 넣음',
  CLOUDFLARE_ACCESS_REMOVED: 'Cloudflare 정책에서 뺌',
  LEDGER_BOOK_CREATED: '장부 만듦',
  LEDGER_BOOK_UPDATED: '장부 고침',
  LEDGER_HOLDER_CHANGED: '계좌 주인 넘김',
  LEDGER_ENTRY_CREATED: '거래 적음',
  LEDGER_ENTRY_UPDATED: '거래 고침',
  LEDGER_ENTRY_DELETED: '거래 지움',
  LEDGER_REIMBURSED: '먼저 낸 돈 돌려줌',
  SSH_GRANTED: 'SSH 허용',
  SSH_REVOKED: 'SSH 허용 뺌',
  LOGIN_SUCCEEDED: '로그인',
  LOGIN_FAILED: '로그인',
}

/** 감사 로그 응답(AU-1) 한 줄. 바뀐 값(changes) · 결과 · 접속 IP · User-Agent 가 온다. */
type AuditDto = {
  auditLogId: number
  occurredAt: string
  actor: { memberId: number; loginId: string; name: string } | null
  category: string
  action: string
  target: { type: string; id: string; label: string | null }
  changes: Record<string, unknown> | null
  summary: string | null
  result: 'SUCCESS' | 'FAILURE'
  failureReason: string | null
  clientIp: string | null
  userAgent: string | null
}

/** 바뀐 값 하나를 감사 로그 글자로 바꾼다(배열은 [a, b], 없으면 '없음'). */
const show = (v: unknown) => (Array.isArray(v) ? `[${v.join(', ')}]` : v == null ? '없음' : typeof v === 'object' ? JSON.stringify(v) : String(v))
/** 바뀐 값 { roles: { before, after } } 를 '[a, b] → [a, b, c]' 처럼 적는다. 칸이 여럿이면 칸 이름을 붙인다. */
function describeChanges(c: Record<string, unknown> | null) {
  if (!c) return ''
  const entries = Object.entries(c)
  return entries
    .map(([k, v]) => {
      const head = entries.length > 1 ? `${k}: ` : ''
      if (v && typeof v === 'object' && 'before' in v && 'after' in v) {
        const ba = v as { before: unknown; after: unknown }
        return `${head}${show(ba.before)} → ${show(ba.after)}`
      }
      return `${head}${show(v)}`
    })
    .join(' · ')
}
/** User-Agent 원문을 'Chrome · Windows' 처럼 브라우저 · OS 로 줄인다. */
function shortUa(ua: string | null) {
  if (!ua) return ''
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '기타'
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '기타'
  return `${browser} · ${os}`
}

/** 감사 로그 응답을 표 한 줄로 바꾼다. 요약이 없으면 바뀐 값, 로그인 기록이면 브라우저 · OS 를 적는다. */
const toAudit = (x: AuditDto): AuditRow => ({
  at: kstShort(x.occurredAt),
  actor: x.actor?.name ?? (x.category === 'LOGIN' && x.result === 'FAILURE' ? '(알 수 없음)' : '시스템'),
  loginId: x.actor?.loginId ?? null,
  category: CAT_LABEL[x.category] ?? '운영',
  action: ACTION_LABEL[x.action] ?? x.action,
  target: x.target.label ?? `${x.target.type} ${x.target.id}`,
  change: x.summary ?? (describeChanges(x.changes) || (x.category === 'LOGIN' ? shortUa(x.userAgent) : '')),
  ip: x.clientIp ?? '-',
  ok: x.result === 'SUCCESS',
})

/** 화면 거르기 값을 AU-1 쿼리(서울 기준 기간 · 행위자 · 분류 · 대상)로 바꾼다. page 는 따로 붙인다. */
function auditQuery(f: AuditFilter) {
  const to = todayKst()
  return {
    from: minusDays(to, PERIOD_DAYS[f.period] ?? 6),
    to,
    actorLoginId: f.actorLoginId || undefined,
    category: f.cat ? CAT_CODE[f.cat as AuditCategoryView] : undefined,
    targetType: f.target ? TARGET_CODE[f.target] : undefined,
  }
}

/** 거르기 값에 맞는 감사 로그 한 페이지를 불러온다. 목업은 목업 로그를 화면에서 거른다. */
export function useAuditLogs(f: AuditFilter) {
  return useResource<AuditData>(
    ['audit-logs', f],
    () => ({
      logs: auditLogs
        .filter((l) => (!f.actor || l.actor === f.actor) && (!f.cat || l.category === f.cat) && (!f.target || l.target.includes(f.target)))
        .map((l) => ({ ...l, loginId: null })),
      totalPages: 24,
    }),
    async () => {
      const res = await api<PageResponse<AuditDto>>('/audit-logs', { query: { ...auditQuery(f), page: f.page - 1, size: 20 } })
      return { logs: res.content.map(toAudit), totalPages: Math.max(1, res.totalPages) }
    },
  )
}

/** 같은 거르기 조건으로 서버가 만든 감사 로그 CSV 를 받아(AU-2) 파일로 내려받는다. 실패하면 ApiError 를 던진다. */
export async function downloadAuditCsv(f: AuditFilter) {
  const q = auditQuery(f)
  const qs = new URLSearchParams(
    Object.entries(q)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)]),
  )
  const res = await fetch(`${getApiBase().replace(/\/$/, '')}/audit-logs/export?${qs}`, {
    credentials: 'include',
    headers: { Accept: 'text/csv' },
  })
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { error?: { code: string; message: string } } | null
    throw new ApiError(res.status, j?.error?.code ?? `HTTP${res.status}`, j?.error?.message ?? '내려받지 못했어요.')
  }
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `audit-logs-${q.from}-${q.to}.csv`
  saveBlob(await res.blob(), name)
}

const CODES = '/backoffice/common-codes'

/** 공통코드 그룹 응답. refDescriptions 는 ref1~ref5 칸의 의미(쓰지 않는 칸은 null)로 열 제목이 된다. */
type CodeGroupDto = {
  codeId: string
  description: string
  refDescriptions: (string | null)[] | null
  enabled: boolean
  rowAddable: boolean
}
/** 공통코드 상세 코드 응답. refs 는 ref1~ref5 값(비어 있으면 null)이다. */
type CodeDetailDto = {
  codeId: string
  detailCodeId: string
  description: string
  refs: (string | null)[] | null
  displayOrder: number
  enabled: boolean
  updatedAt: string | null
  updatedBy: string | null
}
/** SSO client 응답(/sso/clients). secret 을 마지막으로 발급한 시각이 온다. */
type SsoClientDto = { clientId: string; name: string; redirectUris: string[]; secretIssuedAt: string | null }

/** 공통코드 화면의 그룹 한 줄. ref 칸 의미와 행을 더할 수 있는지가 붙는다. CodesPage · CodeGroupList 가 쓴다. */
export type CodeGroupView = CodeGroup & { refDescriptions: (string | null)[]; rowAddable: boolean }
/** 공통코드 표의 ref 열 하나. index 는 refs 의 자리(0 = ref1), list 면 쉼표로 나눠 칩으로 보여 준다. */
export type CodeColumn = { index: number; label: string; list: boolean }
/**
 * 공통코드 표 한 줄. refs 는 ref1~ref5(빈 칸은 '')다. SSO_APP 이면 secretIssuedAt 에 마지막 secret 발급 시각이 오고,
 * null 은 아직 발급 안 함(OIDC 로그인 안 받음), undefined 는 모름이다.
 */
export type CodeRowView = {
  code: string
  name: string
  refs: string[]
  enabled: boolean
  displayOrder: number
  secretIssuedAt?: string | null
}
/**
 * 공통코드 표 데이터(열 · 행 · 설명). 그룹이 없으면 null 이다.
 * canIssueSecret 은 SSO_APP 에서 secret 발급 버튼을 보일지다(sso-admin 이 아니면 /sso/clients 가 403).
 */
export type CodeTable = {
  desc: string
  columns: CodeColumn[]
  rows: CodeRowView[]
  canIssueSecret: boolean
} | null

const REF_COUNT = 5
/** ref 값을 늘 5칸으로 맞추고 빈 칸은 '' 로 채운다. */
const padRefs = (refs: (string | null)[] | null | undefined) => Array.from({ length: REF_COUNT }, (_, i) => refs?.[i] ?? '')
/** 그룹의 ref 칸 의미로 표 열을 만든다. 열 제목에 '쉼표' 가 있으면 여러 값 칸이다(예: SSO_APP 접근 허용 역할, redirect URI). */
const toColumns = (descs: (string | null)[]): CodeColumn[] =>
  descs.flatMap((d, index) => (d ? [{ index, label: `${d} (ref${index + 1})`, list: d.includes('쉼표') }] : []))
/** 상세 코드 응답을 표 한 줄로 바꾼다. */
const toCodeRow = (r: CodeDetailDto): CodeRowView => ({
  code: r.detailCodeId,
  name: r.description,
  refs: padRefs(r.refs),
  enabled: r.enabled,
  displayOrder: r.displayOrder,
})
/** 여러 값 칸의 글자를 쉼표로 나눠 칩 목록으로 만든다. */
export const splitRef = (v: string) =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

const MOCK_REF_INDEX = [0, 1, 3]
/** 목업 codeRows(ref1 · ref2 목록 · ref4)를 ref 자리 모양의 표로 바꾼다. 없는 그룹이면 null. */
function mockCodeTable(code: string): CodeTable {
  const t = codeRows[code]
  if (!t) return null
  return {
    desc: t.desc,
    columns: MOCK_REF_INDEX.map((index, i) => ({ index, label: t.columns[i], list: index === 1 })),
    rows: t.rows.map((r, i) => ({
      code: r.code,
      name: r.name,
      refs: padRefs([r.ref1, r.ref2.join(','), null, r.ref4]),
      enabled: r.enabled,
      displayOrder: i + 1,
    })),
    canIssueSecret: true,
  }
}

/** 공통코드 그룹 목록을 불러온다(backoffice, code-manage 필요). */
export function useCodeGroups() {
  return useResource<CodeGroupView[]>(
    'code-groups',
    () => codeGroups.map((g) => ({ ...g, refDescriptions: [], rowAddable: true })),
    async () =>
      (await api<CodeGroupDto[]>(CODES)).map((g) => ({
        code: g.codeId,
        name: g.description,
        refDescriptions: g.refDescriptions ?? [],
        rowAddable: g.rowAddable,
      })),
  )
}

/**
 * 고른 공통코드 그룹의 상세 코드 표를 불러온다(code-manage). SSO_APP 이면 /sso/clients(sso-admin)로 secret 발급 시각을 붙이고,
 * 403 이면 발급 버튼을 숨긴다.
 */
export function useCodeTable(group: CodeGroupView | undefined) {
  return useResource<CodeTable>(
    ['code-table', group?.code],
    () => (group ? mockCodeTable(group.code) : null),
    async () => {
      if (!group) return null
      const [rows, clients] = await Promise.all([
        api<CodeDetailDto[]>(`${CODES}/${encodeURIComponent(group.code)}/details`),
        group.code === 'SSO_APP'
          ? api<SsoClientDto[]>('/sso/clients').catch((e: unknown) => (e instanceof ApiError && e.status === 403 ? ('FORBIDDEN' as const) : null))
          : Promise.resolve(null),
      ])
      const issued = Array.isArray(clients) ? new Map(clients.map((c) => [c.clientId, c.secretIssuedAt])) : null
      return {
        desc: group.rowAddable ? '' : '정해진 코드만 쓰는 그룹이라 행을 더할 수 없어요.',
        columns: toColumns(group.refDescriptions),
        rows: rows.map((r) => ({ ...toCodeRow(r), secretIssuedAt: issued ? (issued.get(r.detailCodeId) ?? null) : undefined })),
        canIssueSecret: clients !== 'FORBIDDEN',
      }
    },
  )
}

/** 상세 코드 사용을 켜거나 끈다(POST …/enable · …/disable). */
export const setCodeEnabled = (groupCode: string, detailCode: string, enabled: boolean) =>
  api<null>(`${CODES}/${encodeURIComponent(groupCode)}/details/${encodeURIComponent(detailCode)}/${enabled ? 'enable' : 'disable'}`, {
    method: 'POST',
  })

/** 상세 코드 추가 본문. refs 는 ref1~ref5 순서이고 빈 칸은 서버가 null 로 저장한다. */
export type CodeDetailBody = { detailCodeId: string; description: string; refs: string[]; displayOrder: number }
/** 행을 더할 수 있는 그룹에 상세 코드를 더하고 표 한 줄로 돌려준다. */
export const createCodeDetail = (groupCode: string, body: CodeDetailBody) =>
  api<CodeDetailDto>(`${CODES}/${encodeURIComponent(groupCode)}/details`, { method: 'POST', body }).then(toCodeRow)

/** 서버의 공통코드 캐시를 비운다. */
export const evictCodeCache = () => api<null>(`${CODES}/cache/evict`, { method: 'POST' })

/** SSO client secret 을 새로 발급하고(sso-admin) 한 번만 보이는 원문과 발급 시각을 돌려준다. */
export const issueClientSecret = (clientId: string) =>
  api<{ clientId: string; clientSecret: string; issuedAt: string }>(`/sso/clients/${encodeURIComponent(clientId)}/secret`, {
    method: 'POST',
  }).then((r) => ({ secret: r.clientSecret, issuedAt: r.issuedAt }))

/** 관리 · GitHub 구성원 표 한 줄: 연결한 계정 · 팀 · 조직 상태. */
export type GithubMemberRow = { memberId: number; name: string; login: string | null; team: string; state: 'MEMBER' | 'INVITED' | 'NONE' }
/** 정리할 GitHub 계정 한 줄. orphan 은 조직에만 있는 계정, failed 는 조직 제거에 실패한 구성원이다. GithubPage 가 쓴다. */
export type CleanupItem = { login: string; reason: string; kind: 'orphan' | 'failed'; githubLogin: string; memberId?: number }
/** 최근 webhook 수신 한 줄. */
export type WebhookRow = { at: string; event: string; detail: string; ok: boolean }
/**
 * 관리 · GitHub 화면 데이터. rescan 은 마지막 다시 훑기 시각, stale 은 마지막 수신이 24시간보다 오래됨,
 * orgUnavailable 은 GitHub 조직 목록을 못 읽음이다.
 */
export type GithubAdminData = {
  stats: { linked: number; active: number; orgMembers: number | null; lastWebhook: string }
  members: GithubMemberRow[]
  cleanup: CleanupItem[]
  webhooks: WebhookRow[]
  rescan: string
  stale: boolean
  orgUnavailable: boolean
}

/** GitHub 계정 관리 응답(G-4): 요약 수 · 조직에만 있는 계정 · 구성원별 연결. */
type GithubAdminDto = {
  summary: { activeCount: number; linkedActiveCount: number; orgMemberCount: number | null; needsCleanupCount: number }
  orgOnly: { status: 'OK' | 'UNAVAILABLE'; accounts: { githubLogin: string; githubUserId: number }[] }
  members: PageResponse<{ member: MemberRef; account: GithubAccountDto }>
}
/** webhook 수신 기록 응답: 마지막 수신 · 다시 훑기와 최근 수신 목록. */
type DeliveriesDto = {
  lastReceivedAt: string | null
  stale: boolean
  lastRescan: { startedAt: string; status: string } | null
  deliveries: PageResponse<{
    deliveryId: string
    event: string
    repositoryFullName: string | null
    status: 'RECEIVED' | 'PROCESSED' | 'FAILED' | 'REJECTED_SIGNATURE'
    error: string | null
    receivedAt: string
    processedAt: string | null
    summary: string | null
  }>
}

/**
 * 관리 · GitHub 화면의 연결 현황 · 정리할 계정 · 최근 webhook 을 불러온다.
 * 연결했지만 아직 조직에 없으면(초대 전 · 대기) 초대 보냄으로 보여 준다.
 */
export function useGithubAdmin() {
  return useResource<GithubAdminData>(
    'admin-github',
    () => ({
      stats: { linked: githubStats.linked, active: githubStats.active, orgMembers: githubStats.orgMembers, lastWebhook: githubStats.lastWebhook },
      members: githubMembers.map((m, i) => ({ ...m, memberId: -(i + 1) })),
      cleanup: githubCleanup.map((c) => ({ ...c, githubLogin: c.login.replace(/^@/, '') })),
      webhooks,
      rescan: '05:00',
      stale: false,
      orgUnavailable: false,
    }),
    async () => {
      const [{ first: g, content: accounts }, d] = await Promise.all([
        fetchEveryPage((page) => api<GithubAdminDto>('/github/accounts', { query: { memberStatus: 'ALL', page, size: 100 } }), (r) => r.members),
        api<DeliveriesDto>('/github/webhook-deliveries', { query: { size: 5 } }),
      ])
      const rows = accounts
      return {
        stats: {
          linked: g.summary.linkedActiveCount,
          active: g.summary.activeCount,
          orgMembers: g.summary.orgMemberCount,
          lastWebhook: d.lastReceivedAt ? ago(d.lastReceivedAt) : '없음',
        },
        members: rows
          .filter((x) => x.member.status === 'ACTIVE')
          .map(({ member, account }) => ({
            memberId: member.memberId,
            name: member.name,
            login: account ? `@${account.githubLogin}` : null,
            team: account?.orgTeam ?? '-',
            state: !account ? 'NONE' : account.orgStatus === 'MEMBER' ? 'MEMBER' : 'INVITED',
          })),
        cleanup: [
          ...g.orgOnly.accounts.map((a) => ({
            login: `@${a.githubLogin}`,
            githubLogin: a.githubLogin,
            reason: '조직에는 있는데 ERP 에 연결된 구성원이 없어요',
            kind: 'orphan' as const,
          })),
          ...rows
            .filter((x) => x.account?.orgStatus === 'REMOVE_FAILED')
            .map(({ member, account }) => ({
              login: `@${account!.githubLogin}`,
              githubLogin: account!.githubLogin,
              memberId: member.memberId,
              reason: `${member.name} · 조직 제거 실패${account!.orgError ? ` (${account!.orgError})` : ''}`,
              kind: 'failed' as const,
            })),
        ],
        webhooks: d.deliveries.content.map((w) => ({
          at: isTodayKst(w.receivedAt) ? kstTime(w.receivedAt) : ago(w.receivedAt),
          event: w.event,
          detail: w.summary ?? w.error ?? w.repositoryFullName ?? w.status,
          ok: w.status === 'PROCESSED' || w.status === 'RECEIVED',
        })),
        rescan: d.lastRescan ? kstShort(d.lastRescan.startedAt) : '기록 없음',
        stale: d.stale,
        orgUnavailable: g.orgOnly.status === 'UNAVAILABLE',
      }
    },
  )
}

/** 구성원에게 GitHub 연결 요청 알림을 보낸다(G-7). */
export const sendLinkReminder = (memberId: number) =>
  api<{ sentMemberIds: number[]; skippedMemberIds: number[] }>('/github/link-reminders', { method: 'POST', body: { memberIds: [memberId] } })

/** 계정을 GitHub 조직에서 빼는 작업을 건다(G-6). 조직에만 있는 계정은 githubLogin, 제거 실패 다시 시도는 memberId 로 보낸다. */
export const removeFromOrg = (c: CleanupItem) =>
  api<{ jobId: number; status: string }>('/github/org-sync', {
    method: 'POST',
    body: c.kind === 'failed' && c.memberId !== undefined ? { action: 'REMOVE', memberId: c.memberId } : { action: 'REMOVE', githubLogin: c.githubLogin },
  })

/** 내 프로필에서 고칠 수 있는 칸(이메일 · 전화 · 전화 공개 · 소개 · 생년월일). ProfilePage · ProfileForm 이 쓴다. */
export type ProfileForm = { email: string; phone: string; phonePublic: boolean; intro: string; birthDate: string }
/** 알림 설정 묶음 한 줄. locked 면 끌 수 없는 필수 알림이다. */
export type NotiPref = { key: string; label: string; locked: boolean; enabled: boolean }
/** 내 프로필 화면 데이터: 기본 정보 · 사진 · 고칠 칸 · 연구실 역할 · 프로젝트 서비스 권한 · GitHub · 알림 설정. */
export type ProfileData = {
  memberId: number
  name: string
  memberNo: string
  loginId: string
  typeLabel: string
  joinedAt: string
  photoUrl: string | null
  form: ProfileForm
  labRoles: string[]
  projectPerms: { name: string; vault: string; jenkins: string }[]
  github: { login: string; orgLabel: string } | null
  prefs: NotiPref[]
}

/** 내 정보 응답(1-1, GET /members/me). */
type MeDto = {
  memberId: number
  studentNumber: string
  loginId: string
  name: string
  roles: string[]
  memberType: MemberType
  status: string
  joinedOn: string
  email: string | null
  phone: string | null
  phonePublic: boolean
  intro: string | null
  photoUrl: string | null
  birthDate?: string | null
}
/** 서비스 권한 하나(켜짐 · 수준 · 받은 곳 · 만료). */
type LevelDto = { enabled: boolean; level: string; source: string; expiresAt: string | null }
/** 내 서비스 권한 응답(7-1): 연구실 역할과 프로젝트별 Vault · Jenkins 권한. */
type ServiceAccessDto = {
  labRoles: (RoleRef & { expiresAt: string | null })[]
  projects: { project: { projectKey: string; name: string }; projectRole: string; vault: LevelDto; jenkins: LevelDto }[]
}
/** 알림 설정 응답(NT-4): 묶음마다 켜짐 · 필수 여부. */
type NotiSettingsDto = { groups: { group: string; label: string; enabled: boolean; mandatory: boolean }[] }

const MOCK_PREFS: NotiPref[] = [
  { key: 'mustNotice', label: '필독 공지', locked: true, enabled: true },
  { key: 'access', label: '권한 변경 · 신청 결과', locked: true, enabled: true },
  { key: 'assign', label: '작업 배정 · @멘션', locked: false, enabled: true },
  { key: 'watch', label: '구독한 작업 변경', locked: false, enabled: true },
  { key: 'poll', label: '모임 날짜 · 투표 마감', locked: false, enabled: true },
  { key: 'noticeComment', label: '댓글 (공지 · 보고 · 정책)', locked: false, enabled: false },
  { key: 'ledger', label: '회계 장부', locked: false, enabled: true },
]
/** 내 정보 응답을 프로필 입력 칸으로 바꾼다. 비어 있으면 '' 로 채운다. */
const toForm = (m: MeDto): ProfileForm => ({
  email: m.email ?? '',
  phone: m.phone ?? '',
  phonePublic: m.phonePublic,
  intro: m.intro ?? '',
  birthDate: m.birthDate ?? '',
})
/** 알림 설정 응답을 화면 묶음 목록으로 바꾼다. */
const toPrefs = (n: NotiSettingsDto): NotiPref[] => n.groups.map((g) => ({ key: g.group, label: g.label, locked: g.mandatory, enabled: g.enabled }))
/** GitHub 조직 상태를 프로필에 보일 문구(조직 · 팀, 초대 수락 대기, 초대 준비 중)로 바꾼다. */
const orgLabel = (a: NonNullable<GithubAccountDto>) =>
  a.orgStatus === 'MEMBER'
    ? `Hoseo-I-Turtle 조직${a.orgTeam ? ` · ${a.orgTeam} 팀` : ''}`
    : a.orgStatus === 'INVITED'
      ? 'Hoseo-I-Turtle 조직 초대 · 메일에서 수락해 주세요'
      : 'Hoseo-I-Turtle 조직 초대 준비 중'
/** 서비스 권한을 'Vault 쓰기' · 'Jenkins 안 씀' 같은 문구로 바꾼다. */
const levelText = (svc: string, l: LevelDto) => (l.enabled ? `${svc} ${LEVEL_NAME[l.level] ?? l.level}` : `${svc} 안 씀`)

/** 내 프로필 화면 데이터(내 정보 · 서비스 권한 · GitHub · 알림 설정)를 불러온다. */
export function useMyProfile() {
  return useResource<ProfileData>(
    'my-profile',
    () => {
      const me = mockMembers.find((m) => m.memberId === ME_ID)!
      return {
        memberId: me.memberId,
        name: me.name,
        memberNo: me.memberNo,
        loginId: 'minseo',
        typeLabel: MEMBER_TYPE_NAME[me.memberType],
        joinedAt: me.joinedAt,
        photoUrl: mockMyPhotoUrl(),
        form: { email: me.email ?? '', phone: '010-9876-5432', phonePublic: false, intro: me.intro, birthDate: '' },
        labRoles: ['penpot-member'],
        projectPerms: [
          { name: 'DEFME 백엔드', vault: 'Vault 쓰기', jenkins: 'Jenkins 빌드' },
          { name: '매트 센서 데이터 수집', vault: 'Vault 읽기', jenkins: 'Jenkins 빌드' },
        ],
        github: me.githubLogin ? { login: me.githubLogin, orgLabel: 'Hoseo-I-Turtle 조직 · students 팀' } : null,
        prefs: MOCK_PREFS,
      }
    },
    async () => {
      const me = await api<MeDto>('/members/me')
      const [access, gh, noti] = await Promise.all([
        api<ServiceAccessDto>('/auth/service-access/me'),
        api<GithubAccountDto>(`/github/accounts/${me.memberId}`),
        api<NotiSettingsDto>('/notifications/settings'),
      ])
      return {
        memberId: me.memberId,
        name: me.name,
        memberNo: me.studentNumber,
        loginId: me.loginId,
        typeLabel: MEMBER_TYPE_NAME[me.memberType] ?? me.memberType,
        joinedAt: dotDate(me.joinedOn),
        photoUrl: resolveUrl(me.photoUrl),
        form: toForm(me),
        labRoles: access.labRoles.map((r) => r.code),
        projectPerms: access.projects.map((p) => ({
          name: p.project.name,
          vault: levelText('Vault', p.vault),
          jenkins: levelText('Jenkins', p.jenkins),
        })),
        github: gh ? { login: gh.githubLogin, orgLabel: orgLabel(gh) } : null,
        prefs: toPrefs(noti),
      }
    },
  )
}

/** 내 연락 정보 · 소개 · 생년월일을 저장한다(1-2). 바뀐 칸만 보내고 빈 값은 null 로 지운 뒤 저장된 칸을 돌려준다. */
export function saveMyProfile(form: ProfileForm, saved: ProfileForm) {
  const body: Record<string, string | boolean | null> = {}
  const text = (k: 'email' | 'phone' | 'intro' | 'birthDate') => {
    if (form[k] !== saved[k]) body[k] = form[k].trim() || null
  }
  text('email')
  text('phone')
  text('intro')
  text('birthDate')
  if (form.phonePublic !== saved.phonePublic) body.phonePublic = form.phonePublic
  return api<MeDto>('/members/me', { method: 'PATCH', body }).then(toForm)
}

/** 사진 가운데를 정사각형으로 자를 영역(원본 px)을 구한다. */
async function centerSquare(file: File) {
  const bmp = await createImageBitmap(file)
  const size = Math.min(bmp.width, bmp.height)
  const crop = { x: Math.floor((bmp.width - size) / 2), y: Math.floor((bmp.height - size) / 2), size }
  bmp.close()
  return crop
}

/**
 * 프로필 사진을 바꾼다(1-3): 올리기 시작(F-1) → 저장소에 PUT → 완료(F-2) → 사진으로 지정하고 새 사진 주소를 돌려준다.
 * 화면에 자르기 도구가 아직 없어 가운데 정사각형을 crop 으로 보내며, 사진은 최대 5MB 라 늘 SINGLE 로 온다.
 */
export async function uploadProfilePhoto(memberId: number, file: File) {
  const crop = await centerSquare(file)
  const up = await api<{
    publicId: string
    mode: 'SINGLE' | 'MULTIPART'
    single: { url: string; method: string; headers: Record<string, string> } | null
  }>('/files/uploads', {
    method: 'POST',
    body: { filename: file.name, size: file.size, contentType: file.type, purpose: 'PROFILE_PHOTO' },
  })
  if (!up.single) throw new ApiError(400, 'UPLOAD_MODE', '사진을 올리지 못했어요.')
  const put = await fetch(up.single.url, { method: up.single.method || 'PUT', headers: up.single.headers, body: file })
  if (!put.ok) throw new ApiError(put.status, 'UPLOAD_PUT', '사진을 저장소에 올리지 못했어요.')
  await api(`/files/uploads/${up.publicId}/complete`, { method: 'POST', body: {} })
  const r = await api<{ photoUrl: string; thumbnailUrl: string }>(`/members/${memberId}/photo`, {
    method: 'PUT',
    body: { fileId: up.publicId, crop },
  })
  return resolveUrl(r.photoUrl)
}

/** 프로필 사진을 지운다(1-4). */
export const deleteProfilePhoto = (memberId: number) => api<null>(`/members/${memberId}/photo`, { method: 'DELETE' })

/** GitHub 연결 시작 주소(G-1)를 돌려준다. XHR 이 아니라 페이지 이동으로 연다. */
export const githubLinkStartUrl = () => `${getApiBase().replace(/\/$/, '')}/github/link/start`

/** GitHub 연결을 해제한다(G-5). */
export const unlinkGithub = (memberId: number) => api<null>(`/github/accounts/${memberId}`, { method: 'DELETE' })

/** GitHub 연결(G-2)이 돌려보낸 주소(/profile?github=linked | error&code=)에서 성공 여부와 안내 문구를 만든다. 결과가 없으면 null. */
export function githubLinkResult(search: string) {
  const q = new URLSearchParams(search)
  const r = q.get('github')
  if (r === 'linked') return { ok: true, message: 'GitHub 계정을 연결했어요.' }
  if (r !== 'error') return null
  const msg: Record<string, string> = {
    G001: '이미 GitHub 계정을 연결했어요.',
    G002: '다른 구성원에게 연결된 GitHub 계정이에요.',
    G003: '연결 요청이 만료됐거나 취소됐어요. 다시 시도해 주세요.',
    G004: 'GitHub 에서 계정을 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  }
  return { ok: false, message: msg[q.get('code') ?? ''] ?? 'GitHub 연결에 실패했어요.' }
}

/** 알림 묶음 하나의 켜짐을 저장하고(NT-5) 바뀐 설정 목록을 돌려준다. */
export const saveNotiPref = (group: string, enabled: boolean) =>
  api<NotiSettingsDto>('/notifications/settings', { method: 'PUT', body: { groups: [{ group, enabled }] } }).then(toPrefs)

/** 값 하나의 확인 결과(형식이 맞는지 · 쓸 수 있는지). 묻지 않았으면 null. */
type IdStatus = { value: string; valid: boolean; available: boolean } | null
/** 로그인 ID · 구성원 번호 확인 결과와 추천 인턴 번호. 구성원 추가 모달이 쓴다. */
export type IdentifierCheck = { loginId: IdStatus; studentNumber: IdStatus; suggestedInternNumber: string | null }

/** 로그인 ID · 구성원 번호를 확인한다(3-2, 둘 다 선택). 목업은 형식만 본다. */
export async function checkIdentifiers(q: { loginId?: string; studentNumber?: string }): Promise<IdentifierCheck> {
  if (!isLive()) {
    const id = q.loginId ? { value: q.loginId, valid: /^[a-z][a-z0-9._-]{3,29}$/.test(q.loginId), available: q.loginId !== 'minseo' } : null
    const no = q.studentNumber ? { value: q.studentNumber, valid: /^[A-Z0-9]{1,20}$/.test(q.studentNumber), available: true } : null
    return { loginId: id, studentNumber: no, suggestedInternNumber: 'I2026001' }
  }
  return api<IdentifierCheck>('/members/identifier-check', { query: { loginId: q.loginId || undefined, studentNumber: q.studentNumber || undefined } })
}

/**
 * 구성원 만들기 본문(3-1). sendInvitation 이면 처음 비밀번호 대신 24시간 초대 메일을 보낸다.
 * 이때 이메일이 필요하고, 메일 설정이 꺼져 있으면 M039 다.
 */
export type NewMember = {
  studentNumber: string
  loginId: string
  name: string
  memberType: 'PROFESSOR' | 'STUDENT' | 'INTERN'
  joinedOn: string
  email: string | null
  phone: string | null
  presetIds: number[]
  roleCodes: string[]
  sendInvitation?: boolean
}

/** 만든 구성원 결과. 처음 비밀번호는 이 응답에서만 보이고, 초대 메일로 만들면 null 이다. */
export type CreatedMember = { memberId: number; loginId: string; temporaryPassword: string | null; invitationSent: boolean }

/** 구성원을 만들고(3-1) 처음 비밀번호나 초대 메일 발송 여부를 돌려준다. 목업은 예시 값이다. */
export async function createMember(m: NewMember): Promise<CreatedMember> {
  if (!isLive()) {
    return m.sendInvitation
      ? { memberId: 0, loginId: m.loginId, temporaryPassword: null, invitationSent: true }
      : { memberId: 0, loginId: m.loginId, temporaryPassword: 'Mock-Temp-2026!', invitationSent: false }
  }
  const r = await api<{ memberId: number; loginId: string; temporaryPassword: string | null; invitationSent?: boolean }>('/members', {
    method: 'POST',
    body: m,
  })
  return { ...r, invitationSent: Boolean(r.invitationSent) }
}

/** 초대 메일 설정: 메일을 보낼 수 있는지와 링크 유효 시간. */
export type InvitationPolicy = { mailEnabled: boolean; ttlHours: number }
/** 초대 메일 상태. */
export type InvitationStatus = 'NONE' | 'PENDING' | 'SENT' | 'FAILED' | 'EXPIRED' | 'COMPLETED'
/** 구성원의 가장 최근 초대(3-10). 계정 조치 카드(AccountActionsCard)가 보여 준다. */
export type InvitationView = {
  status: InvitationStatus
  email: string | null
  requestedAt: string | null
  sentAt: string | null
  expiresAt: string | null
  usedAt: string | null
  failureReason: string | null
}

/** 초대 메일을 보낼 수 있는지 불러온다(3-9). 목업은 켜져 있는 것으로 본다. */
export function useInvitationPolicy() {
  return useResource<InvitationPolicy>(
    'invitation-policy',
    () => ({ mailEnabled: true, ttlHours: 24 }),
    () => api<InvitationPolicy>('/members/invitation-policy'),
  )
}

const MOCK_INVITATION: InvitationView = {
  status: 'NONE', email: null, requestedAt: null, sentAt: null, expiresAt: null, usedAt: null, failureReason: null,
}

/** 구성원의 가장 최근 초대를 불러온다(3-10). */
export async function fetchInvitation(memberId: number): Promise<InvitationView> {
  if (!isLive()) return MOCK_INVITATION
  return api<InvitationView>(`/members/${memberId}/invitation`)
}

/** 초대 메일을 새 링크로 다시 보내고(3-11, 옛 링크는 끝남) 바뀐 초대를 돌려준다. */
export async function resendInvitation(memberId: number): Promise<InvitationView> {
  if (!isLive()) return { ...MOCK_INVITATION, status: 'SENT', sentAt: new Date().toISOString() }
  return api<InvitationView>(`/members/${memberId}/invitation`, { method: 'POST' })
}

const MEMBERS_CHANGED = 'iturtle:members-changed'
/** 구성원 추가 모달에서 구성원이 바뀌었다고 알려 관리 · 구성원 목록이 다시 불러오게 한다. */
export const notifyMembersChanged = () => window.dispatchEvent(new Event(MEMBERS_CHANGED))
/** 구성원 바뀜 이벤트를 듣다가 reload 를 부르고, 듣기를 끝내는 함수를 돌려준다. */
export function onMembersChanged(reload: () => void) {
  window.addEventListener(MEMBERS_CHANGED, reload)
  return () => window.removeEventListener(MEMBERS_CHANGED, reload)
}

/** 구성원 추가에 쓸 켜진 프리셋(구분별 기본 프리셋 포함)을 불러온다. */
export function useAddMemberPresets() {
  return useResource<PresetView[]>('add-member-presets', () => mockPresetViews().filter((p) => p.active), () => fetchPresets(false))
}

/** 같이 가질 수 없는 두 역할 규칙(공통코드 ROLE_CONFLICT, 3-12). MemberDetailCard 가 경고에 쓴다. */
export type RoleConflictRule = { ruleCode: string; roleA: string; roleB: string; reason: string }
/** 역할 충돌 규칙과 이미 두 역할을 모두 가진 구성원 목록. */
export type RoleConflicts = { rules: RoleConflictRule[]; members: { memberId: number; name: string; conflicts: RoleConflictRule[] }[] }

const MOCK_CONFLICT_RULES: RoleConflictRule[] = [
  {
    ruleCode: 'REPORT_WRITE_REVIEW',
    roleA: 'report-write',
    roleB: 'report-review',
    reason: '주간 보고를 쓰는 사람(제출 대상)이 확인하는 사람이 되면 제출 현황 · 확인 흐름이 꼬인다',
  },
]

/** 역할 충돌 규칙과 이미 두 역할을 모두 가진 구성원을 불러온다. 자동으로 빼지 않는 경고용이며 목업 규칙은 운영 기본값이다. */
export function useRoleConflicts() {
  return useResource<RoleConflicts>(
    'admin-role-conflicts',
    () => ({ rules: MOCK_CONFLICT_RULES, members: [] }),
    async () => {
      const res = await api<{
        rules: RoleConflictRule[]
        members: { member: MemberRef; loginId: string; conflicts: RoleConflictRule[] }[]
      }>('/members/role-conflicts')
      return {
        rules: res.rules,
        members: res.members.map((m) => ({ memberId: m.member.memberId, name: m.member.name, conflicts: m.conflicts })),
      }
    },
  )
}

/** 이 역할 목록이 어기는 충돌 규칙을 골라낸다. */
export const violatedRules = (roles: string[], rules: RoleConflictRule[]) =>
  rules.filter((rule) => roles.includes(rule.roleA) && roles.includes(rule.roleB))
