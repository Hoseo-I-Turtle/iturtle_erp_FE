import type { PollView } from '../../../api/communication'
import s from '../SchedulePollPage.module.css'

// @jemin6372
/**
 * 가능 시간 표 맨 위의 날짜 줄을 그린다.
 * 내 응답 표와 전체 결과 표가 쓴다.
 */
export function DateRow({ days }: { days: PollView['days'] }) {
  return (
    <div className={s.row}>
      <span className={s.time} />
      {days.map((d) => (
        <span key={d.key} className={s.date}>
          {d.label}
        </span>
      ))}
    </div>
  )
}
