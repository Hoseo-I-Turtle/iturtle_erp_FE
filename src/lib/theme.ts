import { useSyncExternalStore } from 'react'

// @gaeul2854
/** 테마 이름. */
export type ThemeId = 'default' | 'ocean' | 'christmas' | 'space' | 'dark'
/** 고르는 테마 값. 'auto' 는 기기 설정(밝게 · 어둡게)을 따라 기본 ↔ 다크로 바뀐다. */
export type ThemeChoice = ThemeId | 'auto'

export const OBJECT_SET_COUNT = 2

/** 테마 소개(이름 · 설명 · 색 · 오브젝트 묶음 · 로고 그림). */
export type ThemeInfo = {
  id: ThemeId
  name: string
  desc: string
  objectSets: string[]
  hasEffects: boolean
  hidden?: boolean
  darkPage?: boolean
  logoMark?: string
  preview: { sidebar: string; page: string; card: string; accent: string; text: string }
}

export const THEMES: ThemeInfo[] = [
  { id: 'default', name: '기본', desc: '남색 · 하늘색', objectSets: [], hasEffects: false, preview: { sidebar: '#1b3554', page: '#eef5fb', card: '#ffffff', accent: '#1b3554', text: '#000f22' } },
  { id: 'ocean', name: '바다', desc: '물빛 바탕 · 고래와 산호 · 방울', objectSets: ['고래 · 해파리 · 거북이 · 물고기 · 산호 · 해초 · 방울'], hasEffects: true, logoMark: '/brand/iturtle-mark-ocean.png', preview: { sidebar: '#0c4879', page: '#8fd0f4', card: '#e9f6fe', accent: '#04335e', text: '#04284a' } },
  {
    id: 'christmas',
    name: '크리스마스',
    desc: '빨강 바탕 · 초록 사이드바 · 크림색 카드 · 지팡이 사탕 테두리',
    objectSets: ['전구 줄 · 리본 · 선물 · 눈 · 반짝이'],
    hasEffects: true,
    darkPage: true,
    logoMark: '/brand/iturtle-mark-christmas.png',
    preview: { sidebar: '#022c1f', page: '#750d11', card: '#fdefe0', accent: '#0a5a3a', text: '#1f120d' },
  },
  {
    id: 'space',
    name: '우주',
    desc: '검은 밤하늘 · 보랏빛 글로우 · 로켓과 우주 거북이',
    objectSets: ['지구 · 성운 · 은하 · 혜성 · 로켓 · 망원경 · 거북이 · 반짝이는 별'],
    hasEffects: true,
    darkPage: true,
    logoMark: '/brand/iturtle-mark-space.png',
    preview: { sidebar: '#060509', page: '#07060c', card: '#0d0b14', accent: '#8b5cf6', text: '#ffffff' },
  },
  { id: 'dark', name: '다크', desc: '짙은 남색 바탕 · 꾸밈 없이 깔끔하게', objectSets: [], hasEffects: false, preview: { sidebar: '#070e18', page: '#0b1522', card: '#132235', accent: '#3b6ea8', text: '#eef4fb' } },
]

/** 테마 상태(고른 테마 · 켠 오브젝트 묶음 · 마우스 효과). */
export type ThemeState = {
  choice: ThemeChoice
  objects: boolean[]
  effects: boolean
}

const KEY = 'iturtle.theme'
const listeners = new Set<() => void>()
/** 기기가 어두운 화면을 원하는지 본다. */
const prefersDark = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
/** 기기에서 "움직임 줄이기" 를 켰는지 본다(켰으면 마우스 효과를 그리지 않는다). */
export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** 오브젝트 묶음을 모두 켠 목록을 만든다. */
const allOn = () => Array.from({ length: OBJECT_SET_COUNT }, () => true)

/** 저장한 테마 상태를 읽는다(없거나 깨졌으면 기본값). */
function read(): ThemeState {
  const base: ThemeState = { choice: 'default', objects: allOn(), effects: true }
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return base
    const v = raw.startsWith('{') ? (JSON.parse(raw) as Partial<ThemeState> & { decor?: boolean }) : { choice: raw as ThemeChoice }
    const choice = v.choice === 'auto' || THEMES.some((t) => t.id === v.choice) ? v.choice! : 'default'
    const objects = Array.isArray(v.objects) ? allOn().map((_, i) => v.objects![i] ?? true) : allOn().map(() => v.decor ?? true)
    return { choice, objects, effects: v.effects ?? true }
  } catch {
    return base
  }
}
let state: ThemeState = read()

/** 고른 값을 실제로 켤 테마로 바꾼다. */
export const resolveTheme = (c: ThemeChoice): ThemeId => (c === 'auto' ? (prefersDark() ? 'dark' : 'default') : c)

/** 지금 테마 · 오브젝트 · 마우스 효과 켜짐을 문서 루트 data 속성에 적어 화면에 적용한다. */
function apply() {
  const id = resolveTheme(state.choice)
  const root = document.documentElement
  if (id === 'default') delete root.dataset.theme
  else root.dataset.theme = id
  root.dataset.decor = state.objects.some(Boolean) ? 'on' : 'off'
  root.dataset.effects = state.effects ? 'on' : 'off'
}

/** 지금 테마 상태를 돌려준다. */
export function getThemeState() {
  return state
}

/** 테마 상태를 바꾸고 저장 · 적용한 뒤 구독자에게 알린다. */
export function setThemeState(patch: Partial<ThemeState>) {
  state = { ...state, ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
  }
  apply()
  listeners.forEach((l) => l())
}

/** 앱을 그리기 전에 한 번 테마를 적용한다(첫 화면이 기본 색으로 깜빡이지 않게). '자동' 이면 기기 설정이 바뀔 때 다시 적용한다. */
export function initTheme() {
  apply()
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (state.choice === 'auto') {
      apply()
      listeners.forEach((l) => l())
    }
  })
}

/** 테마가 바뀔 때 부를 구독자를 등록하고 해지 함수를 돌려준다. */
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** 지금 테마 상태와 바꾸는 함수들을 돌려준다. */
export function useTheme() {
  const s = useSyncExternalStore(subscribe, getThemeState)
  const active = resolveTheme(s.choice)
  const info = THEMES.find((t) => t.id === active)!
  return {
    choice: s.choice,
    active,
    info,
    objects: s.objects,
    effects: s.effects,
    setTheme: (choice: ThemeChoice) => setThemeState({ choice }),
    setObject: (index: number, on: boolean) => setThemeState({ objects: s.objects.map((v, i) => (i === index ? on : v)) }),
    setEffects: (effects: boolean) => setThemeState({ effects }),
  }
}
