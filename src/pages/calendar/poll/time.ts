// @jemin6372
/**
 * 시간 단위 숫자를 'HH:mm' 으로 바꾼다 (10.5 → 10:30).
 * 모임 날짜 정하기 화면과 그 표 · 카드들이 쓴다.
 */
export const pad = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`

/**
 * 추천 시간대 하나(날 · 시작 · 칸들 · 되는 사람 수 · 안 되는 사람)다.
 * 모임 날짜 정하기 화면과 추천 카드가 쓴다.
 */
export type PollWindow = { day: number; start: number; keys: string[]; count: number; missing: string[] }

/**
 * 응답한 사람 한 명이다. 칠한 칸을 Set 으로도 들고 있다.
 * 전체 결과 표(ResultGrid)가 쓴다.
 */
export type PollPerson = { name: string; role: string; availability: string[]; set: Set<string> }
