import { api } from './client'
import { ago, type MemberRef, type PageResponse } from './types'
import { useResource, whenLive } from './useResource'
import { appendUnique, mergeNext, NOT_PAGED, pagedOf, type Paged } from './useLoadMore'
import { getProject, toMembers } from './projects'
import { projectDetail } from '../mocks/projectDetail'
import { minuteRows, myMinuteActions, type MinuteRow, type MyMinuteAction } from '../mocks/minuteList'

export type { MinuteRow, MyMinuteAction }

const KST_MS = 9 * 60 * 60 * 1000
const WEEKDAY = '일월화수목금토'
// @jemin6372 @gaeul2854
/** 숫자를 두 자리로 채운다. */
const pad = (n: number) => String(n).padStart(2, '0')
/** ISO 시각을 KST 로 옮긴 Date 를 만든다(UTC getter 로 읽는다). */
const kst = (iso: string) => new Date(new Date(iso).getTime() + KST_MS)
/** KST Date 를 HH:mm 으로 바꾼다. */
const hm = (d: Date) => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
/** 오늘(KST)에서 days 만큼 옮긴 'YYYY-MM-DD' 를 만든다. */
const kstDay = (days = 0) => new Date(Date.now() + KST_MS + days * 86_400_000).toISOString().slice(0, 10)
/** KST 날짜 'YYYY-MM-DD' 와 시각 'HH:MM' 을 ISO 시각으로 바꾼다. */
export const kstIso = (day: string, time: string) => new Date(`${day}T${time}:00+09:00`).toISOString()
/** ISO 시각을 KST 날짜 · 시각으로 나눈다. */
export const kstParts = (iso: string) => {
  const d = kst(iso)
  return { day: d.toISOString().slice(0, 10), time: hm(d) }
}

/** 응답의 프로젝트 참조. */
type ProjectRef = { projectKey: string; name: string }
/** 응답의 작업 참조. */
type TaskRefDto = { taskId?: number; taskKey: string; title: string; status: string }

/** 회의록 목록 한 줄 응답(MM-1). */
export type MinuteSummaryDto = {
  minuteId: number
  title: string
  startsAt: string
  endsAt: string
  project: ProjectRef | null
  author: MemberRef
  attendeeCount: number
  actionCount: number
  convertedTaskCount: number
  doneActionCount: number
  location: string | null
  online: boolean
  attendees: MemberRef[]
  draft: boolean
  publishedAt: string | null
  updatedAt: string
}

/** 회의록 할 일 응답. */
type MinuteActionDto = {
  actionId: number
  content: string
  assignee: MemberRef | null
  dueOn: string | null
  done: boolean
  convertRequested: boolean
  task: TaskRefDto | null
  displayOrder: number
}

/** 회의록 상세 응답(MM-3) 중 쓰기 화면이 쓰는 칸. */
type MinuteDetailDto = {
  minuteId: number
  project: ProjectRef | null
  title: string
  startsAt: string
  endsAt: string
  location: string | null
  onlineUrl: string | null
  templateCode: string | null
  calendarEvent: { eventId: number; title: string } | null
  attendees: { member: MemberRef; attended: boolean }[]
  agenda: string | null
  discussion: string | null
  decisions: string | null
  actions: MinuteActionDto[]
  attachments: { publicId: string }[]
  version: number
  draft: boolean
  updatedAt: string
  permissions: { edit: boolean; delete: boolean; convertActions: boolean }
}

/** 내 회의록 할 일 응답(MM-11). */
type MyMinuteActionDto = {
  actionId: number
  content: string
  dueOn: string | null
  minuteId: number
  minuteTitle: string
  minuteStartsAt: string
  project: ProjectRef | null
  task: TaskRefDto | null
}

/** 일정에서 회의록 가져오기 응답(MM-12). */
type MinuteEventPrefillDto = {
  eventId: number
  title: string
  startsAt: string
  endsAt: string
  allDay: boolean
  location: string | null
  onlineUrl: string | null
  project: ProjectRef | null
  attendees: MemberRef[]
  existingMinuteId: number | null
}

/** 공용 일정 고르기에 쓰는 일정 응답 칸(CE-1). */
type OccurrenceDto = { eventId: number; title?: string; busyOnly: boolean; allDay: boolean; startsAt: string; startsOn?: string }

/** 회의록 목록 기간: 3개월 · 6개월 · 전체. */
export type MinutePeriod = 'm3' | 'm6' | 'all'
/** 회의록 목록 거르기 값(검색어 · 기간 · 참석자). */
export type MinuteFilter = { keyword: string; period: MinutePeriod; attendeeId: number | null }
/** 회의록 목록 화면 데이터와 페이지 상태. */
export type MinuteRowsData = { rows: MinuteRow[]; total: number } & Paged

