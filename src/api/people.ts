import { useEffect, useState } from 'react'
import { api } from './client'
import { fetchAllPages, MAX_PAGE_SIZE, type PageResponse } from './types'
import { getDataMode } from '../lib/dataMode'

// @jemin6372
/** 언급(@로그인ID)할 수 있는 사람 한 명. */
export type Person = { loginId: string; name: string; memberType: string }

export const MENTION_RE = /(^|[^A-Za-z0-9._-])@([a-z][a-z0-9._-]{3,29})/g

const MOCK_PEOPLE: Person[] = [
  { loginId: 'minseo', name: '김민서', memberType: 'STUDENT' },
  { loginId: 'jihoon', name: '박지훈', memberType: 'STUDENT' },
  { loginId: 'hyunwoo', name: '최현우', memberType: 'STUDENT' },
  { loginId: 'jeonghoon', name: '이정훈', memberType: 'STUDENT' },
  { loginId: 'yujin', name: '한유진', memberType: 'INTERN' },
]

/** GET /members 응답 한 줄 중 언급에 필요한 칸. */
type MemberRow = { loginId: string; name: string; memberType: string }

let cache: Person[] | null = null
let loading: Promise<Person[]> | null = null
/** 재실 · 졸업 구성원을 모두 받아 캐시에 담는다. 화면에 Markdown 이 여러 개여도 페이지당 한 번만 요청한다. */
function load() {
  if (!loading) {
    loading = Promise.all(
      (['ACTIVE', 'ALUMNI'] as const).map((group) =>
        fetchAllPages((page) =>
          api<{ page: PageResponse<MemberRow> }>('/members', { query: { group, page, size: MAX_PAGE_SIZE } }).then((r) => r.page),
        ),
      ),
    )
      .then(([active, alumni]) => (cache = [...active, ...alumni].map((m) => ({ loginId: m.loginId, name: m.name, memberType: m.memberType }))))
      .catch((e: unknown) => {
        loading = null
        throw e
      })
  }
  return loading
}

/** 언급할 수 있는 사람(재실 · 휴학 · 졸업)을 돌려준다. 못 받으면 빈 목록이라 @아이디가 그대로 보인다. */
export function usePeople(): Person[] {
  const live = getDataMode() === 'live'
  const [people, setPeople] = useState<Person[]>(() => (live ? (cache ?? []) : MOCK_PEOPLE))
  useEffect(() => {
    if (!live || cache) return
    let alive = true
    load()
      .then((p) => alive && setPeople(p))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [live])
  return people
}
