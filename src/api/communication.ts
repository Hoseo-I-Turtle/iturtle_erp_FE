import { api } from './client'
import { ago, type MemberRef, type PageResponse } from './types'
import { useResource } from './useResource'
import type { CommentItem } from './comments'
import { getApiBase, getDataMode } from '../lib/dataMode'
import { activityLine, type ActivityDto } from './projects'
import { formatShortDay, parseYmd, WEEKDAYS } from '../lib/date'
import { MEMBER_TYPE_NAME } from '../mocks/members'
import {
  ME,
  noticeDrafts as mockNoticeDrafts,
  noticeRows as mockNoticeRows,
  notices as mockNotices,
  otherNotices as mockOtherNotices,
  type Notice,
  type NoticeRowMock,
  type Vote,
} from '../mocks/notices'
import { events as mockEvents, type CalEvent, type EventKind, type EventLayer } from '../mocks/calendar'
import { schedulePoll as mockPoll, type SchedulePoll } from '../mocks/schedulePoll'
import {
  mustCheck as mockMustCheck,
  myProjects as mockProjects,
  myTasks as mockTasks,
  recentNotices as mockRecentNotices,
  services as mockServices,
  weekEvents as mockWeekEvents,
  type MustCheck,
  type NoticeSummary as HomeNotice,
  type ProjectSummary,
  type Service,
  type Task,
  type WeekEvent,
} from '../mocks/home'
import { notifications as mockNotifications, type Notification, type NotiType } from '../mocks/notifications'

const KST_OFFSET = 9 * 60 * 60000
// @jemin6372 @gaeul2854
/** 숫자를 두 자리 문자열로 채운다. */
const pad2 = (n: number) => String(n).padStart(2, '0')
/** ISO 시각을 9시간 당긴 Date 로 바꿔 UTC 게터로 한국 시각을 읽게 한다. */
const kstDate = (iso: string) => new Date(new Date(iso).getTime() + KST_OFFSET)

/** ISO 시각을 한국 날짜 'YYYY-MM-DD' 로 바꾼다. */
export function kstYmd(iso: string) {
  const d = kstDate(iso)
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}
/** ISO 시각을 한국 시각 'HH:mm' 으로 바꾼다. */
export function kstHm(iso: string) {
  const d = kstDate(iso)
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`
}
/** 한국 날짜와 그날 0시부터 몇 분인지로 ISO 시각을 만든다. */
export function kstInstant(day: string, minutes: number) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d) + minutes * 60000 - KST_OFFSET).toISOString()
}
/** 한국 기준 오늘 날짜 'YYYY-MM-DD' 를 돌려준다. */
const todayKst = () => kstYmd(new Date().toISOString())
/** 'YYYY-MM-DD' 에 n 일을 더한 날짜를 같은 모양으로 돌려준다. */
const addDaysYmd = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`
}
/** 두 'YYYY-MM-DD' 사이 날 수(b - a)를 돌려준다. */
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)

/** '2026-11-20' 을 '11/20(목)' 으로 바꾼다. */
const shortDay = (day: string) => formatShortDay(parseYmd(day))
/** ISO 시각을 '11/20(목) 18:00' 으로 바꾼다. */
const shortDayTime = (iso: string) => `${shortDay(kstYmd(iso))} ${kstHm(iso)}`
/** 마감까지 남은 날을 'D-3' · 'D-day' 로, 지났으면 '마감' 으로 적는다. */
function dday(iso: string) {
  if (Date.parse(iso) < Date.now()) return '마감'
  const n = daysBetween(todayKst(), kstYmd(iso))
  return n <= 0 ? 'D-day' : `D-${n}`
}
/** 바이트 수를 '1.2MB' 처럼 B · KB · MB 로 적는다. */
function formatBytes(n: number) {
  if (n < 1024) return `${n}B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)}KB`
  return `${(n / 1024 / 1024).toFixed(1)}MB`
}
/** 파일 publicId 로 내려받기 주소를 만든다. */
const fileUrl = (publicId: string) => `${getApiBase().replace(/\/$/, '')}/files/${publicId}/download`
/**
 * 구성원의 구분 이름을 적는다. 휴학이면 '· 휴학' 을 붙이고 졸업 · 퇴실이면 '졸업' 이다.
 * 백엔드 MemberStatus 의 휴학(ON_LEAVE)은 types.ts 의 MemberRef 에 아직 없어 문자열로 본다.
 */
const roleName = (m: MemberRef) => {
  const status: string = m.status
  if (status === 'ACTIVE') return MEMBER_TYPE_NAME[m.memberType]
  if (status === 'ON_LEAVE') return `${MEMBER_TYPE_NAME[m.memberType]} · 휴학`
  return '졸업'
}

/** 내 정보(GET /members/me) 중 이 모듈이 쓰는 칸. */
type Me = { memberId: number; name: string; roles: string[] }
/** 내 정보를 불러온다. */
const fetchMe = () => api<Me>('/members/me')

/**
 * 공지 목록(N-1) 한 줄 응답. publishedAt 은 게시 시각(임시 저장이면 null), readSummary 는 필독일 때만 읽음 · 안 읽음 수다(명단은 상세에서만).
 * 이 모듈의 공지 목록 · 홈 변환과 통합 검색이 쓴다.
 */
export type NoticeSummaryDto = {
  noticeId: number
  title: string
  mustRead: boolean
  pinnedUntilOn: string | null
  author: MemberRef
  createdAt: string
  publishedAt: string | null
  draft: boolean
  audience: NoticeAudienceDto
  editedAt: string | null
  read: boolean
  commentCount: number
  attachmentCount: number
  poll: { closesAt: string; closed: boolean; audience: boolean; voted: boolean; participantCount: number; audienceCount: number } | null
  readSummary: { readCount: number; unreadCount: number } | null
}
/** 공지 목록 응답: 고정 공지와 나머지 한 페이지. */
export type NoticeListDto = { pinned: NoticeSummaryDto[]; page: PageResponse<NoticeSummaryDto> }

/** 공지 대상 종류(NoticeAudienceResponse / NoticeAudienceRequest): 전체 · 프로젝트 · 구분. */
export type NoticeAudienceType = 'ALL' | 'PROJECT' | 'MEMBER_TYPES'
/** 공지 대상 응답. 프로젝트 대상이면 프로젝트 키 · 이름, 구분 대상이면 구분 목록이 온다. */
type NoticeAudienceDto = {
  type: NoticeAudienceType
  projectKey?: string | null
  projectName?: string | null
  memberTypes?: MemberRef['memberType'][] | null
}
/** 공지 대상을 '전체 구성원' · 'DEFME 백엔드 참여자' · '학생 · 인턴' 같은 이름으로 적는다. */
export const audienceLabel = (a: NoticeAudienceDto | null | undefined) => {
  if (!a || a.type === 'ALL') return '전체 구성원'
  if (a.type === 'PROJECT') return `${a.projectName ?? a.projectKey ?? '프로젝트'} 참여자`
  return (a.memberTypes ?? []).map((t) => MEMBER_TYPE_NAME[t]).join(' · ') || '구분 선택'
}

/** 공지 투표 응답. 결과 공개 시점 · 내가 대상인지 · 투표했는지 · 내 선택과 선택지별 결과가 온다. */
type PollDto = {
  pollId: number
  question: string
  multiple: boolean
  maxChoices: number | null
  anonymous: boolean
  resultVisibility: 'AFTER_VOTE' | 'AFTER_CLOSE'
  audienceMemberTypes: MemberRef['memberType'][] | null
  audienceCount: number
  participantCount: number
  closesAt: string
  closedEarlyAt: string | null
  closed: boolean
  audience: boolean
  voted: boolean
  canChangeVote: boolean
  myOptionIds?: number[]
  resultVisible: boolean
  options: { optionId: number; label: string; count?: number; ratio?: number; voters?: MemberRef[] }[]
}
/** 첨부 파일 응답(publicId · 이름 · 크기 · 형식). */
type FileRef = { publicId: string; name: string; size: number; contentType: string }
/** 공지 상세 응답(N-2). 본문 · 첨부 · 투표 · 고칠 권한과 필독이면 읽음 명단이 온다. */
type NoticeDetailDto = {
  noticeId: number
  title: string
  body: string
  mustRead: boolean
  pinnedUntilOn: string | null
  author: MemberRef
  createdAt: string
  publishedAt: string | null
  draft: boolean
  audience: NoticeAudienceDto
  editedAt: string | null
  attachments: FileRef[]
  poll: PollDto | null
  canEdit: boolean
  readSummary: {
    readCount: number
    unreadCount: number
    readers?: { member: MemberRef; readAt: string }[]
    unreaders?: MemberRef[]
  } | null
  readsResetAt: string | null
}

