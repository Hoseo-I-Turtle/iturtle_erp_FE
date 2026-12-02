import { api } from './client'
import { useResource } from './useResource'
import { getProject } from './projects'

const enc = encodeURIComponent

export const MAX_TAGS = 5
export const MAX_TAG_LENGTH = 20

// @jemin6372
/** 프로젝트에서 쓰이는 태그 하나와 그 태그를 단 참여자 수. */
export type TagCount = { tag: string; memberCount: number }

const mockTags = new Map<string, string[]>([
  ['김민서', ['기획', '백엔드']],
  ['박지훈', ['백엔드']],
  ['최현우', ['프론트']],
  ['이정훈', ['프론트 테스트']],
  ['한유진', ['디자인']],
])
/** 목업 모드에서 그 이름의 참여자가 단 태그를 돌려준다(없으면 빈 목록). */
export const mockTagsOf = (name: string) => mockTags.get(name) ?? []
/** 목업 모드에서 그 이름의 태그 목록을 바꾼다(새로 고침하면 처음으로 돌아간다). */
export const setMockTags = (name: string, tags: string[]) => mockTags.set(name, tags)

/** 서버와 같은 규칙으로 태그를 정리한다: 앞뒤 공백과 앞의 # 를 떼고, 빈 것과 대소문자만 다른 중복은 버린다. */
export function normalizeTags(raw: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const r of raw) {
    const t = r.trim().replace(/^#+\s*/, '').trim()
    if (!t || seen.has(t.toLowerCase())) continue
    seen.add(t.toLowerCase())
    out.push(t)
  }
  return out
}

/** PUT 으로 그 참여자가 맡은 일 태그를 통째로 바꾼다. */
export const setMemberTags = (key: string, memberId: number, tags: string[]) =>
  api<{ tags: string[] }>(`/projects/${enc(key)}/members/${memberId}/tags`, { method: 'PUT', body: { tags } })

/** 자동 완성용으로 그 프로젝트의 지금 참여자가 쓰는 태그를 많이 쓴 순으로 불러온다. */
export function useTagSuggestions(key: string | undefined) {
  return useResource<TagCount[]>(
    ['member-tags', key],
    () => {
      const counts = new Map<string, number>()
      mockTags.forEach((tags) => tags.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1)))
      return [...counts.entries()].map(([tag, memberCount]) => ({ tag, memberCount })).sort((a, b) => b.memberCount - a.memberCount)
    },
    () => api<TagCount[]>(`/projects/${enc(key ?? '')}/member-tags`),
  )
}

/** 구성원 ID → 맡은 일 태그 표를 불러온다. 참여자 목록을 따로 받지 않는 회의록 · 주간 보고 화면이 쓴다. */
export function useMemberTagMap(key: string | undefined) {
  return useResource<Map<number, string[]>>(
    ['member-tag-map', key],
    () => new Map(),
    async () => {
      const d = await getProject(key ?? '')
      return new Map(d.members.map((m) => [m.member.memberId, m.tags ?? []]))
    },
  )
}

/** 화면에 보일 태그를 고른다: 실서버 표가 있으면 ID 로, 없으면 목업에서 이름으로 찾는다. */
export const tagsFor = (map: Map<number, string[]> | undefined, memberId: number, name: string) =>
  map && map.size > 0 ? (map.get(memberId) ?? []) : mockTagsOf(name)
