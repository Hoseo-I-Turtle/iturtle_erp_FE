// @jemin6372 @gaeul2854
/** 데이터 모드: 목업 · 실서버. 운영 빌드는 실서버만 쓰고, 개발 서버는 고른 모드를 메모리에만 둔다(새로 고침하면 시작 화면으로). */
export type DataMode = 'mock' | 'live'

export const IS_PROD = import.meta.env.PROD
export const MODE_SWITCHABLE = !IS_PROD

const LAST_MODE_KEY = 'iturtle.lastDataMode'
const BASE_KEY = 'iturtle.apiBase'
const RELOAD_MODE_KEY = 'iturtle.reloadMode'

export const DEFAULT_API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1'

/** localStorage 를 돌려준다. */
const local = () => localStorage
/** sessionStorage 를 돌려준다. */
const session = () => sessionStorage

/** 저장소에서 값을 읽는다(막혀 있으면 null). */
function read(key: string, storage: () => Storage = local) {
  try {
    return storage().getItem(key)
  } catch {
    return null
  }
}
/** 저장소에 값을 쓰거나(null 이면) 지운다. 막혀 있으면 무시한다. */
function write(key: string, value: string | null, storage: () => Storage = local) {
  try {
    if (value === null) storage().removeItem(key)
    else storage().setItem(key, value)
  } catch {
  }
}

/** 직전 페이지가 넘겨 준 모드를 한 번 읽고 지운다. */
function takeReloadMode(): DataMode | null {
  const v = read(RELOAD_MODE_KEY, session)
  write(RELOAD_MODE_KEY, null, session)
  return v === 'live' || v === 'mock' ? v : null
}

if (!IS_PROD) write('iturtle.dataMode', null)

let currentMode: DataMode | null = IS_PROD ? 'live' : takeReloadMode()

/** 지금 쓰는 모드를 돌려준다. 운영 빌드는 늘 live, 개발 서버는 새로 고침 직후 null 이다. */
export function getDataMode(): DataMode | null {
  return IS_PROD ? 'live' : currentMode
}
/** 시작 화면에서 미리 골라 둘 지난번 모드를 돌려준다. */
export function getLastDataMode(): DataMode {
  return read(LAST_MODE_KEY) === 'live' ? 'live' : 'mock'
}
/** API 주소를 돌려준다. 운영 빌드는 같은 호스트의 /api/v1 로 고정이다. */
export function getApiBase() {
  if (IS_PROD) return DEFAULT_API_BASE
  return read(BASE_KEY) ?? DEFAULT_API_BASE
}
/** 개발 서버에서 모드와 API 주소를 고른다(운영 빌드는 무시). */
export function setDataMode(mode: DataMode, apiBase?: string) {
  if (IS_PROD) return
  currentMode = mode
  write(LAST_MODE_KEY, mode)
  if (apiBase !== undefined) write(BASE_KEY, apiBase)
}
/** 개발 서버에서 고른 모드를 지워 시작 화면으로 돌아가게 한다(운영 빌드는 무시). */
export function clearDataMode() {
  if (IS_PROD) return
  currentMode = null
}

/**
 * 페이지를 통째로 다시 여는 이동(폼 로그인 · 로그아웃 · GitHub 연결 등) 직전에 부른다.
 * 개발 서버에서 다음 페이지가 시작 화면으로 튕기지 않도록 지금 모드를 한 번만 넘긴다.
 */
export function keepModeAcrossReload() {
  if (IS_PROD || !currentMode) return
  write(RELOAD_MODE_KEY, currentMode, session)
}

/** 실서버 연결을 확인한다. 응답이 오기만 하면(401 포함) 서버가 살아 있다고 본다. */
export async function pingServer(base: string): Promise<{ ok: boolean; message: string }> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), 5000)
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}/members/me`, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
      signal: ctrl.signal,
    })
    if (res.status === 401) return { ok: true, message: '연결됨 · 로그인이 필요해요' }
    if (res.status === 403) return { ok: true, message: '연결됨 · 비밀번호를 바꿔야 해요' }
    if (res.ok) return { ok: true, message: '연결됨 · 이미 로그인되어 있어요' }
    return { ok: true, message: `연결됨 · 응답 ${res.status}` }
  } catch (e) {
    const aborted = e instanceof DOMException && e.name === 'AbortError'
    return { ok: false, message: aborted ? '5초 안에 응답이 없어요' : '서버에 닿지 못했어요 (주소 · CORS · 네트워크 확인)' }
  } finally {
    window.clearTimeout(timer)
  }
}
