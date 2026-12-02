// @jbkim4040
/** 오브젝트가 캔버스에 그려 달라고 부탁하는 효과 종류. */
export type FxKind =
  | 'sparks'
  | 'puffs'
  | 'zzz'
  | 'bubbles'
  | 'meteors'
/** 캔버스에 그려 달라는 효과 한 건(종류 · 자리 · 개수 · 방향). */
export type Fx = { kind: FxKind; x: number; y: number; n?: number; dx?: number; dy?: number }
const FX_EVENT = 'iturtle-theme-fx'

/** 캔버스 효과 부탁을 window 이벤트로 보낸다(MouseEffects 가 그린다). */
export function emitFx(fx: Fx) {
  window.dispatchEvent(new CustomEvent<Fx>(FX_EVENT, { detail: fx }))
}
/** 캔버스 효과 부탁을 구독하고 해지 함수를 돌려준다. */
export function onFx(fn: (fx: Fx) => void) {
  const h = (e: Event) => fn((e as CustomEvent<Fx>).detail)
  window.addEventListener(FX_EVENT, h)
  return () => window.removeEventListener(FX_EVENT, h)
}

export const pointer = { x: -9999, y: -9999, seen: false }
let pointerUsers = 0
/** 마우스 위치를 pointer 에 적는다. */
const onMove = (e: PointerEvent) => {
  pointer.x = e.clientX
  pointer.y = e.clientY
  pointer.seen = true
}
/** 마우스가 화면을 떠났다고 pointer 에 적는다. */
const onLeave = () => {
  pointer.seen = false
  pointer.x = pointer.y = -9999
}
/** pointer 를 채우는 듣개를 단다. 돌려준 함수로 떼며, 마지막 사용자가 떼면 듣개도 뗀다. */
export function trackPointer() {
  if (pointerUsers++ === 0) {
    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerleave', onLeave)
  }
  return () => {
    if (--pointerUsers === 0) {
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerleave', onLeave)
    }
  }
}

/** 매 장면 부르는 함수. dt 는 지난 장면부터 흐른 초(최대 0.05)이고 false 를 돌려주면 구독이 끝난다. */
type TickFn = (dt: number, now: number) => boolean | void
const subs = new Set<TickFn>()
let raf = 0
let last = 0
/** requestAnimationFrame 고리 한 번: 구독한 함수들을 부르고 남은 구독이 있으면 다음 장면을 건다. */
const loop = (now: number) => {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
  last = now
  for (const f of subs) if (f(dt, now) === false) subs.delete(f)
  raf = subs.size ? requestAnimationFrame(loop) : 0
}
/** 매 장면 부를 함수를 공용 그리기 고리에 단다. 돌려준 함수로 뗀다. */
export function tick(f: TickFn) {
  subs.add(f)
  if (!raf) {
    last = performance.now()
    raf = requestAnimationFrame(loop)
  }
  return () => {
    subs.delete(f)
  }
}

const MASK_W = 64
const masks = new Map<string, { w: number; h: number; a: Uint8ClampedArray } | null>()
/** 그림의 투명도 지도를 처음 한 번 만든다. 아직 못 만들었으면 null 이라 사각형으로 본다. */
function maskOf(img: HTMLImageElement) {
  const key = img.currentSrc || img.src
  if (masks.has(key)) return masks.get(key)!
  if (!img.complete || !img.naturalWidth) return null
  try {
    const w = MASK_W
    const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * MASK_W))
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('no 2d')
    ctx.drawImage(img, 0, 0, w, h)
    const d = ctx.getImageData(0, 0, w, h).data
    const a = new Uint8ClampedArray(w * h)
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]
    masks.set(key, { w, h, a })
  } catch {
    masks.set(key, null)
  }
  return masks.get(key)!
}

const UI = 'a,button,input,select,textarea,label,summary,[role=button],[role=link],[role=tab],[role=menuitem],[contenteditable=""],[contenteditable=true]'
/** 요소가 눈에 보이게 칠해져 있는지(배경 · 테두리 · 그림자 등) 본다. */
const painted = (e: Element) => {
  const cs = getComputedStyle(e)
  if (cs.backgroundImage !== 'none') return true
  const m = cs.backgroundColor.match(/rgba?\(([^)]+)\)/)
  if (!m) return false
  const p = m[1].split(/[\s,/]+/).filter(Boolean)
  return p.length < 4 || parseFloat(p[3]) > 0.3
}
/**
 * (x, y) 에서 그림 el 이 다른 요소에 덮여 있는지 본다. 그림을 잠깐 눌리게 하고 맨 위 요소를 물어 쌓임 순서까지 따진다.
 * click 이면 바로 아래가 버튼 · 링크일 때 덮인 것으로 본다.
 */
export function coveredAt(el: HTMLElement, x: number, y: number, click: boolean) {
  const prev = el.style.pointerEvents
  el.style.pointerEvents = 'auto'
  const top = document.elementFromPoint(x, y)
  el.style.pointerEvents = prev
  const under = document.elementFromPoint(x, y)
  if (!under || (click && under.closest(UI))) return true
  if (top === el) return false
  for (let e: Element | null = under; e && !e.contains(el); e = e.parentElement) if (painted(e)) return true
  return false
}

/** (x, y) 가 그림의 보이는 부분 위이고 덮여 있지 않은지 본다. pad 만큼은 투명한 가장자리도 맞은 것으로 본다. */
export function hitImage(img: HTMLImageElement | null, x: number, y: number, click: boolean, pad = 4) {
  if (!img) return false
  const r = img.getBoundingClientRect()
  if (r.width === 0 || x < r.left || x > r.right || y < r.top || y > r.bottom) return false
  const m = maskOf(img)
  if (m) {
    const near = (px: number, py: number) => {
      const i = Math.floor(((px - r.left) / r.width) * m.w)
      const j = Math.floor(((py - r.top) / r.height) * m.h)
      return i >= 0 && j >= 0 && i < m.w && j < m.h && m.a[j * m.w + i] > 40
    }
    if (!near(x, y) && !near(x - pad, y) && !near(x + pad, y) && !near(x, y - pad) && !near(x, y + pad)) return false
  }
  return !coveredAt(img, x, y, click)
}
