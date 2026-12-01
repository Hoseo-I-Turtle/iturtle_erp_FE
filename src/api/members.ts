import { useSyncExternalStore } from 'react'
import { api, serverRoot } from './client'
import { dotDate, fetchAllPages, MAX_PAGE_SIZE, type MemberStatusCode, type MemberTypeCode, type PageResponse } from './types'
import { GRADUATE_TOTAL, ME_ID, members as mockMembers, type Member } from '../mocks/members'
import { useResource } from './useResource'
import { getDataMode } from '../lib/dataMode'

// @jemin6372 @jbkim4040 @gaeul2854
/** 서버가 준 '/api/v1/files/…' 주소를 API 서버 기준 주소로 바꾼다(blob: · https: 는 그대로). */
export const fileUrl = (u: string | null | undefined) => (u ? (u.startsWith('/') ? serverRoot() + u : u) : null)

let meVersion = 0
const meListeners = new Set<() => void>()
/** 내 정보가 바뀔 때 부를 구독자를 등록하고 해지 함수를 돌려준다. */
const subscribeMe = (l: () => void) => {
  meListeners.add(l)
  return () => {
    meListeners.delete(l)
  }
}
/** 내 정보 바뀜 신호 번호를 구독해 바뀌면 다시 그리게 한다. */
const useMeVersion = () => useSyncExternalStore(subscribeMe, () => meVersion)
let mockMyPhoto: string | null = null
/** 목업 모드에서 바꾼 내 사진 주소를 돌려준다. */
export const mockMyPhotoUrl = () => mockMyPhoto

/**
 * 내 프로필 사진이 바뀌었을 때 부른다(미리 보기 · 올린 뒤 주소 · 실패하면 이전 주소).
 * 한 번만 부른 내 정보와 이름→사진 표도 고쳐 사이드바 사진이 곧바로 바뀐다.
 */
export function setMyPhoto(url: string | null) {
  mockMyPhoto = url
  if (meOnce) meOnce = meOnce.then((m) => ({ ...m, photoUrl: url }))
  if (book && book.myName) book.photos.set(book.myName, fileUrl(url))
  meVersion++
  meListeners.forEach((l) => l())
}

/** 이름 → 사진 표. 이름만 가진 자리(작업 · 댓글 · 회의록)의 Avatar 가 여기서 사진을 찾고, 같은 이름이 둘 이상이면 사진을 쓰지 않는다. */
type PhotoBook = { mode: string; photos: Map<string, string | null>; myName: string | null }
let book: PhotoBook | null = null
let bookLoading: Promise<void> | null = null
let bookFailedAt = 0

/** 구성원 목록으로 이름 → 사진 표를 만든다(같은 이름이 여럿이면 null). */
function makeBook(mode: string, list: { name: string; photoUrl?: string | null }[], myName: string | null): PhotoBook {
  const photos = new Map<string, string | null>()
  for (const m of list) photos.set(m.name, photos.has(m.name) ? null : fileUrl(m.photoUrl))
  return { mode, photos, myName }
}

/** 구성원 목록(재실 + 졸업생)을 한 번 받아 이름 → 사진 표를 채운다. 실패하면 1분 동안 다시 부르지 않는다. */
function loadBook(mode: string) {
  if (bookLoading || Date.now() - bookFailedAt < 60_000) return
  bookLoading = (async () => {
    if (mode !== 'live') {
      const me = mockMembers.find((m) => m.memberId === ME_ID)
      const list = mockMembers.map((m) => (m.memberId === ME_ID && mockMyPhoto ? { ...m, photoUrl: mockMyPhoto } : m))
      book = makeBook(mode, list, me?.name ?? null)
    } else {
      const [active, alumni, me] = await Promise.all([listGroup('ACTIVE')(), listGroup('ALUMNI')(), fetchMeOnce()])
      const list = [...active.items, ...alumni.items].map((m) => (m.memberId === me.memberId ? { ...m, photoUrl: me.photoUrl } : m))
      book = makeBook(mode, list, me.name)
    }
  })()
    .catch(() => {
      bookFailedAt = Date.now()
    })
    .finally(() => {
      bookLoading = null
      meVersion++
      meListeners.forEach((l) => l())
    })
}