/** 공지 목록(N-1)을 받아 고정 공지 먼저, 나머지를 이어 한 목록으로 돌려준다. */
const fetchNoticeList = (query: Record<string, string | number | boolean | undefined>) =>
  api<NoticeListDto>('/notices', { query }).then((r) => [...r.pinned, ...r.page.content])

/** 공지 한 줄 아래에 붙일 '필독 · 투표 진행 중 · 작성자 · 몇 분 전' 을 만든다. */
const noticeMeta = (n: NoticeSummaryDto) =>
  [n.mustRead && '필독', n.poll && !n.poll.closed && '투표 진행 중', n.author.name, ago(n.createdAt)].filter(Boolean).join(' · ')

/** 투표 상자(VoteBox)의 선택지 한 줄. count 가 null 이면 아직 결과를 볼 수 없다. */
export type VoteOptionView = { id: string; label: string; count: number | null; voters: string[]; mine: boolean }
/**
 * 투표 상자(VoteBox)가 그리는 투표 모양(목업 · 실서버 공통). canChange 는 마감 전 · 대상 · 기명이면 바꿀 수 있음,
 * canVote 는 대상이고 마감 전이며 아직 투표 안 함이다.
 */
export type VoteView = {
  question: string
  multiple: boolean
  maxChoices: number | null
  named: boolean
  dday: string
  eligible: number
  participantCount: number
  canChange: boolean
  canVote: boolean
  voted: boolean
  resultVisible: boolean
  options: VoteOptionView[]
}

/** 목업 투표를 투표 상자 모양으로 바꾼다. 내가 고른 선택지를 표시한다. */
function voteFromMock(v: Vote): VoteView {
  const voters = new Set(v.options.flatMap((o) => o.voters))
  const voted = v.options.some((o) => o.voters.includes(ME))
  return {
    question: v.question,
    multiple: v.multiple,
    maxChoices: null,
    named: v.named,
    dday: v.dday,
    eligible: v.eligible,
    participantCount: voters.size,
    canChange: true,
    canVote: true,
    voted,
    resultVisible: true,
    options: v.options.map((o) => ({ id: o.id, label: o.label, count: o.voters.length, voters: o.voters, mine: o.voters.includes(ME) })),
  }
}

/** 투표 응답을 투표 상자 모양으로 바꾼다. 투표한 뒤 바뀐 투표에도 쓴다. */
export function voteFromDto(p: PollDto): VoteView {
  const mine = new Set(p.myOptionIds ?? [])
  return {
    question: p.question,
    multiple: p.multiple,
    maxChoices: p.maxChoices,
    named: !p.anonymous,
    dday: dday(p.closesAt),
    eligible: p.audienceCount,
    participantCount: p.participantCount,
    canChange: p.canChangeVote,
    canVote: p.audience && !p.closed && !p.voted,
    voted: p.voted,
    resultVisible: p.resultVisible,
    options: p.options.map((o) => ({
      id: String(o.optionId),
      label: o.label,
      count: o.count ?? null,
      voters: (o.voters ?? []).map((m) => m.name),
      mine: mine.has(o.optionId),
    })),
  }
}

/**
 * 공지 상세 화면(NoticeDetailPage · NoticeSideCards) 모양. read 는 필독이 아니면 null, unread 가 null 이면 명단을 볼 권한이 없어 숫자만 보인다.
 * draft 는 게시 전 임시 저장(작성자만 본다)이다.
 */
export type NoticeView = Omit<Notice, 'attachments' | 'vote' | 'comments' | 'read'> & {
  noticeId: number
  attachments: { name: string; size: string; url: string }[]
  vote: VoteView | null
  read: { total: number; readCount: number; unread: { name: string; role: string }[] | null } | null
  canEdit: boolean
  meName: string
  draft: boolean
}

/** 목업 공지를 상세 화면 모양으로 바꾼다. */
function noticeFromMock(n: Notice): NoticeView {
  return {
    ...n,
    noticeId: Number(n.id),
    attachments: n.attachments.map((a) => ({ ...a, url: '#' })),
    vote: n.vote ? voteFromMock(n.vote) : null,
    read: n.read,
    canEdit: true,
    meName: ME,
    draft: false,
  }
}

/** 공지 상세 응답을 화면 모양으로 바꾼다. 오른쪽 정보 칸을 만들고, 안 읽은 명단은 작성자에게만 보인다. */
function noticeFromDto(d: NoticeDetailDto, me: Me): NoticeView {
  const total = d.attachments.reduce((sum, a) => sum + a.size, 0)
  const info: [string, string][] = []
  info.push(['대상', audienceLabel(d.audience) + (d.readSummary ? ` (${d.readSummary.readCount + d.readSummary.unreadCount}명)` : '')])
  if (d.poll) {
    info.push([
      '투표 대상',
      d.poll.audienceMemberTypes?.length ? d.poll.audienceMemberTypes.map((t) => MEMBER_TYPE_NAME[t]).join(', ') : '전체 구성원',
    ])
    info.push(['결과 공개', d.poll.resultVisibility === 'AFTER_VOTE' ? '투표한 뒤 바로' : '마감 뒤'])
  }
  if (d.pinnedUntilOn) info.push(['고정 기한', `${shortDay(d.pinnedUntilOn)}까지`])
  info.push(['첨부', d.attachments.length ? `${d.attachments.length}개 · ${formatBytes(total)}` : '없음'])
  return {
    id: String(d.noticeId),
    noticeId: d.noticeId,
    title: d.title,
    body: d.body,
    author: d.author.name,
    createdAt: shortDayTime(d.publishedAt ?? d.createdAt),
    edited: !!d.editedAt,
    important: d.mustRead,
    pinnedUntil: d.pinnedUntilOn ? `${Number(d.pinnedUntilOn.slice(5, 7))}/${Number(d.pinnedUntilOn.slice(8, 10))}` : undefined,
    attachments: d.attachments.map((a) => ({ name: a.name, size: formatBytes(a.size), url: fileUrl(a.publicId) })),
    vote: d.poll ? voteFromDto(d.poll) : null,
    read: d.readSummary
      ? {
          total: d.readSummary.readCount + d.readSummary.unreadCount,
          readCount: d.readSummary.readCount,
          unread: d.author.memberId === me.memberId && d.readSummary.unreaders
            ? d.readSummary.unreaders.map((m) => ({ name: m.name, role: roleName(m) }))
            : null,
        }
      : null,
    info,
    canEdit: d.canEdit,
    meName: me.name,
    draft: d.draft,
  }
}

/** 공지 상세(N-2)와 내 정보를 불러온다. 열면 서버가 읽음 처리한다. */
export function useNoticeDetail(id: string | undefined) {
  return useResource<NoticeView>(
    ['notice', id],
    () => noticeFromMock(mockNotices.find((n) => n.id === id) ?? mockNotices[0]),
    async () => {
      const [d, me] = await Promise.all([api<NoticeDetailDto>(`/notices/${id}`), fetchMe()])
      return noticeFromDto(d, me)
    },
  )
}

/** 투표하거나 선택을 바꾸고(N-6) 바뀐 투표를 돌려준다. */
export const putMyVote = (noticeId: number, optionIds: string[]) =>
  api<PollDto>(`/notices/${noticeId}/poll/my-vote`, { method: 'PUT', body: { optionIds: optionIds.map(Number) } }).then(voteFromDto)

