import { useEffect } from 'react'
import { getDataMode } from '../lib/dataMode'
import { members as mockMembers } from '../mocks/members'
import { projects as mockProjects } from '../mocks/projects'
import { api } from './client'
import type { MemberRef, PageResponse } from './types'
import { useResource } from './useResource'

const OPEN = 'iturtle:event-editor'
const CHANGED = 'iturtle:events-changed'

// @jemin6372
/** 일정 창을 여는 요청. 새 일정이면 date(YYYY-MM-DD) · projectId, 고치기면 eventId 와 반복 회차 occurrence 를 담는다. EventModal 이 받는다. */
export type EventEditorOpen = { date?: string; projectId?: number | null; eventId?: number; occurrence?: string | null }

/** 창 열기 이벤트를 보내 어디서든 일정 추가 · 고치기 창(EventModal)을 띄운다. */
export const openEventEditor = (detail: EventEditorOpen = {}) => window.dispatchEvent(new CustomEvent<EventEditorOpen>(OPEN, { detail }))

/** 창 열기 이벤트를 듣다가 받은 요청으로 open 을 부른다. EventModal 이 쓴다. */
export function useEventEditorRequests(open: (d: EventEditorOpen) => void) {
  useEffect(() => {
    const on = (e: Event) => open((e as CustomEvent<EventEditorOpen>).detail ?? {})
    window.addEventListener(OPEN, on)
    return () => window.removeEventListener(OPEN, on)
  }, [open])
}

/** 일정을 저장 · 삭제했다고 이벤트로 알려 캘린더 화면들이 다시 불러오게 한다. */
export const notifyEventsChanged = () => window.dispatchEvent(new Event(CHANGED))

/** 일정 바뀜 이벤트를 듣다가 reload 를 부른다. 캘린더 · 프로젝트 일정 화면이 쓴다. */
export function useEventsChanged(reload: () => void) {
  useEffect(() => {
    window.addEventListener(CHANGED, reload)
    return () => window.removeEventListener(CHANGED, reload)
  }, [reload])
}

