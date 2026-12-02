import { getApiBase, keepModeAcrossReload } from '../lib/dataMode'
import { rememberReturnTo } from '../lib/loginReturn'

// @jemin6372 @gaeul2854
/**
 * 실서버 API 가 실패했을 때 api() 가 던지는 오류. HTTP 상태 · 백엔드 오류 코드 · 문구를 담는다.
 * C001 입력 검증 실패면 errors 에 필드별 사유가 온다. 화면은 message 를 그대로 보여 주거나 code 로 갈라 처리한다.
 */
export class ApiError extends Error {
  status: number
  code: string
  errors: { field: string; reason: string }[] | null
  /** 상태 · 코드 · 문구 · 필드별 사유를 담아 오류를 만든다. */
  constructor(status: number, code: string, message: string, errors: { field: string; reason: string }[] | null = null) {
    super(message)
    this.status = status
    this.code = code
    this.errors = errors
  }
}

/** 백엔드 공통 응답 봉투(common-code ApiBaseResponse / ErrorResponse). 성공이면 data, 실패면 error 가 온다. */
type Envelope<T> = {
  success: boolean
  data: T
  error: {
    status: number
    code: string
    message: string
    errors?: { field: string; reason: string }[] | null
    traceId?: string
  } | null
}

export const LOGIN_PATH = '/login'
export const PASSWORD_PATH = '/account/password'

/** API 기본 주소에서 /api/v1 을 뗀 서버 루트를 돌려준다. 폼 로그인 · 로그아웃 · 공개 API 가 쓴다. */
export function serverRoot() {
  return getApiBase().replace(/\/api\/v\d+\/?$/, '')
}

/** 브라우저 쿠키에서 XSRF-TOKEN 값을 읽는다. 없으면 null 이다. */
function readXsrf() {
  const m = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)
  return m ? decodeURIComponent(m[1]) : null
}

let hadSession = false

/**
 * 세션이 없으면(C002) 보던 주소를 기억하고 로그인 화면으로, 비밀번호를 바꿔야 하면(A001) 비밀번호 화면으로 보낸다.
 * 이번 페이지에서 로그인된 응답을 받은 뒤의 401 은 세션이 끊긴 것으로 보고 ?expired 를 붙인다.
 */
function handleAuthError(e: ApiError) {
  const here = location.pathname
  if (e.code === 'C002' && !here.startsWith(LOGIN_PATH)) {
    rememberReturnTo(here + location.search)
    keepModeAcrossReload()
    location.assign(hadSession ? `${LOGIN_PATH}?expired` : LOGIN_PATH)
  }
  if (e.code === 'A001' && here !== PASSWORD_PATH) {
    keepModeAcrossReload()
    location.assign(PASSWORD_PATH)
  }
}

/** api() 요청 옵션. root 가 true 면 /api/v1 이 아니라 서버 루트 기준 주소(예: /public/v1/...)로 부른다. */
type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | boolean | undefined | null>
  root?: boolean
}

/**
 * 실서버 JSON API 를 세션 쿠키로 부르고 응답 봉투의 data 를 돌려준다. 바꾸는 요청에는 XSRF-TOKEN 쿠키 값을 X-XSRF-TOKEN 헤더로 보낸다.
 * 실패하면 ApiError 를 던지고, 세션 · 비밀번호 오류면 그 화면으로 보낸다. api 폴더의 모든 모듈이 쓴다.
 */
export async function api<T>(path: string, { method = 'GET', body, query, root }: Options = {}): Promise<T> {
  const base = root ? serverRoot() : getApiBase().replace(/\/$/, '')
  const params = query
    ? new URLSearchParams(
        Object.entries(query)
          .filter(([, v]) => v !== undefined && v !== null)
          .map(([k, v]) => [k, String(v)]),
      ).toString()
    : ''
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') {
    const token = readXsrf() ?? (await ensureXsrfToken())
    if (token) headers['X-XSRF-TOKEN'] = token
  }

  const res = await fetch(base + path + (params ? `?${params}` : ''), {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  const json = (await res.json().catch(() => null)) as Envelope<T> | null
  if (!res.ok || !json?.success) {
    const err = new ApiError(
      res.status,
      json?.error?.code ?? `HTTP${res.status}`,
      json?.error?.message ?? `요청이 실패했어요 (${res.status})`,
      json?.error?.errors ?? null,
    )
    handleAuthError(err)
    throw err
  }
  hadSession = true
  return json.data
}

/**
 * XSRF-TOKEN 쿠키가 없으면 늘 백엔드로 가는 /members/me 를 한 번 불러 쿠키를 받은 뒤 값을 돌려준다.
 * 로그인 화면은 운영에서 nginx 가 주므로 쿠키가 없을 수 있고, 로그인 전 401 이어도 쿠키는 온다.
 */
export async function ensureXsrfToken(): Promise<string | null> {
  const have = readXsrf()
  if (have) return have
  await fetch(`${getApiBase().replace(/\/$/, '')}/members/me`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  }).catch(() => undefined)
  return readXsrf()
}

/**
 * 폼 숨은 필드(_csrf)에 넣을 CSRF 값을 만든다. 백엔드 csrf.spa() 는 폼 파라미터로 XorCsrfTokenRequestAttributeHandler 방식
 * (무작위 바이트 + 토큰 XOR, Base64 URL)으로 가린 값만 받는다.
 */
export function maskCsrfToken(token: string) {
  const tokenBytes = new TextEncoder().encode(token)
  const random = crypto.getRandomValues(new Uint8Array(tokenBytes.length))
  const combined = new Uint8Array(tokenBytes.length * 2)
  combined.set(random)
  for (let i = 0; i < tokenBytes.length; i++) combined[tokenBytes.length + i] = random[i] ^ tokenBytes[i]
  let bin = ''
  combined.forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_')
}

/** CSRF 숨은 필드를 채운 뒤 폼을 브라우저가 직접 내게 한다. 백엔드 리다이렉트(멈췄던 SSO 요청 등)를 브라우저가 그대로 따라간다. */
export async function submitBackendForm(form: HTMLFormElement) {
  const token = await ensureXsrfToken()
  let field = form.querySelector<HTMLInputElement>('input[name="_csrf"]')
  if (!field) {
    field = document.createElement('input')
    field.type = 'hidden'
    field.name = '_csrf'
    form.appendChild(field)
  }
  field.value = token ? maskCsrfToken(token) : ''
  keepModeAcrossReload()
  form.submit()
}

/** 폼 로그인 주소(POST, 파라미터 loginId · password · _csrf)를 돌려준다. 로그인 화면의 form action 으로 쓴다. */
export const loginAction = () => `${serverRoot()}${LOGIN_PATH}`

/** 숨은 폼으로 POST /logout 을 내 로그아웃한다. 끝나면 백엔드가 /login?logout 으로 보내며, CSRF 때문에 GET 으로는 안 된다. */
export async function logout() {
  const form = document.createElement('form')
  form.method = 'post'
  form.action = `${serverRoot()}/logout`
  form.style.display = 'none'
  document.body.appendChild(form)
  await submitBackendForm(form)
}