/** 공지 상세 오른쪽 "다른 공지" 한 줄. */
export type OtherNotice = { id: string; title: string; meta: string }

/** 공지 상세 오른쪽 "다른 공지"로 지금 공지를 뺀 최신 공지 3개를 불러온다(N-1). */
export function useOtherNotices(currentId: string | undefined) {
  return useResource<OtherNotice[]>(
    ['other-notices', currentId],
    () => mockOtherNotices,
    async () => {
      const list = await fetchNoticeList({ size: 5 })
      return list
        .filter((n) => String(n.noticeId) !== currentId)
        .slice(0, 3)
        .map((n) => ({ id: String(n.noticeId), title: n.title, meta: noticeMeta(n) }))
    },
  )
}

/** 공지 목록 탭(전체 · 필독 · 투표 · 안 읽음). */
export type NoticeTab = 'all' | 'mustRead' | 'poll' | 'unread'
/** 공지 목록 정렬(최신 · 마감 가까운 순). */
export type NoticeSort = 'LATEST' | 'DEADLINE'
/**
 * 공지 목록 한 줄. pinnedUntil 은 고정 기한 'M/D', audience 는 전체가 아니면 '학생 · 인턴' 같은 대상 이름(전체면 null),
 * readSummary 는 필독일 때 읽음 수다.
 */
export type NoticeRow = {
  id: string
  title: string
  author: string
  date: string
  mustRead: boolean
  pinnedUntil?: string
  read: boolean
  commentCount: number
  attachmentCount: number
  audience: string | null
  poll: { closed: boolean; voted: boolean; audience: boolean; dday: string; participantCount: number; audienceCount: number } | null
  readSummary: { readCount: number; total: number } | null
}
/** 공지 목록 화면(NoticeListPage) 데이터: 고정 · 일반 줄, 페이지, 탭 숫자, 나에게 남은 것, 마감 가까운 진행 중 투표 몇 개. */
export type NoticeListView = {
  pinned: NoticeRow[]
  rows: NoticeRow[]
  page: number
  totalPages: number
  counts: Record<NoticeTab, number>
  left: { unreadMustRead: number; latestMustRead: { id: string; title: string } | null; pendingPolls: number }
  openPolls: { id: string; title: string; dday: string; voted: boolean; audience: boolean; participantCount: number; audienceCount: number }[]
}

/** ISO 시각을 한국 기준 'M/DD' 로 바꾼다. */
const monthDayKst = (iso: string) => {
  const d = kstYmd(iso)
  return `${Number(d.slice(5, 7))}/${d.slice(8, 10)}`
}
/** 공지 목록 응답 한 줄을 화면 한 줄로 바꾼다. */
const rowFromDto = (n: NoticeSummaryDto): NoticeRow => ({
  id: String(n.noticeId),
  title: n.title,
  author: n.author.name,
  date: monthDayKst(n.publishedAt ?? n.createdAt),
  mustRead: n.mustRead,
  pinnedUntil: n.pinnedUntilOn ? `${Number(n.pinnedUntilOn.slice(5, 7))}/${Number(n.pinnedUntilOn.slice(8, 10))}` : undefined,
  read: n.read,
  commentCount: n.commentCount,
  attachmentCount: n.attachmentCount,
  audience: !n.audience || n.audience.type === 'ALL' ? null : audienceLabel(n.audience),
  poll: n.poll
    ? {
        closed: n.poll.closed,
        voted: n.poll.voted,
        audience: n.poll.audience,
        dday: dday(n.poll.closesAt),
        participantCount: n.poll.participantCount,
        audienceCount: n.poll.audienceCount,
      }
    : null,
  readSummary: n.readSummary ? { readCount: n.readSummary.readCount, total: n.readSummary.readCount + n.readSummary.unreadCount } : null,
})
/** 목업 공지 줄을 화면 한 줄로 바꾼다. 필독이면 예시 읽음 수를 붙인다. */
const rowFromMock = (n: NoticeRowMock): NoticeRow => ({
  ...n,
  audience: n.audience ?? null,
  poll: n.poll ? { ...n.poll, audience: true } : null,
  readSummary: n.mustRead ? { readCount: 8, total: 11 } : null,
})

export const NOTICE_PAGE_SIZE = 20
const TAB_QUERY: Record<NoticeTab, Record<string, boolean>> = {
  all: {},
  mustRead: { mustRead: true },
  poll: { hasPoll: true },
  unread: { unreadOnly: true },
}
/** 공지 탭별 숫자 응답(GET /notices/counts). */
type NoticeCountsDto = { all: number; mustRead: number; poll: number; unread: number }

/**
 * 공지 목록(N-1)을 탭 · 검색어(2자 이상) · 정렬 · 페이지로 불러온다. 탭 숫자는 GET /notices/counts 한 번,
 * "나에게 남은 것"은 필독 · 안 읽음 1건과 열린 투표(마감 가까운 순)를 따로 받는다. 목업은 화면에서 거르고 정렬한다.
 */
export function useNoticeList(tab: NoticeTab, keyword: string, sort: NoticeSort, page: number) {
  const kw = keyword.trim().length >= 2 ? keyword.trim() : undefined
  return useResource<NoticeListView>(
    ['notice-list', tab, kw, sort, page],
    () => {
      const all = mockNoticeRows.map(rowFromMock)
      const inTab = (r: NoticeRow) =>
        tab === 'all' || (tab === 'mustRead' ? r.mustRead : tab === 'poll' ? !!r.poll : !r.read)
      const found = all.filter((r) => !kw || r.title.includes(kw) || r.author.includes(kw))
      const shown = found.filter(inTab)
      if (sort === 'DEADLINE') {
        const left = (r: NoticeRow) => (r.poll && !r.poll.closed ? Number(r.poll.dday.replace(/\D/g, '') || 0) : Infinity)
        shown.sort((a, b) => left(a) - left(b))
      }
      const unreadMust = all.filter((r) => r.mustRead && !r.read)
      const polls = all.filter((r) => r.poll && !r.poll.closed)
      return {
        pinned: shown.filter((r) => r.pinnedUntil),
        rows: shown.filter((r) => !r.pinnedUntil),
        page: 0,
        totalPages: 1,
        counts: {
          all: found.length,
          mustRead: found.filter((r) => r.mustRead).length,
          poll: found.filter((r) => r.poll).length,
          unread: found.filter((r) => !r.read).length,
        },
        left: {
          unreadMustRead: unreadMust.length,
          latestMustRead: unreadMust[0] ? { id: unreadMust[0].id, title: unreadMust[0].title } : null,
          pendingPolls: polls.filter((r) => !r.poll?.voted).length,
        },
        openPolls: polls.map((r) => ({
          id: r.id,
          title: r.title,
          dday: r.poll?.dday ?? '',
          voted: !!r.poll?.voted,
          audience: true,
          participantCount: r.poll?.participantCount ?? 0,
          audienceCount: r.poll?.audienceCount ?? 0,
        })),
      }
    },
    async () => {
      const [list, counts, mustUnread, polls] = await Promise.all([
        api<NoticeListDto>('/notices', { query: { ...TAB_QUERY[tab], keyword: kw, sort, page, size: NOTICE_PAGE_SIZE } }),
        api<NoticeCountsDto>('/notices/counts', { query: { keyword: kw } }),
        api<NoticeListDto>('/notices', { query: { mustRead: true, unreadOnly: true, size: 1 } }),
        api<NoticeListDto>('/notices', { query: { hasPoll: true, sort: 'DEADLINE', size: 20 } }),
      ])
      const firstMust = mustUnread.pinned[0] ?? mustUnread.page.content[0]
      const open = [...polls.pinned, ...polls.page.content].filter((n) => n.poll && !n.poll.closed)
      return {
        pinned: list.pinned.map(rowFromDto),
        rows: list.page.content.map(rowFromDto),
        page: list.page.page,
        totalPages: list.page.totalPages,
        counts,
        left: {
          unreadMustRead: mustUnread.pinned.length + mustUnread.page.totalElements,
          latestMustRead: firstMust ? { id: String(firstMust.noticeId), title: firstMust.title } : null,
          pendingPolls: open.filter((n) => n.poll?.audience && !n.poll.voted).length,
        },
        openPolls: open
          .sort((a, b) => Date.parse(a.poll?.closesAt ?? '') - Date.parse(b.poll?.closesAt ?? ''))
          .slice(0, 3)
          .map((n) => ({
            id: String(n.noticeId),
            title: n.title,
            dday: n.poll ? dday(n.poll.closesAt) : '',
            voted: !!n.poll?.voted,
            audience: !!n.poll?.audience,
            participantCount: n.poll?.participantCount ?? 0,
            audienceCount: n.poll?.audienceCount ?? 0,
          })),
      }
    },
  )
}