/** 이 이름의 사진 주소를 돌려준다(없거나 같은 이름이 여럿이면 null). 처음 부를 때 구성원 목록을 받는다. */
export function usePhotoOf(name: string | undefined): string | null {
  useMeVersion()
  const mode = getDataMode()
  if (!name || !mode) return null
  if (!book || book.mode !== mode) {
    loadBook(mode)
    return null
  }
  return book.photos.get(name) ?? null
}

/** 구성원 목록 한 줄 응답(2-1). phone 은 공개했거나 볼 권한이 있을 때만 오고, 아니면 phoneHidden 이다. */
export type MemberListItem = {
  memberId: number
  name: string
  memberType: MemberTypeCode
  status: MemberStatusCode
  photoUrl: string | null
  studentNumber: string
  loginId: string
  intro: string | null
  joinedOn: string
  leftOn: string | null
  email: string | null
  phone?: string | null
  phoneHidden?: boolean
}
/** 구성원 목록 응답(2-1). disabled · locked 개수는 member-manage 만 받는다. */
export type MembersResponse = {
  counts: { active: number; onLeave: number; alumni: number; disabled?: number; locked?: number }
  page: PageResponse<MemberListItem>
}

/** 내 정보 응답(1-1). */
export type MeDto = {
  memberId: number
  studentNumber: string
  loginId: string
  name: string
  roles: string[]
  passwordChangeRequired: boolean
  memberType: MemberTypeCode
  status: MemberStatusCode
  joinedOn: string
  email: string | null
  phone: string | null
  phonePublic: boolean
  intro: string | null
  photoUrl: string | null
}

/** GitHub 계정 연결 응답(G-3). 연결하지 않았으면 null 이다. */
type GithubAccount = { memberId: number; githubLogin: string } | null
/** 프로젝트 목록 응답(P-1). myRole 은 보는 사람의 역할이다. */
type ProjectList = {
  categoryCounts: Record<string, number>
  page: PageResponse<{ projectKey: string; name: string; categoryName: string; myRole: string }>
}

/** 구성원 목록 응답 한 줄을 화면용 구성원으로 바꾼다. */
const toMember = (x: MemberListItem): Member => ({
  memberId: x.memberId,
  memberNo: x.studentNumber,
  name: x.name,
  memberType: x.memberType,
  status: x.status === 'GRADUATED' || x.status === 'LEFT' ? 'GRADUATED' : 'ACTIVE',
  intro: x.intro ?? '',
  email: x.email,
  phone: x.phone ?? null,
  phonePublic: !x.phoneHidden,
  joinedAt: dotDate(x.joinedOn),
  graduatedAt: x.leftOn ? dotDate(x.leftOn) : undefined,
  githubLogin: null,
  photoUrl: fileUrl(x.photoUrl),
  roles: [],
  projects: [],
})

/** 내 정보를 불러온다(1-1). */
export const fetchMe = () => api<MeDto>('/members/me')

let meOnce: Promise<MeDto> | null = null
/** 같은 페이지 안에서는 내 정보를 한 번만 부른다(실패하면 다음에 다시 부른다). */
const fetchMeOnce = () => {
  if (!meOnce) meOnce = fetchMe().catch((e) => {
    meOnce = null
    throw e
  })
  return meOnce
}

/** 구성원 화면 데이터: 재실 + 졸업생 목록과 탭 숫자, 내 ID. */
export type MemberDirectory = { members: Member[]; activeCount: number; alumniCount: number; meId: number }

