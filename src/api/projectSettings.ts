import { api, ApiError } from './client'
import { useResource } from './useResource'
import { findProject, projects as mockProjects } from '../mocks/projects'
import { ME_ID, members as mockMembers } from '../mocks/members'
import { mockTagsOf } from './memberTags'
import { getProject, projectCategoryName, type ProjectDetailDto, type ProjectStatusLive } from './projects'

const enc = encodeURIComponent

// @jemin6372 @gaeul2854
/** 프로젝트 역할 코드: PM · 참여자 · 지난 참여자. */
export type ProjectRoleCode = 'MANAGER' | 'MEMBER' | 'FORMER'
/** 프로젝트 공개 범위: 연구실 · 비공개. */
export type Visibility = 'LAB' | 'PRIVATE'
/** 공통코드 선택지(코드와 이름). */
export type CodeOption = { code: string; name: string }
/** 프로젝트에 넣을 수 있는 구성원 후보. */
export type PickMember = { memberId: number; name: string; memberType: string; status: string }

/** 프로젝트 키 확인 결과(쓸 수 있는지 · 못 쓰는 까닭 · 옮겨 간 키). */
export type KeyCheck = { projectKey: string; available: boolean; reason: 'INVALID' | 'TAKEN' | null; movedTo: string | null }
export const KEY_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/

/** 프로젝트 키를 쓸 수 있는지 서버에 묻는다. */
export const checkProjectKey = (projectKey: string) =>
  api<KeyCheck>('/projects/key-availability', { query: { projectKey } })

/** 목업 모드에서 형식과 목업 프로젝트 키로만 키를 확인한다. */
export const mockCheckKey = (projectKey: string): KeyCheck => {
  if (!KEY_PATTERN.test(projectKey)) return { projectKey, available: false, reason: 'INVALID', movedTo: null }
  const taken = mockProjects.some((p) => p.projectKey === projectKey) || projectKey === 'LAB'
  return { projectKey, available: !taken, reason: taken ? 'TAKEN' : null, movedTo: null }
}

/** 이름에서 영문 · 숫자만 대문자로 모아 프로젝트 키를 제안한다(없으면 PRJ). */
export function suggestKey(name: string) {
  const ascii = name.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const key = /^[A-Z]/.test(ascii) ? ascii.slice(0, 10) : ''
  return key.length >= 2 ? key : ''
}

/** 프로젝트 만들기 창의 선택지: 카테고리 · 구성원 · 나. */
export type CreateOptions = { categories: CodeOption[]; members: PickMember[]; meId: number }

/** 구성원 목록 응답 중 쓰는 칸. */
type MembersPage = { page: { content: { memberId: number; name: string; memberType: string; status: string }[]; last?: boolean } }
/** 내 정보 응답 중 쓰는 칸. */
type MeDto = { memberId: number; name: string }

/** 프로젝트 만들기 · 설정 화면에 쓸 카테고리와 구성원 후보, 내 ID 를 불러온다. */
export function useCreateOptions() {
  return useResource<CreateOptions>(
    'project-create-options',
    () => ({
      categories: ['DEV', 'SEMINAR', 'PAPER', 'CONTEST'].map((code) => ({ code, name: projectCategoryName(code) })),
      members: mockMembers.filter((m) => m.status === 'ACTIVE').map((m) => ({ memberId: m.memberId, name: m.name, memberType: m.memberType, status: m.status })),
      meId: ME_ID,
    }),
    async () => {
      const [categories, members, me] = await Promise.all([
        api<CodeOption[]>('/codes/PROJECT_CATEGORY'),
        api<MembersPage>('/members', { query: { group: 'ACTIVE', size: 100 } }),
        api<MeDto>('/members/me'),
      ])
      return { categories, members: members.page.content, meId: me.memberId }
    },
  )
}

/** 프로젝트 만들 때 이을 링크 초안. */
export type LinkDraft = { service: 'GITHUB' | 'JENKINS' | 'PENPOT' | 'OTHER'; url: string; displayName: string }
/** 프로젝트 만들기 창 입력값. */
export type ProjectDraft = {
  categoryCode: string
  name: string
  projectKey: string
  description: string
  startsOn: string
  endsOn: string
  visibility: Visibility
  members: { memberId: number; role: 'MANAGER' | 'MEMBER' }[]
  vault: boolean
  jenkins: boolean
  links: LinkDraft[]
}

/** 프로젝트 만들기 결과(새 키와 뒤따른 경고). */
export type CreateResult = { projectKey: string; warnings: string[] }

/**
 * 프로젝트를 만들고 링크를 잇고, 작업을 이었으면 Jenkins 권한을 켠다.
 * 프로젝트가 만들어진 뒤의 실패는 경고로 돌려준다(설정에서 다시 할 수 있다).
 */