/** 캘린더 칸의 일정 id(`${eventId}@${occurrenceStartsAt}`, 하루 종일이면 뒤에 `#날짜`)에서 고치기 창 인자를 꺼낸다. 형식이 다르면 null 이다. */
export function eventRefOf(id: string): { eventId: number; occurrence: string } | null {
  const m = /^(\d+)@([^#]+)/.exec(id)
  return m ? { eventId: Number(m[1]), occurrence: m[2] } : null
}

/** 공용 일정의 대상: 전체 · 프로젝트 참여자 · 직접 고른 사람. */
export type EventAudience = 'ALL' | 'PROJECT' | 'SELECTED'
/** 개인 일정을 남에게 보이는 방식: 안 보임 · 제목 공개 · 바쁨만. */
export type ShareMode = 'NONE' | 'TITLE' | 'BUSY'
/** 일정 창에서 고르는 반복 주기. */
export type Recurrence = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY'

/** 일정 창 선택지 한 줄(구성원 · 프로젝트). */
export type Option = { id: number; name: string }
/** 프로젝트 선택지. 프로젝트 키가 붙는다. */
export type ProjectOption = Option & { key: string }
/** 일정 종류 선택지(공통코드 CALENDAR_EVENT_TYPE, GET /codes/CALENDAR_EVENT_TYPE). */
export type EventTypeOption = { code: string; name: string; icon: string | null }
/** 일정 창의 선택지 묶음: 나 · 재실 구성원 · 내 프로젝트 · 일정 종류. EventModal 이 쓴다. */
export type EventFormOptions = { me: Option; members: Option[]; projects: ProjectOption[]; types: EventTypeOption[] }

/** 구성원 목록 응답 중 일정 창이 쓰는 페이지. */
type MemberListDto = { page: PageResponse<MemberRef> }
/** 프로젝트 목록 응답 중 일정 창이 쓰는 페이지. */
type ProjectListDto = { page: PageResponse<{ projectKey: string; projectId: number; name: string }> }

const MOCK_TYPES: EventTypeOption[] = [
  { code: 'MEETING', name: '회의', icon: null },
  { code: 'SEMINAR', name: '세미나', icon: null },
  { code: 'DEADLINE', name: '마감', icon: null },
  { code: 'LEAVE', name: '휴가', icon: null },
]

/** 일정 창 선택지(나 · 재실 구성원 · 내 프로젝트 · 일정 종류)를 불러온다. 목업 모드면 목업 값으로 만든다. */
export function useEventFormOptions() {
  return useResource<EventFormOptions>(
    'event-form',
    () => {
      const members = mockMembers.filter((m) => m.status === 'ACTIVE').map((m) => ({ id: m.memberId, name: m.name }))
      return {
        me: members.find((m) => m.name === '김민서') ?? members[0],
        members,
        projects: mockProjects.map((p, i) => ({ id: i + 1, key: p.projectKey, name: p.name })),
        types: MOCK_TYPES,
      }
    },
    async () => {
      const [me, list, projects, types] = await Promise.all([
        api<MemberRef>('/members/me'),
        api<MemberListDto>('/members', { query: { group: 'ACTIVE', size: 100 } }),
        api<ProjectListDto>('/projects', { query: { mine: true, size: 100 } }),
        api<EventTypeOption[]>('/codes/CALENDAR_EVENT_TYPE'),
      ])
      return {
        me: { id: me.memberId, name: me.name },
        members: list.page.content.map((m) => ({ id: m.memberId, name: m.name })),
        projects: projects.page.content.map((p) => ({ id: p.projectId, key: p.projectKey, name: p.name })),
        types,
      }
    },
  )
}

/** 일정 창 입력 칸 전체. 날짜는 'YYYY-MM-DD', 시각은 한국 시간 'HH:mm' 이다. EventModal 이 편집한다. */
export type EventForm = {
  calendarType: 'SHARED' | 'PERSONAL'
  eventTypeCode: string | null
  title: string
  description: string
  location: string
  onlineUrl: string
  allDay: boolean
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  recurrence: Recurrence
  audience: EventAudience
  attendeeIds: number[]
  projectId: number | null
  reminderMinutes: number | null
  shareMode: ShareMode
}

/** 고치는 일정의 서버 값: 반복 여부 · 회차 · 고칠 권한 · 주인과 창에 채울 입력 값. */
export type EventDetail = {
  eventId: number
  occurrence: string | null
  recurring: boolean
  canEdit: boolean
  owner: string
  form: EventForm
}

/** 서버의 반복 규칙(freq · byDay · byMonthDay · until · count). */
type RecurrenceDto = { freq: 'DAILY' | 'WEEKLY' | 'MONTHLY'; byDay: string[] | null; byMonthDay: number | null; until: string | null; count: number | null }
/** 일정 상세 응답(CL-2). 하루 종일이면 startsOn · endsOn 날짜가 온다. */
type EventDetailDto = {
  eventId: number
  calendarType: 'SHARED' | 'PERSONAL'
  eventTypeCode: string | null
  title: string
  description: string | null
  location: string | null
  onlineUrl: string | null
  allDay: boolean
  startsAt: string
  endsAt: string
  startsOn?: string
  endsOn?: string
  occurrenceStartsAt: string | null
  recurrence: RecurrenceDto | null
  shareMode: ShareMode | null
  attendees: MemberRef[] | null
  projectId: number | null
  audience?: EventAudience
  reminderMinutes: number | null
  owner: MemberRef
  canEdit: boolean
}

const KST = 'Asia/Seoul'
/** ISO 시각을 한국 날짜 'YYYY-MM-DD' 로 바꾼다. */
const kstDate = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: KST })
/** ISO 시각을 한국 시각 'HH:mm' 으로 바꾼다. */
const kstTime = (iso: string) => new Date(iso).toLocaleTimeString('sv-SE', { timeZone: KST, hour: '2-digit', minute: '2-digit' })
/** 한국 시간 날짜 'YYYY-MM-DD' 와 시각 'HH:mm' 을 ISO 시각으로 바꾼다. */
export const kstIso = (date: string, time: string) => new Date(`${date}T${time}:00+09:00`).toISOString()
const WEEKDAY_CODE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

/** 새 일정 창의 처음 값을 만든다. 오늘이면 다음 정시(9시 ~ 22시 사이), 다른 날이면 10시부터 한 시간이다. */
export function emptyEventForm(date: string, projectId: number | null, now = new Date()): EventForm {
  const today = now.toLocaleDateString('sv-SE', { timeZone: KST })
  const hour = date === today ? Math.min(Math.max(Number(kstTime(now.toISOString()).slice(0, 2)) + 1, 9), 22) : 10
  const hh = (h: number) => `${String(h).padStart(2, '0')}:00`
  return {
    calendarType: 'SHARED',
    eventTypeCode: null,
    title: '',
    description: '',
    location: '',
    onlineUrl: '',
    allDay: false,
    startDate: date,
    startTime: hh(hour),
    endDate: date,
    endTime: hh(hour + 1),
    recurrence: 'NONE',
    audience: projectId ? 'PROJECT' : 'ALL',
    attendeeIds: [],
    projectId,
    reminderMinutes: 10,
    shareMode: 'BUSY',
  }
}

