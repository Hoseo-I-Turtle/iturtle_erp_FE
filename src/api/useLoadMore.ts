import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { ApiError } from './client'
import type { Resource } from './useResource'

// @gaeul2854
/** 무한 스크롤 상태(다음 페이지 유무 · 불러오는 중 · 오류 · 더 불러오기). */
export type LoadMoreState = {
  hasNext: boolean
  loadingMore: boolean
  error: string | null
  loadMore: () => void
}

/**
 * 무한 스크롤 목록의 다음 페이지를 불러와 리소스 데이터에 이어 붙인다.
 * 부르는 사이 목록이 처음부터 다시 불려 왔으면 붙이지 않는다.
 */
export function useLoadMore<T>(resource: Resource<T>, hasNext: boolean | undefined, more: (data: T) => Promise<(current: T) => T>): LoadMoreState {
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)
  const moreRef = useRef(more)
  useLayoutEffect(() => {
    moreRef.current = more
  })

  const { data, setData } = resource
  const loadMore = useCallback(() => {
    if (data === undefined || !hasNext || busy.current) return
    busy.current = true
    setLoadingMore(true)
    setError(null)
    moreRef
      .current(data)
      .then((merge) => setData(merge))
      .catch((e) => setError(e instanceof ApiError ? e.message : '다음 목록을 불러오지 못했어요.'))
      .finally(() => {
        busy.current = false
        setLoadingMore(false)
      })
  }, [data, hasNext, setData])

  return { hasNext: !!hasNext, loadingMore, error, loadMore }
}

/** 무한 스크롤 목록이 어디까지 받았는지(page · hasNext). */
export type Paged = { page: number; hasNext: boolean }
/** 페이지 응답에서 page · hasNext 만 뽑는다. */
export const pagedOf = (p: { page: number; hasNext: boolean }): Paged => ({ page: p.page, hasNext: p.hasNext })
export const NOT_PAGED: Paged = { page: 0, hasNext: false }

/** 다음 페이지를 받은 뒤 최신 데이터에 이어 붙이는 함수를 만든다. 그 사이 page 가 달라졌으면 붙이지 않는다. */
export const mergeNext =
  <T extends Paged>(from: T, merge: (current: T) => T) =>
  (current: T): T =>
    current.page === from.page ? merge(current) : current

/** 기존 목록 뒤에 새 항목을 붙이되 이미 있는 id 는 거른다(새 글이 들어와 한 칸씩 밀린 경우). */
export function appendUnique<T>(prev: T[], next: T[], id: (item: T) => string | number): T[] {
  const seen = new Set(prev.map(id))
  return [...prev, ...next.filter((item) => !seen.has(id(item)))]
}
