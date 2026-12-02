import { useEffect, useRef } from 'react'
import { prefersReducedMotion, useTheme, type ThemeId } from '../../lib/theme'
import { onFx, type Fx } from './fx'
import { ShootingStars } from './ShootingStars'
import styles from './MouseEffects.module.css'

// @gaeul2854 @jemin6372 @jbkim4040
/** 캔버스에 그리는 알갱이 하나(방울 · 눈 · 불꽃 · 연기 · z 글자). */
type Particle = {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  life: number
  max: number
  kind: 'bubble' | 'snow' | 'spark' | 'puff' | 'z'
  hue?: string
  sky?: boolean
  snowDepth?: number
  g?: number
}

const BIN = 3
const PILE_MAX = 14
const MELT_AFTER_MS = 15000
const MELT_PER_FRAME = 0.012
const ROLL_MIN_DEPTH = 6
const BALL_START_R = 4
const BALL_MAX_R = 130
const SNOWMAN_MIN_R = 10
const SLOPE_G = 0.45
const ROLL_FRICTION = 0.93
const ROLL_STOP_SLOPE = 0.18
const SKY_EVERY = 3
const SKY_DEPOSIT = 0.9
/** 눈덩이: 놓인 자리(ledge)와 그 자리 안 x, 들고 있을 때는 화면 좌표(hx, hy)를 갖는다. */
type Ball = { ledge: Ledge | null; x: number; r: number; held: boolean; hx: number; hy: number; vx: number; vy: number; rolling: boolean; spin: number }
/** 눈사람: 아래부터 쌓은 눈덩이 반지름과 위치 · 흔들림, 다음 깜빡임 시각 · 입 모양 · 장식. */
type Snowman = {
  ledge: Ledge | null
  x: number
  parts: number[]
  wob: number
  wobV: number
  held: boolean
  hx: number
  hy: number
  vy: number
  nextBlinkAt: number
  mouthCurve: number
  accessory: SnowmanAccessory | null
}

const SNOWMAN_ACCESSORIES = ['hat', 'scarf', 'branches', null] as const
/** 눈사람에 씌우는 장식(모자 · 목도리 · 나뭇가지 팔) 종류. */
type SnowmanAccessory = NonNullable<(typeof SNOWMAN_ACCESSORIES)[number]>
const BALL_BREAK_V = 9
const SNOWMAN_BREAK_V = 11
const CHUNK_G = 0.28
const POWDER_RELEASE_ACCELERATION = 9
const POWDER_SLIDE_ACCELERATION = 2.5
const POWDER_FRICTION = 0.88
const BODY_RELEASE_ACCELERATION = 7
const BALL_SLIDE_ACCELERATION = 2.5

/** 눈이 쌓이는 자리 하나: 카드 윗변(el) 또는 화면 바닥(el = null). 높이는 BIN 간격으로, 덮인 칸은 cover 로 둔다. */
type Ledge = {
  el: Element | null
  h: number[]
  cover?: Uint8Array
  powder?: { looseness: number; drift: number }
}

const COVER_STEP = 16
const COVER_MIN_MS = 200
const COVER_EVERY_MS = 1500
const MODAL_SEL = '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"], dialog[open]'

/** 요소가 position: fixed 인지 본다. */
const isFixed = (el: Element) => getComputedStyle(el).position === 'fixed'

/** 화면을 거의 다 덮는 고정 막(창 뒤 막 · 서랍 뒤 막)에 속한 요소면 그 막을 돌려준다. */
function fullCover(el: Element | null, w: number, h: number) {
  for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
    if (!isFixed(e)) continue
    const r = e.getBoundingClientRect()
    return r.width >= w * 0.9 && r.height >= h * 0.9 ? e : null
  }
  return null
}

/** 창(모달)이 열려 있는지 본다: 표시된 모달 요소가 있거나 화면 다섯 곳이 같은 고정 막에 덮여 있으면 열린 것이다. */
function modalOpen(w: number, h: number) {
  for (const el of document.querySelectorAll(MODAL_SEL)) if (el.getClientRects().length > 0) return true
  let cover: Element | null = null
  for (const [fx, fy] of [[0.5, 0.5], [0.08, 0.08], [0.92, 0.08], [0.08, 0.92], [0.92, 0.92]]) {
    const c = fullCover(document.elementFromPoint(w * fx, h * fy), w, h)
    if (!c || (cover && c !== cover)) return false
    cover = c
  }
  return true
}

/** from 에서 위로 올라가며 container 를 품은 조상에 닿기 전에 떠 있는 요소(absolute · fixed · sticky)가 있는지 본다. */
function floatsOver(from: Element, container: Element | null) {
  for (let e: Element | null = from; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
    if (container && e.contains(container)) return false
    const p = getComputedStyle(e).position
    if (p === 'absolute' || p === 'fixed' || p === 'sticky') return true
  }
  return false
}

