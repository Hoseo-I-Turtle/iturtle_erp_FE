import { Calendar, Clock, FileText, MapPin, Pencil, TriangleAlert } from 'lucide-react'
import { Avatar, Button, Chip, Note } from '../../../components/ui'
import type { Minute } from '../../../mocks/minutes'
import s from '../MinutesPage.module.css'

// @jemin6372
/** 회의록 머리가 받는 회의록 · 수정 권한 · 오류 · 수정 동작이다. */
type Props = {
  m: Minute
  canEdit: boolean
  error: string | null
  onEdit: () => void
}

/**
 * 회의록 제목 · 수정 버튼 · 일시 · 장소 · 연결 일정 · 참석/불참자를 그린다.
 * 회의록 화면이 쓰고, 수정 버튼은 쓰기 화면으로 넘긴다.
 */
export function MinuteHeader({ m, canEdit, error, onEdit }: Props) {
  return (
    <>
      <div className={s.titleRow}>
        <h2>{m.title}</h2>
        {canEdit && (
          <Button variant="secondary" icon={Pencil} onClick={onEdit}>
            수정
          </Button>
        )}
      </div>
      {error && (
        <Note icon={TriangleAlert} tone="warning">
          {error}
        </Note>
      )}
      <div className={s.chips}>
        <Chip tone="tint" icon={Clock}>
          {m.when}
        </Chip>
        <Chip tone="tint" icon={MapPin}>
          {m.place}
        </Chip>
        <Chip tone="tint" icon={Calendar}>
          {m.event}
        </Chip>
        <span className={s.template}>
          <FileText size={14} /> {m.template}
        </span>
      </div>
      <div className={s.people}>
        <span className={s.peopleLabel}>참석</span>
        {m.attendees.map((n) => (
          <span key={n} className={s.person}>
            <Avatar name={n} size={20} /> {n}
          </span>
        ))}
        {m.absent.length > 0 && <span className={s.peopleLabel}>불참</span>}
        {m.absent.map((n) => (
          <span key={n} className={`${s.person} ${s.absent}`}>
            <Avatar name={n} size={20} /> {n}
          </span>
        ))}
      </div>
    </>
  )
}
