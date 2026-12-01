import { api } from './client'
import { ago, fetchAllPages, type MemberRef, type PageResponse } from './types'
import { useResource } from './useResource'
import { appendUnique, mergeNext, NOT_PAGED, pagedOf, type Paged } from './useLoadMore'
import { getApiBase } from '../lib/dataMode'
import {
  findProject,
  PROJECT_CATEGORY_NAME,
  PROJECT_STATUS_NAME,
  projects as mockProjects,
  type ProjectCategory,
  type ProjectStatus,
  type ProjectSummary,
  type ServiceCode,
} from '../mocks/projects'
import { projectDetail, type ProjectMember } from '../mocks/projectDetail'
import {
  findTask,
  PRIORITY_NAME,
  STATUS_NAME,
  taskDetailExtra,
  tasks as mockTasks,
  TYPE_NAME,
  type Task,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from '../mocks/tasks'

const MOCK_ME = '김민서'

// @jemin6372 @jbkim4040 @gaeul2854
/** 'YYYY-MM-DD' 날짜를 'MM/DD' 로 바꾼다. */
export const monthDay = (d: string | null | undefined) => {
  if (!d) return ''
  const [, m, day] = d.slice(0, 10).split('-')
  return `${Number(m)}/${Number(day)}`
}

/** 오늘(KST)에서 offsetDays 만큼 옮긴 'YYYY-MM-DD' 를 만든다. */
export const todayKst = (offsetDays = 0) =>
  new Date(Date.now() + offsetDays * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

/** ISO 시각을 KST 'M/D HH:mm' 으로 바꾼다. */
const kstDateTime = (iso: string) => {
  const s = new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' })
  return `${monthDay(s.slice(0, 10))} ${s.slice(11, 16)}`
}

/** 그 날짜까지 오늘(KST)부터 며칠 남았는지 센다(지났으면 음수). */
const daysUntil = (d: string) => Math.round((Date.parse(d.slice(0, 10)) - Date.parse(todayKst())) / 86400000)

/** 서버 상태를 프로젝트 머리(ProjectLayout)의 화면 상태로 바꾼다. 화면 타입에 ON_HOLD 가 없어 보류는 '준비' 로 보인다. */
const toProjectStatus = (s: string): ProjectStatus => (s === 'ON_HOLD' ? 'PREPARING' : (s as ProjectStatus))

/** 서버 프로젝트 상태 전부(화면 상태 + ON_HOLD). */
export type ProjectStatusLive = ProjectStatus | 'ON_HOLD'
export const PROJECT_STATUS_LABEL: Record<ProjectStatusLive, string> = { ...PROJECT_STATUS_NAME, ON_HOLD: '보류' }

const PROJECT_CATEGORY_SEED: Record<string, string> = { ...PROJECT_CATEGORY_NAME, CLASS: '수업', LAB: '연구실 운영' }
const seenCategoryNames = new Map<string, string>()
/** 카테고리 코드를 이름으로 바꾼다. 서버 응답에서 기억한 이름을 먼저 쓴다. */
export const projectCategoryName = (code: string) => seenCategoryNames.get(code) ?? PROJECT_CATEGORY_SEED[code] ?? code

/** 목록 카드 · 홈 머리용 프로젝트. 화면 타입에 없는 상태(ON_HOLD)와 새 카테고리 코드도 담는다. */
export type ProjectCard = Omit<ProjectSummary, 'status' | 'categoryCode'> & {
  status: ProjectStatusLive
  categoryCode: string
  categoryName?: string
}

/** 바이트 수를 KB · MB 문구로 바꾼다. */
const fileSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`)

/** 프로젝트 목록 한 줄 응답(ProjectSummaryResponse). */
export type ProjectSummaryDto = {
  projectKey: string
  name: string
  status: ProjectStatusLive
  visibility: 'LAB' | 'PRIVATE'
  categoryCode: string
  categoryName: string | null
  summary: string | null
  startsOn: string | null
  endsOn: string | null
  myRole: 'MANAGER' | 'MEMBER' | 'NONE'
  memberCount: number
  memberPreview: MemberRef[]
  nextMilestone: { milestoneId: number; name: string; dueOn: string | null; progress: { done: number; total: number; ratio: number } } | null
  recentActivity: ActivityDto | null
  linkedServices: ServiceCode[]
}
/** 프로젝트 목록 응답. categoryCounts 는 ALL 과 프로젝트가 있는 카테고리만 공통코드 순서로 온다. */
export type ProjectListResponse = { categoryCounts: Record<string, number>; page: PageResponse<ProjectSummaryDto> }

/** 응답에 온 카테고리 이름을 기억해 둔다. */
const rememberCategory = (code: string, name: string | null | undefined) => {
  if (name) seenCategoryNames.set(code, name)
}

/** 프로젝트 목록 응답 한 줄을 목록 카드로 바꾼다. */
const toCard = (x: ProjectSummaryDto): ProjectCard => {
  rememberCategory(x.categoryCode, x.categoryName)
  return {
    projectKey: x.projectKey,
    name: x.name,
    status: x.status,
    visibility: x.visibility,
    categoryCode: x.categoryCode,
    categoryName: x.categoryName ?? projectCategoryName(x.categoryCode),
    summary: x.summary ?? '',
    startsOn: x.startsOn ?? '',
    endsOn: x.endsOn ?? '',
    myRole: x.myRole,
    memberPreview: x.memberPreview.map((m) => m.name),
    services: x.linkedServices ?? [],
    nextMilestone: x.nextMilestone
      ? { name: x.nextMilestone.name, dueOn: monthDay(x.nextMilestone.dueOn), ratio: x.nextMilestone.progress.ratio }
      : null,
  }
}

/** 프로젝트 목록 거르기 값(카테고리 · 내 것 · 진행 중 · 보관). */
export type ProjectListFilter = { category: string; mine: boolean; activeOnly: boolean; archived: boolean }
/** 프로젝트 목록 화면 데이터: 카드 · 카테고리 개수 · 탭 · 페이지 상태. */
export type ProjectList = { projects: ProjectCard[]; counts: Record<string, number>; categories: { code: string; name: string }[] } & Paged

export const PROJECT_PAGE_SIZE = 20

/** 거르기 값 · 페이지 · 크기로 프로젝트 목록 쿼리를 만든다. */
const projectListQuery = (f: ProjectListFilter, page: number, size: number) => ({
  categoryCode: f.category === 'ALL' ? undefined : f.category,
  mine: f.mine || undefined,
  status: f.activeOnly ? 'PREPARING,ACTIVE' : undefined,
  includeArchived: f.archived || undefined,
  page,
  size,
})

/** 프로젝트 목록 다음 페이지를 받아 붙이는 갱신 함수를 돌려준다(useLoadMore 용). */
export const fetchMoreProjects = (f: ProjectListFilter, d: ProjectList) =>
  api<ProjectListResponse>('/projects', { query: projectListQuery(f, d.page + 1, PROJECT_PAGE_SIZE) }).then((r) =>
    mergeNext(d, (cur) => ({
      ...cur,
      projects: appendUnique(cur.projects, r.page.content.map(toCard), (p) => p.projectKey),
      counts: r.categoryCounts,
      ...pagedOf(r.page),
    })),
  )

/** 카테고리 탭을 만든다: 서버 개수에 나온 카테고리를 서버 순서로 앞에, 기본 카테고리를 뒤에 둔다. */
const categoryTabs = (counts: Record<string, number>) =>
  [...new Set([...Object.keys(counts).filter((c) => c !== 'ALL'), ...Object.keys(PROJECT_CATEGORY_NAME)])].map((code) => ({
    code,
    name: projectCategoryName(code),
  }))

/**
 * 프로젝트 목록 첫 페이지를 불러온다(P-1). 실서버는 거르기를 서버에 넘기고 목업은 화면이 거른다.
 * 목록 화면은 기본 크기(20)로 받고 fetchMoreProjects 로 이어 붙인다.
 */
export function useProjectList(f: ProjectListFilter, size = PROJECT_PAGE_SIZE) {
  return useResource<ProjectList>(
    ['projects', f, size],
    () => {
      const base = mockProjects.filter((p) => f.archived || p.status !== 'ARCHIVED')
      const counts: Record<string, number> = { ALL: base.length }
      for (const p of base) counts[p.categoryCode] = (counts[p.categoryCode] ?? 0) + 1
      return { projects: base, counts, categories: categoryTabs(counts), ...NOT_PAGED }
    },
    async () => {
      const r = await api<ProjectListResponse>('/projects', { query: projectListQuery(f, 0, size) })
      const projects = r.page.content.map(toCard)
      return { projects, counts: r.categoryCounts, categories: categoryTabs(r.categoryCounts), ...pagedOf(r.page) }
    },
  )
}

/** 프로젝트 상세 응답의 참여자 한 명. */
type ProjectMemberRefDto = {
  member: MemberRef
  role: 'MANAGER' | 'MEMBER' | 'FORMER'
  customRoleId?: number | null
  customRoleName?: string | null
  joinedAt: string
  leftAt: string | null
  tags?: string[]
}
/** 프로젝트 상세 응답(ProjectDetailResponse). */
export type ProjectDetailDto = {
  projectId: number
  projectKey: string
  name: string
  status: ProjectStatusLive
  visibility: 'LAB' | 'PRIVATE'
  categoryCode: string
  categoryName: string | null
  description: string | null
  startsOn: string | null
  endsOn: string | null
  taskCounts: { total: number; done: number; cancelled: number }
  members: ProjectMemberRefDto[]
  myRole: 'MANAGER' | 'MEMBER' | 'FORMER' | 'NONE'
  permissions: { canManage: boolean; canWriteTasks: boolean; canComment: boolean; canArchive: boolean; canDelete: boolean }
}

/** 프로젝트 상세를 불러온다(P-3). */
export const getProject = (key: string) => api<ProjectDetailDto>(`/projects/${encodeURIComponent(key)}`)

/** 이전 참여자를 뺀 참여자를 서버 순서(PM 먼저) 그대로 화면 참여자로 바꾼다. */
export const toMembers = (d: ProjectDetailDto): (ProjectMember & { memberId: number; photoUrl: string | null })[] =>
  d.members
    .filter((m) => m.role !== 'FORMER')
    .map((m) => ({
      memberId: m.member.memberId,
      name: m.member.name,
      role: m.role as 'MANAGER' | 'MEMBER',
      note: m.member.memberType === 'INTERN' ? '인턴' : undefined,
      tags: m.tags ?? [],
      photoUrl: m.member.photoUrl ?? null,
    }))

/** 프로젝트 상세 응답을 목록 카드 모양으로 바꾼다. */
const detailToCard = (d: ProjectDetailDto): ProjectCard => {
  rememberCategory(d.categoryCode, d.categoryName)
  return {
    projectKey: d.projectKey,
    name: d.name,
    status: d.status,
    visibility: d.visibility,
    categoryCode: d.categoryCode,
    categoryName: d.categoryName ?? projectCategoryName(d.categoryCode),
    summary: '',
    startsOn: d.startsOn ?? '',
    endsOn: d.endsOn ?? '',
    myRole: d.myRole === 'FORMER' ? 'NONE' : d.myRole,
    memberPreview: toMembers(d).map((m) => m.name),
    services: [],
    nextMilestone: null,
  }
}

/** 프로젝트 머리(ProjectLayout)에 쓸 프로젝트를 불러온다(P-3). 목업은 findProject 그대로 쓴다. */
export function useProjectHeader(key: string | undefined) {
  return useResource<ProjectSummary>(['project', key], () => findProject(key), async () => {
    const c = detailToCard(await getProject(key ?? ''))
    return { ...c, status: toProjectStatus(c.status), categoryCode: c.categoryCode as ProjectCategory }
  })
}

/** 백엔드 ActivityType 값 전부. */
type ActivityType =
  | 'TASK_CREATED'
  | 'TASK_DELETED'
  | 'TASK_FIELD_CHANGED'
  | 'TASK_STATUS_CHANGED'
  | 'TASK_COMMENTED'
  | 'TASK_ATTACHMENT'
  | 'TASK_CHECKLIST_CHANGED'
  | 'MEMBER_ADDED'
  | 'MEMBER_REMOVED'
  | 'MEMBER_ROLE_CHANGED'
  | 'MEMBER_TAGS_CHANGED'
  | 'THREAD_POSTED'
  | 'THREAD_PINNED'
  | 'THREAD_EDITED'
  | 'POLICY_RECORDED'
  | 'POLICY_UPDATED'
  | 'POLICY_STATUS_CHANGED'
  | 'MINUTE_CREATED'
  | 'MINUTE_ACTIONS_CONVERTED'
  | 'SETTINGS_CHANGED'

/** 프로젝트 활동 응답(ActivityResponse). ref.type 은 PROJECT_THREAD · MEETING_MINUTE · MEMBER 다. */
export type ActivityDto = {
  activityId: number
  type: ActivityType
  actor: MemberRef | null
  task: { taskId: number; taskKey: string; title: string; status: string } | null
  field: string | null
  before: string | null
  after: string | null
  ref: { type: string; id: number; title: string | null } | null
  createdAt: string
}

/** 작업 상태 코드를 화면 이름으로 바꾼다(취소 포함, 모르면 그대로). */
const statusName = (s: string | null) => (s && s in STATUS_NAME ? STATUS_NAME[s as TaskStatus] : s === 'CANCELLED' ? '취소' : (s ?? ''))
const ROLE_NAME: Record<string, string> = { MANAGER: '관리자', MEMBER: '참여자', FORMER: '이전 참여자' }
const LEVEL_NAME: Record<string, string> = { NONE: '없음', READ: '읽기', WRITE: '쓰기', BUILD: '빌드' }

const TASK_FIELD_NAME: Record<string, string> = {
  title: '제목',
  description: '설명',
  type: '유형',
  priority: '우선순위',
  assignee: '담당자',
  requester: '요청자',
  due_on: '기한',
  milestone: '마일스톤',
  labels: '라벨',
}
const SETTING_FIELD_NAME: Record<string, string> = {
  name: '이름',
  category: '카테고리',
  description: '설명',
  visibility: '공개 범위',
  period: '기간',
  status: '상태',
  label: '라벨',
  link: '연동 서비스',
  link_name: '연동 서비스 이름',
  milestone: '마일스톤',
  milestone_status: '마일스톤 상태',
  milestone_due: '마일스톤 기한',
  vault_enabled: 'Vault 사용',
  vault_manager_level: 'Vault 관리자 권한',
  vault_member_level: 'Vault 참여자 권한',
  jenkins_enabled: 'Jenkins 사용',
  jenkins_manager_level: 'Jenkins 관리자 권한',
  jenkins_member_level: 'Jenkins 참여자 권한',
}

/** 활동 기록의 바뀐 값을 화면 문구로 바꾼다. 빈 값(null · "null")과 ID 만 남는 칸은 undefined 로 숨긴다. */
function changedValue(field: string, v: string | null): string | undefined {
  if (field === 'description' || field === 'labels' || (field === 'milestone' && v !== null && /^\d+$/.test(v))) return undefined
  if (v === null || v === 'null' || v === '') return '없음'
  if (field === 'priority') return PRIORITY_NAME[v as TaskPriority] ?? v
  if (field === 'type') return TYPE_NAME[v as TaskType] ?? v
  if (field === 'due_on' || field === 'milestone_due') return monthDay(v)
  if (field === 'status' || field === 'milestone_status') return PROJECT_STATUS_LABEL[v as ProjectStatusLive] ?? (v === 'OPEN' ? '열림' : v === 'CLOSED' ? '닫힘' : v)
  if (field === 'visibility') return v === 'PRIVATE' ? '비공개' : v === 'LAB' ? '연구실 공개' : v
  if (field === 'category') return projectCategoryName(v)
  if (field.endsWith('_level')) return LEVEL_NAME[v] ?? v
  if (field.endsWith('_enabled')) return v === 'true' ? '켬' : '끔'
  return v
}

/** 단어 끝 받침에 맞춰 목적격 조사('을' · '를')를 고른다. 한글이 아니면 '을(를)' 이다. */
function objectParticle(word: string) {
  const c = word.trim().slice(-1).charCodeAt(0)
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 === 0 ? '를' : '을'
  return '을(를)'
}

/** 칸이 바뀐 활동을 '무엇을 A 에서 B 로 바꿨어요' 문장으로 만든다. */
function changeText(names: Record<string, string>, a: ActivityDto) {
  const field = a.field ?? ''
  const name = names[field] ?? (field || '항목')
  const before = changedValue(field, a.before)
  const after = changedValue(field, a.after)
  return `${name}${objectParticle(name)} 바꿨어요${before !== undefined && after !== undefined ? ` (${before} → ${after})` : ''}`
}

/** 활동을 "님이" 뒤에 붙는 문장으로 만든다(P-9). 작업 화면 안이면 작업 키를 뺀다. */
function activityText(a: ActivityDto, inTask: boolean) {
  const k = a.task?.taskKey ?? ''
  const subject = inTask ? '' : `${k} 의 `
  const refTitle = a.ref?.title ?? ''
  switch (a.type) {
    case 'TASK_STATUS_CHANGED':
      return inTask ? `상태를 ${statusName(a.before)} → ${statusName(a.after)}로 바꿨어요` : `${k} 를 ${statusName(a.after)}로 옮겼어요`
    case 'TASK_CREATED':
      return inTask ? '작업을 만들었어요' : `${k} 를 만들었어요`
    case 'TASK_DELETED':
      return `${a.after ?? k} 를 지웠어요`
    case 'TASK_COMMENTED':
      return inTask ? '댓글을 남겼어요' : `${k} 에 댓글을 남겼어요`
    case 'TASK_FIELD_CHANGED':
      return `${subject}${changeText(TASK_FIELD_NAME, a)}`
    case 'TASK_ATTACHMENT':
      return `${subject}첨부를 바꿨어요${a.after ? ` (${a.after}개)` : ''}`
    case 'TASK_CHECKLIST_CHANGED':
      return `${subject}체크리스트를 바꿨어요`
    case 'MINUTE_CREATED':
      return `회의록 "${refTitle}" 을 썼어요`
    case 'MINUTE_ACTIONS_CONVERTED':
      return `회의록 "${refTitle}"에서 작업 ${a.after ?? ''}개를 만들었어요`
    case 'THREAD_POSTED':
      return refTitle ? `스레드에 "${refTitle}" 를 올렸어요` : '스레드에 글을 올렸어요'
    case 'THREAD_PINNED':
      return `스레드 글 "${refTitle}" 를 고정했어요`
    case 'THREAD_EDITED':
      return `스레드 글 "${refTitle}" 를 고쳤어요`
    case 'POLICY_RECORDED':
      return `정책 ${refTitle} 를 남겼어요`
    case 'POLICY_UPDATED':
      return `정책 ${refTitle} 를 고쳤어요${a.after ? ` (${a.after})` : ''}`
    case 'POLICY_STATUS_CHANGED':
      return `정책 ${refTitle} 를 ${a.after === 'RETIRED' ? '내렸어요' : '확정했어요'}`
    case 'MEMBER_ADDED':
      return `${refTitle || '구성원'} 님을 ${ROLE_NAME[a.after ?? ''] ?? '참여자'}로 더했어요`
    case 'MEMBER_ROLE_CHANGED':
      return `${refTitle || '구성원'} 님의 역할을 ${ROLE_NAME[a.before ?? ''] ?? a.before ?? ''} → ${ROLE_NAME[a.after ?? ''] ?? a.after ?? ''}로 바꿨어요`
    case 'MEMBER_TAGS_CHANGED':
      return `${refTitle || '구성원'} 님의 맡은 일을 ${a.before ?? '없음'} → ${a.after ?? '없음'}로 바꿨어요`
    case 'MEMBER_REMOVED':
      return `${refTitle || '구성원'} 님을 참여자에서 뺐어요`
    case 'SETTINGS_CHANGED':
      return `프로젝트 ${changeText(SETTING_FIELD_NAME, a)}`
    default:
      return k ? `${k} 를 고쳤어요` : '프로젝트를 고쳤어요'
  }
}

/** 화면에 보일 활동 한 줄(누가 · 무엇 · 언제). */
type ActivityLine = { who: string; text: string; ago: string }
/** 활동 응답을 화면 한 줄로 바꾼다. actor 가 없으면 시스템 처리로 보인다. */
const toActivity = (a: ActivityDto, inTask: boolean): ActivityLine => ({
  who: a.actor?.name ?? '시스템',
  text: activityText(a, inTask),
  ago: ago(a.createdAt),
})

/** 카드 · 홈의 "최근 활동 한 줄" 문구를 만든다('방금 · 김민서 님이 DEFME-44 를 완료로 옮겼어요'). */
export const activityLine = (a: ActivityDto) => {
  const line = toActivity(a, false)
  return `${line.ago} · ${line.who} 님이 ${line.text}`
}

/** 마일스톤 응답(MilestoneResponse). */
type MilestoneDto = {
  milestoneId: number
  name: string
  dueOn: string | null
  status: 'OPEN' | 'CLOSED'
  overdue: boolean
  progress: { done: number; total: number; ratio: number }
}
/** 프로젝트 링크 응답(ProjectLinkResponse). */
type LinkDto = {
  linkId: number
  service: ServiceCode | 'OTHER'
  url: string
  displayName: string
  description: string | null
  externalRef: string | null
  myAccess: { granted: boolean; level: string | null }
}
/** 링크 상태 응답(LinkStatusResponse). Jenkins 빌드 값은 모두 비어 있을 수 있다. */
type LinkStatusDto = {
  linkId: number
  status: 'OK' | 'UNAVAILABLE' | 'NOT_SUPPORTED'
  jenkins: {
    lastBuild: { number: number | null; result: string | null; startedAt: string | null; durationMs: number | null; url: string | null } | null
    branch: string | null
  } | null
  penpot: { fileCount: number; files: { name: string; modifiedAt: string | null }[] } | null
  github: { weekCommitCount: number; openPullRequestCount: number | null } | null
}
/** 서비스 권한 수준(지정값 · 실제값 · 출처 · 만료). */
type Level = { override: string | null; effective: string; source?: string | null; expiresAt?: string | null }
/** 서비스 권한 응답(ServiceAccessResponse, P-16 · P-17 · P-18 공통). */
type ServiceAccessDto = {
  services: {
    service: 'VAULT' | 'JENKINS'
    enabled: boolean
    managerLevel: string
    memberLevel: string
    resources: { resourceId: number; ref: string; origin: 'DEFAULT' | 'APPROVED' | 'LINKED'; linkId: number | null }[]
    pendingVaultPathRequests?: { requestId: number; vaultPath: string; requestedAt: string }[]
    provisionStatus: 'PENDING' | 'DONE' | 'FAILED'
    provisionError?: string | null
  }[]
  members: {
    member: MemberRef
    projectRole: 'MANAGER' | 'MEMBER'
    customRoleId?: number | null
    customRoleName?: string | null
    vault: Level
    jenkins: Level
  }[]
  roles?: { roleId: number; name: string; vaultLevel: string; jenkinsLevel: string; memberCount: number }[]
  notice: string
}
/** 작업 카드 응답(TaskCardResponse). taskKey 는 '{projectKey}-{번호}' 다. */
export type TaskCardDto = {
  taskId: number
  taskKey: string
  projectKey: string
  title: string
  typeCode: string
  typeName: string | null
  typeIcon: string | null
  status: TaskStatus | 'CANCELLED'
  priority: TaskPriority
  assignee: MemberRef | null
  requester: MemberRef
  startOn?: string | null
  dueOn: string | null
  overdue: boolean
  labels: { labelId: number; name: string; color: string }[]
  milestone: { milestoneId: number; name: string } | null
  checklist: { done: number; total: number }
  commentCount: number
  boardRank: string
  completedAt: string | null
  updatedAt: string
  version: number
}
/** 작업 목록 응답(T-1). */
export type TaskListResponse = { page: PageResponse<TaskCardDto>; deletedTaskKeys: string[] | null; serverTime: string }
/** 일정 응답(OccurrenceResponse). 바쁨만 보이는 일정은 title 이 빠진다. */
type OccurrenceDto = { eventId: number; title?: string; busyOnly: boolean; allDay: boolean; startsAt: string; startsOn?: string; color: string | null }

const SERVICE_NAME: Record<ServiceCode, string> = { GITHUB: 'GitHub', JENKINS: 'Jenkins', VAULT: 'Vault', PENPOT: 'Penpot' }
const BUILD_RESULT: Record<string, string> = { SUCCESS: '성공', FAILURE: '실패', UNSTABLE: '불안정', ABORTED: '중단', IN_PROGRESS: '진행 중' }

/** 프로젝트 홈의 연결 서비스 카드 한 개. */
export type HomeService = {
  code: ServiceCode
  name: string
  target: string
  ref?: string
  status: { ok: boolean | null; text: string }
  myPerm: string | null
  url?: string
}
/** 프로젝트 홈 화면 데이터. */
export type ProjectHome = {
  project: ProjectCard
  description: string
  period: string
  taskTotal: number
  taskDone: number
  members: ProjectMember[]
  milestones: { id: number; name: string; done: number; total: number; due: string; closed: boolean; soon: boolean }[]
  activity: ActivityLine[]
  services: HomeService[]
  permissions: { who: string; vault: string; jenkins: string }[]
  upcoming: { title: string; when: string; color: string }[]
}

/** 링크와 링크 상태를 홈의 서비스 카드로 바꾼다. */
function linkToService(l: LinkDto & { service: ServiceCode }, st: LinkStatusDto | undefined): HomeService {
  let status: HomeService['status'] = { ok: null, text: '' }
  if (st?.status === 'UNAVAILABLE') status = { ok: false, text: '상태를 가져오지 못했어요' }
  else if (l.service === 'VAULT') status = { ok: null, text: l.description ?? '비밀값은 Vault 에서만 보여요' }
  else if (st?.jenkins?.lastBuild) {
    const b = st.jenkins.lastBuild
    const running = b.result === null || b.result === 'IN_PROGRESS'
    const sec = b.durationMs === null || running ? null : Math.round(b.durationMs / 1000)
    const result = b.result ?? 'IN_PROGRESS'
    status = {
      ok: running ? null : b.result === 'SUCCESS',
      text: [
        `${b.number !== null ? `#${b.number} ` : ''}${BUILD_RESULT[result] ?? result}`,
        b.startedAt ? ago(b.startedAt) : null,
        sec !== null ? `${Math.floor(sec / 60)}분 ${sec % 60}초` : null,
      ]
        .filter(Boolean)
        .join(' · '),
    }
  } else if (st?.penpot) {
    const f = st.penpot.files[0]
    status = { ok: null, text: f ? `${f.modifiedAt ? `${ago(f.modifiedAt)} 수정 · ` : ''}${f.name}` : `파일 ${st.penpot.fileCount}개` }
  } else if (st?.github) {
    const pr = st.github.openPullRequestCount
    status = { ok: null, text: `이번 주 커밋 ${st.github.weekCommitCount}${pr !== null ? ` · 열린 PR ${pr}` : ''}` }
  }
  const leveled = l.service === 'VAULT' || l.service === 'JENKINS'
  return {
    code: l.service,
    name: SERVICE_NAME[l.service],
    target:
      l.service === 'PENPOT' && !l.externalRef?.startsWith('file:') && st?.penpot ? `${l.displayName} · 파일 ${st.penpot.fileCount}개` : l.displayName,
    ref: l.service === 'PENPOT' ? undefined : (l.externalRef ?? undefined),
    status,
    myPerm: !leveled ? null : l.myAccess.granted ? `내 권한 · ${LEVEL_NAME[l.myAccess.level ?? ''] ?? l.myAccess.level ?? '있음'}` : '내 권한 · 없음',
    url: l.url,
  }
}

/** 서비스 권한 응답에서 홈에 보일 내 Vault · Jenkins 권한을 고른다. */
function accessSummary(sa: ServiceAccessDto): ProjectHome['permissions'] {
  const vault = sa.services.find((x) => x.service === 'VAULT')
  const jenkins = sa.services.find((x) => x.service === 'JENKINS')
  const lv = (svc: typeof vault, level: string | undefined, label: string) =>
    `${label} ${svc?.enabled && level ? LEVEL_NAME[level] : '없음'}`
  const rows = [
    { who: '프로젝트 관리자 (기본)', vault: lv(vault, vault?.managerLevel, 'Vault'), jenkins: lv(jenkins, jenkins?.managerLevel, 'Jenkins') },
    { who: '참여자 (기본)', vault: lv(vault, vault?.memberLevel, 'Vault'), jenkins: lv(jenkins, jenkins?.memberLevel, 'Jenkins') },
  ]
  for (const m of sa.members) {
    if (m.vault.override === null && m.jenkins.override === null) continue
    rows.push({ who: `${m.member.name} (개별)`, vault: lv(vault, m.vault.effective, 'Vault'), jenkins: lv(jenkins, m.jenkins.effective, 'Jenkins') })
  }
  return rows
}

/** 프로젝트 홈 데이터(프로젝트 · 마일스톤 · 활동 · 링크와 상태 · 서비스 권한 · 다가오는 일정)를 한 번에 불러온다. */
export function useProjectHome(key: string | undefined) {
  return useResource<ProjectHome>(
    ['project-home', key],
    () => ({ ...projectDetail, project: findProject(key), services: [...projectDetail.services], upcoming: [...projectDetail.upcoming] }),
    async () => {
      const k = encodeURIComponent(key ?? '')
      const from = todayKst()
      const to = todayKst(30)
      const [d, ms, acts, links, statuses, access, dueMs, dueTasks] = await Promise.all([
        getProject(key ?? ''),
        api<{ milestones: MilestoneDto[] }>(`/projects/${k}/milestones`),
        api<PageResponse<ActivityDto>>(`/projects/${k}/activities`, { query: { size: 5 } }),
        api<{ links: LinkDto[] }>(`/projects/${k}/links`),
        api<{ statuses: LinkStatusDto[] }>(`/projects/${k}/links/status`).catch(() => ({ statuses: [] as LinkStatusDto[] })),
        api<ServiceAccessDto>(`/projects/${k}/service-access`),
        api<{ items: { milestoneId: number; name: string; dueOn: string; overdue: boolean }[] }>('/milestones', {
          query: { projectKey: key, dueFrom: from, dueTo: to },
        }).catch(() => ({ items: [] })),
        api<TaskListResponse>('/tasks', {
          query: { projectKey: key, dueFrom: from, dueTo: to, statuses: 'TODO,IN_PROGRESS,REVIEW', sort: 'dueOn', size: 20 },
        }).catch(() => null),
      ])
      const events = await api<{ occurrences: OccurrenceDto[] }>('/calendar-events', {
        query: { from, to, layers: 'SHARED', projectId: d.projectId },
      }).catch(() => ({ occurrences: [] as OccurrenceDto[] }))

      const upcoming = [
        ...(dueTasks?.page.content ?? []).map((t) => ({ at: t.dueOn ?? '', title: `${t.taskKey} ${t.title}`, when: monthDay(t.dueOn), color: 'var(--status-warning-text)' })),
        ...events.occurrences.map((e) => ({
          at: e.startsOn ?? e.startsAt,
          title: e.title ?? '일정',
          when: e.allDay ? monthDay(e.startsOn ?? e.startsAt) : kstDateTime(e.startsAt),
          color: 'var(--brand-400)',
        })),
        ...dueMs.items.map((m) => ({ at: m.dueOn, title: `마일스톤 ${m.name}`, when: monthDay(m.dueOn), color: 'var(--status-negative)' })),
      ]
        .sort((a, b) => a.at.localeCompare(b.at))
        .slice(0, 6)
        .map(({ title, when, color }) => ({ title, when, color }))

      const stById = new Map(statuses.statuses.map((x) => [x.linkId, x]))
      return {
        project: detailToCard(d),
        description: d.description ?? '',
        period: d.startsOn || d.endsOn ? `${(d.startsOn ?? '').replace(/-/g, '.')} – ${(d.endsOn ?? '').replace(/-/g, '.')}` : '기간 없음',
        taskTotal: d.taskCounts.total,
        taskDone: d.taskCounts.done,
        members: toMembers(d),
        milestones: ms.milestones.slice(0, 3).map((m) => ({
          id: m.milestoneId,
          name: m.name,
          done: m.progress.done,
          total: m.progress.total,
          due: m.dueOn ? monthDay(m.dueOn) : '기한 없음',
          closed: m.status === 'CLOSED',
          soon: m.status === 'OPEN' && (m.overdue || (!!m.dueOn && daysUntil(m.dueOn) <= 14)),
        })),
        activity: acts.content.map((a) => toActivity(a, false)),
        services: links.links
          .filter((l): l is LinkDto & { service: ServiceCode } => l.service !== 'OTHER')
          .map((l) => linkToService(l, stById.get(l.linkId))),
        permissions: accessSummary(access),
        upcoming,
      }
    },
  )
}

const TASK_TYPES: TaskType[] = ['TASK', 'BUG', 'RESEARCH']

/** 화면 작업에 서버 값을 더한 모양. typeName 은 공통코드 TASK_TYPE 이름이고, cancelled 는 작업 상세에서만 나온다. */
export type BoardTask = Task & { taskId?: number; version?: number; typeName?: string; cancelled?: boolean }

/** 작업 카드 응답을 화면 작업으로 바꾼다(남은 날 · 라벨 · 담당 포함). */
export function toTask(x: TaskCardDto): BoardTask {
  const left = x.dueOn ? daysUntil(x.dueOn) : null
  const done = x.status === 'DONE' || x.status === 'CANCELLED'
  return {
    taskId: x.taskId,
    version: x.version,
    taskKey: x.taskKey,
    title: x.title,
    type: TASK_TYPES.includes(x.typeCode as TaskType) ? (x.typeCode as TaskType) : 'TASK',
    typeName: x.typeName ?? TYPE_NAME[x.typeCode as TaskType] ?? x.typeCode,
    status: x.status === 'CANCELLED' ? 'TODO' : x.status,
    cancelled: x.status === 'CANCELLED' || undefined,
    priority: x.priority,
    labels: x.labels.map((l) => l.name),
    milestone: x.milestone?.name ?? null,
    startOn: x.startOn ? monthDay(x.startOn) : null,
    dueOn: x.dueOn ? monthDay(x.dueOn) : null,
    dueState: x.overdue ? 'overdue' : !done && left !== null && left <= 2 ? 'soon' : undefined,
    checklist: x.checklist.total > 0 ? x.checklist : null,
    commentCount: x.commentCount,
    assignee: x.assignee?.name ?? null,
    requester: x.requester.name,
  }
}

/** 프로젝트 라벨 응답 한 건. */
type ProjectLabel = { labelId: number; name: string; color: string }

/** 프로젝트 라벨 목록을 불러온다. */
export async function getProjectLabels(key: string) {
  const response = await api<{ labels: ProjectLabel[] }>(`/projects/${encodeURIComponent(key)}/labels`)
  return response.labels
}

/** 칸반 보드 화면 데이터: 작업 · 라벨 · 참여자 이름 · 나 · 내 권한. */
export type BoardData = { tasks: BoardTask[]; labelNames: string[]; memberNames: string[]; me: string; isManager: boolean; projectKey: string }

/** 칸반 보드 데이터를 불러온다(T-1 보드 순서, 완료는 14일 + P-3 참여자 · 내 권한). */
export function useBoard(key: string | undefined) {
  return useResource<BoardData>(
    ['board', key],
    () => ({
      tasks: mockTasks,
      labelNames: [...new Set(mockTasks.flatMap((task) => task.labels))].sort(),
      memberNames: projectDetail.members.map((m) => m.name),
      me: MOCK_ME,
      isManager: projectDetail.members.some((m) => m.name === MOCK_ME && m.role === 'MANAGER'),
      projectKey: findProject(key).projectKey,
    }),
    async () => {
      const projectKey = key ?? ''
      const [d, me, cards, labels] = await Promise.all([
        getProject(projectKey),
        api<MemberRef>('/members/me'),
        fetchBoardTasks(projectKey),
        getProjectLabels(projectKey),
      ])
      return {
        tasks: cards.map(toTask),
        labelNames: labels.map((label) => label.name),
        memberNames: toMembers(d).map((m) => m.name),
        me: me.name,
        isManager: d.permissions.canManage,
        projectKey: d.projectKey,
      }
    },
  )
}

/** 보드 작업을 size=100 으로 hasNext 가 false 가 될 때까지 받는다(T-1). */
async function fetchBoardTasks(projectKey: string) {
  const out: TaskCardDto[] = []
  for (let page = 0; page < 20; page++) {
    const r = await api<TaskListResponse>('/tasks', { query: { projectKey, doneWithinDays: 14, sort: 'board', size: 100, page } })
    out.push(...r.page.content)
    if (!r.page.hasNext) break
  }
  return out
}

/** 보드에서 옮긴 카드가 들어갈 자리(앞 · 뒤 작업 키). */
export type BoardPosition = { afterTaskKey: string | null; beforeTaskKey: string | null }

export const TASK_TRANSITIONS: { from: TaskStatus | 'CANCELLED'; to: TaskStatus | 'CANCELLED'; byRequester: boolean; reason: boolean }[] = [
  { from: 'TODO', to: 'IN_PROGRESS', byRequester: false, reason: false },
  { from: 'TODO', to: 'CANCELLED', byRequester: true, reason: true },
  { from: 'IN_PROGRESS', to: 'TODO', byRequester: false, reason: false },
  { from: 'IN_PROGRESS', to: 'REVIEW', byRequester: false, reason: false },
  { from: 'IN_PROGRESS', to: 'CANCELLED', byRequester: true, reason: true },
  { from: 'REVIEW', to: 'DONE', byRequester: true, reason: false },
  { from: 'REVIEW', to: 'IN_PROGRESS', byRequester: true, reason: true },
  { from: 'DONE', to: 'IN_PROGRESS', byRequester: true, reason: true },
  { from: 'CANCELLED', to: 'TODO', byRequester: true, reason: false },
]
/** 두 상태 사이 옮기기 규칙을 찾는다(없으면 undefined). */
export const transitionRule = (from: TaskStatus | 'CANCELLED', to: TaskStatus | 'CANCELLED') =>
  TASK_TRANSITIONS.find((r) => r.from === from && r.to === to)

/** 작업 상태를 옮긴다(T-7). version 이 틀리면 P101 로 막힌다. */
export const transitionTask = (taskKey: string, body: { toStatus: TaskStatus; version: number; reason?: string; boardPosition?: BoardPosition }) =>
  api<{ task: TaskCardDto; reasonCommentId: number | null }>(`/tasks/${encodeURIComponent(taskKey)}/transition`, { method: 'POST', body }).then((r) => ({
    task: toTask(r.task),
    reasonCommentId: r.reasonCommentId,
  }))

/** 같은 열 안에서 작업 순서를 바꾼다(T-4). */
export const moveTaskInColumn = (taskKey: string, boardPosition: BoardPosition) =>
  api<unknown>(`/tasks/${encodeURIComponent(taskKey)}`, { method: 'PATCH', body: { boardPosition } })

/** 첨부 응답(AttachmentResponse). */
type FileRefDto = { publicId: string; name: string; size: number; contentType: string }
/** 체크리스트 항목 응답. */
type ChecklistItemDto = {
  itemId: number
  content: string
  done: boolean
  assignee: MemberRef | null
  displayOrder: number
  convertedTask: { taskId: number; taskKey: string; title: string; status: string } | null
}
/** 작업 상세 응답(TaskDetailResponse = 카드 필드 + 상세 필드). */
type TaskDetailDto = TaskCardDto & {
  description: string | null
  creator: MemberRef | null
  createdAt: string
  checklistItems: ChecklistItemDto[]
  attachments: FileRefDto[]
  watchers: { count: number; watching: boolean; members: MemberRef[] }
  source: { type: 'MEETING_ACTION' | 'THREAD' | 'CHECKLIST'; id: number; label: string; url: string | null } | null
  convertedTasks: { taskId: number; taskKey: string; title: string; status: string }[]
  allowedTransitions: { toStatus: TaskStatus | 'CANCELLED'; reasonRequired: boolean }[]
  permissions: { canEdit: boolean; canDelete: boolean }
}
/** 작업 댓글 응답(CommentResponse, 비어 있는 필드는 빠져 온다). */
type CommentDto = {
  commentId: number
  parentId?: number
  author: { memberId: number; name: string | null }
  body: string | null
  deleted: boolean
  kind: 'NORMAL' | 'REJECT_REASON' | 'STATUS_REASON'
  createdAt: string
  replies?: CommentDto[]
}

/** 작업 댓글 한 줄. */
export type TaskComment = { commentId?: number; author: string; ago: string; body: string }
/** 작업에 이어진 회의록 · PR · 빌드 · 스레드 · 작업 링크. */
export type TaskLink = { kind: 'minutes' | 'pr' | 'build' | 'thread' | 'task'; title: string; meta: string; to?: string }
/** 작업 상세 화면 데이터. */
export type TaskDetailData = {
  task: BoardTask
  projectName: string
  description: string
  checklist: { itemId?: number; text: string; done: boolean }[]
  attachments: { name: string; size: string; href: string }[]
  comments: TaskComment[]
  activity: ActivityLine[]
  activityPage: number
  activityHasNext: boolean
  subscribers: string[]
  watchCount: number
  watching: boolean
  links: TaskLink[]
  me: string
  isManager: boolean
  fields: TaskFields
}

/** 작업 상세에서 고치는 칸(T-4). */
export type TaskFields = {
  title: string
  description: string
  priority: TaskPriority
  assigneeId: number | null
  startOn: string
  dueOn: string
  labelIds: number[]
  milestoneId: number | null
  canEdit: boolean
}
/** T-4 로 보낼 칸(보낸 것만 바뀌고 null 은 비운다). */
export type TaskPatch = {
  title?: string
  description?: string | null
  priority?: TaskPriority
  assigneeMemberId?: number | null
  startOn?: string | null
  dueOn?: string | null
  labelIds?: number[]
  milestoneId?: number | null
}

/** 목업 작업의 'M/D' 를 'YYYY-MM-DD' 로 바꾼다. */
const mockIso = (md: string | null | undefined) => (md ? `2026-${md.split('/').map((x) => x.padStart(2, '0')).join('-')}` : '')
const MOCK_LABELS = ['알림', '프로필', '공지', '캘린더', '보안']

/** 댓글 응답을 작업 댓글 한 줄로 바꾼다. */
const toComment = (c: CommentDto): TaskComment => ({
  commentId: c.commentId,
  author: c.author.name ?? '알 수 없음',
  ago: ago(c.createdAt),
  body: c.deleted || c.body === null ? '_삭제된 댓글입니다_' : c.kind === 'REJECT_REASON' ? `반려: ${c.body}` : c.kind === 'STATUS_REASON' ? `사유: ${c.body}` : c.body,
})

/** 작업 출처(회의록 할 일 · 스레드 등)를 작업 링크로 바꾼다. */
function sourceLink(s: NonNullable<TaskDetailDto['source']>): TaskLink {
  if (s.type === 'MEETING_ACTION') return { kind: 'minutes', title: s.label, meta: '회의록에서 만든 작업' }
  if (s.type === 'THREAD') return { kind: 'thread', title: s.label, meta: '스레드 글에서 만든 작업' }
  return { kind: 'task', title: s.label, meta: '체크리스트에서 만든 작업' }
}

/** 작업 활동 기록 한 페이지를 최신 순으로 불러온다(기본 크기 20). */
const taskActivityPage = (projectKey: string | undefined, taskKey: string | undefined, page: number) =>
  api<PageResponse<ActivityDto>>(`/projects/${encodeURIComponent(projectKey ?? '')}/activities`, { query: { taskKey, page, size: 20 } })

/** 작업 활동 다음 페이지를 받아 붙이는 갱신 함수를 돌려준다. 그 사이 상세가 다시 불려 왔으면 붙이지 않는다. */
export const fetchMoreTaskActivity = (projectKey: string | undefined, taskKey: string | undefined, d: TaskDetailData) =>
  taskActivityPage(projectKey, taskKey, d.activityPage + 1).then(
    (acts) =>
      (cur: TaskDetailData): TaskDetailData =>
        cur.activityPage !== d.activityPage
          ? cur
          : { ...cur, activity: [...cur.activity, ...acts.content.map((a) => toActivity(a, true))], activityPage: acts.page, activityHasNext: acts.hasNext },
  )

/** 작업 상세를 불러온다(T-3 + P-3 이름 · 권한 + P-9 활동 + CM-1 댓글). */
export function useTaskDetail(projectKey: string | undefined, taskKey: string | undefined) {
  return useResource<TaskDetailData>(
    ['task', projectKey, taskKey],
    () => {
      const extra = taskDetailExtra
      return {
        task: findTask(taskKey),
        projectName: findProject(projectKey).name,
        description: extra.description,
        checklist: extra.checklist,
        attachments: extra.attachments.map((a) => ({ ...a, href: '#' })),
        comments: extra.comments,
        activity: extra.activity,
        activityPage: 0,
        activityHasNext: false,
        subscribers: extra.subscribers,
        watchCount: extra.subscribers.length,
        watching: true,
        links: [...extra.links],
        me: MOCK_ME,
        isManager: projectDetail.members.some((m) => m.name === MOCK_ME && m.role === 'MANAGER'),
        fields: ((t: Task): TaskFields => ({
          title: t.title,
          description: extra.description,
          priority: t.priority,
          assigneeId: t.assignee ? projectDetail.members.findIndex((m) => m.name === t.assignee) + 1 || null : null,
          startOn: mockIso(t.startOn),
          dueOn: mockIso(t.dueOn),
          labelIds: t.labels.map((l) => MOCK_LABELS.indexOf(l) + 1).filter((i) => i > 0),
          milestoneId: projectDetail.milestones.find((m) => m.name === t.milestone)?.id ?? null,
          canEdit: true,
        }))(findTask(taskKey)),
      }
    },
    async () => {
      const k = encodeURIComponent(taskKey ?? '')
      const [t, p, me, acts] = await Promise.all([
        api<TaskDetailDto>(`/tasks/${k}`),
        getProject(projectKey ?? ''),
        api<MemberRef>('/members/me'),
        taskActivityPage(projectKey, taskKey, 0),
      ])
      const comments = await fetchAllPages((page) =>
        api<PageResponse<CommentDto>>('/comments', { query: { targetType: 'TASK', targetId: t.taskId, page, size: 100 } }),
      )
      const base = getApiBase().replace(/\/$/, '')
      return {
        task: toTask(t),
        projectName: p.name,
        description: t.description ?? '',
        checklist: t.checklistItems.map((c) => ({ itemId: c.itemId, text: c.content, done: c.done })),
        attachments: t.attachments.map((a) => ({ name: a.name, size: fileSize(a.size), href: `${base}/files/${a.publicId}/download` })),
        comments: comments.flatMap((c) => [c, ...(c.replies ?? [])]).map(toComment),
        activity: acts.content.map((a) => toActivity(a, true)),
        activityPage: acts.page,
        activityHasNext: acts.hasNext,
        subscribers: t.watchers.members.map((m) => m.name),
        watchCount: t.watchers.count,
        watching: t.watchers.watching,
        links: [
          ...(t.source ? [sourceLink(t.source)] : []),
          ...t.convertedTasks.map((c): TaskLink => ({ kind: 'task', title: `${c.taskKey} ${c.title}`, meta: `체크리스트에서 만든 작업 · ${statusName(c.status)}`, to: `/projects/${projectKey}/tasks/${c.taskKey}` })),
        ],
        me: me.name,
        isManager: p.permissions.canManage,
        fields: {
          title: t.title,
          description: t.description ?? '',
          priority: t.priority,
          assigneeId: t.assignee?.memberId ?? null,
          startOn: t.startOn ?? '',
          dueOn: t.dueOn ?? '',
          labelIds: t.labels.map((l) => l.labelId),
          milestoneId: t.milestone?.milestoneId ?? null,
          canEdit: t.permissions.canEdit,
        },
      }
    },
  )
}

/** 작업을 고치고 새 version 을 돌려준다(T-4). version 이 다르면 P101 로 막힌다. */
export const updateTask = (taskKey: string, version: number, patch: TaskPatch) =>
  api<TaskDetailDto>(`/tasks/${encodeURIComponent(taskKey)}`, { method: 'PATCH', body: { version, ...patch } }).then((t) => ({
    version: t.version,
    task: toTask(t),
  }))

/** 체크리스트 맨 끝에 항목을 더한다(T-8). */
export const addChecklistItem = (taskKey: string, content: string) =>
  api<ChecklistItemDto>(`/tasks/${encodeURIComponent(taskKey)}/checklist-items`, { method: 'POST', body: { content } }).then((c) => ({
    itemId: c.itemId,
    text: c.content,
    done: c.done,
  }))

/** 체크리스트 항목 글을 고친다(T-9). */
export const renameChecklistItem = (taskKey: string, itemId: number, content: string) =>
  api<unknown>(`/tasks/${encodeURIComponent(taskKey)}/checklist-items/${itemId}`, { method: 'PATCH', body: { content } })

/** 체크리스트 항목을 지운다(T-10). */
export const deleteChecklistItem = (taskKey: string, itemId: number) =>
  api<unknown>(`/tasks/${encodeURIComponent(taskKey)}/checklist-items/${itemId}`, { method: 'DELETE' })

/** 체크리스트 항목을 체크하거나 푼다(T-9). */
export const setChecklistDone = (taskKey: string, itemId: number, done: boolean) =>
  api<unknown>(`/tasks/${encodeURIComponent(taskKey)}/checklist-items/${itemId}`, { method: 'PATCH', body: { done } })

/** 작업 구독을 켜거나 끈다(T-11 · T-12). */
export const setWatching = (taskKey: string, on: boolean) =>
  api<{ watching: boolean; count: number }>(`/tasks/${encodeURIComponent(taskKey)}/watch`, { method: on ? 'PUT' : 'DELETE' })

/** 작업에 댓글을 쓴다(CM-2). */
export const postTaskComment = (taskId: number, body: string) =>
  api<CommentDto>('/comments', { method: 'POST', body: { targetType: 'TASK', targetId: taskId, body } }).then(toComment)

/** Vault 권한 수준. */
export type VaultLevel = 'NONE' | 'READ' | 'WRITE'
/** Jenkins 권한 수준. */
export type JenkinsLevel = 'NONE' | 'READ' | 'BUILD'
/** 구성원 한 명의 서비스 권한 지정값(DEFAULT 면 역할 기본값을 따른다). */
export type AccessOverride = { vault: VaultLevel | 'DEFAULT'; jenkins: JenkinsLevel | 'DEFAULT' }
/** 서비스 권한 설정 상태(서비스 켜짐 · 역할 기본값 · 구성원 지정값). */
export type AccessState = {
  vaultOn: boolean
  jenkinsOn: boolean
  roles: { MANAGER: { vault: VaultLevel; jenkins: JenkinsLevel }; MEMBER: { vault: VaultLevel; jenkins: JenkinsLevel } }
  members: Record<string, AccessOverride>
}
/** 서비스 자원 만들기 상태. */
export type ProvisionStatus = 'PENDING' | 'DONE' | 'FAILED'
/** PM · 참여자 말고 만든 프로젝트 역할(ERP-26). Vault · Jenkins 수준만 다르다. */
export type CustomRole = { roleId: number; name: string; vault: VaultLevel; jenkins: JenkinsLevel; memberCount: number }
/** 설정 화면의 서비스 권한 데이터(상태 · 구성원 · 역할 · 동기화 상태). */
export type ServiceAccessView = {
  state: AccessState
  members: (ProjectMember & { memberId?: number; customRoleId?: number | null; customRoleName?: string | null })[]
  customRoles: CustomRole[]
  vault: { paths: string[]; pending: string[]; status: ProvisionStatus; error: string | null }
  jenkins: { jobs: string[]; status: ProvisionStatus; error: string | null }
  notice: string
}

const MOCK_ACCESS: ServiceAccessView = {
  state: {
    vaultOn: true,
    jenkinsOn: true,
    roles: { MANAGER: { vault: 'WRITE', jenkins: 'BUILD' }, MEMBER: { vault: 'READ', jenkins: 'BUILD' } },
    members: {
      김민서: { vault: 'DEFAULT', jenkins: 'DEFAULT' },
      박지훈: { vault: 'DEFAULT', jenkins: 'DEFAULT' },
      최현우: { vault: 'WRITE', jenkins: 'DEFAULT' },
      이정훈: { vault: 'DEFAULT', jenkins: 'DEFAULT' },
      한유진: { vault: 'NONE', jenkins: 'READ' },
    },
  },
  members: projectDetail.members,
  customRoles: [{ roleId: 1, name: '인프라', vault: 'WRITE', jenkins: 'BUILD', memberCount: 0 }],
  vault: { paths: ['secret/projects/defme/'], pending: ['secret/defme/'], status: 'DONE', error: null },
  jenkins: { jobs: ['^Hoseo-I-Turtle/defme_BE(/.*)?$'], status: 'FAILED', error: 'Jenkins 가 응답하지 않았어요' },
  notice: '바꾼 권한은 다음 로그인부터 반영돼요. 뺀 권한은 이미 로그인한 세션이 끝나야 적용돼요 (Vault 토큰 최대 8시간, Jenkins 세션).',
}

/** 서비스 권한 응답을 설정 화면 데이터로 바꾼다. */
export function toAccessView(sa: ServiceAccessDto): ServiceAccessView {
  const v = sa.services.find((x) => x.service === 'VAULT')
  const j = sa.services.find((x) => x.service === 'JENKINS')
  const members: Record<string, AccessOverride> = {}
  for (const m of sa.members)
    members[m.member.name] = {
      vault: (m.vault.override ?? 'DEFAULT') as AccessOverride['vault'],
      jenkins: (m.jenkins.override ?? 'DEFAULT') as AccessOverride['jenkins'],
    }
  return {
    state: {
      vaultOn: v?.enabled ?? false,
      jenkinsOn: j?.enabled ?? false,
      roles: {
        MANAGER: { vault: (v?.managerLevel ?? 'WRITE') as VaultLevel, jenkins: (j?.managerLevel ?? 'BUILD') as JenkinsLevel },
        MEMBER: { vault: (v?.memberLevel ?? 'READ') as VaultLevel, jenkins: (j?.memberLevel ?? 'BUILD') as JenkinsLevel },
      },
      members,
    },
    members: sa.members.map((m) => ({
      memberId: m.member.memberId,
      name: m.member.name,
      role: m.projectRole,
      note: m.member.memberType === 'INTERN' ? '인턴' : undefined,
      customRoleId: m.customRoleId ?? null,
      customRoleName: m.customRoleName ?? null,
    })),
    customRoles: (sa.roles ?? []).map((r) => ({
      roleId: r.roleId,
      name: r.name,
      vault: r.vaultLevel as VaultLevel,
      jenkins: r.jenkinsLevel as JenkinsLevel,
      memberCount: r.memberCount,
    })),
    vault: {
      paths: (v?.resources ?? []).map((r) => r.ref),
      pending: (v?.pendingVaultPathRequests ?? []).map((r) => r.vaultPath),
      status: v?.provisionStatus ?? 'DONE',
      error: v?.provisionError ?? null,
    },
    jenkins: { jobs: (j?.resources ?? []).map((r) => r.ref), status: j?.provisionStatus ?? 'DONE', error: j?.provisionError ?? null },
    notice: sa.notice,
  }
}

/** 서비스 권한 API 경로를 만든다. */
const accessPath = (key: string) => `/projects/${encodeURIComponent(key)}/service-access`

/** 프로젝트 서비스 권한 설정을 불러온다(P-16). */
export function useServiceAccess(key: string | undefined) {
  return useResource<ServiceAccessView>(['service-access', key], () => MOCK_ACCESS, async () => toAccessView(await api<ServiceAccessDto>(accessPath(key ?? ''))))
}

/** 프로젝트 역할을 만든다(P-17a, ERP-26). */
export const createCustomRole = (key: string, name: string, vault: VaultLevel, jenkins: JenkinsLevel) =>
  api<ServiceAccessDto>(`${accessPath(key)}/roles`, { method: 'POST', body: { name, vaultLevel: vault, jenkinsLevel: jenkins } }).then(toAccessView)

/** 프로젝트 역할을 고친다(P-17b, 보낸 칸만). */
export const updateCustomRole = (key: string, roleId: number, patch: { name?: string; vault?: VaultLevel; jenkins?: JenkinsLevel }) =>
  api<ServiceAccessDto>(`${accessPath(key)}/roles/${roleId}`, {
    method: 'PATCH',
    body: { name: patch.name, vaultLevel: patch.vault, jenkinsLevel: patch.jenkins },
  }).then(toAccessView)

/** 프로젝트 역할을 지운다(P-17c). 그 역할이던 사람은 기본 참여자가 된다. */
export const deleteCustomRole = (key: string, roleId: number) =>
  api<ServiceAccessDto>(`${accessPath(key)}/roles/${roleId}`, { method: 'DELETE' }).then(toAccessView)

/**
 * 서비스 권한 저장이 중간에 실패했을 때 던지는 오류. 서비스 설정(P-17)과 구성원 수준(P-18)을 한 번에 저장하는 API 가 없어
 * 앞의 것만 저장될 수 있으므로, saved 에 실패 전까지 서버가 저장한 마지막 상태를 담는다.
 */
export class AccessSaveError extends Error {
  saved: ServiceAccessView | null
  reason: unknown
  /** 원인 오류의 메시지와 실패 전까지 저장된 상태로 오류를 만든다. */
  constructor(cause: unknown, saved: ServiceAccessView | null) {
    super(cause instanceof Error ? cause.message : '저장하지 못했어요.')
    this.reason = cause
    this.saved = saved
  }
}

/** 바뀐 서비스는 P-17, 바뀐 구성원은 P-18 로 저장하고 마지막 응답을 돌려준다. 중간에 실패하면 AccessSaveError 를 던진다. */
export async function saveServiceAccess(key: string, view: ServiceAccessView, before: AccessState, after: AccessState) {
  let last: ServiceAccessDto | null = null
  try {
    for (const svc of ['VAULT', 'JENKINS'] as const) {
      const on = svc === 'VAULT' ? 'vaultOn' : 'jenkinsOn'
      const lv = svc === 'VAULT' ? 'vault' : 'jenkins'
      const body: { enabled?: boolean; managerLevel?: string; memberLevel?: string } = {}
      if (before[on] !== after[on]) body.enabled = after[on]
      if (before.roles.MANAGER[lv] !== after.roles.MANAGER[lv]) body.managerLevel = after.roles.MANAGER[lv]
      if (before.roles.MEMBER[lv] !== after.roles.MEMBER[lv]) body.memberLevel = after.roles.MEMBER[lv]
      if (Object.keys(body).length) last = await api<ServiceAccessDto>(`${accessPath(key)}/${svc}`, { method: 'PATCH', body })
    }
    const items = view.members.flatMap((m) => {
      const a = before.members[m.name]
      const b = after.members[m.name]
      if (!a || !b || m.memberId === undefined) return []
      const item: { memberId: number; vault?: string; jenkins?: string } = { memberId: m.memberId }
      if (a.vault !== b.vault) item.vault = b.vault
      if (a.jenkins !== b.jenkins) item.jenkins = b.jenkins
      return item.vault || item.jenkins ? [item] : []
    })
    for (let i = 0; i < items.length; i += 100) {
      last = await api<ServiceAccessDto>(`${accessPath(key)}/members`, { method: 'PUT', body: { items: items.slice(i, i + 100) } })
    }
  } catch (e) {
    throw new AccessSaveError(e, last ? toAccessView(last) : null)
  }
  return last ? toAccessView(last) : null
}

/** 서비스 자원 만들기를 다시 시도하고(P-19) 결과가 나올 때까지 P-16 을 몇 번 다시 부른다. */
export async function retryProvision(key: string, service: 'VAULT' | 'JENKINS') {
  await api<{ jobId: number; status: string }>(`${accessPath(key)}/${service}/sync`, { method: 'POST' })
  let view: ServiceAccessView | null = null
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => window.setTimeout(r, 3000))
    view = toAccessView(await api<ServiceAccessDto>(accessPath(key)))
    const st = service === 'VAULT' ? view.vault.status : view.jenkins.status
    if (st !== 'PENDING') break
  }
  return view
}

/** 기존 Vault 경로 묶기를 신청한다(P-21). */
export const requestVaultPath = (key: string, vaultPath: string) =>
  api<{ requestId: number; vaultPath: string; status: string }>(`/projects/${encodeURIComponent(key)}/vault-path-requests`, {
    method: 'POST',
    body: { vaultPath },
  })
