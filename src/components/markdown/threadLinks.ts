const PATH = String.raw`(?:https?:\/\/[^\s/()<>\]]+)?\/projects\/([A-Z][A-Z0-9]{1,9})\/threads\/(\d{1,18})`
export const THREAD_LINK = new RegExp(String.raw`\[[^\]]*\]\(${PATH}\)|${PATH}(?!\d)`, 'g')
export const FENCE = /^\s*(```|~~~)/
// @jemin6372
/** 스레드 링크 열쇠 "KEY/12" 를 만든다(embeds 의 열쇠와 같다). */
export const threadKey = (projectKey: string, threadId: number) => `${projectKey}/${threadId}`
/** THREAD_LINK 정규식 결과에서 스레드 열쇠를 뽑는다([제목](주소) 면 1 · 2번, 맨 주소면 3 · 4번 묶음). */
export const keyOfMatch = (m: RegExpMatchArray) => threadKey(m[1] ?? m[3], Number(m[2] ?? m[4]))
/** 본문(코드 블록 밖)에 링크한 스레드 열쇠들을 모은다. */
export function threadKeysIn(source: string): Set<string> {
  const keys = new Set<string>()
  let fence = false
  for (const line of source.split('\n')) {
    if (FENCE.test(line)) fence = !fence
    if (!fence) for (const m of line.matchAll(THREAD_LINK)) keys.add(keyOfMatch(m))
  }
  return keys
}
/** 카드 미리 보기용으로 Markdown 기호(제목 · 표 · 굵게 · 코드 · 인용 · 구분선)를 걷어 낸 글을 만든다. */
export const plainExcerpt = (text: string) =>
  text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(^|\s)#{1,6}\s/g, '$1')
    .replace(/\|?\s*-{3,}\s*(\|\s*-{3,}\s*)*\|?/g, ' ')
    .replace(/[|*`>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