/** 일정 상세 응답을 창 입력 값으로 바꾼다. 하루 종일이면 시각 칸은 10:00 ~ 11:00 으로 채운다. */
function fromDetail(d: EventDetailDto): EventForm {
  return {
    calendarType: d.calendarType,
    eventTypeCode: d.eventTypeCode,
    title: d.title,
    description: d.description ?? '',
    location: d.location ?? '',
    onlineUrl: d.onlineUrl ?? '',
    allDay: d.allDay,
    startDate: d.allDay && d.startsOn ? d.startsOn : kstDate(d.startsAt),
    startTime: d.allDay ? '10:00' : kstTime(d.startsAt),
    endDate: d.allDay && d.endsOn ? d.endsOn : kstDate(d.endsAt),
    endTime: d.allDay ? '11:00' : kstTime(d.endsAt),
    recurrence: d.recurrence?.freq ?? 'NONE',
    audience: d.audience ?? 'SELECTED',
    attendeeIds: (d.attendees ?? []).map((a) => a.memberId),
    projectId: d.projectId,
    reminderMinutes: d.reminderMinutes,
    shareMode: d.shareMode ?? 'BUSY',
  }
}

/** 일정 상세(CL-2)를 받아 고치기 창 값으로 바꾼다. 반복 일정이면 그 회차 시각을 지킨다. */
export async function fetchEventDetail(eventId: number, occurrence: string | null): Promise<EventDetail> {
  const d = await api<EventDetailDto>(`/calendar-events/${eventId}`, { query: occurrence ? { occurrence } : {} })
  return {
    eventId: d.eventId,
    occurrence: d.recurrence ? (d.occurrenceStartsAt ?? occurrence) : null,
    recurring: !!d.recurrence,
    canEdit: d.canEdit,
    owner: d.owner.name,
    form: fromDetail(d),
  }
}

/** 반복 주기를 서버 반복 규칙으로 바꾼다. 매주는 시작 요일, 매월은 시작 날짜로 정한다. */
const recurrenceBody = (f: EventForm) =>
  f.recurrence === 'NONE'
    ? null
    : {
        freq: f.recurrence,
        byDay: f.recurrence === 'WEEKLY' ? [WEEKDAY_CODE[new Date(`${f.startDate}T12:00:00+09:00`).getUTCDay()]] : null,
        byMonthDay: f.recurrence === 'MONTHLY' ? Number(f.startDate.slice(8, 10)) : null,
        until: null,
        count: null,
      }

/** 하루 종일이면 날짜, 아니면 한국 시간 시각을 ISO 로 바꾼 시간 칸 본문을 만든다. */
const timeBody = (f: EventForm) =>
  f.allDay
    ? { allDay: true, startsOn: f.startDate, endsOn: f.endDate, startsAt: null, endsAt: null }
    : { allDay: false, startsAt: kstIso(f.startDate, f.startTime), endsAt: kstIso(f.endDate, f.endTime), startsOn: null, endsOn: null }

/** 일정 만들기 본문(CL-3)을 만든다. 개인 일정이면 종류 · 대상 · 프로젝트를 비우고 공개 방식을 보낸다. */
function createBody(f: EventForm) {
  const shared = f.calendarType === 'SHARED'
  return {
    calendarType: f.calendarType,
    eventTypeCode: shared ? f.eventTypeCode : null,
    title: f.title.trim(),
    description: f.description.trim() || null,
    location: f.location.trim() || null,
    onlineUrl: f.onlineUrl.trim() || null,
    ...timeBody(f),
    recurrence: recurrenceBody(f),
    shareMode: shared ? null : f.shareMode,
    attendeeIds: shared && f.audience === 'SELECTED' ? f.attendeeIds : shared ? [] : null,
    projectId: shared ? f.projectId : null,
    audience: shared ? f.audience : null,
    reminderMinutes: f.reminderMinutes,
  }
}

/** 반복 일정을 고치거나 지울 범위: 이 회차 · 이후 모두 · 전부. */
export type EditScope = 'THIS' | 'FOLLOWING' | 'ALL'

/**
 * 일정 고치기 본문(CL-4)을 바뀐 칸만으로 만든다. "이 일정만"(THIS)이면 제목 · 시각 · 장소만 보낸다.
 * 반복은 바꿨을 때만 보내 서버의 until · count 를 지키고, 직접 고른 참석자를 바꿨으면 참석자도 보낸다.
 */