/** 공지 대상 요청(NoticeAudienceRequest). */
export type NoticeAudienceBody = { type: NoticeAudienceType; projectKey: string | null; memberTypes: MemberRef['memberType'][] | null }
/** 공지 투표 요청. 만들 때는 PollCreateRequest, 고칠 때는 PollUpdateRequest 모양이며 선택지는 optionId 로 같은 것을 잇는다. */
export type NoticePollBody = {
  question: string
  options: { optionId: number | null; label: string }[]
  multiple: boolean
  maxChoices: number | null
  anonymous: boolean
  resultVisibility: 'AFTER_VOTE' | 'AFTER_CLOSE'
  closesAt: string
}
/**
 * 공지 쓰기 화면의 내용(만들기 · 임시 저장 이어 쓰기 공통). NoticeWriteModal 이 쓴다.
 * pinnedUntilOn 은 그날 끝까지 고정할 'YYYY-MM-DD' 이고 null 이면 고정 안 함이다.
 */
export type NoticeForm = {
  title: string
  body: string
  mustRead: boolean
  pinnedUntilOn: string | null
  attachmentFileIds: string[]
  poll: NoticePollBody | null
  audience: NoticeAudienceBody
}

/** 투표 입력을 만들기 요청(PollCreateRequest, 선택지는 글자 목록) 모양으로 바꾼다. */
const createPoll = (p: NoticePollBody) => ({
  question: p.question,
  options: p.options.map((o) => o.label),
  multiple: p.multiple,
  maxChoices: p.maxChoices,
  anonymous: p.anonymous,
  resultVisibility: p.resultVisibility,
  closesAt: p.closesAt,
})

/** 공지를 올리거나 임시 저장하고(POST /notices, draft 면 게시하지 않음) 공지 id 를 돌려준다. */
export const createNotice = (f: NoticeForm, draft: boolean) =>
  api<NoticeDetailDto>('/notices', {
    method: 'POST',
    body: { ...f, poll: f.poll ? createPoll(f.poll) : null, draft },
  }).then((d) => String(d.noticeId))

/**
 * 임시 저장한 공지를 고친다(PATCH). 고정 · 투표는 null 을 보내면 지운다. hadPoll 이면 투표를 PollUpdateRequest 모양
 * (선택지 {optionId, label})으로 보내고, 투표가 없던 공지면 optionId 없이 새로 만든다.
 */
export const updateNotice = (id: string, f: NoticeForm, hadPoll: boolean) =>
  api<NoticeDetailDto>(`/notices/${id}`, {
    method: 'PATCH',
    body: {
      ...f,
      poll: f.poll ? { ...f.poll, options: f.poll.options.map((o) => ({ optionId: hadPoll ? o.optionId : null, label: o.label })) } : null,
    },
  }).then((d) => String(d.noticeId))

/** 임시 저장한 공지를 게시하고(작성자만, 이미 게시면 N019) 공지 id 를 돌려준다. */
export const publishNotice = (id: string) => api<NoticeDetailDto>(`/notices/${id}/publish`, { method: 'POST' }).then((d) => String(d.noticeId))

/** 공지를 지운다. 임시 저장 버리기에도 쓴다. */
export const deleteNotice = (id: string) => api<void>(`/notices/${id}`, { method: 'DELETE' })

/** 임시 저장 목록 한 줄(제목 · 저장한 지 얼마). */
export type NoticeDraftItem = { id: string; title: string; savedAt: string }
/** 내 임시 저장 목록(GET /notices/drafts)을 불러온다. 제목이 없으면 '(제목 없음)' 이다. */
export const fetchNoticeDrafts = () =>
  api<NoticeSummaryDto[]>('/notices/drafts').then((list) =>
    list.map((n) => ({ id: String(n.noticeId), title: n.title || '(제목 없음)', savedAt: ago(n.editedAt ?? n.createdAt) })),
  )

/** 임시 저장 하나를 쓰기 화면 모양으로 바꾼 것. pollClosesLocal 은 투표 마감을 쓰기 화면 칸('YYYY-MM-DDTHH:mm', KST)으로 둔다. */
export type NoticeDraft = {
  id: string
  form: NoticeForm
  attachments: { publicId: string; name: string; size: number }[]
  pollClosesLocal: string | null
}
/** 임시 저장 하나(GET /notices/{id})를 쓰기 화면 모양으로 불러온다. */
export const fetchNoticeDraft = (id: string) =>
  api<NoticeDetailDto>(`/notices/${id}`).then(
    (d): NoticeDraft => ({
      id: String(d.noticeId),
      form: {
        title: d.title,
        body: d.body,
        mustRead: d.mustRead,
        pinnedUntilOn: d.pinnedUntilOn,
        attachmentFileIds: d.attachments.map((a) => a.publicId),
        poll: d.poll
          ? {
              question: d.poll.question,
              options: d.poll.options.map((o) => ({ optionId: o.optionId, label: o.label })),
              multiple: d.poll.multiple,
              maxChoices: d.poll.maxChoices,
              anonymous: d.poll.anonymous,
              resultVisibility: d.poll.resultVisibility,
              closesAt: d.poll.closesAt,
            }
          : null,
        audience: {
          type: d.audience?.type ?? 'ALL',
          projectKey: d.audience?.projectKey ?? null,
          memberTypes: d.audience?.memberTypes ?? null,
        },
      },
      attachments: d.attachments.map((a) => ({ publicId: a.publicId, name: a.name, size: a.size })),
      pollClosesLocal: d.poll ? `${kstYmd(d.poll.closesAt)}T${kstHm(d.poll.closesAt)}` : null,
    }),
  )

/** 쓰기 모달 "이어 쓰기"에 보일 내 임시 저장 목록을 불러온다. */
export function useNoticeDrafts() {
  return useResource<NoticeDraftItem[]>('notice-drafts', () => mockNoticeDrafts, fetchNoticeDrafts)
}

/** 임시 저장 하나를 불러온다. 목업 모드는 예시 글을 돌려준다. */
export const loadNoticeDraft = (id: string): Promise<NoticeDraft> =>
  getDataMode() === 'live'
    ? fetchNoticeDraft(id)
    : Promise.resolve({
        id,
        form: {
          title: '12월 장비 점검 일정',
          body: '12월 첫 주에 서버실 장비를 점검해요.\n\n- 12/2(화) 오전: GPU 서버\n- 12/3(수) 오후: 스토리지',
          mustRead: true,
          pinnedUntilOn: null,
          attachmentFileIds: [],
          poll: null,
          audience: { type: 'MEMBER_TYPES', projectKey: null, memberTypes: ['STUDENT', 'INTERN'] },
        },
        attachments: [],
        pollClosesLocal: null,
      })

/** 목업 모드에서 공지마다 보일 댓글을 만든다. 실제 목록 · 쓰기는 api/comments 의 공용 함수가 맡는다. */
export function mockNoticeComments(id: string | undefined): CommentItem[] {
  return (mockNotices.find((n) => n.id === id) ?? mockNotices[0]).comments.map((c, i) => ({
    id: `m${i}`,
    commentId: null,
    parentId: null,
    ...c,
  }))
}