const MINUTE_PAGE_SIZE = 20

/** 거르기 값과 페이지로 회의록 목록 쿼리를 만든다. */
const minuteListQuery = (projectKey: string, f: MinuteFilter, page: number) => {
  const days = PERIOD_DAYS[f.period]
  const kw = f.keyword.trim()
  return {
    projectKey,
    keyword: kw.length >= 2 ? kw : undefined,
    from: days === null ? undefined : kstDay(-days),
    attendeeId: f.attendeeId ?? undefined,
    page,
    size: MINUTE_PAGE_SIZE,
  }
}

/** 회의록 목록 다음 페이지를 받아 붙이는 갱신 함수를 돌려준다(useLoadMore 용). */
export const fetchMoreMinutes = (projectKey: string, f: MinuteFilter, d: MinuteRowsData) =>
  api<PageResponse<MinuteSummaryDto>>('/meeting-minutes', { query: minuteListQuery(projectKey, f, d.page + 1) }).then((p) =>
    mergeNext(d, (cur) => ({ ...cur, rows: appendUnique(cur.rows, p.content.map(toRow), (r) => r.minuteId), total: p.totalElements, ...pagedOf(p) })),
  )

const PERIOD_DAYS: Record<MinutePeriod, number | null> = { m3: 92, m6: 183, all: null }

/** 회의록 목록 응답 한 줄을 화면 줄로 바꾼다. */
function toRow(m: MinuteSummaryDto): MinuteRow {
  const s = kst(m.startsAt)
  const e = kst(m.endsAt)
  const published = m.publishedAt ? new Date(m.publishedAt).getTime() : 0
  return {
    minuteId: m.minuteId,
    title: m.title,
    month: s.getUTCMonth() + 1,
    day: s.getUTCDate(),
    weekday: WEEKDAY[s.getUTCDay()],
    time: `${hm(s)}–${hm(e)}`,
    place: m.location ?? (m.online ? '온라인' : ''),
    attendees: m.attendees.map((a) => a.name),
    attendeeCount: m.attendeeCount,
    actionTotal: m.actionCount,
    actionDone: m.doneActionCount,
    converted: m.convertedTaskCount,
    author: m.author.name,
    edited: `수정 ${ago(m.updatedAt)}`,
    draft: m.draft,
    isNew: !m.draft && published > 0 && Date.now() - published < 86_400_000,
  }
}

/** 이 프로젝트 회의록 목록 첫 페이지를 검색 · 기간 · 참석자로 걸러 불러온다. */
export function useMinuteRows(projectKey: string, f: MinuteFilter) {
  return useResource<MinuteRowsData>(
    ['minute-rows', projectKey, f],
    () => {
      const kw = f.keyword.trim()
      const rows = minuteRows.filter((r) => !kw || r.title.includes(kw) || r.attendees.some((a) => a.includes(kw)))
      return { rows, total: rows.length, ...NOT_PAGED }
    },
    async () => {
      const page = await api<PageResponse<MinuteSummaryDto>>('/meeting-minutes', { query: minuteListQuery(projectKey, f, 0) })
      return { rows: page.content.map(toRow), total: page.totalElements, ...pagedOf(page) }
    },
  )
}

/** 내 할 일 응답을 화면 줄로 바꾼다. */
function toMyAction(a: MyMinuteActionDto): MyMinuteAction {
  const s = kst(a.minuteStartsAt)
  return {
    actionId: a.actionId,
    minuteId: a.minuteId,
    content: a.content,
    minuteTitle: a.minuteTitle || `${s.getUTCMonth() + 1}/${s.getUTCDate()} 회의`,
    due: a.dueOn ? `~${Number(a.dueOn.slice(5, 7))}/${Number(a.dueOn.slice(8, 10))}` : '',
    overdue: !!a.dueOn && a.dueOn < kstDay(),
    lab: a.project === null,
    projectKey: a.project?.projectKey ?? null,
    taskKey: a.task?.taskKey ?? null,
  }
}

