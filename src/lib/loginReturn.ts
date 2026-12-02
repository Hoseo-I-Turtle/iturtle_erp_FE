const RETURN_KEY = 'iturtle.returnTo'
const SUBMITTED_KEY = 'iturtle.loginSubmitted'
const MAX_AGE_MS = 30 * 60 * 1000

// @jemin6372
/** sessionStorage 에서 값을 읽는다(막혀 있으면 null). */
function get(key: string) {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}
/** sessionStorage 에 값을 쓰거나(null 이면) 지운다. 막혀 있으면 무시한다. */
function set(key: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {
  }
}

/** 로그인 화면으로 보내기 직전에 지금 주소를 적어 둔다. */
export function rememberReturnTo(path: string) {
  if (path === '/' || path.startsWith('/login') || path.startsWith('/account/password') || path.startsWith('/start')) return
  set(RETURN_KEY, JSON.stringify({ path, at: Date.now() }))
}

/** 로그인 폼을 내기 직전에 로그인했다는 표시를 남긴다. */
export function markLoginSubmitted() {
  set(SUBMITTED_KEY, '1')
}

/**
 * 앱을 처음 그리기 전에 한 번 부른다. 방금 로그인해서 / 에 도착했고 적어 둔 주소가 있으면 주소창을 그 주소로 바꾼다.
 * 라우터를 만들기 전에 불러야 라우터가 바뀐 주소로 시작한다.
 */
export function applyLoginReturn() {
  const submitted = get(SUBMITTED_KEY) === '1'
  set(SUBMITTED_KEY, null)
  if (!submitted) return
  if (location.pathname.startsWith('/login')) return
  const raw = get(RETURN_KEY)
  set(RETURN_KEY, null)
  if (location.pathname !== '/' || location.search || !raw) return
  try {
    const { path, at } = JSON.parse(raw) as { path: string; at: number }
    if (typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') && Date.now() - at < MAX_AGE_MS) {
      history.replaceState(null, '', path)
    }
  } catch {
  }
}
