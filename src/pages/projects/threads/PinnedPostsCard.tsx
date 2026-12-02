import { ChevronRight, GripVertical, Pin } from 'lucide-react'
import { Card, Chip, Empty } from '../../../components/ui'
import type { ThreadPostView } from '../../../api/content'
import s from '../ThreadPage.module.css'

// @jemin6372
/** 고정 글 카드가 받는 고정 글 목록 · 보일 개수 · 고른 글 · 고르기와 끌어 옮기기 동작이다. */
type Props = {
  pinned: ThreadPostView[]
  limit: number
  selectedId: number | undefined
  onSelect: (postId: number) => void
  onDragStart: (postId: number) => void
  onDrop: (targetId: number) => void
  onDragEnd: () => void
}

/**
 * 고정한 글을 카드로 나열하고 끌어서 순서를 바꾸게 한다.
 * 스레드 화면이 쓴다.
 */
export function PinnedPostsCard({ pinned, limit, selectedId, onSelect, onDragStart, onDrop, onDragEnd }: Props) {
  return (
    <Card className={s.pinnedCard}>
      <div className={s.pinnedHead}>
        <Pin size={18} className={s.pinIcon} />
        <h2>고정 글</h2>
        <Chip tone="warning">
          {pinned.length} / {limit}
        </Chip>
        <span className={s.hint}>끌어서 순서 바꾸기</span>
      </div>
      {pinned.length === 0 && <Empty>고정된 글이 없어요.</Empty>}
      {pinned.map((p) => (
        <button
          key={p.postId}
          type="button"
          draggable
          onDragStart={() => onDragStart(p.postId)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => onDrop(p.postId)}
          onDragEnd={onDragEnd}
          className={p.postId === selectedId ? `${s.pinned} ${s.pinnedOn}` : s.pinned}
          onClick={() => onSelect(p.postId)}
        >
          <GripVertical size={16} className={s.grip} />
          <span className={s.pinnedText}>
            <strong>{p.title}</strong>
            <small>
              {p.author} · {p.ago} · 답글 {p.replyCount}
            </small>
          </span>
          <ChevronRight size={16} />
        </button>
      ))}
    </Card>
  )
}