/** 내 회의록 할 일을 불러온다(MM-11). 배열 · PageResponse 두 응답 모양을 모두 읽는다. */
export function useMyMinuteActions() {
  return useResource<MyMinuteAction[]>(['my-minute-actions'], () => myMinuteActions, async () => {
    const get = (page: number) =>
      api<MyMinuteActionDto[] | PageResponse<MyMinuteActionDto>>('/meeting-minutes/actions/mine', { query: { page, size: 100 } })
    const first = await get(0)
    if (Array.isArray(first)) return first.map(toMyAction)
    const all = [...first.content]
    for (let page = 1, more = first.hasNext; more && page < 10; page++) {
      const next = await get(page)
      if (Array.isArray(next)) break
      all.push(...next.content)
      more = next.hasNext
    }
    return all.map(toMyAction)
  })
}

/** 연구실 회의 할 일을 체크한다(MM-9). 프로젝트 회의 할 일은 작업으로 관리한다(P214). */
export const checkMinuteAction = (minuteId: number, actionId: number, done: boolean) =>
  whenLive(() => api(`/meeting-minutes/${minuteId}/actions/${actionId}`, { method: 'PATCH', body: { done } }))

/** 고를 수 있는 구성원(참석자 · 담당). */
export type MemberOption = { id: number; name: string }
/** 고를 수 있는 공용 일정. */
export type EventOption = { eventId: number; label: string }
/** 회의록 쓰기 화면의 할 일 한 줄(key 는 화면 안 키). */
export type MinuteFormAction = {
  key: string
  actionId: number | null
  content: string
  assigneeId: number | null
  dueOn: string
  done: boolean
  convertToTask: boolean
  taskKey: string | null
}
/** 회의록 쓰기 화면의 입력값. */
export type MinuteForm = {
  minuteId: number | null
  version: number | null
  savedDraft: boolean
  title: string
  day: string
  start: string
  end: string
  location: string
  onlineUrl: string
  calendarEventId: number | null
  attendees: { memberId: number; name: string; attended: boolean }[]
  agenda: string
  discussion: string
  decisions: string
  actions: MinuteFormAction[]
  templateCode: string | null
  attachmentFileIds: string[]
}
/** 회의록 쓰기 화면 데이터: 입력값 · 참여자 · 나 · 고를 수 있는 일정. */
export type MinuteFormData = {
  form: MinuteForm
  members: MemberOption[]
  me: MemberOption
  events: EventOption[]
  canConvert: boolean
}

let actionSeq = 0
/** 화면 안 키를 붙인 빈 할 일 한 줄을 만든다. */
export const newAction = (): MinuteFormAction => ({
  key: `new-${++actionSeq}`,
  actionId: null,
  content: '',
  assigneeId: null,
  dueOn: '',
  done: false,
  convertToTask: true,
  taskKey: null,
})

/** 나를 참석자로 둔 새 회의록 입력값을 만든다. */
const blankForm = (me: MemberOption): MinuteForm => ({
  minuteId: null,
  version: null,
  savedDraft: false,
  title: '',
  day: kstDay(),
  start: '14:00',
  end: '15:00',
  location: '',
  onlineUrl: '',
  calendarEventId: null,
  attendees: [{ memberId: me.id, name: me.name, attended: true }],
  agenda: '',
  discussion: '',
  decisions: '',
  actions: [],
  templateCode: null,
  attachmentFileIds: [],
})

/** 회의록 상세 응답을 쓰기 화면 입력값으로 바꾼다. */
function fromDetail(d: MinuteDetailDto): MinuteForm {
  const s = kstParts(d.startsAt)
  const e = kstParts(d.endsAt)
  return {
    minuteId: d.minuteId,
    version: d.version,
    savedDraft: d.draft,
    title: d.title,
    day: s.day,
    start: s.time,
    end: e.time,
    location: d.location ?? '',
    onlineUrl: d.onlineUrl ?? '',
    calendarEventId: d.calendarEvent?.eventId ?? null,
    attendees: d.attendees.map((a) => ({ memberId: a.member.memberId, name: a.member.name, attended: a.attended })),
    agenda: d.agenda ?? '',
    discussion: d.discussion ?? '',
    decisions: d.decisions ?? '',
    actions: [...d.actions]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((a) => ({
        key: `a-${a.actionId}`,
        actionId: a.actionId,
        content: a.content,
        assigneeId: a.assignee?.memberId ?? null,
        dueOn: a.dueOn ?? '',
        done: a.done,
        convertToTask: a.convertRequested || a.task !== null,
        taskKey: a.task?.taskKey ?? null,
      })),
    templateCode: d.templateCode,
    attachmentFileIds: d.attachments.map((f) => f.publicId),
  }
}

const mockMembers: MemberOption[] = projectDetail.members.map((m, i) => ({ id: i + 1, name: m.name }))
const mockEvents: EventOption[] = [
  { eventId: 901, label: '11/19 주간 회의 (캘린더)' },
  { eventId: 902, label: '11/27 기술 세미나 (캘린더)' },
]