/** 카드 윗변(또는 화면 바닥)의 가로 x 자리가 다른 것에 덮여 있는지 본다. */
function coveredAt(el: Element | null, x: number, top: number, h: number) {
  if (!el) {
    for (let e = document.elementFromPoint(x, h - 2); e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (isFixed(e)) return true
    return false
  }
  const yIn = top + 8
  if (yIn >= 0 && yIn < h) {
    const a = document.elementFromPoint(x, yIn)
    if (a && !el.contains(a)) return true
  }
  const yUp = top - 6
  if (yUp >= 0 && yUp < h) {
    const b = document.elementFromPoint(x, yUp)
    if (b && !b.contains(el) && floatsOver(b, el)) return true
  }
  return false
}

/** 쌓인 눈의 i 번째 칸이 덮여 있는지 본다. */
const binCovered = (l: Ledge, i: number) => !!l.cover?.[Math.floor((i * BIN) / COVER_STEP)]

/** 모서리 둥글기 반지름(가로, 세로). */
type Radius = [x: number, y: number]
/** 지금 화면에서 본 눈 쌓이는 자리의 위치 · 너비 · 모서리 둥글기 · 잘리는 영역. */
type LedgeRect = {
  ledge: Ledge
  left: number
  top: number
  width: number
  leftRadius: Radius
  rightRadius: Radius
  clip?: { left: number; top: number; right: number; bottom: number }
}

/** 카드 안에 붙여 쌓인 눈을 그리는 캔버스. */
type CardSnow = {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  positioned: boolean
}

const SNOW_PAD_TOP = 156
const SNOW_PAD_BOTTOM = 32

/** 카드에 붙인 눈 캔버스를 떼고 카드에 붙였던 위치 클래스를 지운다. */
function removeCardSnow(el: HTMLElement, snow: CardSnow) {
  snow.canvas.remove()
  if (snow.positioned) el.classList.remove(styles.snowAnchor)
}

/** CSS border-radius 값을 px 반지름(가로, 세로)으로 바꾼다(% 는 크기 기준). */
function cornerRadius(value: string, width: number, height: number): Radius {
  const [x, y = x] = value.split(' ')
  const px = (part: string, basis: number) =>
    (parseFloat(part) || 0) * (part.endsWith('%') ? basis / 100 : 1)
  return [px(x, width), px(y, height)]
}

/** 둥근 모서리를 따져 자리 윗변의 x 위치 높이를 구한다. */
function ledgeTop(r: LedgeRect, x: number) {
  const [rx, ry] = x < r.leftRadius[0] ? r.leftRadius : r.rightRadius
  const edge = x < r.leftRadius[0] ? x : r.width - x
  if (rx === 0 || edge >= rx) return r.top
  const t = 1 - Math.max(0, edge) / rx
  return r.top + ry * (1 - Math.sqrt(1 - t * t))
}

/** 자리 너비에 들어가는 눈 칸 수를 센다. */
const binCount = (r: LedgeRect) => Math.ceil(r.width / BIN)
/** i 번째 눈 칸의 가운데 x 를 구한다. */
const binCenter = (r: LedgeRect, i: number) => (i * BIN + Math.min((i + 1) * BIN, r.width)) / 2
/** x 위치가 속한 눈 칸 번호를 구한다. */
const binAt = (r: LedgeRect, x: number) => Math.min(binCount(r) - 1, Math.floor(x / BIN))
/** x 위치에서 쌓인 눈 윗면 높이를 구한다. */
const snowTop = (r: LedgeRect, x: number) => ledgeTop(r, x) - (r.ledge.h[binAt(r, x)] ?? 0)

/** i 번째 칸에 눈이 머물 수 있는지 본다. 접선이 너무 가파른 곳에서는 가장자리 너머로 떨어진다. */
function holdsSnow(r: LedgeRect, i: number) {
  const x = binCenter(r, i)
  return Math.abs(ledgeTop(r, x - 0.5) - ledgeTop(r, x + 0.5)) <= 0.9
}

/** 카드 모양 측정값(모서리 · 스크롤 조상 · 크기 · 잰 시각). */
type CardShape = Pick<LedgeRect, 'leftRadius' | 'rightRadius'> & {
  scrollports: HTMLElement[]
  width: number
  height: number
  measuredAt: number
}

/** 지금 화면에 보이는 카드 윗변([data-snow-ledge])과 화면 바닥을 눈 쌓이는 자리 목록으로 만든다. */
function ledgeRects(ledges: Map<Element | null, Ledge>, shapes: WeakMap<Element, CardShape>, w: number, h: number, now: number) {
  const out: LedgeRect[] = []
  const portRects = new Map<HTMLElement, DOMRect>()
  for (const el of document.querySelectorAll<HTMLElement>('[data-snow-ledge]')) {
    const r = el.getBoundingClientRect()
    if (r.width < 40 || r.height === 0 || r.bottom < 0 || r.top > h) continue
    let l = ledges.get(el)
    if (!l) ledges.set(el, (l = { el, h: [] }))
    let shape = shapes.get(el)
    if (!shape || shape.width !== r.width || shape.height !== r.height || now - shape.measuredAt > 120) {
      const style = getComputedStyle(el)
      const tl = cornerRadius(style.borderTopLeftRadius, r.width, r.height)
      const tr = cornerRadius(style.borderTopRightRadius, r.width, r.height)
      const bl = cornerRadius(style.borderBottomLeftRadius, r.width, r.height)
      const br = cornerRadius(style.borderBottomRightRadius, r.width, r.height)
      const scale = Math.min(1, r.width / (tl[0] + tr[0]), r.width / (bl[0] + br[0]),
        r.height / (tl[1] + bl[1]), r.height / (tr[1] + br[1]))
      const scrollports: HTMLElement[] = []
      for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const parentStyle = getComputedStyle(parent)
        if (parentStyle.overflowX !== 'visible' || parentStyle.overflowY !== 'visible') scrollports.push(parent)
      }
      shape = { width: r.width, height: r.height, measuredAt: now, scrollports,
        leftRadius: [tl[0] * scale, tl[1] * scale], rightRadius: [tr[0] * scale, tr[1] * scale] }
      shapes.set(el, shape)
    }
    const clip = { left: 0, top: 0, right: w, bottom: h }
    for (const port of shape.scrollports) {
      let bounds = portRects.get(port)
      if (!bounds) {
        bounds = port.getBoundingClientRect()
        portRects.set(port, bounds)
      }
      const left = bounds.left + port.clientLeft
      const top = bounds.top + port.clientTop
      clip.left = Math.max(clip.left, left)
      clip.top = Math.max(clip.top, top)
      clip.right = Math.min(clip.right, left + port.clientWidth)
      clip.bottom = Math.min(clip.bottom, top + port.clientHeight)
    }
    if (r.right < clip.left || r.left > clip.right || r.bottom < clip.top || r.top > clip.bottom) continue
    out.push({ ledge: l, left: r.left, top: r.top, width: r.width,
      leftRadius: shape.leftRadius, rightRadius: shape.rightRadius, clip })
  }
  let floor = ledges.get(null)
  if (!floor) ledges.set(null, (floor = { el: null, h: [] }))
  out.push({ ledge: floor, left: 0, top: h, width: w, leftRadius: [0, 0], rightRadius: [0, 0] })
  return out
}

/** x 둘레 쌓인 눈 윗면의 기울기를 구한다. */
function snowSlope(r: LedgeRect, x: number, radius: number) {
  const left = Math.max(0, x - radius * 0.6)
  const right = Math.min(r.width, x + radius * 0.6)
  return (snowTop(r, right) - snowTop(r, left)) / Math.max(1, right - left)
}

/** (x, y) 가 그 자리의 잘리는 영역 안에 보이는지 본다. */
function ledgeVisibleAt(r: LedgeRect, x: number, y: number) {
  const c = r.clip
  return !c || (x >= c.left && x <= c.right && y >= c.top && y <= c.bottom)
}

/** 쌓인 눈이 옆 칸보다 너무 높으면 옆으로 흘러내리게 한다. */
function settle(r: LedgeRect) {
  const hs = r.ledge.h
  for (let i = 0; i < hs.length - 1; i++) {
    if (!holdsSnow(r, i) || !holdsSnow(r, i + 1)) continue
    const d = snowTop(r, binCenter(r, i + 1)) - snowTop(r, binCenter(r, i))
    if (Math.abs(d) > 4) {
      const m = d > 0 ? Math.min(hs[i] ?? 0, d * 0.2) : Math.max(-(hs[i + 1] ?? 0), d * 0.2)
      hs[i] = (hs[i] ?? 0) - m
      hs[i + 1] = (hs[i + 1] ?? 0) + m
    }
  }
}

/** 받쳐 주는 곳이 있는 동안 눈을 옆 칸으로 옮기고, 받침 없는 가장자리에서는 알갱이로 떨어뜨린다. */
function slidePowder(r: LedgeRect, elapsed: number, spill: (i: number, depth: number, velocity: number) => boolean) {
  const { h, powder } = r.ledge
  if (!powder) return
  const damping = POWDER_FRICTION ** elapsed
  powder.looseness *= damping
  powder.drift *= damping
  if (powder.looseness < 0.025 && Math.abs(powder.drift) < 0.04) {
    r.ledge.powder = undefined
    return
  }
  const count = binCount(r)
  const change = Array<number>(Math.min(count, h.length + 1)).fill(0)
  for (let i = 0; i < change.length; i++) {
    const depth = h[i] ?? 0
    if (depth < 0.07 || binCovered(r.ledge, i)) continue
    const x = binCenter(r, i)
    const y = snowTop(r, x)
    const left = i > 0 ? snowTop(r, binCenter(r, i - 1)) : y + BIN
    const right = i + 1 < count ? snowTop(r, binCenter(r, i + 1)) : y + BIN
    const slope = Math.max(-1.5, Math.min(1.5, (right - left) / (2 * BIN)))
    const velocity = powder.drift + slope * powder.looseness * 2.4
    if (Math.abs(velocity) < 0.12) continue
    const next = i + Math.sign(velocity)
    const amount = depth * Math.min(0.5, Math.abs(velocity) * elapsed / BIN)
    if (next < 0 || next >= count || !holdsSnow(r, next)) {
      if (spill(i, amount, velocity)) change[i] -= amount
    } else if (!binCovered(r.ledge, next)) {
      const accepted = Math.max(0, Math.min(amount, PILE_MAX - (h[next] ?? 0) - change[next]))
      change[i] -= accepted
      change[next] += accepted
    }
  }
  for (let i = 0; i < change.length; i++) {
    if (change[i]) h[i] = Math.max(0, (h[i] ?? 0) + change[i])
  }
}

const MAX_PARTICLES = 420

