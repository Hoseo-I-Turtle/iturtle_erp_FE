export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

// @gaeul2854
/** Date 를 로컬 시간 기준 'YYYY-MM-DD' 로 바꾼다. */
export function ymd(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/** 'YYYY-MM-DD' 를 로컬 자정 Date 로 바꾼다. */
export function parseYmd(s: string) {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** 날짜에 n 일을 더한 새 Date 를 만든다. */
export function addDays(d: Date, n: number) {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

/** 그 달 달력에 표시할 주(일요일 시작) 목록을 만든다. */
export function monthWeeks(year: number, month: number): Date[][] {
  const first = new Date(year, month, 1)
  const last = new Date(year, month + 1, 0)
  let cur = addDays(first, -first.getDay())
  const weeks: Date[][] = []
  while (cur <= last) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(cur, i)))
    cur = addDays(cur, 7)
  }
  return weeks
}

/** 날짜를 '11월 19일 (수)' 로 바꾼다. */
export function formatLongDay(d: Date) {
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`
}

/** 날짜를 '11/19(수)' 로 바꾼다. */
export function formatShortDay(d: Date) {
  return `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAYS[d.getDay()]})`
}