/** 일정 회차 응답(CL-1) 한 줄. 층(공용 · 개인 · 구성원 공유), 바쁨만 보이는지, 하루 종일 날짜 등이 온다. */
type OccurrenceDto = {
  eventId: number
  occurrenceStartsAt: string
  layer: 'SHARED' | 'PERSONAL' | 'MEMBER_SHARED'
  title?: string
  busyOnly: boolean
  owner?: MemberRef
  eventTypeCode: string | null
  color: string | null
  allDay: boolean
  startsAt: string
  endsAt: string
  startsOn?: string
  endsOn?: string
  location?: string | null
  recurring: boolean
  modified: boolean
  attendeeCount?: number
  attending?: boolean
  projectId?: number | null
}
/** 기간 안 구성원 생일 한 줄. */
type BirthdayDto = { memberId: number; name: string; date: string }
/** 일정 조회 응답(CL-1): 회차 목록과 생일. */
type OccurrencesDto = { from: string; to: string; occurrences: OccurrenceDto[]; birthdays?: BirthdayDto[] }

const EVENT_KIND: Record<string, EventKind> = {
  MEETING: 'meeting',
  SEMINAR: 'seminar',
  DEADLINE: 'deadline',
  EVENT: 'event',
  CONFERENCE: 'conference',
  HOLIDAY: 'off',
}
const LAYER: Record<OccurrenceDto['layer'], EventLayer> = { SHARED: 'public', PERSONAL: 'personal', MEMBER_SHARED: 'member' }

/** 달력에 보일 일정 제목을 만든다. 구성원 공유 일정이면 '이름: 제목'(바쁨만이면 '바쁨')이다. */
function occTitle(o: OccurrenceDto) {
  if (o.layer === 'MEMBER_SHARED') return `${o.owner?.name ?? '구성원'}: ${o.busyOnly ? '바쁨' : o.title ?? ''}`
  return o.title ?? ''
}

/**
 * 회차 하나를 달력 칸으로 바꾼다. 하루 종일 여러 날이면 날마다 하나씩(최대 92일) 만든다.
 * 공용 일정 종류는 공통코드 CALENDAR_EVENT_TYPE 으로 고르고, 관리 화면에서 더한 코드는 '행사' 로 그린다.
 */
function occToCalEvents(o: OccurrenceDto): CalEvent[] {
  const base = {
    title: occTitle(o),
    kind: o.layer === 'SHARED' ? EVENT_KIND[o.eventTypeCode ?? ''] ?? 'event' : 'off',
    layer: LAYER[o.layer],
    place: o.location ?? undefined,
    attendees: o.attendeeCount || undefined,
    mine: o.attending,
  } satisfies Omit<CalEvent, 'id' | 'date'>
  const id = `${o.eventId}@${o.occurrenceStartsAt}`
  if (!o.allDay) return [{ ...base, id, date: kstYmd(o.startsAt), time: kstHm(o.startsAt) }]
  const from = o.startsOn ?? kstYmd(o.startsAt)
  const to = o.endsOn ?? from
  const out: CalEvent[] = []
  for (let d = from, i = 0; d <= to && i < 92; d = addDaysYmd(d, 1), i++) out.push({ ...base, id: `${id}#${d}`, date: d })
  return out
}

/** 일정 회차를 조회한다(CL-1, from · to 는 'YYYY-MM-DD', 최대 92일). layers 는 쉼표 목록이고 attendingOnly 는 내 설정(sharedScope)보다 앞선다. */
const fetchCalendarRange = (from: string, to: string, layers = 'SHARED,PERSONAL,MEMBER_SHARED', attendingOnly = false) =>
  api<OccurrencesDto>('/calendar-events', { query: { from, to, layers, attendingOnly } })

/** 기간의 일정 회차 목록만 돌려준다. */
const fetchOccurrences = (from: string, to: string, layers: string, attendingOnly: boolean) =>
  fetchCalendarRange(from, to, layers, attendingOnly).then((r) => r.occurrences)

/** 작업 목록(T-1) 카드 응답. 프로젝트 이름과 기한 · 지남 여부가 온다. */
type TaskCardDto = {
  taskId: number
  taskKey: string
  projectKey: string
  projectName: string
  title: string
  status: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CANCELLED'
  dueOn: string | null
  overdue: boolean
}
/** 작업 목록 응답: 한 페이지와 서버 시각. */
type TaskListDto = { page: PageResponse<TaskCardDto>; serverTime: string }
/** 기한이 기간 안에 있는 마일스톤 응답. */
type MilestoneDueDto = { items: { milestoneId: number; name: string; dueOn: string; overdue: boolean; project: { projectKey: string; name: string } }[] }

/** 내 캘린더 보기 설정(CL-6): 공용 일정 보기와 범위 · 구성원 일정 · 작업 기한. CalendarPage 가 쓴다. */
export type CalendarSettings = { showShared: boolean; sharedScope: 'ALL' | 'ATTENDING_ONLY'; showMemberEvents: boolean; showTaskDue: boolean }

/** 내 캘린더 보기 설정(CL-6)을 불러온다. 목업은 모두 켜짐이다. */
export function useCalendarSettings() {
  return useResource<CalendarSettings>(
    'calendar-settings',
    () => ({ showShared: true, sharedScope: 'ALL', showMemberEvents: true, showTaskDue: true }),
    () => api<CalendarSettings>('/calendar-settings/me'),
  )
}
/** 내 캘린더 보기 설정을 저장한다(CL-7). */
export const saveCalendarSettings = (s: CalendarSettings) => api<CalendarSettings>('/calendar-settings/me', { method: 'PUT', body: s })

/**
 * 달력에 그릴 기간의 일정(공용 · 개인 · 구성원 공유)과 생일, 내 작업 기한 · 마일스톤을 한 목록으로 불러온다.
 * 보기 체크는 화면이 거르므로 층은 모두 받아 둔다.
 */
export function useCalendarEvents(from: string, to: string) {
  return useResource<CalEvent[]>(
    ['calendar-events', from, to],
    () => mockEvents,
    async () => {
      const [calendar, tasks, milestones] = await Promise.all([
        fetchCalendarRange(from, to),
        api<TaskListDto>('/tasks', { query: { mine: true, dueFrom: from, dueTo: to, sort: 'dueOn', size: 100 } }),
        api<MilestoneDueDto>('/milestones', { query: { dueFrom: from, dueTo: to } }),
      ])
      const taskEvents: CalEvent[] = tasks.page.content
        .filter((t) => t.dueOn)
        .map((t) => ({ id: `task-${t.taskKey}`, date: t.dueOn!, title: `${t.taskKey} 기한`, kind: 'deadline', layer: 'task', note: `작업 · ${t.title}` }))
      const msEvents: CalEvent[] = milestones.items.map((m) => ({
        id: `ms-${m.milestoneId}`,
        date: m.dueOn,
        title: `마일스톤 ${m.name}`,
        kind: 'deadline',
        layer: 'task',
        note: `마일스톤 · ${m.project.name}`,
      }))
      const birthdays: CalEvent[] = (calendar.birthdays ?? []).map(({ memberId, name, date }) => ({
        id: `birthday-${memberId}-${date}`,
        date,
        title: `${name} 생일`,
        kind: 'birthday',
        layer: 'member',
      }))
      return [...calendar.occurrences.flatMap(occToCalEvents), ...birthdays, ...taskEvents, ...msEvents]
    },
  )
}

/** 모임 날짜 정하기 목록(MP-2) 한 줄 응답. */
type MeetingPollSummaryDto = {
  pollId: number
  title: string
  creator: MemberRef
  status: 'OPEN' | 'CONFIRMED' | 'CANCELLED'
  closesAt: string
  targetCount: number
  respondedCount: number
  iAmTarget: boolean
  iResponded: boolean
  projectId: number | null
  confirmedStartsAt: string | null
}
/**
 * 모임 날짜 정하기 상세 응답(MP-3). project 는 볼 수 있는 프로젝트에 연결됐을 때만 오고,
 * 칸별 응답 · 추천 시간 · 확정 결과가 온다.
 */
