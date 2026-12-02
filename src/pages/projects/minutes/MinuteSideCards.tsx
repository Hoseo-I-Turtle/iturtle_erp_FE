import { ClipboardList, Clock } from 'lucide-react'
import { Avatar, Card, ListItem, SectionHead } from '../../../components/ui'
import type { MinuteList, MinuteView } from '../../../api/content'
import s from '../MinutesPage.module.css'

// @jemin6372
/**
 * 회의록 수정 이력을 카드 목록으로 보여 준다.
 * 회의록 화면 옆 칸이 쓴다.
 */
export function HistoryCard({ history }: { history: MinuteView['history'] }) {
  return (
    <Card>
      <SectionHead icon={Clock} title="수정 이력" />
      {history.map((h) => (
        <ListItem
          key={h.who + h.ago + h.what}
          plain
          leading={<Avatar name={h.who} size={26} />}
          title={<small className={s.histWho}>{h.who}</small>}
          meta={`${h.ago} · ${h.what}`}
          trailing={<button type="button" className={s.view}>보기</button>}
        />
      ))}
    </Card>
  )
}

/** 다른 회의록 카드가 받는 프로젝트 키 · 회의록 목록 · 열기 동작이다. */
type OthersProps = {
  projectKey: string
  others: MinuteList['others']
  onOpen: (id: number) => void
}

/**
 * 같은 프로젝트의 다른 회의록을 카드로 나열하고 누르면 그 회의록을 연다.
 * 회의록 화면 옆 칸이 쓴다.
 */
export function OtherMinutesCard({ projectKey, others, onOpen }: OthersProps) {
  return (
    <Card>
      <SectionHead icon={ClipboardList} title="다른 회의록" link={{ to: `/projects/${projectKey}/minutes`, label: '전체' }} />
      {others.map((o, i) => (
        <ListItem key={`${o.id}-${i}`} plain onClick={o.id ? () => onOpen(o.id) : undefined} title={o.title} meta={o.meta} />
      ))}
    </Card>
  )
}
