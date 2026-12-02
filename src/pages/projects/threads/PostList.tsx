import type { ReactNode } from 'react'
import { ChevronDown, MessageCircle, Paperclip, Pin, Share2 } from 'lucide-react'
import { Avatar } from '../../../components/ui'
import type { ThreadPostView } from '../../../api/content'
import s from '../ThreadPage.module.css'

// @jemin6372 @gaeul2854
/** 글 본문에서 코드 블록을 빼고 앞뒤 공백을 다듬어 목록 미리보기 글로 쓴다. */
const firstLine = (p: ThreadPostView) => p.body.replace(/```[\s\S]*?```/g, '').trim()

/** 글 목록이 받는 전체 수 · 글 · 고정 글만 보기 토글 · 고른 글 · 목록 끝에 붙일 표시다. */
type Props = {
  total: number
  posts: ThreadPostView[]
  pinnedOnly: boolean
  onTogglePinnedOnly: () => void
  selectedId: number | undefined
  onSelect: (postId: number) => void
  footer?: ReactNode
}

/**
 * 스레드 글 목록을 그리고 고정 글만 보기를 켜고 끄며, 누른 글을 고른다.
 * 스레드 화면이 쓴다.
 */
export function PostList({ total, posts, pinnedOnly, onTogglePinnedOnly, selectedId, onSelect, footer }: Props) {
  return (
    <>
          <div className={s.allHead}>
            <h2>
              전체 글 <span>{total}</span>
            </h2>
            <button
              type="button"
              className={pinnedOnly ? `${s.pill} ${s.pillOn}` : s.pill}
              onClick={onTogglePinnedOnly}
            >
              <Pin size={14} /> 고정 글만 보기
            </button>
            <span className={s.pill}>
              최근 답글 순 <ChevronDown size={14} />
            </span>
          </div>

          {posts.map((p) => (
            <button
              key={p.postId}
              type="button"
              className={p.postId === selectedId ? `${s.post} ${s.postOn}` : s.post}
              onClick={() => onSelect(p.postId)}
            >
              <span className={s.postHead}>
                <Avatar name={p.author} size={26} />
                <strong>{p.author}</strong>
                <small>{p.ago}</small>
              </span>
              {p.title && <span className={s.postTitle}>{p.title}</span>}
              <span className={s.postBody}>{firstLine(p)}</span>
              <span className={s.postMeta}>
                <span>
                  <MessageCircle size={14} /> 답글 {p.replyCount}
                </span>
                {p.body.includes('```mermaid') && (
                  <span>
                    <Share2 size={14} /> 다이어그램
                  </span>
                )}
                {p.attachments.length > 0 && (
                  <span>
                    <Paperclip size={14} /> 첨부 {p.attachments.length}
                  </span>
                )}
              </span>
            </button>
          ))}
          {footer}
    </>
  )
}