type MeetingPollDto = {
  pollId: number
  title: string
  description: string | null
  location: string | null
  onlineUrl: string | null
  candidateDates: string[]
  dayStartTime: string
  dayEndTime: string
  slotMinutes: number
  durationMinutes: number
  closesAt: string
  closed: boolean
  status: 'OPEN' | 'CONFIRMED' | 'CANCELLED'
  creator: MemberRef
  projectId: number | null
  project: { projectKey: string; name: string } | null
  iAmTarget: boolean
  mySlots?: string[]
  targets: { member: MemberRef; respondedAt: string | null; remindedAt: string | null }[]
  targetCount: number
  respondedCount: number
  slots: { startsAt: string; count: number; availableMemberIds: number[] }[]
  recommendations: { startsAt: string; endsAt: string; availableCount: number; respondedCount: number; unavailableMemberIds: number[] }[]
  confirmed: { startsAt: string; endsAt: string; eventId: number } | null
}

/**
 * 모임 날짜 정하기 화면(SchedulePollPage 와 그 칸 · 카드) 모양. 칸 키는 목업과 같이 "날짜 순번-시각"이고 시각은 시간 단위 숫자(10.5 = 10:30)다.
 * durationSlots 는 칸 수, slotHours 는 한 칸 길이(시간), targetCount 는 실서버 총 대상 수(목업은 화면이 센다)다.
 */
export type PollView = Omit<SchedulePoll, 'pending'> & {
  pollId: number
  slotHours: number
  meName: string
  iAmTarget: boolean
  isCreator: boolean
  targetCount: number | null
  status: 'OPEN' | 'CONFIRMED' | 'CANCELLED'
  closed: boolean
  confirmedKey: string | null
  pending: { name: string; role: string; memberId?: number }[]
}

/** 목업 모임 날짜 정하기를 화면 모양으로 만든다. */
function pollFromMock(): PollView {
  return {
    ...mockPoll,
    pollId: Number(mockPoll.id),
    slotHours: 1,
    meName: '김민서',
    iAmTarget: true,
    isCreator: true,
    targetCount: null,
    status: 'OPEN',
    closed: false,
    confirmedKey: null,
  }
}

/** 'HH:mm' 을 0시부터 몇 분인지로 바꾼다. */
const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))

/**
 * 모임 날짜 정하기 상세 응답을 화면 모양으로 바꾼다. ISO 시각을 칸 키로 잇고, 다른 응답자의 가능 칸과 내 일정이 겹치는 칸(첫 칸에만 제목)을 만든다.
 * 프로젝트에 연결되지 않았거나 볼 수 없으면 프로젝트를 비워 화면이 칩을 숨긴다.
 */
function pollFromDto(p: MeetingPollDto, me: Me, busy: OccurrenceDto[]): PollView {
  const slotHours = p.slotMinutes / 60
  const startMin = toMin(p.dayStartTime)
  const endMin = toMin(p.dayEndTime)
  const hours: number[] = []
  for (let m = startMin; m < endMin; m += p.slotMinutes) hours.push(m / 60)
  const days = p.candidateDates.map((day) => {
    const d = parseYmd(day)
    return { key: day, label: `${d.getMonth() + 1}/${d.getDate()} ${WEEKDAYS[d.getDay()]}`, long: shortDay(day) }
  })
  const keyOf = new Map<string, string>()
  days.forEach((d, i) => hours.forEach((h) => keyOf.set(new Date(kstInstant(d.key, h * 60)).toISOString(), `${i}-${h}`)))
  const keyFor = (iso: string) => keyOf.get(new Date(iso).toISOString())

  const responded = p.targets.filter((t) => t.respondedAt && t.member.memberId !== me.memberId)
  const others = responded.map((t) => ({
    name: t.member.name,
    role: roleName(t.member),
    availability: p.slots.filter((s) => s.availableMemberIds.includes(t.member.memberId)).map((s) => keyFor(s.startsAt)).filter((k): k is string => !!k),
  }))

  const myBusy: Record<string, string> = {}
  for (const o of busy) {
    if (o.allDay) continue
    const s = Date.parse(o.startsAt)
    const e = Date.parse(o.endsAt)
    let first = true
    days.forEach((d, i) =>
      hours.forEach((h) => {
        const cs = Date.parse(kstInstant(d.key, h * 60))
        const ce = cs + p.slotMinutes * 60000
        if (cs < e && ce > s) {
          const key = `${i}-${h}`
          if (!(key in myBusy)) myBusy[key] = first ? occTitle(o) : ''
          first = false
        }
      }),
    )
  }

  return {
    id: String(p.pollId),
    pollId: p.pollId,
    title: p.title,
    project: p.project?.name ?? '',
    durationSlots: Math.round(p.durationMinutes / p.slotMinutes),
    slotHours,
    place: [p.location, p.onlineUrl && '온라인'].filter(Boolean).join(' / '),
    deadline: shortDayTime(p.closesAt),
    dday: dday(p.closesAt),
    creator: p.creator.name,
    audience: `${p.targetCount}명`,
    days,
    hours,
    myBusy,
    myAvailability: (p.mySlots ?? []).map(keyFor).filter((k): k is string => !!k),
    others,
    pending: p.targets.filter((t) => !t.respondedAt).map((t) => ({ name: t.member.name, role: roleName(t.member), memberId: t.member.memberId })),
    meName: me.name,
    iAmTarget: p.iAmTarget,
    isCreator: p.creator.memberId === me.memberId,
    targetCount: p.targetCount,
    status: p.status,
    closed: p.closed,
    confirmedKey: p.confirmed ? keyFor(p.confirmed.startsAt) ?? null : null,
  }
}

/**
 * 모임 날짜 정하기 상세(MP-3)와 겹쳐 볼 내 일정(개인 일정 + 내가 참석하는 공용 일정, CL-1)을 불러온다.
 * 겹쳐 보기 실패는 화면 전체를 막지 않는다.
 */
export function useMeetingPoll(id: string | undefined) {
  return useResource<PollView>(
    ['meeting-poll', id],
    pollFromMock,
    async () => {
      const [p, me] = await Promise.all([api<MeetingPollDto>(`/meeting-polls/${id}`), fetchMe()])
      const from = p.candidateDates[0]
      const to = p.candidateDates[p.candidateDates.length - 1]
      const busy = await fetchOccurrences(from, to, 'SHARED,PERSONAL', true).catch(() => [] as OccurrenceDto[])
      return pollFromDto(p, me, busy.filter((o) => o.layer === 'PERSONAL' || o.attending))
    },
  )
}

/** 칸 키를 그 칸의 시작 ISO 시각으로 바꾼다. */
export const slotKeyToIso = (poll: PollView, key: string) => {
  const [d, h] = key.split('-')
  return kstInstant(poll.days[Number(d)].key, Number(h) * 60)
}

/** 내 가능 시간 응답을 저장한다(MP-4). */
export const saveMyPollResponse = (pollId: number, slotStarts: string[]) =>
  api<MeetingPollDto>(`/meeting-polls/${pollId}/my-response`, { method: 'PUT', body: { slotStarts } })
/** 대상에게 응답 알림을 다시 보내고(MP-5) 보낸 수를 돌려준다. */
export const remindPoll = (pollId: number, memberIds?: number[]) =>
  api<{ remindedCount: number }>(`/meeting-polls/${pollId}/remind`, { method: 'POST', body: { memberIds: memberIds ?? [] } })
/** 모임 시간을 확정한다(MP-6). */
export const confirmPoll = (pollId: number, startsAt: string) =>
  api<MeetingPollDto>(`/meeting-polls/${pollId}/confirm`, { method: 'POST', body: { startsAt } })

/**
 * 홈 "꼭 확인할 것"(필독 공지 · 투표 · 모임 날짜 · 주간 보고)을 칸마다 따로 불러 합친다. 일부 API 만 실패하면 나머지는 보여 준다.
 * 투표는 최신 공지 20개에서 거르므로 더 오래된 진행 중 투표는 빠질 수 있다.
 */
