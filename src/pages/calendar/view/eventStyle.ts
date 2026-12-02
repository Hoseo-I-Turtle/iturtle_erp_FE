import { KIND_META, LAYER_META, type CalEvent } from '../../../mocks/calendar'

// @jemin6372
/**
 * 일정 칩의 배경 · 글자색을 정한다. 공용 일정과 생일은 종류 색, 나머지는 층 색을 쓴다.
 * 월 · 주 표(MonthGrid)가 쓴다.
 */
export function chipStyle(e: CalEvent) {
  if (e.layer === 'public' || e.kind === 'birthday') {
    const c = KIND_META[e.kind].color
    return { background: `color-mix(in srgb, ${c} 16%, transparent)`, color: c }
  }
  if (e.layer === 'personal') return { background: 'rgba(128,170,211,0.35)', color: 'var(--brand-500)' }
  if (e.layer === 'member') return { background: '#eef2f6', color: 'var(--text-disabled)' }
  return { background: '#eef2f6', color: 'var(--text-muted)' }
}
/** 일정 줄 왼쪽 막대 색을 정한다. 공용 일정과 생일은 종류 색, 나머지는 층 색이다. */
export function barColor(e: CalEvent) {
  return e.layer === 'public' || e.kind === 'birthday' ? KIND_META[e.kind].color : LAYER_META[e.layer].color
}
/** 일정 줄 아래에 보일 시간 · 층 · 장소 · 참석 인원 · 메모를 ' · ' 로 이어 돌려준다. */
export function eventMeta(e: CalEvent) {
  return [
    e.time ?? '하루 종일',
    LAYER_META[e.layer].short,
    e.place,
    e.attendees && `참석 ${e.attendees}명`,
    e.note,
  ]
    .filter(Boolean)
    .join(' · ')
}
