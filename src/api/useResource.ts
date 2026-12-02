import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getDataMode } from '../lib/dataMode'
import { ApiError } from './client'

// @gaeul2854
/** useResource 가 돌려주는 값: 데이터 · 오류 · 불러오는 중 · 다시 불러오기 · 직접 고치기. */
export type Resource<T> = {
  data: T | undefined
  loading: boolean
  error: string | null
  reload: () => void
  setData: (f: (prev: T) => T) => void
}

let version = 0
const listeners = new Set<() => void>()
/** invalidateAll 신호 구독자를 등록하고 해지 함수를 돌려준다. */
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
/** useResource 를 쓰는 모든 화면이 데이터를 다시 받게 한다. 저장한 뒤 부른다. */
export function invalidateAll() {
  version++
  listeners.forEach((l) => l())
}

/** 불러온 키 · 데이터 · 오류. */
type State<T> = { key: string; data: T | undefined; error: string | null }

/** 목업 모드면 mock 값을, 실서버 모드면 live 를 불러 화면 데이터로 준다. key 가 (JSON 으로 비교해) 바뀌면 다시 불러온다. */
export function useResource<T>(key: unknown, mock: () => T, live: () => Promise<T>): Resource<T> {
  const isLive = getDataMode() === 'live'
  const [tick, setTick] = useState(0)
  const ver = useSyncExternalStore(subscribe, () => version)
  const reqKey = `${JSON.stringify(key)}#${tick}#${ver}`

  const [state, setState] = useState<State<T>>(() =>
    isLive ? { key: '', data: undefined, error: null } : { key: reqKey, data: mock(), error: null },
  )

  if (!isLive && state.key !== reqKey) setState({ key: reqKey, data: mock(), error: null })

  const liveRef = useRef(live)
  useLayoutEffect(() => {
    liveRef.current = live
  })

  useEffect(() => {
    if (!isLive) return
    let alive = true
    liveRef
      .current()
      .then((data) => alive && setState({ key: reqKey, data, error: null }))
      .catch(
        (e) =>
          alive &&
          setState((s) => ({ key: reqKey, data: s.data, error: e instanceof ApiError ? e.message : '데이터를 불러오지 못했어요.' })),
      )
    return () => {
      alive = false
    }
  }, [isLive, reqKey])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  const setData = useCallback((f: (prev: T) => T) => setState((s) => (s.data === undefined ? s : { ...s, data: f(s.data) })), [])

  return {
    data: state.data,
    loading: isLive && state.key !== reqKey,
    error: state.key === reqKey ? state.error : null,
    reload,
    setData,
  }
}

/** 실서버 모드일 때만 저장 API 를 부른다. 목업 모드에서는 아무것도 하지 않고 undefined 를 돌려준다. */
export async function whenLive<T>(call: () => Promise<T>): Promise<T | undefined> {
  if (getDataMode() !== 'live') return undefined
  return call()
}
