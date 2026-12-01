import { useEffect, useRef } from 'react'
import type { LoadMoreState } from '../../api/useLoadMore'
import s from './LoadMore.module.css'

// @gaeul2854
/** 무한 스크롤 목록 맨 아래 표시. 화면에 들어오면 다음 페이지를 부르고, 실패하면 "다시 시도" 버튼을 보여 준다. */
export function LoadMore({ more }: { more: LoadMoreState }) {
  const ref = useRef<HTMLDivElement>(null)
  const { hasNext, loadingMore, error, loadMore } = more

  useEffect(() => {
    const el = ref.current
    if (!el || !hasNext || loadingMore || error) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMore()
      },
      { rootMargin: '300px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasNext, loadingMore, error, loadMore])

  if (!hasNext) return null
  return (
    <div ref={ref} className={s.more} aria-live="polite">
      {error ? (
        <>
          <span className={s.err}>{error}</span>
          <button type="button" className={s.retry} onClick={loadMore}>
            다시 시도
          </button>
        </>
      ) : (
        <span>불러오는 중…</span>
      )}
    </div>
  )
}