export function useHomeMustCheck() {
  return useResource<MustCheck[]>('home-must-check', () => mockMustCheck, async () => {
    const results = await Promise.allSettled([
      fetchNoticeList({ mustRead: true, unreadOnly: true, size: 10 }).then((list) =>
        list.map<MustCheck>((n) => ({
          id: `n${n.noticeId}`,
          kind: 'notice',
          label: '필독 공지',
          title: n.title,
          meta: [
            n.author.name,
            ago(n.createdAt),
            n.readSummary && `${n.readSummary.readCount}명 확인 / ${n.readSummary.unreadCount}명 미확인`,
          ]
            .filter(Boolean)
            .join(' · '),
          action: '확인하기',
          to: `/notices/${n.noticeId}`,
        })),
      ),
      fetchNoticeList({ size: 20 }).then((list) =>
        list
          .filter((n) => n.poll && n.poll.audience && !n.poll.voted && !n.poll.closed)
          .map<MustCheck>((n) => ({
            id: `v${n.noticeId}`,
            kind: 'vote',
            label: '투표',
            title: n.title,
            meta: `공지에 포함된 투표 · 마감 ${shortDayTime(n.poll!.closesAt)} · ${dday(n.poll!.closesAt)}`,
            action: '투표하기',
            to: `/notices/${n.noticeId}`,
          })),
      ),
      api<PageResponse<MeetingPollSummaryDto>>('/meeting-polls', { query: { pendingMine: true, size: 10 } }).then((page) =>
        page.content.map<MustCheck>((p) => ({
          id: `p${p.pollId}`,
          kind: 'schedule-poll',
          label: '모임 날짜',
          title: p.title,
          meta: `${p.creator.name} · 응답 ${p.respondedCount}/${p.targetCount}명 · 마감 ${shortDay(kstYmd(p.closesAt))}`,
          action: '응답하기',
          to: `/calendar/polls/${p.pollId}`,
        })),
      ),
      fetchWeeklyReportCheck(),
    ])
    if (results.every((r) => r.status === 'rejected')) throw (results[0] as PromiseRejectedResult).reason
    return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
  })
}

/** 지난주 주간 보고를 아직 내지 않았으면 "꼭 확인할 것" 한 줄을 만든다. report-write 역할이 없으면 부르지 않는다. */
async function fetchWeeklyReportCheck(): Promise<MustCheck[]> {
  const me = await fetchMe()
  if (!me.roles.includes('report-write')) return []
  const today = todayKst()
  const weekday = (parseYmd(today).getDay() + 6) % 7
  const lastMonday = addDaysYmd(today, -weekday - 7)
  const r = await api<{ status: 'DRAFT' | 'SUBMITTED' | 'CONFIRMED'; dueAt: string }>(`/weekly-reports/me/${lastMonday}`)
  if (r.status !== 'DRAFT') return []
  const m = parseYmd(lastMonday)
  return [
    {
      id: `r${lastMonday}`,
      kind: 'report',
      label: '주간 보고',
      title: `${m.getMonth() + 1}월 ${Math.ceil(m.getDate() / 7)}주차 주간 보고를 아직 내지 않았어요`,
      meta: `마감 ${shortDayTime(r.dueAt)}${kstYmd(r.dueAt) === today ? ' · 오늘' : ''}`,
      action: '작성하기',
      to: '/reports',
    },
  ]
}

const TASK_STATUS: Record<TaskCardDto['status'], Task['status']> = {
  TODO: { label: '할 일', tone: 'tint' },
  IN_PROGRESS: { label: '진행 중', tone: 'brand' },
  REVIEW: { label: '검토', tone: 'warning' },
  DONE: { label: '완료', tone: 'muted' },
  CANCELLED: { label: '취소', tone: 'muted' },
}
/** 작업 카드 응답을 홈 작업 한 줄로 바꾼다. 기한은 어제 · 오늘 · 내일 · 날짜로 적고, 지났거나 3일 안이면 색을 바꾼다. */
function taskFromDto(t: TaskCardDto): Task {
  let due: Task['due']
  if (t.dueOn) {
    const n = daysBetween(todayKst(), t.dueOn)
    const label = n === -1 ? '어제' : n === 0 ? '오늘' : n === 1 ? '내일' : `${Number(t.dueOn.slice(5, 7))}/${Number(t.dueOn.slice(8, 10))}`
    due = { label, tone: t.overdue ? 'danger' : n <= 3 ? 'warning' : 'muted' }
  }
  return { key: t.taskKey, title: t.title, project: t.projectName || t.projectKey, due, status: TASK_STATUS[t.status] }
}

/** 프로젝트 목록 한 줄 응답. 다음 마일스톤 진행률과 최근 활동이 온다. */
type ProjectSummaryDto = {
  projectKey: string
  name: string
  status: 'PREPARING' | 'ACTIVE' | 'ON_HOLD' | 'DONE' | 'ARCHIVED'
  categoryCode: string
  categoryName: string
  summary: string | null
  memberCount: number
  memberPreview: MemberRef[]
  nextMilestone: { milestoneId: number; name: string; dueOn: string | null; progress: { done: number; total: number; ratio: number } } | null
  recentActivity: ActivityDto | null
}
/** 프로젝트 목록 응답: 분류별 수와 한 페이지. */
type ProjectListDto = { categoryCounts: Record<string, number>; page: PageResponse<ProjectSummaryDto> }

/** 작업 목록(T-1)을 받아 홈 작업 한 줄로 바꾼다. 카드에 프로젝트 이름(projectName)이 있다. */
const fetchTaskCards = (query: Record<string, string | number | boolean>) =>
  api<TaskListDto>('/tasks', { query }).then((r) => r.page.content.map(taskFromDto))

/** 홈 "내 작업"으로 열린 상태(할 일 · 진행 중 · 검토)만 기한 순 10개를 불러온다. 상태를 비우면 완료도 섞인다. */
export function useHomeMyTasks() {
  return useResource<Task[]>('home-my-tasks', () => mockTasks, () =>
    fetchTaskCards({ mine: true, statuses: 'TODO,IN_PROGRESS,REVIEW', sort: 'dueOn', size: 10 }),
  )
}

/** 홈에 보일 내 검토를 기다리는 작업을 불러온다. 비면 칸을 숨기고 목업에는 없다. */
export function useHomeReviewTasks() {
  return useResource<Task[]>('home-review-tasks', () => [], () => fetchTaskCards({ awaitingMyReview: true, size: 10 }))
}

/** 홈 "내 프로젝트"로 진행 중인 내 프로젝트를 불러온다. 기록이 없는 새 프로젝트는 최근 활동 대신 요약을 보인다. */
export function useHomeProjects() {
  return useResource<ProjectSummary[]>('home-projects', () => mockProjects, async () => {
    const r = await api<ProjectListDto>('/projects', { query: { mine: true, status: 'ACTIVE', size: 20 } })
    return r.page.content.map((p) => ({
      id: p.projectKey,
      category: p.categoryName,
      code: p.projectKey,
      name: p.name,
      milestone: p.nextMilestone?.name ?? '열린 마일스톤 없음',
      progress: Math.round((p.nextMilestone?.progress.ratio ?? 0) * 100),
      members: p.memberPreview.map((m) => m.name),
      activity: p.recentActivity ? activityLine(p.recentActivity) : (p.summary ?? ''),
    }))
  })
}

/** 홈 "이번 주 일정"으로 오늘부터 6일 뒤까지의 일정을 불러온다. */
export function useHomeWeekEvents() {
  return useResource<WeekEvent[]>('home-week-events', () => mockWeekEvents, async () => {
    const today = todayKst()
    const occ = await api<OccurrencesDto>('/calendar-events', { query: { from: today, to: addDaysYmd(today, 6) } }).then((r) => r.occurrences)
    return occ.map((o) => {
      const day = o.allDay ? o.startsOn ?? kstYmd(o.startsAt) : kstYmd(o.startsAt)
      const when = `${day === today ? '오늘' : shortDay(day)} ${o.allDay ? '· 하루 종일' : kstHm(o.startsAt)}`
      return {
        id: `${o.eventId}@${o.occurrenceStartsAt}`,
        title: occTitle(o),
        meta: [when, o.location].filter(Boolean).join(' · '),
        scope: o.layer === 'SHARED' ? '공용' : '개인',
        color: o.layer === 'SHARED' ? o.color ?? 'var(--brand-400)' : 'var(--brand-200)',
      }
    })
  })
}