/** 테마별로 마우스가 움직일 때 만들 알갱이를 만든다. */
function spawn(theme: ThemeId, x: number, y: number): Particle[] {
  const rnd = (a: number, b: number) => a + Math.random() * (b - a)
  if (theme === 'ocean')
    return [{ x: x + rnd(-10, 10), y: y + rnd(-6, 6), vx: rnd(-0.25, 0.25), vy: rnd(-1.4, -0.6), r: rnd(3, 9), life: 0, max: rnd(60, 110), kind: 'bubble' }]
  if (theme === 'christmas')
    return [
      { x: x + rnd(-14, 14), y: y + rnd(-10, 10), vx: rnd(-0.5, 0.5), vy: rnd(0.6, 1.4), r: rnd(1.5, 3.2), life: 0, max: 100000, kind: 'snow' },
      ...(Math.random() < 0.35
        ? [{ x: x + rnd(-18, 18), y: y + rnd(-18, 18), vx: 0, vy: 0, r: rnd(3, 6), life: 0, max: rnd(20, 34), kind: 'spark' as const, hue: Math.random() < 0.5 ? '#ffd24d' : '#ffffff' }]
        : []),
    ]
  if (theme === 'space')
    return Math.random() < 0.6
      ? [{ x: x + rnd(-20, 20), y: y + rnd(-20, 20), vx: rnd(-0.15, 0.15), vy: rnd(-0.15, 0.15), r: rnd(2.5, 6), life: 0, max: rnd(24, 44), kind: 'spark', hue: Math.random() < 0.5 ? '#c4b5fd' : '#ffffff' }]
      : []
  return []
}

/** 오브젝트가 부탁한 효과(fx.ts 의 emitFx)를 알갱이로 만든다. */
function spawnFx(fx: Fx): Particle[] {
  const rnd = (a: number, b: number) => a + Math.random() * (b - a)
  const n = fx.n ?? 8
  const out: Particle[] = []
  for (let i = 0; i < n; i++) {
    if (fx.kind === 'sparks') {
      const a = rnd(0, Math.PI * 2)
      const sp = rnd(1.2, 3.6)
      out.push({ x: fx.x, y: fx.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rnd(3, 7), life: 0, max: rnd(26, 46), kind: 'spark', hue: ['#ffffff', '#c4b5fd', '#fde68a'][i % 3], g: -0.02 })
    } else if (fx.kind === 'puffs') {
      const dx = fx.dx ?? 0
      const dy = fx.dy ?? 1
      const sp = rnd(1.2, 2.6)
      out.push({ x: fx.x + rnd(-4, 4), y: fx.y + rnd(-4, 4), vx: dx * sp + rnd(-0.6, 0.6), vy: dy * sp + rnd(-0.4, 0.4), r: rnd(6, 11), life: 0, max: rnd(34, 56), kind: 'puff', hue: Math.random() < 0.5 ? '233,229,245' : '196,181,253' })
    } else if (fx.kind === 'zzz') {
      out.push({ x: fx.x + i * 6, y: fx.y, vx: 0.25, vy: -0.55, r: 11 + i * 3, life: -i * 14, max: 70, kind: 'z' })
    } else if (fx.kind === 'bubbles') {
      out.push({ x: fx.x + rnd(-14, 14), y: fx.y + rnd(-8, 8), vx: rnd(-0.3, 0.3), vy: rnd(-1.8, -0.7), r: rnd(2.5, 8), life: 0, max: rnd(60, 110), kind: 'bubble' })
    }
  }
  return out
}

/** 눈덩이가 지나간 칸의 눈을 움직인 거리만큼 깎고, 깎은 눈만큼 커진 새 반지름을 돌려준다. */
function eatSnow(hs: number[], x: number, r: number, dist: number) {
  const from = Math.floor((x - r * 0.7) / BIN)
  const to = Math.floor((x + r * 0.7) / BIN)
  const bite = Math.min(0.35, 0.05 + Math.abs(dist) * 0.06)
  let took = 0
  for (let i = from; i <= to; i++) {
    const v = hs[i] ?? 0
    if (v <= 0) continue
    const t = v * bite
    hs[i] = v - t
    took += t
  }
  return r >= BALL_MAX_R ? r : Math.min(BALL_MAX_R, Math.sqrt(r * r + took * BIN * 0.45))
}

/** 눈덩이(흰 원 + 아래 그늘 + 굴린 결)를 그린다. */
function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.2, x, y, r)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(1, '#d6e2ef')
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = g
  ctx.shadowColor = 'rgba(60,80,110,0.35)'
  ctx.shadowBlur = 4
  ctx.fill()
  ctx.shadowBlur = 0
  if (r > 6) {
    ctx.strokeStyle = 'rgba(170,190,215,0.6)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(x, y, r * 0.6, spin, spin + 1.2)
    ctx.stroke()
  }
}

/** 눈덩이 구들의 부피를 질량으로 보고 눈사람의 질량중심 높이 · 전체 높이 · 질량당 관성모멘트를 계산한다. */
function manMassProps(parts: number[]) {
  let up = 0
  let mass = 0
  let moment = 0
  const centers: { u: number; r: number; m: number }[] = []
  for (const r of parts) {
    up += r
    const m = r * r * r
    centers.push({ u: up, r, m })
    mass += m
    moment += m * up
    up += r * 0.7
  }
  const comUp = mass > 0 ? moment / mass : 0
  let iCm = 0
  for (const c of centers) {
    const du = c.u - comUp
    iCm += c.m * (0.4 * c.r * c.r + du * du)
  }
  const last = centers[centers.length - 1]
  const height = last ? last.u + last.r : 0
  return { comUp, height, ig: mass > 0 ? iCm / mass : 100 }
}