/** 목업 모드의 새 회의록 또는 고칠 회의록 입력값을 만든다. */
function mockForm(minuteId: number | null): MinuteForm {
  const me = mockMembers[0]
  if (minuteId === null) return blankForm(me)
  return {
    ...blankForm(me),
    minuteId,
    version: 3,
    title: '11/17 주간 회의',
    day: '2026-11-17',
    location: '세미나실',
    attendees: mockMembers.slice(0, 4).map((m) => ({ memberId: m.id, name: m.name, attended: true })),
    agenda: '- v1.2 범위 확정 (공지 · 캘린더)\n- SSO 5단계 마무리와 Penpot 이관 남은 2명',
    discussion: '- 공지 투표는 공지 하나에 하나만 붙이기로 함',
    decisions: '- v1.2 마감은 12/1 로 유지',
    actions: [
      { key: 'a-1', actionId: 1, content: 'Penpot 남은 2명 계정 이관', assigneeId: 2, dueOn: '2026-11-21', done: false, convertToTask: true, taskKey: 'DEFME-50' },
      { key: 'a-3', actionId: 3, content: '공지 투표 UI 시안 정리', assigneeId: 1, dueOn: '2026-11-20', done: false, convertToTask: false, taskKey: null },
    ],
  }
}

/** 회의록 쓰기 화면 데이터(참여자 · 나 · 앞뒤 한 달 공용 일정 · 고칠 회의록)를 불러온다. 프로젝트 회의록만 쓴다. */
export function useMinuteForm(projectKey: string, minuteId: number | null) {
  return useResource<MinuteFormData>(
    ['minute-form', projectKey, minuteId],
    () => ({ form: mockForm(minuteId), members: mockMembers, me: mockMembers[0], events: mockEvents, canConvert: true }),
    async () => {
      const [project, meRef, detail] = await Promise.all([
        getProject(projectKey),
        api<MemberRef>('/members/me'),
        minuteId === null ? Promise.resolve(null) : api<MinuteDetailDto>(`/meeting-minutes/${minuteId}`),
      ])
      const occ = await api<{ occurrences: OccurrenceDto[] }>('/calendar-events', {
        query: { from: kstDay(-30), to: kstDay(30), layers: 'SHARED', projectId: project.projectId },
      }).catch(() => ({ occurrences: [] as OccurrenceDto[] }))
      const seen = new Set<number>()
      const events: EventOption[] = []
      for (const o of occ.occurrences) {
        if (o.busyOnly || seen.has(o.eventId)) continue
        seen.add(o.eventId)
        const d = o.allDay && o.startsOn ? o.startsOn : kstParts(o.startsAt).day
        events.push({ eventId: o.eventId, label: `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))} ${o.title ?? '일정'} (캘린더)` })
      }
      const me = { id: meRef.memberId, name: meRef.name }
      const form = detail ? fromDetail(detail) : blankForm(me)
      if (detail?.calendarEvent && !seen.has(detail.calendarEvent.eventId)) {
        events.unshift({ eventId: detail.calendarEvent.eventId, label: `${detail.calendarEvent.title} (캘린더)` })
      }
      return {
        form,
        members: toMembers(project).map((m) => ({ id: m.memberId, name: m.name })),
        me,
        events,
        canConvert: detail ? detail.permissions.convertActions : project.permissions.canWriteTasks,
      }
    },
  )
}

/** 목록 화면에서 참석자로 거를 프로젝트 참여자를 불러온다. */
export function useProjectMembers(projectKey: string) {
  return useResource<MemberOption[]>(['minute-members', projectKey], () => mockMembers, async () =>
    toMembers(await getProject(projectKey)).map((m) => ({ id: m.memberId, name: m.name })),
  )
}

/** 일정에서 가져온 회의록 기본값. */
export type EventPrefill = {
  title: string
  day: string
  start: string
  end: string
  location: string
  onlineUrl: string
  attendees: { memberId: number; name: string; attended: boolean }[]
  existingMinuteId: number | null
}