/** 홈 "최근 공지"로 고정 공지 먼저, API 정렬 그대로 5개를 불러온다. */
export function useHomeRecentNotices() {
  return useResource<HomeNotice[]>('home-recent-notices', () => mockRecentNotices, async () => {
    const r = await api<NoticeListDto>('/notices', { query: { size: 5 } })
    const pinnedIds = new Set(r.pinned.map((n) => n.noticeId))
    return [...r.pinned, ...r.page.content].slice(0, 5).map((n) => ({
      id: String(n.noticeId),
      title: n.title,
      meta: noticeMeta(n),
      pinned: pinnedIds.has(n.noticeId),
    }))
  })
}

/** SSO 앱 한 줄 응답(GET /sso/apps, 백엔드 MyAppResponse). code 는 공통코드 SSO_APP 의 상세 코드(vault · jenkins · penpot)다. */
type SsoAppDto = { code: string; name: string; description: string | null; url: string | null; accessible: boolean }
/** SSO 앱 코드로 홈 서비스 아이콘을 고른다. 모르는 코드면 penpot 아이콘이다. */
const SERVICE_ICON_OF = (code: string): Service['icon'] => {
  const c = code.toLowerCase()
  if (c.includes('jenkins')) return 'jenkins'
  if (c.includes('vault')) return 'vault'
  if (c.includes('github')) return 'github'
  return 'penpot'
}

/** 홈 "서비스 바로 가기"로 SSO 앱 목록과 내 GitHub 연결 상태를 불러온다. */
export function useHomeServices() {
  return useResource<Service[]>('home-services', () => mockServices, async () => {
    const [apps, me] = await Promise.all([api<SsoAppDto[]>('/sso/apps'), fetchMe()])
    const github = await api<{ githubLogin: string } | null>(`/github/accounts/${me.memberId}`).catch(() => undefined)
    const list: Service[] = apps.map((a) => ({
      name: a.name,
      desc: a.accessible ? a.description ?? '' : '권한 없음',
      icon: SERVICE_ICON_OF(a.code),
      enabled: a.accessible,
      url: a.url ?? undefined,
    }))
    if (github !== undefined) list.push({ name: 'GitHub', desc: github ? '연결됨' : '연결 안 됨', icon: 'github', enabled: true, url: github ? undefined : '/me' })
    return list
  })
}

/** 알림 응답(NT-1) 한 줄. preview 는 종 메뉴용 짧은 문구(제목 한 줄, 80자까지)다. */
type NotificationDto = {
  notificationId: number
  type: string
  title: string
  preview?: string
  body: string | null
  actorMemberId: number | null
  target: { type: string; id: string; url: string }
  groupCount: number
  readAt: string | null
  createdAt: string
  updatedAt: string
}

/** 알림 화면 한 줄. 실서버는 오래된 알림도 있어 day 가 '오늘' · '어제' 말고 날짜일 수 있다. NotificationsPage · notificationStore 가 쓴다. */
export type NotiItem = Omit<Notification, 'day'> & { day: string }

/** 백엔드 알림 종류를 화면 아이콘 · 거르기 묶음으로 나눈다. 정책 댓글은 작업 묶음, 회계 장부 알림은 장부 묶음이다. */
function notiType(t: string): NotiType {
  if (t === 'MENTIONED') return 'MENTION'
  if (t === 'TASK_ASSIGNED' || t === 'MINUTE_ACTION_ASSIGNED' || t === 'PROJECT_MEMBER_ADDED') return 'ASSIGN'
  if (t === 'TASK_WATCH' || t === 'TASK_DUE' || t === 'THREAD_REPLY' || t === 'POLICY_COMMENT') return 'TASK'
  if (t === 'NOTICE_MUST_READ' || t === 'NOTICE_COMMENT') return 'NOTICE'
  if (t === 'POLL_OPENED' || t === 'POLL_CLOSING') return 'VOTE'
  if (t.startsWith('MEETING_POLL_') || t.startsWith('EVENT_')) return 'CALENDAR'
  if (t.startsWith('REPORT_')) return 'REPORT'
  if (t.startsWith('LEDGER_')) return 'LEDGER'
  return 'ACCESS'
}

/** 알림 시각을 '오늘' · '어제' · '11/20(목)' 같은 날 묶음 이름으로 바꾼다. */
function notiDay(iso: string) {
  const today = todayKst()
  const day = kstYmd(iso)
  if (day === today) return '오늘'
  if (day === addDaysYmd(today, -1)) return '어제'
  return shortDay(day)
}

const NOTI_FALLBACK: Record<string, string> = {
  NOTICE: '/',
  MEETING_POLL: '/calendar',
  EVENT: '/calendar',
  PROJECT: '/projects',
  TASK: '/projects',
  THREAD: '/projects',
  MINUTE: '/projects',
  POLICY: '/projects',
  LEDGER: '/ledger',
  REPORT: '/reports',
  ACCESS_REQUEST: '/admin/role-requests',
  SIGNUP_APPLICATION: '/admin/signups',
  MEMBER: '/members',
  VAULT_PATH_REQUEST: '/admin',
  JOB: '/admin',
}

/**
 * 알림 대상의 화면 주소를 정한다. 백엔드 target.url(NotificationLinkService)이 이 앱 경로면 그대로 쓰고,
 * 비었거나 앱 안 경로가 아니면 대상 종류의 목록 화면으로, 모르는 종류면 알림 화면으로 보낸다.
 */
function notiLink(n: NotificationDto) {
  const { type, url } = n.target
  if (url && url.startsWith('/') && !url.startsWith('//')) return url
  return NOTI_FALLBACK[type] ?? '/notifications'
}

/** 알림 응답을 화면 한 줄로 바꾼다. 종 메뉴 한 줄은 서버가 줄인 preview(예전 서버면 제목)를 쓴다. */
const notiFromDto = (n: NotificationDto): NotiItem => ({
  id: n.notificationId,
  type: notiType(n.type),
  title: n.title,
  short: n.preview || n.title,
  detail: n.body ?? '',
  ago: ago(n.updatedAt),
  day: notiDay(n.updatedAt),
  read: !!n.readAt,
  grouped: n.groupCount > 1 ? n.groupCount : undefined,
  to: notiLink(n),
})

export const mockNotiItems: NotiItem[] = mockNotifications

const NOTI_PAGE_SIZE = 20
/**
 * 알림 목록 한 페이지(NT-1, 최신 순, 정책 ERP-P32 기본 20개)를 받는다.
 * 화면이 거르므로 필터 없이 받고, 끝에 닿으면 다음 page 를 이어 붙인다.
 */
export const fetchNotificationPage = (page: number) =>
  api<PageResponse<NotificationDto>>('/notifications', { query: { filter: 'ALL', page, size: NOTI_PAGE_SIZE } }).then((p) => ({
    items: p.content.map(notiFromDto),
    page: p.page,
    hasNext: p.hasNext,
  }))
/** 안 읽은 알림 수를 불러온다(NT-2). */
export const fetchUnreadCount = () => api<{ count: number }>('/notifications/unread-count').then((r) => r.count)
/** 알림을 읽음 처리하고(NT-3) 바뀐 수와 남은 안 읽음 수를 돌려준다. ids 를 비우면 모두 읽음이다. */
export const postNotificationsRead = (ids?: number[]) =>
  api<{ updatedCount: number; unreadCount: number }>('/notifications/read', {
    method: 'POST',
    body: ids?.length ? { notificationIds: ids } : { filter: 'ALL' },
  })