export async function createProject(d: ProjectDraft): Promise<CreateResult> {
  const created = await api<ProjectDetailDto>('/projects', {
    method: 'POST',
    body: {
      projectKey: d.projectKey,
      name: d.name.trim(),
      categoryCode: d.categoryCode,
      description: d.description.trim() || null,
      visibility: d.visibility,
      startsOn: d.startsOn || null,
      endsOn: d.endsOn || null,
      members: d.members,
      services: d.vault ? [{ service: 'VAULT' }] : [],
    },
  })
  const key = created.projectKey
  const warnings: string[] = []
  let jenkinsLinked = false
  for (const l of d.links) {
    try {
      await api(`/projects/${enc(key)}/links`, { method: 'POST', body: { service: l.service, url: l.url.trim(), displayName: l.displayName.trim() } })
      if (l.service === 'JENKINS') jenkinsLinked = true
    } catch (e) {
      warnings.push(`${l.displayName} 연결: ${e instanceof ApiError ? e.message : '실패했어요'}`)
    }
  }
  if (d.jenkins && jenkinsLinked) {
    try {
      await api(`/projects/${enc(key)}/service-access/JENKINS`, { method: 'PATCH', body: { enabled: true } })
    } catch (e) {
      warnings.push(`Jenkins 권한: ${e instanceof ApiError ? e.message : '켜지 못했어요'}`)
    }
  }
  return { projectKey: key, warnings }
}

/** 설정 화면의 참여자 한 줄. */
export type SettingsMember = {
  memberId: number
  name: string
  memberType: string
  role: ProjectRoleCode
  joinedAt: string
  leftAt: string | null
  tags: string[]
  customRoleId: number | null
}
/** 설정 화면의 라벨 한 줄(쓰인 작업 수 포함). */
export type SettingsLabel = { labelId: number; name: string; color: string; description: string | null; taskCount: number }
/** 프로젝트 설정 화면 데이터. */
export type ProjectSettings = {
  projectKey: string
  name: string
  description: string
  categoryCode: string
  status: ProjectStatusLive
  visibility: Visibility
  startsOn: string
  endsOn: string
  members: SettingsMember[]
  customRoles: { roleId: number; name: string }[]
  labels: SettingsLabel[]
  taskTotal: number
  canManage: boolean
  canDelete: boolean
  servicesOn: boolean
}

/** 라벨 목록 응답. */
type LabelsDto = { labels: SettingsLabel[] }
/** 서비스 연결 응답(서비스 켜짐 여부와 역할). */
type ServiceAccessDto = { services: { service: string; enabled: boolean }[]; roles?: { roleId: number; name: string }[] }

const MOCK_LABELS: SettingsLabel[] = [
  { labelId: 1, name: '보안', color: '#E5484D', description: '인증 · 권한 · 비밀값', taskCount: 6 },
  { labelId: 2, name: '알림', color: '#3F6593', description: null, taskCount: 4 },
  { labelId: 3, name: '프로필', color: '#34C27A', description: '내 프로필 화면', taskCount: 2 },
]

/** 프로젝트 설정 화면 데이터를 불러온다. */
export function useProjectSettings(key: string | undefined) {
  return useResource<ProjectSettings>(
    ['project-settings', key],
    () => {
      const p = findProject(key)
      const members: SettingsMember[] = [
        ...mockMembers.slice(0, 5).map((m, i): SettingsMember => ({
          memberId: m.memberId,
          name: m.name,
          memberType: m.memberType,
          role: i < 2 ? 'MANAGER' : 'MEMBER',
          joinedAt: '2026-09-01',
          leftAt: null,
          tags: mockTagsOf(m.name),
          customRoleId: null,
        })),
        ...mockMembers.slice(5, 6).map((m): SettingsMember => ({
          memberId: m.memberId,
          name: m.name,
          memberType: m.memberType,
          role: 'FORMER',
          joinedAt: '2026-09-01',
          leftAt: '2026-10-31',
          tags: mockTagsOf(m.name),
          customRoleId: null,
        })),
      ]
      return {
        projectKey: p.projectKey,
        name: p.name,
        description: p.summary,
        categoryCode: p.categoryCode,
        status: p.status,
        visibility: p.visibility,
        startsOn: p.startsOn,
        endsOn: p.endsOn,
        members,
        customRoles: [{ roleId: 1, name: '인프라' }],
        labels: MOCK_LABELS,
        taskTotal: 46,
        canManage: true,
        canDelete: true,
        servicesOn: p.services.includes('VAULT') || p.services.includes('JENKINS'),
      }
    },
    async () => {
      const k = enc(key ?? '')
      const [d, labels, access] = await Promise.all([
        getProject(key ?? ''),
        api<LabelsDto>(`/projects/${k}/labels`),
        api<ServiceAccessDto>(`/projects/${k}/service-access`).catch((): ServiceAccessDto => ({ services: [] })),
      ])
      return {
        projectKey: d.projectKey,
        name: d.name,
        description: d.description ?? '',
        categoryCode: d.categoryCode,
        status: d.status,
        visibility: d.visibility,
        startsOn: d.startsOn ?? '',
        endsOn: d.endsOn ?? '',
        members: d.members.map((m) => ({
          memberId: m.member.memberId,
          name: m.member.name,
          memberType: m.member.memberType,
          role: m.role,
          joinedAt: m.joinedAt?.slice(0, 10) ?? '',
          leftAt: m.leftAt?.slice(0, 10) ?? null,
          tags: m.tags ?? [],
          customRoleId: m.customRoleId ?? null,
        })),
        customRoles: (access.roles ?? []).map((r) => ({ roleId: r.roleId, name: r.name })),
        labels: labels.labels,
        taskTotal: d.taskCounts.total,
        canManage: d.permissions.canManage,
        canDelete: d.permissions.canDelete,
        servicesOn: access.services.some((s) => s.enabled),
      }
    },
  )
}