/** 눈사람 머리를 tilt 만큼 기울여 눈 · 당근 코 · 조약돌 입을 그린다. 깜빡이면 눈을 선으로, 아니면 눈동자가 (lx, ly) 쪽을 본다. */
function drawFace(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, lx: number, ly: number, tilt: number, blinking: boolean, mouthCurve: number) {
  ctx.save()
  ctx.translate(x, y)
  if (tilt !== 0) ctx.rotate(tilt)

  if (blinking) {
    ctx.strokeStyle = '#1f2328'
    ctx.lineWidth = Math.max(1.1, r * 0.085)
    ctx.lineCap = 'round'
    for (const dx of [-0.34, 0.34]) {
      ctx.beginPath()
      ctx.moveTo((dx - 0.11) * r, -r * 0.15)
      ctx.lineTo((dx + 0.11) * r, -r * 0.15)
      ctx.stroke()
    }
  } else {
    const eyeR = Math.max(1.2, r * 0.115)
    for (const dx of [-0.35, 0.35]) {
      const ex = dx * r + lx * r * 0.07
      const ey = -r * 0.15 + ly * r * 0.07
      ctx.fillStyle = '#1f2328'
      ctx.beginPath()
      ctx.arc(ex, ey, eyeR, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.fillStyle = '#f08a24'
  ctx.beginPath()
  ctx.moveTo(0, r * 0.02)
  ctx.lineTo(r * 0.54, r * 0.12)
  ctx.lineTo(0, r * 0.2)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = '#1f2328'
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath()
    ctx.arc(k * r * 0.135, r * (0.43 + mouthCurve * (0.048 - k * k * 0.024)), Math.max(0.8, r * 0.052), 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}
/** 눈덩이 하나를 기준으로 tilt 만큼 기울여 모자 · 목도리 · 나뭇가지 팔 중 하나를 그린다. */
function drawSnowmanAccessory(ctx: CanvasRenderingContext2D, part: { x: number; y: number; r: number }, tilt: number, accessory: SnowmanAccessory) {
  ctx.save()
  ctx.translate(part.x, part.y)
  ctx.rotate(tilt)
  const r = part.r

  switch (accessory) {
    case 'hat':
      ctx.fillStyle = '#252932'
      ctx.fillRect(-r * 0.49, -r * 1.58, r * 0.98, r * 0.66)
      ctx.fillStyle = '#a62431'
      ctx.fillRect(-r * 0.49, -r * 1.1, r * 0.98, r * 0.16)
      ctx.fillStyle = '#252932'
      ctx.fillRect(-r * 0.72, -r * 0.96, r * 1.44, r * 0.17)
      break
    case 'scarf':
      ctx.translate(0, r * 0.8)
      ctx.scale(1.3, 1.3)
      ctx.translate(0, -r * 0.8)
      ctx.fillStyle = '#a62431'
      ctx.beginPath()
      ctx.moveTo(r * 0.25, r * 0.8)
      ctx.quadraticCurveTo(r * 0.46, r * 1.07, r * 0.52, r * 1.39 + 1)
      ctx.lineTo(r * 0.8 + 1, r * 1.29 + 1)
      ctx.quadraticCurveTo(r * 0.7, r * 0.97, r * 0.57, r * 0.72)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#cd3443'
      ctx.beginPath()
      ctx.moveTo(-r * 0.62 - 1, r * 0.65 - 1)
      ctx.quadraticCurveTo(0, r * 0.85 - 1, r * 0.62 + 1, r * 0.65 - 1)
      ctx.quadraticCurveTo(r * 0.71 + 1, r * 0.76, r * 0.59 + 1, r * 0.87 + 1)
      ctx.quadraticCurveTo(0, r * 1.1 + 1, -r * 0.59 - 1, r * 0.87 + 1)
      ctx.quadraticCurveTo(-r * 0.71 - 1, r * 0.76, -r * 0.62 - 1, r * 0.65 - 1)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#e34957'
      ctx.beginPath()
      ctx.ellipse(r * 0.51, r * 0.83, r * 0.16 + 0.5, r * 0.13 + 0.5, -0.3, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'branches':
      ctx.translate(0, -r * 0.2)
      ctx.strokeStyle = '#795037'
      ctx.lineWidth = Math.max(1.4, r * 0.09)
      ctx.lineCap = 'round'
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(side * r * 0.79, -r * 0.12)
        ctx.lineTo(side * r * 1.58, -r * 0.63)
        ctx.moveTo(side * r * 1.28, -r * 0.44)
        ctx.lineTo(side * r * 1.29, -r * 0.77)
        ctx.stroke()
      }
      break
  }
  ctx.restore()
}

/** 눈사람 몸통 단추를 tilt 만큼 기울여 그린다. */
function drawButtons(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, tilt = 0) {
  ctx.save()
  ctx.translate(x, y)
  if (tilt !== 0) ctx.rotate(tilt)
  ctx.fillStyle = '#1f2328'
  for (const dy of [-0.35, 0, 0.35]) {
    ctx.beginPath()
    ctx.arc(0, dy * r, Math.max(1, r * 0.08), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/**
 * 화면 맨 위에 눌리지 않는 캔버스를 깔고 테마별 마우스 효과(방울 · 쌓이는 눈과 눈사람 · 별빛)와 오브젝트 효과를 그린다.
 * 앱 레이아웃이 쓰며, 마우스 효과 설정을 끄거나 "움직임 줄이기" 가 켜져 있으면 그리지 않는다.
 */
export function MouseEffects() {
  const { active, effects, info } = useTheme()
  const ref = useRef<HTMLCanvasElement>(null)
  const on = effects && info.hasEffects && !prefersReducedMotion()

  useEffect(() => {
    const canvas = ref.current
    if (!on || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let w = 0
    let h = 0
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()

    let particles: Particle[] = []
    const ledges = new Map<Element | null, Ledge>()
    let lastSnowAt = 0
    let rects: ReturnType<typeof ledgeRects> = []
    const shapes = new WeakMap<Element, CardShape>()
    const cardSnow = new Map<HTMLElement, CardSnow>()
    const frameContexts = new Map<Ledge, CanvasRenderingContext2D>()
    let previousFrameAt = 0
    let previousRects: LedgeRect[] = []
    let scrolled = false
    let ledgeVelocity = new Map<Ledge, { x: number; y: number; scroll: boolean }>()
    const balls: Ball[] = []
    let skyTick = 0
    const snowmen: Snowman[] = []
    const mouthCurves = [1, 0, -1]
    let nextMouth = 0
    let grab: Ball | null = null
    let lastPX = 0
    const rectOf = (l: Ledge | null) => rects.find((r) => r.ledge === l)

    const attachedContext = (r: LedgeRect | undefined) => {
      const el = r?.ledge.el
      if (!r || !(el instanceof HTMLElement)) return ctx
      const already = frameContexts.get(r.ledge)
      if (already) return already
      let snow = cardSnow.get(el)
      if (!snow) {
        const style = getComputedStyle(el)
        if (style.overflowX !== 'visible' || style.overflowY !== 'visible') return ctx
        const layer = document.createElement('canvas')
        const local = layer.getContext('2d')
        if (!local) return ctx
        const positioned = style.position === 'static'
        if (positioned) el.classList.add(styles.snowAnchor)
        layer.className = styles.cardSnow
        layer.setAttribute('aria-hidden', 'true')
        el.append(layer)
        snow = { canvas: layer, ctx: local, positioned }
        cardSnow.set(el, snow)
      }
      if (snow.positioned && !el.classList.contains(styles.snowAnchor)) el.classList.add(styles.snowAnchor)
      const layer = snow.canvas
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const sx = r.width / Math.max(1, el.offsetWidth)
      const shape = shapes.get(el)
      const sy = (shape?.height ?? el.offsetHeight) / Math.max(1, el.offsetHeight)
      const width = el.clientWidth
      const height = SNOW_PAD_TOP + Math.min(el.clientHeight, SNOW_PAD_BOTTOM + Math.ceil(Math.max(r.leftRadius[1], r.rightRadius[1]) / sy))
      const top = -SNOW_PAD_TOP - el.clientTop
      if (layer.style.top !== `${top}px`) layer.style.top = `${top}px`
      if (layer.style.height !== `${height}px`) layer.style.height = `${height}px`
      if (layer.width !== Math.ceil(width * dpr)) layer.width = Math.ceil(width * dpr)
      if (layer.height !== Math.ceil(height * dpr)) layer.height = Math.ceil(height * dpr)
      snow.ctx.setTransform(dpr / sx, 0, 0, dpr / sy,
        dpr * (-el.clientLeft - r.left / sx), dpr * (SNOW_PAD_TOP - r.top / sy))
      frameContexts.set(r.ledge, snow.ctx)
      return snow.ctx
    }

    let modal = false
    let modalSince = 0
    let coverAt = 0
    let coverDirty = true
    const computeCover = () => {
      for (const r of rects) {
        const n = Math.ceil(r.width / COVER_STEP)
        const c = new Uint8Array(n)
        for (let k = 0; k < n; k++) {
          const x = r.left + Math.min(r.width - 1, k * COVER_STEP + COVER_STEP / 2)
          if (x < 0 || x >= w) continue
          c[k] = coveredAt(r.ledge.el, x, ledgeTop(r, x - r.left), h) ? 1 : 0
        }
        r.ledge.cover = c
      }
    }
    const setModal = (next: boolean) => {
      if (next === modal) return
      modal = next
      const now = performance.now()
      if (next) {
        modalSince = now
        if (grab || grabMan) up()
      } else {
        lastSnowAt += now - modalSince
        coverDirty = true
      }
      canvas.style.zIndex = next ? '0' : '60'
    }
    let checkTimer = 0
    let checkTimer2 = 0
    const check = () => {
      setModal(modalOpen(w, h))
      coverDirty = true
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const observer = new MutationObserver(() => {
      if (active !== 'christmas') return
      clearTimeout(checkTimer)
      clearTimeout(checkTimer2)
      checkTimer = window.setTimeout(check, 50)
      checkTimer2 = window.setTimeout(check, 400)
    })
    const hiddenBin = (l: Ledge, i: number) => !modal && binCovered(l, i)
    const ballHidden = (b: Ball) => !b.held && !!b.ledge && hiddenBin(b.ledge, Math.floor(b.x / BIN))
    const manHidden = (m: Snowman) => !m.held && !!m.ledge && hiddenBin(m.ledge, Math.floor(m.x / BIN))
    const surfaceBelow = (x: number, y: number) => {
      let best: { r: (typeof rects)[number]; top: number } | null = null
      for (const r of rects) {
        if (x < r.left || x > r.left + r.width) continue
        const top = snowTop(r, x - r.left)
        if (ledgeVisibleAt(r, x, top) && top >= y - 2 && (!best || top < best.top)) best = { r, top }
      }
      return best
    }
    const ballPos = (b: Ball) => {
      if (b.held || !b.ledge) return { x: b.hx, y: b.hy }
      const r = rectOf(b.ledge)
      if (!r) return null
      return { x: r.left + b.x, y: snowTop(r, b.x) - b.r }
    }
    const shatter = (x: number, y: number, r: number) => {
      const n = Math.min(40, Math.round(r * 1.6))
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI - Math.PI
        const sp = 1 + Math.random() * 3
        particles.push({ x: x + Math.cos(a) * r * 0.5, y: y + Math.sin(a) * r * 0.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.5, r: 1.4 + Math.random() * 2, life: 0, max: 100000, kind: 'snow', g: CHUNK_G })
      }
    }
    const manBase = (m: Snowman) => {
      if (m.held || !m.ledge) return { x: m.hx, y: m.hy }
      const r = rectOf(m.ledge)
      if (!r) return null
      return { x: r.left + m.x, y: snowTop(r, m.x) }
    }
    const manParts = (m: Snowman) => {
      const base = manBase(m)
      if (!base) return null
      const out: { x: number; y: number; r: number }[] = []
      let up = 0
      for (const pr of m.parts) {
        up += pr
        out.push({ x: base.x + Math.sin(m.wob) * up, y: base.y - Math.cos(m.wob) * up, r: pr })
        up += pr * 0.7
      }
      return out
    }
    let grabMan: {
      m: Snowman
      sx: number
      sy: number
      moved: boolean
      grabS: number
      grabU: number
      px: number
      py: number
      prevPx: number
      prevPy: number
      vx: number
      vy: number
    } | null = null

    const changeAccessory = (e: MouseEvent) => {
      if (active !== 'christmas' || e.button !== 2 || modal) return
      rects = ledgeRects(ledges, shapes, w, h, performance.now())
      for (let i = snowmen.length - 1; i >= 0; i--) {
        const m = snowmen[i]
        const parts = manParts(m)
        if (manHidden(m) || !parts?.some((p) => Math.hypot(e.clientX - p.x, e.clientY - p.y) <= p.r + 2)) continue
        e.preventDefault()
        const index = SNOWMAN_ACCESSORIES.indexOf(m.accessory)
        m.accessory = SNOWMAN_ACCESSORIES[(index + 1) % SNOWMAN_ACCESSORIES.length]
        m.wobV = 0.04
        const head = parts[parts.length - 1]
        for (let k = 0; k < 6 && particles.length < MAX_PARTICLES; k++) {
          const angle = Math.PI + (k + 0.5) * Math.PI / 6
          const dx = Math.cos(angle)
          const dy = Math.sin(angle)
          particles.push({ x: head.x + dx * (head.r + 3), y: head.y + dy * (head.r + 3), vx: dx * 0.75, vy: dy * 0.75, r: 2.5, life: 0, max: 18, kind: 'spark', hue: '#ffffff' })
        }
        if (!raf) raf = requestAnimationFrame(frame)
        return
      }
    }

    const down = (e: PointerEvent) => {
      if (active !== 'christmas' || e.button !== 0 || modal) return
      rects = ledgeRects(ledges, shapes, w, h, performance.now())
      for (const m of snowmen) {
        const ps = manParts(m)
        const base = manBase(m)
        if (!ps || !base || manHidden(m)) continue
        if (ps.some((q) => Math.hypot(e.clientX - q.x, e.clientY - q.y) <= q.r + 2)) {
          const dx = e.clientX - base.x
          const dy = e.clientY - base.y
          const cos = Math.cos(m.wob)
          const sin = Math.sin(m.wob)
          grabMan = {
            m,
            sx: e.clientX,
            sy: e.clientY,
            moved: false,
            grabS: dx * cos + dy * sin,
            grabU: dx * sin - dy * cos,
            px: e.clientX,
            py: e.clientY,
            prevPx: e.clientX,
            prevPy: e.clientY,
            vx: 0,
            vy: 0,
          }
          e.preventDefault()
          if (!raf) raf = requestAnimationFrame(frame)
          return
        }
      }
      for (const b of balls) {
        const p = ballPos(b)
        if (p && !ballHidden(b) && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= b.r + 3) {
          b.held = true
          b.hx = p.x
          b.hy = p.y
          b.vx = 0
          b.rolling = false
          grab = b
          lastPX = e.clientX
          e.preventDefault()
          return
        }
      }
      for (const r of rects) {
        if (e.clientX < r.left || e.clientX > r.left + r.width) continue
        const x = e.clientX - r.left
        const i = binAt(r, x)
        const top = ledgeTop(r, x)
        const depth = r.ledge.h[i] ?? 0
        if (depth >= ROLL_MIN_DEPTH && !hiddenBin(r.ledge, i) && e.clientY >= top - depth - 6 && e.clientY <= top + 4) {
          const b: Ball = { ledge: r.ledge, x: e.clientX - r.left, r: BALL_START_R, held: false, hx: 0, hy: 0, vx: 0, vy: 0, rolling: true, spin: 0 }
          balls.push(b)
          grab = b
          lastPX = e.clientX
          e.preventDefault()
          if (!raf) raf = requestAnimationFrame(frame)
          return
        }
      }
    }
    let dragV = 0
    const drag = (e: PointerEvent) => {
      if (grabMan) {
        const g = grabMan
        g.px = e.clientX
        g.py = e.clientY
        if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 4) {
          const base = manBase(g.m)
          if (!base) return
          g.m.hx = base.x
          g.m.hy = base.y
          g.moved = true
          g.m.held = true
          g.m.ledge = null
          g.prevPx = e.clientX
          g.prevPy = e.clientY
          g.vx = 0
          g.vy = 0
        }
        if (g.moved) {
          const cos = Math.cos(g.m.wob)
          const sin = Math.sin(g.m.wob)
          g.m.hx = g.px - (g.grabS * cos + g.grabU * sin)
          g.m.hy = g.py - (g.grabS * sin - g.grabU * cos)
        }
        if (!raf) raf = requestAnimationFrame(frame)
        return
      }
      if (!grab) return
      const dx = e.clientX - lastPX
      lastPX = e.clientX
      dragV = dragV * 0.6 + dx * 0.4
      if (grab.rolling && grab.ledge) {
        const r = rectOf(grab.ledge)
        if (!r) return
        const inset = Math.min(grab.r, r.width / 2)
        grab.x = Math.max(inset, Math.min(r.width - inset, e.clientX - r.left))
        grab.spin += dx / Math.max(grab.r, 1)
        if (dx !== 0) grab.r = eatSnow(grab.ledge.h, grab.x, grab.r, dx)
      } else {
        grab.hx = e.clientX
        grab.hy = e.clientY
      }
      lastSnowAt = performance.now()
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const up = () => {
      if (grabMan) {
        const g = grabMan
        grabMan = null
        if (!g.moved) {
          const { height } = manMassProps(g.m.parts)
          const lever = Math.max(0.35, Math.min(1.25, g.grabU / Math.max(height * 0.65, 1)))
          const dir = Math.abs(g.grabS) > 2 ? (g.grabS > 0 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1
          g.m.wobV += dir * 0.11 * lever
        } else {
          g.m.held = false
          g.m.vy = 0
        }
        if (!raf) raf = requestAnimationFrame(frame)
        return
      }
      const b = grab
      grab = null
      if (!b) return
      if (b.rolling) {
        b.rolling = false
        b.vx = Math.max(-8, Math.min(8, dragV))
        dragV = 0
        if (!raf) raf = requestAnimationFrame(frame)
        return
      }
      b.held = false
      if (b.r >= SNOWMAN_MIN_R) {
        const now = performance.now()
        for (const o of balls) {
          if (o === b || o.r < SNOWMAN_MIN_R) continue
          const p = ballPos(o)
          if (p && o.ledge && Math.hypot(b.hx - p.x, b.hy - p.y) < b.r + o.r) {
            const parts = [o.r, b.r].sort((a, c) => c - a)
            snowmen.push({
              ledge: o.ledge,
              x: o.x,
              parts,
              wob: 0,
              wobV: 0.06,
              held: false,
              hx: 0,
              hy: 0,
              vy: 0,
              nextBlinkAt: now + 3500 + Math.random() * 3500,
              mouthCurve: mouthCurves[nextMouth],
              accessory: null,
            })
            nextMouth = (nextMouth + 1) % mouthCurves.length
            balls.splice(balls.indexOf(o), 1)
            balls.splice(balls.indexOf(b), 1)
            if (!raf) raf = requestAnimationFrame(frame)
            return
          }
        }
        for (const m of snowmen) {
          if (!m.ledge || m.held || manHidden(m)) continue
          const head = manParts(m)?.at(-1)
          if (!head) continue
          const topY = head.y - head.r
          if (Math.abs(b.hx - head.x) < b.r + head.r && Math.abs(b.hy - topY) < b.r * 2 + 10) {
            m.parts.push(b.r)
            m.parts.sort((a, c) => c - a)
            m.nextBlinkAt = now + 3500 + Math.random() * 3500
            m.wobV += (Math.random() < 0.5 ? -1 : 1) * 0.05
            balls.splice(balls.indexOf(b), 1)
            if (!raf) raf = requestAnimationFrame(frame)
            return
          }
        }
      }
      b.ledge = null
      b.vy = 0
      b.vx = Math.max(-6, Math.min(6, dragV * 0.5))
      dragV = 0
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const mouse = { x: -999, y: -999, seen: false }
    let lastSpawn = 0
    const move = (e: PointerEvent) => {
      mouse.x = e.clientX
      mouse.y = e.clientY
      mouse.seen = true
      const now = performance.now()
      const christmas = active === 'christmas'
      if (christmas && modal) return
      if (now - lastSpawn > (christmas ? 20 : 35) && particles.length < MAX_PARTICLES) {
        lastSpawn = now
        for (let k = 0; k < (christmas ? 2 : 1); k++) particles.push(...spawn(active, mouse.x, mouse.y))
      }
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const leave = () => {
      mouse.seen = false
    }

    let raf = 0
    const frame = () => {
      raf = 0
      ctx.clearRect(0, 0, w, h)

      const now = performance.now()
      const piling = active === 'christmas'
      if (piling) {
        frameContexts.clear()
        for (const [el, snow] of cardSnow) {
          if (!el.isConnected) {
            removeCardSnow(el, snow)
            cardSnow.delete(el)
            ledges.delete(el)
          } else {
            snow.ctx.resetTransform()
            snow.ctx.clearRect(0, 0, snow.canvas.width, snow.canvas.height)
          }
        }
        const before = previousRects
        const dt = now - previousFrameAt
        previousFrameAt = now
        rects = ledgeRects(ledges, shapes, w, h, now)
        previousRects = rects
        const current = new Map(rects.map((r) => [r.ledge, r]))
        for (const [el, l] of ledges) {
          if (!(el instanceof HTMLElement)) continue
          if (!el.isConnected) ledges.delete(el)
          const snow = cardSnow.get(el)
          if (snow && !current.has(l)) {
            removeCardSnow(el, snow)
            cardSnow.delete(el)
          }
        }
        const elapsed = Math.max(0.25, dt / (1000 / 60))
        const nextVelocity = new Map<Ledge, { x: number; y: number; scroll: boolean }>()
        for (const previous of before) {
          const el = previous.ledge.el
          if (!el?.isConnected || modal || dt <= 0 || dt > 60) continue
          const r = current.get(previous.ledge)
          const position = r ?? el.getBoundingClientRect()
          const dx = position.left - previous.left
          const dy = position.top - previous.top
          if (Math.abs(position.width - previous.width) > 1 || Math.abs(dx) > w * 0.5 || Math.abs(dy) > h * 0.5) continue
          const vx = dx / elapsed
          const vy = dy / elapsed
          const prior = ledgeVelocity.get(previous.ledge)
          if ((vx !== 0 || vy !== 0) && r) nextVelocity.set(r.ledge, { x: vx, y: vy, scroll: scrolled })
          coverDirty ||= dx !== 0 || dy !== 0
          const ax = (vx - (prior?.x ?? 0)) / elapsed
          const ay = (vy - (prior?.y ?? 0)) / elapsed
          const inheritedVelocity = Math.max(-9, Math.min(9, prior?.y ?? 0))
          const strongest = Math.max(Math.abs(ax), Math.abs(ay))
          const releases = (scrolled || prior?.scroll) && ay > BODY_RELEASE_ACCELERATION
          if (strongest > BALL_SLIDE_ACCELERATION || releases) {
            for (const b of balls) {
              if (b.ledge !== previous.ledge || b.held || b === grab || ballHidden(b)) continue
              if (releases) {
                b.hx = previous.left + b.x
                b.hy = snowTop(previous, b.x) - b.r
                b.vx = Math.max(-12, Math.min(12, b.vx + (prior?.x ?? 0)))
                b.vy = inheritedVelocity
                b.ledge = null
              } else if (r) {
                const slope = snowSlope(r, b.x, b.r)
                const impulse = -ax * 0.24 + Math.max(-1, Math.min(1, slope)) * Math.abs(ay) * 0.3
                b.vx = Math.max(-9, Math.min(9, b.vx + impulse))
              }
            }
          }
          if (releases) {
            for (const m of snowmen) {
              if (m.ledge !== previous.ledge || m.held || m === grabMan?.m || manHidden(m)) continue
              m.hx = previous.left + m.x
              m.hy = snowTop(previous, m.x)
              m.vy = inheritedVelocity
              m.ledge = null
            }
          }
          if (r && r.ledge.h.length && strongest > POWDER_SLIDE_ACCELERATION) {
            const powder = r.ledge.powder ??= { looseness: 0, drift: 0 }
            powder.looseness = Math.min(1, powder.looseness + (strongest - POWDER_SLIDE_ACCELERATION) / 10)
            powder.drift = Math.max(-2.5, Math.min(2.5, powder.drift - ax * 0.18))
          }
          if (ay > POWDER_RELEASE_ACCELERATION) {
            const hs = previous.ledge.h
            const fraction = Math.min(0.32, (ay - POWDER_RELEASE_ACCELERATION) / 45)
            for (let i = 0; i < hs.length && particles.length < MAX_PARTICLES; i++) {
              const depth = hs[i] ?? 0
              if (depth < 0.7 || binCovered(previous.ledge, i)) continue
              const x = previous.left + binCenter(previous, i)
              const y = snowTop(previous, x - previous.left)
              if (!ledgeVisibleAt(previous, x, y)) continue
              const amount = depth * fraction
              hs[i] = depth - amount
              particles.push({ x, y: y - 1, vx: Math.max(-6, Math.min(6, prior?.x ?? 0)),
                vy: inheritedVelocity, r: Math.min(3, 1 + amount * 0.45),
                life: 8, max: 100000, kind: 'snow', g: CHUNK_G, snowDepth: amount })
            }
          }
        }
        ledgeVelocity = nextVelocity
        if (!modal) {
          for (const r of rects) {
            slidePowder(r, Math.min(2, elapsed), (i, depth, velocity) => {
              if (particles.length >= MAX_PARTICLES) return false
              const localX = binCenter(r, i)
              const x = r.left + localX
              const y = snowTop(r, localX)
              if (!ledgeVisibleAt(r, x, y)) return false
              const support = ledgeVelocity.get(r.ledge)
              const vx = Math.sign(velocity) * Math.max(1.3, Math.abs(velocity)) + (support?.x ?? 0)
              particles.push({ x: x + Math.sign(velocity) * (BIN / 2), y: y - 0.5, vx, vy: Math.max(-9, Math.min(9, support?.y ?? 0)),
                r: Math.min(3, 1 + depth * 0.45), life: 8, max: 100000, kind: 'snow', g: CHUNK_G, snowDepth: depth })
              return true
            })
          }
        }
        scrolled = false
        if (rects.length !== before.length || rects.some((r) => !r.ledge.cover)) coverDirty = true
      }
      if (piling && !modal && (coverDirty ? now - coverAt > COVER_MIN_MS : now - coverAt > COVER_EVERY_MS)) {
        computeCover()
        coverAt = now
        coverDirty = false
      }
      if (piling && ++skyTick % SKY_EVERY === 0 && particles.length < MAX_PARTICLES && document.visibilityState === 'visible') {
        particles.push({ x: Math.random() * w, y: -6, vx: (Math.random() - 0.5) * 0.4, vy: 0.5 + Math.random() * 0.7, r: 1.2 + Math.random() * 1.6, life: 0, max: 100000, kind: 'snow', sky: true })
      }
      particles = particles.filter((p) => p.life < p.max && p.y < h + 20)
      for (const p of particles) {
        if (piling && !modal && p.kind === 'snow') {
          const nx = p.x + p.vx
          const ny = p.y + p.vy + (p.g ?? 0)
          let hit: { r: LedgeRect; i: number; y: number } | undefined
          for (const r of rects) {
            if (!r.ledge.el) continue
            const x = nx - r.left
            if (x < 0 || x > r.width) continue
            const i = binAt(r, x)
            if (binCovered(r.ledge, i)) continue
            const y = snowTop(r, x)
            if (ledgeVisibleAt(r, nx, y) && p.y <= y && ny >= y && (!hit || y < hit.y)) hit = { r, i, y }
          }
          if (hit && !holdsSnow(hit.r, hit.i)) {
            const x = binCenter(hit.r, hit.i)
            p.vx = x < hit.r.leftRadius[0] ? -1.3 : 1.3
            p.vy = 0.8
            p.g = CHUNK_G
            p.y = hit.y - 1
          } else if (hit) {
            const { r, i } = hit
            const amt = p.snowDepth ?? p.r * (p.sky ? SKY_DEPOSIT : 1)
            for (let k = -1; k <= 1; k++) {
              const j = i + k
              if (j < 0 || j >= binCount(r) || !holdsSnow(r, j) || binCovered(r.ledge, j)) continue
              r.ledge.h[j] = Math.min(PILE_MAX, (r.ledge.h[j] ?? 0) + amt * (k === 0 ? 0.5 : 0.25))
            }
            p.life = p.max
            if (!p.sky) lastSnowAt = now
          }
          if (p.life >= p.max) continue
        }
        p.life++
        if (p.life <= 0) continue
        p.x += p.vx + (p.kind === 'bubble' ? Math.sin((p.life + p.r * 10) / 14) * 0.4 : p.kind === 'z' ? Math.sin(p.life / 9) * 0.5 : 0)
        if (p.g) p.vy += p.g
        if (p.kind === 'spark' && p.g) {
          p.vx *= 0.94
          p.vy *= 0.94
        }
        if (p.kind === 'puff') {
          p.vx *= 0.95
          p.vy *= 0.95
          p.r += 0.35
        }
        p.y += p.vy
        const t = p.life / p.max
        const alpha = p.kind === 'snow' && piling ? Math.min(1, p.life / 8) : t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85
        if (p.kind === 'bubble') {
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255,255,255,${0.1 * alpha})`
          ctx.fill()
          ctx.strokeStyle = `rgba(255,255,255,${0.75 * alpha})`
          ctx.lineWidth = 1.2
          ctx.stroke()
          ctx.beginPath()
          ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.18, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255,255,255,${0.9 * alpha})`
          ctx.fill()
        } else if (p.kind === 'puff') {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r)
          g.addColorStop(0, `rgba(${p.hue},${0.75 * alpha})`)
          g.addColorStop(0.5, `rgba(${p.hue},${0.35 * alpha})`)
          g.addColorStop(1, `rgba(${p.hue},0)`)
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.fill()
        } else if (p.kind === 'z') {
          ctx.font = `700 ${Math.round(p.r + t * 6)}px system-ui, sans-serif`
          ctx.fillStyle = `rgba(233,229,245,${0.95 * alpha})`
          ctx.shadowColor = 'rgba(139,92,246,0.9)'
          ctx.shadowBlur = 8
          ctx.fillText('z', p.x, p.y)
          ctx.shadowBlur = 0
        } else if (p.kind === 'snow') {
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255,255,255,${0.9 * alpha})`
          ctx.fill()
        } else {
          ctx.globalAlpha = alpha
          ctx.strokeStyle = p.hue ?? '#ffffff'
          ctx.lineWidth = 1.5
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(p.x - p.r, p.y)
          ctx.lineTo(p.x + p.r, p.y)
          ctx.moveTo(p.x, p.y - p.r)
          ctx.lineTo(p.x, p.y + p.r)
          ctx.stroke()
          ctx.globalAlpha = 1
        }
      }

      let snowLeft = false
      if (piling) {
        const melting = !modal && now - lastSnowAt > MELT_AFTER_MS
        for (const r of rects) {
          const hs = r.ledge.h
          if (hs.length === 0) continue
          hs.length = Math.min(hs.length, binCount(r))
          if (!modal) {
            for (let i = 0; i < hs.length; i++) if (!holdsSnow(r, i)) hs[i] = 0
            settle(r)
          }
          let any = false
          for (let i = 0; i < hs.length; i++) {
            if (melting && hs[i]) hs[i] = Math.max(0, hs[i] - MELT_PER_FRAME)
            if ((hs[i] ?? 0) > 0.05) any = true
          }
          const ctx = attachedContext(r)
          ctx.beginPath()
          let start = -1
          for (let i = 0; i <= hs.length; i++) {
            const show = (hs[i] ?? 0) > 0.05 && !hiddenBin(r.ledge, i)
            if (show) {
              if (start < 0) {
                start = i
                ctx.moveTo(r.left + i * BIN, ledgeTop(r, i * BIN))
              }
              const x = binCenter(r, i)
              ctx.lineTo(r.left + x, snowTop(r, x))
            } else if (start >= 0) {
              const end = Math.min(i * BIN, r.width)
              ctx.lineTo(r.left + end, ledgeTop(r, end))
              for (let j = i - 1; j >= start; j--) {
                const x = binCenter(r, j)
                ctx.lineTo(r.left + x, ledgeTop(r, x))
              }
              ctx.closePath()
              start = -1
            }
          }
          ctx.fillStyle = 'rgba(255,255,255,0.95)'
          ctx.shadowColor = 'rgba(120,150,190,0.45)'
          ctx.shadowBlur = 3
          ctx.fill()
          ctx.shadowBlur = 0
          if (any) snowLeft = true
          else hs.length = 0
        }
      }

      let moving = false
      if (piling) {
        for (const b of balls) {
          if (!b.held && !b.ledge) {
            b.vy = Math.min(b.vy + 0.5, 14)
            const ny = b.hy + b.vy
            b.hx += b.vx
            const sfc = surfaceBelow(b.hx, b.hy + b.r)
            if (sfc && ny + b.r >= sfc.top) {
              if (b.vy >= BALL_BREAK_V) {
                shatter(b.hx, sfc.top - b.r * 0.5, b.r)
                b.r = 0
                continue
              }
              b.ledge = sfc.r.ledge
              b.vx = Math.max(-9, Math.min(9, b.vx - (ledgeVelocity.get(b.ledge)?.x ?? 0)))
              b.x = Math.max(0, Math.min(sfc.r.width, b.hx - sfc.r.left))
              b.vy = 0
            } else if (ny > h + 60) {
              b.r = 0
            } else {
              b.hy = ny
              moving = true
            }
          }
          if (!b.held && b.ledge && !b.rolling) {
            const r = rectOf(b.ledge)
            if (r) {
              const hs = b.ledge.h
              const slope = snowSlope(r, b.x, b.r)
              b.vx = (b.vx + slope * SLOPE_G) * ROLL_FRICTION
              if (Math.abs(b.vx) < 0.35 && Math.abs(slope) < ROLL_STOP_SLOPE) b.vx = 0
              if (b.vx !== 0) {
                b.x += b.vx
                b.spin += b.vx / Math.max(b.r, 1)
                b.r = eatSnow(hs, b.x, b.r, b.vx)
                moving = true
                if (b.x < 0 || b.x > r.width) {
                  b.hx = r.left + b.x
                  b.hy = ledgeTop(r, Math.max(0, Math.min(r.width, b.x))) - b.r
                  const support = ledgeVelocity.get(b.ledge)
                  b.vx += support?.x ?? 0
                  b.vy = Math.max(-9, Math.min(9, (support?.y ?? 0) - 1))
                  b.ledge = null
                }
              }
            }
          }
          const p = ballPos(b)
          if (!p || b.r <= 0 || ballHidden(b)) continue
          const r = rectOf(b.ledge)
          const overhang = r && (p.x - b.r < r.left || p.x + b.r > r.left + r.width || p.y - b.r < r.top - SNOW_PAD_TOP)
          drawBall(b.held || overhang ? ctx : attachedContext(r), p.x, p.y, b.r, b.spin)
        }
        for (let i = balls.length - 1; i >= 0; i--) if (balls[i].r <= 0) balls.splice(i, 1)
        for (let mi = snowmen.length - 1; mi >= 0; mi--) {
          const m = snowmen[mi]
          if (m.held && grabMan && grabMan.m === m && grabMan.moved) {
            const g = grabMan
            const nvx = Math.max(-45, Math.min(45, g.px - g.prevPx))
            const nvy = Math.max(-45, Math.min(45, g.py - g.prevPy))
            const ax = Math.max(-35, Math.min(35, nvx - g.vx))
            const ay = Math.max(-35, Math.min(35, nvy - g.vy))
            g.prevPx = g.px
            g.prevPy = g.py
            g.vx = nvx
            g.vy = nvy

            const { comUp, height, ig } = manMassProps(m.parts)
            const rS = -g.grabS
            const rU = comUp - g.grabU
            const J = ig + rS * rS + rU * rU

            const cos = Math.cos(m.wob)
            const sin = Math.sin(m.wob)
            const Rx = rS * cos + rU * sin
            const Ry = rS * sin - rU * cos

            const driveX = ax * 0.36 + nvx * 0.045
            const driveY = ay * 0.36 + nvy * 0.045
            const inertialAlpha = (Ry * driveX - Rx * driveY) / J

            const GRAV_HOLD = 2.6
            let gravAlpha: number
            if (rU < 0) {
              gravAlpha = (GRAV_HOLD * Rx) / J - 0.015 * Math.sin(m.wob)
            } else {
              const gripK = 0.055 + 0.025 * Math.min(1, rU / Math.max(height, 1))
              gravAlpha = (GRAV_HOLD * 0.45 * rS * cos) / J - gripK * Math.sin(m.wob)
            }

            m.wobV = (m.wobV + inertialAlpha + gravAlpha) * 0.9
            m.wob += m.wobV
            if (m.wob > 1.25) {
              m.wob = 1.25
              m.wobV *= -0.25
            } else if (m.wob < -1.25) {
              m.wob = -1.25
              m.wobV *= -0.25
            }

            const nCos = Math.cos(m.wob)
            const nSin = Math.sin(m.wob)
            m.hx = g.px - (g.grabS * nCos + g.grabU * nSin)
            m.hy = g.py - (g.grabS * nSin - g.grabU * nCos)
            moving = true
          } else {
            if (!m.held && !m.ledge) {
              m.vy = Math.min(m.vy + 0.5, 16)
              const sfc = surfaceBelow(m.hx, m.hy)
              if (sfc && m.hy + m.vy >= sfc.top) {
                if (m.vy >= SNOWMAN_BREAK_V) {
                  let up = 0
                  for (const pr of m.parts) {
                    up += pr
                    balls.push({ ledge: null, x: 0, r: pr, held: false, hx: m.hx + (Math.random() - 0.5) * pr, hy: sfc.top - up, vx: (Math.random() - 0.5) * 5, vy: -2 - Math.random() * 2, rolling: false, spin: 0 })
                    up += pr * 0.7
                  }
                  shatter(m.hx, sfc.top, 6)
                  snowmen.splice(mi, 1)
                  continue
                }
                m.ledge = sfc.r.ledge
                m.x = Math.max(0, Math.min(sfc.r.width, m.hx - sfc.r.left))
                m.wobV += (Math.random() < 0.5 ? -1 : 1) * m.vy * 0.01
                m.vy = 0
              } else if (m.hy > h + 120) {
                snowmen.splice(mi, 1)
                continue
              } else {
                m.hy += m.vy
              }
              moving = true
            }
            if (m.wob !== 0 || m.wobV !== 0) {
              m.wobV += -m.wob * 0.08
              m.wobV *= 0.92
              m.wob += m.wobV
              if (Math.abs(m.wob) < 0.002 && Math.abs(m.wobV) < 0.002) {
                m.wob = 0
                m.wobV = 0
              } else moving = true
            }
          }
          const ps = manParts(m)
          if (!ps || manHidden(m)) continue
          const blinking = now >= m.nextBlinkAt && now < m.nextBlinkAt + 140
          if (blinking) {
            moving = true
          } else if (now >= m.nextBlinkAt + 140) {
            m.nextBlinkAt = now + 3500 + Math.random() * 4000
          }
          const r = rectOf(m.ledge)
          const overhang = r && ps.some((p, i) => {
            const accessoryPart = m.accessory === 'branches' ? ps.length - 2 : ps.length - 1
            const radius = m.accessory && i === accessoryPart ? p.r * (m.accessory === 'scarf' ? 2 : 1.8) : p.r
            return p.x - radius < r.left || p.x + radius > r.left + r.width || p.y - radius < r.top - SNOW_PAD_TOP
          })
          const ctxForMan = m.held || overhang ? ctx : attachedContext(r)
          if (m.accessory === 'branches') drawSnowmanAccessory(ctxForMan, ps[ps.length - 2], m.wob, m.accessory)
          ps.forEach((q, k) => {
            drawBall(ctxForMan, q.x, q.y, q.r, 0)
            if (k === ps.length - 1) {
              const d = Math.hypot(mouse.x - q.x, mouse.y - q.y) || 1
              const look = mouse.seen ? Math.min(1, d / 80) : 0
              const wx = ((mouse.x - q.x) / d) * look
              const wy = ((mouse.y - q.y) / d) * look
              const cos = Math.cos(-m.wob)
              const sin = Math.sin(-m.wob)
              drawFace(ctxForMan, q.x, q.y, q.r, wx * cos - wy * sin, wx * sin + wy * cos, m.wob, blinking, m.mouthCurve)
            } else if (k > 0) drawButtons(ctxForMan, q.x, q.y, q.r, m.wob)
          })
          if (m.accessory === 'hat' || m.accessory === 'scarf') drawSnowmanAccessory(ctxForMan, ps[ps.length - 1], m.wob, m.accessory)
        }
        if (grabMan) moving = true
        if (grab) moving = true
      }

      if (particles.length > 0 || snowLeft || moving || piling) raf = requestAnimationFrame(frame)
    }

    const scroll = () => {
      if (active !== 'christmas') return
      scrolled = true
      coverDirty = true
      if (!raf) raf = requestAnimationFrame(frame)
    }
    if (active === 'christmas') {
      raf = requestAnimationFrame(frame)
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'aria-modal', 'role', 'class', 'hidden'] })
      check()
    }
    const onResize = () => {
      resize()
      previousFrameAt = 0
      ledgeVelocity.clear()
      coverDirty = true
    }
    const offFx = onFx((fx) => {
      if (fx.kind === 'meteors' || particles.length >= MAX_PARTICLES) return
      particles.push(...spawnFx(fx))
      if (!raf) raf = requestAnimationFrame(frame)
    })
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', down)
    window.addEventListener('contextmenu', changeAccessory)
    window.addEventListener('pointermove', drag, { passive: true })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('scroll', scroll, { passive: true, capture: true })
    window.addEventListener('resize', onResize)
    document.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('contextmenu', changeAccessory)
      window.removeEventListener('pointermove', drag)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('scroll', scroll, { capture: true })
      window.removeEventListener('resize', onResize)
      observer.disconnect()
      for (const [el, snow] of cardSnow) removeCardSnow(el, snow)
      clearTimeout(checkTimer)
      clearTimeout(checkTimer2)
      canvas.style.zIndex = '60'
      document.removeEventListener('pointerleave', leave)
      offFx()
      if (raf) cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, w, h)
    }
  }, [on, active])

  if (!on) return null
  return (
    <>
      {active === 'space' && <ShootingStars />}
      <canvas ref={ref} aria-hidden style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 60, pointerEvents: 'none' }} />
    </>
  )
}