function patchBody(before: EventForm, f: EventForm, scope: EditScope | null) {
  const full = createBody(f)
  const old = createBody(before)
  const body: Record<string, unknown> = {}
  const timeChanged = (['allDay', 'startDate', 'startTime', 'endDate', 'endTime'] as const).some((k) => before[k] !== f[k])
  const keys = scope === 'THIS' ? (['title', 'location'] as const) : (Object.keys(full) as (keyof typeof full)[])
  for (const k of keys) {
    if (k === 'calendarType' || k in timeBody(f)) continue
    if (JSON.stringify(full[k]) !== JSON.stringify(old[k])) body[k] = full[k]
  }
  if (timeChanged) Object.assign(body, timeBody(f))
  if (scope !== 'THIS' && before.recurrence === f.recurrence) delete body.recurrence
  if (scope !== 'THIS' && f.audience === 'SELECTED' && JSON.stringify(before.attendeeIds) !== JSON.stringify(f.attendeeIds)) body.attendeeIds = f.attendeeIds
  return body
}

/** 일정을 만들거나 고친다. 반복 일정이면 범위 · 회차를 쿼리로 보내고, 목업 모드면 저장하지 않는다. */
export async function saveEvent(f: EventForm, edit: { detail: EventDetail; scope: EditScope | null } | null): Promise<void> {
  if (getDataMode() !== 'live') return
  if (!edit) {
    await api('/calendar-events', { method: 'POST', body: createBody(f) })
    return
  }
  const { detail, scope } = edit
  const query: Record<string, string> = {}
  if (detail.recurring && scope) query.scope = scope
  if (detail.recurring && scope !== 'ALL' && detail.occurrence) query.occurrence = detail.occurrence
  await api(`/calendar-events/${detail.eventId}`, { method: 'PATCH', query, body: patchBody(detail.form, f, detail.recurring ? scope : null) })
}

/**
 * 일정을 지운다(CL-5). 반복 일정이면 범위와 그 회차 시각을 보내고, 공용 일정이면 서버가 참석자에게 취소 알림을 보낸다.
 * 목업 모드면 보내지 않는다.
 */
export async function deleteEvent(detail: EventDetail, scope: EditScope | null): Promise<void> {
  if (getDataMode() !== 'live') return
  const query: Record<string, string> = {}
  if (detail.recurring && scope) query.scope = scope
  if (detail.recurring && scope !== 'ALL' && detail.occurrence) query.occurrence = detail.occurrence
  await api(`/calendar-events/${detail.eventId}`, { method: 'DELETE', query })
}

/** 겹치는 일정 한 줄: 누구의 어떤 일정이 몇 시에 있는지. 일정 창 경고에 쓴다. */
export type Conflict = { member: string; title: string | null; busyOnly: boolean; time: string }
/** 겹치는 일정 응답(CL-12) 한 줄. */
type ConflictDto = { member: MemberRef; title: string | null; busyOnly: boolean; allDay: boolean; startsAt: string; endsAt: string }

/** 겹침을 볼 시간 범위(일정 창 입력 중 시간 칸). */
export type EventSpan = Pick<EventForm, 'allDay' | 'startDate' | 'startTime' | 'endDate' | 'endTime'>

/** 그 시간에 고른 사람(비면 나)이 참석하거나 주인인 일정(CL-12)을 받는다. 목업 모드이거나 시간이 거꾸로면 빈 목록이다. */
export async function fetchConflicts(f: EventSpan, memberIds: number[], excludeEventId: number | null): Promise<Conflict[]> {
  if (getDataMode() !== 'live') return []
  const startsAt = f.allDay ? kstIso(f.startDate, '00:00') : kstIso(f.startDate, f.startTime)
  const endsAt = f.allDay ? new Date(Date.parse(kstIso(f.endDate, '00:00')) + 86_400_000).toISOString() : kstIso(f.endDate, f.endTime)
  if (Date.parse(endsAt) <= Date.parse(startsAt)) return []
  const r = await api<{ conflicts: ConflictDto[] }>('/calendar-events/conflicts', {
    query: { startsAt, endsAt, memberIds: memberIds.join(','), ...(excludeEventId ? { excludeEventId } : {}) },
  })
  return r.conflicts.map((c) => ({
    member: c.member.name,
    title: c.title,
    busyOnly: c.busyOnly,
    time: c.allDay ? '하루 종일' : `${kstTime(c.startsAt)}–${kstTime(c.endsAt)}`,
  }))
}