/** 고른 공용 일정으로 회의록 기본값을 채운다(MM-12). 목업은 일정 이름으로 채운다. */
export async function fetchEventPrefill(eventId: number, members: MemberOption[]): Promise<EventPrefill> {
  const live = await whenLive(() => api<MinuteEventPrefillDto>(`/meeting-minutes/from-event/${eventId}`))
  if (!live) {
    const ev = mockEvents.find((e) => e.eventId === eventId)
    return {
      title: (ev?.label ?? '회의').replace(/^\d+\/\d+ /, '').replace(' (캘린더)', ''),
      day: kstDay(),
      start: '14:00',
      end: '15:00',
      location: '본관 412호',
      onlineUrl: '',
      attendees: members.map((m) => ({ memberId: m.id, name: m.name, attended: true })),
      existingMinuteId: null,
    }
  }
  const s = kstParts(live.startsAt)
  const e = kstParts(live.endsAt)
  return {
    title: live.title,
    day: s.day,
    start: live.allDay ? '09:00' : s.time,
    end: live.allDay ? '18:00' : e.time,
    location: live.location ?? '',
    onlineUrl: live.onlineUrl ?? '',
    attendees: live.attendees.map((m) => ({ memberId: m.memberId, name: m.name, attended: true })),
    existingMinuteId: live.existingMinuteId,
  }
}

/** 보내기 전에 화면에서 막을 문제를 찾아 안내 문구를 돌려준다(서버도 다시 본다). */
export function formProblem(f: MinuteForm): string | null {
  if (!f.title.trim()) return '제목을 써 주세요.'
  if (f.title.trim().length > 100) return '제목은 100자까지예요.'
  if (!f.day || !f.start || !f.end) return '일시를 골라 주세요.'
  if (f.end <= f.start) return '끝 시각은 시작 시각 뒤여야 해요.'
  if (f.attendees.length === 0) return '참석자를 한 명 이상 넣어 주세요.'
  if (f.onlineUrl && !/^https?:\/\/.+/.test(f.onlineUrl)) return '온라인 주소는 http · https 로 시작해야 해요.'
  if (f.actions.length > 50) return '할 일은 50개까지 넣을 수 있어요.'
  if (f.actions.some((a) => a.content.trim().length > 200)) return '할 일은 200자까지예요.'
  return null
}

/** 쓰기 화면 입력값을 회의록 저장 요청 본문으로 바꾼다. */
function body(projectKey: string, f: MinuteForm) {
  return {
    projectKey,
    title: f.title.trim(),
    startsAt: kstIso(f.day, f.start),
    endsAt: kstIso(f.day, f.end),
    location: f.location.trim() || null,
    onlineUrl: f.onlineUrl.trim() || null,
    templateCode: f.templateCode,
    calendarEventId: f.calendarEventId,
    attendees: f.attendees.map((a) => ({ memberId: a.memberId, attended: a.attended })),
    agenda: f.agenda.trim() || null,
    discussion: f.discussion.trim() || null,
    decisions: f.decisions.trim() || null,
    actions: f.actions
      .filter((a) => a.content.trim())
      .map((a) => ({
        actionId: a.actionId,
        content: a.content.trim(),
        assigneeMemberId: a.assigneeId,
        dueOn: a.dueOn || null,
        done: a.done,
        convertToTask: a.convertToTask,
      })),
    attachmentFileIds: f.attachmentFileIds,
  }
}

/** 회의록 저장 결과(새 ID · 버전 · 임시 저장 여부 · 만든 작업). */
export type SaveResult = { minuteId: number; version: number; draft: boolean; madeTasks: string[] }

/** 회의록을 저장한다. draft 면 임시 저장, publish 면 게시(임시 저장이던 글은 저장 뒤 MM-10 게시)하고, 목업이면 undefined 를 돌려준다. */
export async function saveMinuteForm(projectKey: string, f: MinuteForm, mode: 'draft' | 'publish'): Promise<SaveResult | undefined> {
  return whenLive(async () => {
    const payload = body(projectKey, f)
    let saved: MinuteDetailDto
    if (f.minuteId === null) {
      saved = await api<MinuteDetailDto>('/meeting-minutes', { method: 'POST', body: { ...payload, draft: mode === 'draft' } })
    } else {
      const { projectKey: _omit, ...rest } = payload
      void _omit
      saved = await api<MinuteDetailDto>(`/meeting-minutes/${f.minuteId}`, { method: 'PUT', body: { ...rest, version: f.version } })
      if (mode === 'publish' && saved.draft) {
        saved = await api<MinuteDetailDto>(`/meeting-minutes/${f.minuteId}/publish`, { method: 'POST' })
      }
    }
    const before = new Set(f.actions.map((a) => a.taskKey).filter(Boolean))
    return {
      minuteId: saved.minuteId,
      version: saved.version,
      draft: saved.draft,
      madeTasks: saved.actions.map((a) => a.task?.taskKey).filter((k): k is string => !!k && !before.has(k)),
    }
  })
}
