import { useCallback, useState } from 'react'
import { api, ApiError } from './client'
import { ago, type MemberRef, type PageResponse } from './types'
import { useResource, type Resource } from './useResource'

// @jemin6372 @gaeul2854
/** 댓글을 달 수 있는 대상 종류(CM-1 targetType). 공용 댓글 스레드(CommentThread)가 대상마다 넘긴다. */
export type CommentTargetType = 'NOTICE' | 'DOCUMENT' | 'TASK' | 'PROJECT_THREAD' | 'WEEKLY_REPORT' | 'PROJECT_POLICY'

/** 댓글 응답(CM-1). 답글은 원 댓글의 replies 에 담겨 온다. */
type CommentDto = {
  commentId: number
  parentId: number | null
  author: MemberRef
  body: string | null
  deleted: boolean
  createdAt: string
  editedAt: string | null
  replies?: CommentDto[]
  permissions?: { canEdit: boolean; canDelete: boolean }
}

/** 댓글 화면 한 줄. 답글은 원 댓글 바로 아래에 펼치고 reply 로 표시한다. CommentThread · SectionComments 가 그린다. */
export type CommentItem = {
  id: string
  commentId: number | null
  parentId: number | null
  author: string
  ago: string
  text: string
  deleted?: boolean
  reply?: boolean
  canEdit?: boolean
  canDelete?: boolean
}

/** 댓글 응답을 화면 한 줄로 바꾼다. 지운 댓글은 안내 문구로 바꾸고 고치기 · 지우기를 막는다. */
const fromDto = (c: CommentDto, reply = false): CommentItem => ({
  id: String(c.commentId),
  commentId: c.commentId,
  parentId: c.parentId,
  author: c.author.name,
  ago: ago(c.createdAt) + (c.editedAt ? ' · 수정됨' : ''),
  text: c.deleted ? '삭제된 댓글입니다' : (c.body ?? ''),
  deleted: c.deleted,
  reply,
  canEdit: !c.deleted && !!c.permissions?.canEdit,
  canDelete: !c.deleted && !!c.permissions?.canDelete,
})

const COMMENT_PAGE_SIZE = 20
/** 한 페이지의 원 댓글과 그 답글을 화면 한 줄 목록으로 펼친다. */
const flat = (cs: CommentDto[]) => cs.flatMap((c) => [fromDto(c), ...(c.replies ?? []).map((r) => fromDto(r, true))])

/** 받은 댓글과 그중 가장 오래된 쪽의 page 번호. from 이 0 이면 맨 처음까지 다 받은 것이다. */
type LoadedComments = { items: CommentItem[]; from: number }

/** 아직 안 받은 앞쪽(더 오래된) 댓글 상태와 한 페이지 더 받는 함수. */
export type EarlierComments = { hasPrev: boolean; loading: boolean; error: string | null; loadPrev: () => void }
/** useComments 가 돌려주는 댓글 목록 Resource 에 앞쪽 댓글 더 보기(earlier)를 더한 모양. */
export type CommentsResource = Resource<CommentItem[]> & { earlier: EarlierComments }

/**
 * 대상의 댓글(CM-1)을 불러온다. 서버가 오래된 순으로만 주므로 최신 댓글이 바로 보이게 마지막 두 페이지를 먼저 받고,
 * 앞쪽은 earlier.loadPrev 로 한 페이지씩 앞에 붙인다(정책 ERP-P32). all 이면 끝까지 모두 받고, 목업 모드면 mock 을 쓴다.
 */
export function useComments(
  targetType: CommentTargetType,
  targetId: number | string | undefined,
  mock: () => CommentItem[],
  all = false,
): CommentsResource {
  const page = (n: number) => api<PageResponse<CommentDto>>('/comments', { query: { targetType, targetId, page: n, size: COMMENT_PAGE_SIZE } })
  const inner = useResource<LoadedComments>(
    ['comments', targetType, targetId, all],
    () => ({ items: mock(), from: 0 }),
    async () => {
      const first = await page(0)
      if (!first.hasNext) return { items: flat(first.content), from: 0 }
      const last = first.totalPages - 1
      const from = all ? 0 : Math.max(0, last - 1)
      const numbers = Array.from({ length: last - Math.max(1, from) + 1 }, (_, i) => Math.max(1, from) + i)
      const rest = await Promise.all(numbers.map(page))
      return { items: flat([...(from === 0 ? first.content : []), ...rest.flatMap((p) => p.content)]), from }
    },
  )

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { data, setData: setInner } = inner
  const from = data?.from ?? 0
  const loadPrev = useCallback(() => {
    if (from <= 0 || loading) return
    setLoading(true)
    setError(null)
    page(from - 1)
      .then((p) =>
        setInner((cur) => {
          if (cur.from !== from) return cur
          const seen = new Set(cur.items.map((c) => c.id))
          return { items: [...flat(p.content).filter((c) => !seen.has(c.id)), ...cur.items], from: from - 1 }
        }),
      )
      .catch((e) => setError(e instanceof ApiError ? e.message : '이전 댓글을 불러오지 못했어요.'))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- page 는 targetType · targetId 로만 정해진다
  }, [from, loading, setInner, targetType, targetId])

  const setData = useCallback((f: (prev: CommentItem[]) => CommentItem[]) => setInner((x) => ({ ...x, items: f(x.items) })), [setInner])
  return {
    data: data?.items,
    loading: inner.loading,
    error: inner.error,
    reload: inner.reload,
    setData,
    earlier: { hasPrev: from > 0, loading, error, loadPrev },
  }
}

/** 댓글이나 답글(parentId)을 쓰고(CM-2) 화면 한 줄로 돌려준다. */
export const postComment = (targetType: CommentTargetType, targetId: number, body: string, parentId: number | null = null) =>
  api<CommentDto>('/comments', { method: 'POST', body: { targetType, targetId, parentId, body, attachmentFileIds: [] } }).then((c) =>
    fromDto(c, parentId != null),
  )

/** 댓글 본문을 고치고(CM-3) 화면 한 줄로 돌려준다. */
export const editComment = (commentId: number, body: string, reply: boolean) =>
  api<CommentDto>(`/comments/${commentId}`, { method: 'PATCH', body: { body } }).then((c) => fromDto(c, reply))

/** 댓글을 지운다(CM-4). 답글이 있으면 "삭제된 댓글입니다"로 남는다. */
export const removeComment = (commentId: number) => api<void>(`/comments/${commentId}`, { method: 'DELETE' })