/** 그 그룹(재실 · 졸업) 구성원을 모든 페이지 받아 오는 함수를 만든다. */
const listGroup = (group: 'ACTIVE' | 'ALUMNI') => async () => {
  let counts: MembersResponse['counts'] | undefined
  const items = await fetchAllPages(async (page) => {
    const res = await api<MembersResponse>('/members', { query: { group, page, size: MAX_PAGE_SIZE } })
    counts = res.counts
    return res.page
  })
  return { items, counts: counts! }
}

/** 구성원 화면의 재실 + 졸업생 목록과 탭 숫자를 불러온다. */
export function useMemberDirectory() {
  const v = useMeVersion()
  return useResource<MemberDirectory>(
    ['members', v],
    () => ({
      members: mockMembers.map((m) => (m.memberId === ME_ID && mockMyPhoto ? { ...m, photoUrl: mockMyPhoto } : m)),
      activeCount: mockMembers.filter((m) => m.status === 'ACTIVE').length,
      alumniCount: GRADUATE_TOTAL,
      meId: ME_ID,
    }),
    async () => {
      const [active, alumni, me] = await Promise.all([listGroup('ACTIVE')(), listGroup('ALUMNI')(), fetchMeOnce()])
      return {
        members: [...active.items, ...alumni.items].map(toMember).map((m) => (m.memberId === me.memberId ? { ...m, photoUrl: fileUrl(me.photoUrl) } : m)),
        activeCount: active.counts.active,
        alumniCount: active.counts.alumni,
        meId: me.memberId,
      }
    },
  )
}

const PROJECT_ROLE_NAME: Record<string, string> = { MANAGER: '프로젝트 관리자', MEMBER: '참여자' }

/** 구성원 카드 오른쪽의 참여 프로젝트 · GitHub 계정을 불러온다(목업이면 목업 구성원 값 그대로). */
export function useMemberExtras(member: Member | undefined) {
  return useResource<Pick<Member, 'projects' | 'githubLogin'>>(
    ['member-extras', member?.memberId],
    () => ({ projects: member?.projects ?? [], githubLogin: member?.githubLogin ?? null }),
    async () => {
      if (!member) return { projects: [], githubLogin: null }
      const [projects, github, me] = await Promise.all([
        api<ProjectList>('/projects', { query: { memberId: member.memberId, size: 50 } }),
        api<GithubAccount>(`/github/accounts/${member.memberId}`),
        fetchMeOnce(),
      ])
      const isMe = me.memberId === member.memberId
      return {
        projects: projects.page.content.map((p) => ({
          name: p.name,
          role: isMe ? (PROJECT_ROLE_NAME[p.myRole] ?? '참여') : '참여',
          category: p.categoryName,
        })),
        githubLogin: github?.githubLogin ?? null,
      }
    },
  )
}

/** 로그인한 나(사이드바 · 관리 메뉴용). roles 가 null 이면 목업이라 역할을 따지지 않는다. */
export type MeBrief = { name: string; memberType: MemberTypeCode; status: MemberStatusCode; loginId: string; roles: string[] | null; photoUrl: string | null }
/** 로그인한 내 정보를 불러온다. 목업이면 목업의 나를 돌려준다. */
export function useMe() {
  const v = useMeVersion()
  return useResource<MeBrief | null>(
    ['me', v],
    () => {
      const m = mockMembers.find((x) => x.memberId === ME_ID)
      return m ? { name: m.name, memberType: m.memberType, status: 'ACTIVE', loginId: 'minseo', roles: null, photoUrl: mockMyPhoto } : null
    },
    async () => {
      const me = await fetchMeOnce()
      return { name: me.name, memberType: me.memberType, status: me.status, loginId: me.loginId, roles: me.roles ?? [], photoUrl: fileUrl(me.photoUrl) }
    },
  )
}

/** SSO 연동 서비스 이름을 찾는다(client_id → 이름). 모르는 client_id 는 그대로 돌려준다. */
export async function fetchSsoAppName(clientId: string) {
  const apps = await api<{ code: string; name: string }[]>('/sso/apps', { query: { all: true } })
  return apps.find((a) => a.code === clientId)?.name ?? clientId
}
