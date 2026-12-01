// @jemin6372 @gaeul2854
/** 공통 페이지 응답(PageResponse). page 는 0 부터 센다. */
export type PageResponse<T> = {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  hasNext: boolean
}

/** 구성원 종류(백엔드 MemberType). */
export type MemberTypeCode = 'PROFESSOR' | 'STUDENT' | 'INTERN'
/** 구성원 상태(백엔드 MemberStatus). */
export type MemberStatusCode = 'ACTIVE' | 'ON_LEAVE' | 'GRADUATED' | 'LEFT'

/** 구성원 참조 응답(MemberRefResponse). */
export type MemberRef = {
  memberId: number
  name: string
  memberType: MemberTypeCode
  status: MemberStatusCode
  photoUrl: string | null
}

/** 작업 참조 응답. */
export type TaskRef = { taskKey: string; title: string; status: string }

export const MAX_PAGE_SIZE = 100

/** 페이지를 끝까지 이어 받아 항목을 모은다(화면이 전체를 한 번에 그릴 때). maxPages 에서 멈춘다. */
export async function fetchAllPages<T>(fetchPage: (page: number) => Promise<PageResponse<T>>, maxPages = 10): Promise<T[]> {
  const all: T[] = []
  for (let page = 0; page < maxPages; page++) {
    const res = await fetchPage(page)
    all.push(...res.content)
    if (!res.hasNext) break
  }
  return all
}

/** { 덧붙인 값, page } 로 감싸 오는 응답의 페이지를 끝까지 이어 받아 첫 응답과 모든 항목을 돌려준다(ERP-P32 의 예외). */
export async function fetchEveryPage<R, T>(
  fetchPage: (page: number) => Promise<R>,
  pageOf: (response: R) => PageResponse<T>,
  maxPages = 10,
): Promise<{ first: R; content: T[] }> {
  const first = await fetchPage(0)
  const content = [...pageOf(first).content]
  for (let page = 1, more = pageOf(first).hasNext; more && page < maxPages; page++) {
    const next = pageOf(await fetchPage(page))
    content.push(...next.content)
    more = next.hasNext
  }
  return { first, content }
}

/** 날짜나 ISO 시각을 '2026.11.17' 로 바꾼다. */
export const dotDate = (d: string | null | undefined) => (d ? d.slice(0, 10).replace(/-/g, '.') : '')

/** ISO 시각을 '방금' · 'N분 전' · 'N시간 전' · '어제' · 'M/D' 로 바꾼다. */
export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  const min = Math.round((now - t) / 60000)
  if (min < 1) return '방금'
  if (min < 60) return `${min}분 전`
  const h = Math.round(min / 60)
  if (h < 24) return `${h}시간 전`
  if (h < 48) return '어제'
  const d = new Date(t)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