/** 일반 설정 고치기 본문. */
export type GeneralPatch = {
  name?: string
  categoryCode?: string
  description?: string | null
  visibility?: Visibility
  startsOn?: string | null
  endsOn?: string | null
  status?: ProjectStatusLive
}
/** 프로젝트 일반 설정을 고친다. */
export const updateProject = (key: string, patch: GeneralPatch) =>
  api<ProjectDetailDto>(`/projects/${enc(key)}`, { method: 'PATCH', body: patch })

/** 프로젝트 키를 바꾼다. */
export const changeProjectKey = (key: string, projectKey: string) =>
  api<ProjectDetailDto>(`/projects/${enc(key)}/key`, { method: 'POST', body: { projectKey } })

/** 프로젝트에 참여자를 넣는다. */
export const addProjectMember = (key: string, memberId: number, role: 'MANAGER' | 'MEMBER') =>
  api(`/projects/${enc(key)}/members`, { method: 'POST', body: { memberId, role } })

/** 참여자 역할을 바꾼다(P-7). customRoleId 는 참여자(MEMBER)에게만 쓰고, 빼면 기본 참여자다. */
export const changeMemberRole = (key: string, memberId: number, role: 'MANAGER' | 'MEMBER', customRoleId: number | null = null) =>
  api(`/projects/${enc(key)}/members/${memberId}`, { method: 'PATCH', body: { role, customRoleId } })

/** 라벨 만들기 · 고치기 입력값. */
export type LabelInput = { name: string; color: string; description: string }
/** 라벨을 만든다. */
export const createLabel = (key: string, l: LabelInput) =>
  api<SettingsLabel>(`/projects/${enc(key)}/labels`, { method: 'POST', body: { name: l.name.trim(), color: l.color, description: l.description.trim() || null } })
/** 라벨을 고친다. */
export const updateLabel = (key: string, labelId: number, l: LabelInput) =>
  api<SettingsLabel>(`/projects/${enc(key)}/labels/${labelId}`, { method: 'PATCH', body: { name: l.name.trim(), color: l.color, description: l.description.trim() } })
/** 라벨을 지운다. */
export const deleteLabel = (key: string, labelId: number) => api(`/projects/${enc(key)}/labels/${labelId}`, { method: 'DELETE' })

/** 프로젝트를 지울 때 연결 서비스 자원 처리: 남기기 · 지우기. */
export type ServiceResources = 'KEEP' | 'REMOVE'
/** 프로젝트를 지운다. */
export const deleteProject = (key: string, serviceResources: ServiceResources) =>
  api(`/projects/${enc(key)}`, { method: 'DELETE', query: { serviceResources } })

/** 지운 프로젝트 한 건(복구 기한 포함). */
export type DeletedProject = { projectKey: string; name: string; deletedAt: string; deletedBy: string | null; restorableUntil: string }

/** 지운 프로젝트 목록을 불러온다(enabled 일 때만). */
export function useDeletedProjects(enabled: boolean) {
  return useResource<DeletedProject[]>(
    ['projects-deleted', enabled],
    () => (enabled ? [{ projectKey: 'OLD', name: '예전 비품 관리', deletedAt: '2026-11-10T03:00:00Z', deletedBy: 'admin', restorableUntil: '2026-12-10T03:00:00Z' }] : []),
    async () => (enabled ? api<DeletedProject[]>('/projects/deleted') : []),
  )
}
/** 지운 프로젝트를 되살린다. */
export const restoreProject = (key: string) => api<ProjectDetailDto>(`/projects/${enc(key)}/restore`, { method: 'POST' })

/** 서버 오류를 사용자 문구로 바꾼다(ApiError 가 아니면 fallback). */
export const errText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback)
