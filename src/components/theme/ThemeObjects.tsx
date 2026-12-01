import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { prefersReducedMotion, useTheme, type ThemeId } from '../../lib/theme'
import { Playful, type PlayKind } from './Playful'
import s from './ThemeObjects.module.css'

// @jbkim4040 @gaeul2854
/** 테마 오브젝트를 놓을 수 있는 화면 자리(본문 위 · 사이드바 · 카드 등). */
export type ObjectSlot =
  | 'header'
  | 'page'
  | 'sidebar'
  | 'hero'
  | 'tasks'
  | 'schedule'
  | 'notices'

/** 오브젝트 그림 하나를 놓을 자리와 모양(묶음 번호 · 위치 · 크기 · 움직임). */
type Placement = {
  set: number
  slot: ObjectSlot
  src: string
  style: CSSProperties
  wideOnly?: boolean
  tallOnly?: boolean
  sway?: number
  rope?: Rope
  spin?: { tilt: number; squash: number; period: number; origin: string }
  drift?: boolean
  play?: PlayKind
}
/** 매달린 장식의 끈: 그림 안에서 끈이 붙는 가로 위치와 끈 윗끝 높이(px). */
type Rope = { x: number; top: number }

/** 테마별 오브젝트 그림 묶음. pixel 이면 늘려도 뭉개지지 않게 그리고, glow 면 둘레로 빛이 번진다. */
type ThemeObjectSet = { pixel?: boolean; glow?: boolean; items: Placement[] }

const X = import.meta.glob<string>('../../assets/themes/christmas/*.png', { eager: true, import: 'default' })
const SPARKLE_FILES = import.meta.glob<string>('../../assets/themes/christmas/sparkles/*.png', { eager: true, import: 'default' })
const SMALL = [3, 5, 6, 9, 13, 25, 28, 30, 32, 33]
const STARS = [1, 2]
/** 크리스마스 반짝이 n 번 그림 주소를 찾는다. */
const sparkle = (n: number) => SPARKLE_FILES[`../../assets/themes/christmas/sparkles/sparkle_${String(n).padStart(2, '0')}.png`]
const SPARKLES = [...Array.from({ length: 34 }, (_, i) => sparkle(SMALL[i % SMALL.length])), ...STARS.map(sparkle)]
/** 크리스마스 테마 그림 주소를 이름으로 찾는다. */
const x = (name: string) => X[`../../assets/themes/christmas/${name}.png`]

/** 반짝이를 흩뿌릴 자리를 번호로 계산한다(새로 고쳐도 늘 같은 모양). */
const scatter = (i: number, seed: number) => {
  const r = (n: number) => {
    const v = Math.sin(i * 12.9898 + n * 78.233 + seed) * 43758.5453
    return v - Math.floor(v)
  }
  return { left: `${(r(1) * 96 + 2).toFixed(2)}%`, top: `${(r(2) * 94 + 3).toFixed(2)}%`, opacity: 0.55 + r(3) * 0.45, transform: `scale(${(0.6 + r(4) * 0.5).toFixed(2)})` }
}

const CHRISTMAS: Placement[] = [
  { set: 0, slot: 'header', src: x('ornament_garland_lights_left'), style: { left: 'calc(5% + 0px)', top: 0, width: 504 } },
  { set: 0, slot: 'header', src: x('ornament_garland_lights_right'), style: { left: 'calc(5% + 656px)', top: 0, width: 476 } },
  { set: 0, slot: 'header', src: x('ornament_bow_wire'), style: { left: 'calc(5% + 503px)', top: -2, width: 166 } },
  { set: 0, slot: 'header', src: x('ornament_bow'), style: { left: 'calc(5% + 507px)', top: -2, width: 146 }, sway: 5 },
  { set: 0, slot: 'header', src: x('ornament_ball_red'), style: { left: 'calc(5% + 199px)', top: 40, width: 39 }, rope: { x: 20, top: 26 }, wideOnly: true },
  { set: 0, slot: 'header', src: x('ornament_sock'), style: { left: 'calc(5% + 266px)', top: 40, width: 52 }, sway: 14, wideOnly: true },
  { set: 0, slot: 'header', src: x('ornament_snowflake'), style: { left: 'calc(5% + 342px)', top: 37, transformOrigin: '32.5px 0', width: 58 }, sway: 14, wideOnly: true },
  { set: 0, slot: 'header', src: x('ornament_star'), style: { left: 'calc(5% + 419px)', top: 40, width: 53 }, rope: { x: 22, top: 15 }, wideOnly: true },
  { set: 0, slot: 'header', src: x('ornament_candy_cane'), style: { left: 'calc(5% + 719px)', top: 40, width: 37 }, rope: { x: 18, top: 11 }, wideOnly: true },
  { set: 0, slot: 'header', src: x('ornament_gift'), style: { left: 'calc(5% + 778px)', top: 36, transformOrigin: '24px 0', width: 62 }, sway: 14, wideOnly: true },
  { set: 0, slot: 'header', src: x('ornament_ball_right'), style: { left: 'calc(5% + 858px)', top: 40, width: 48 }, rope: { x: 29.5, top: 25 }, wideOnly: true },

  { set: 0, slot: 'hero', src: x('snowbank_hero_top'), style: { left: 0, top: -20, width: '100%', height: 36, clipPath: 'inset(0 12% 0 8%)' } } ,
  { set: 0, slot: 'hero', src: x('snowbank_hero_bottom'), style: { left: 0, bottom: -6, width: '100%', height: 38 } },
  { set: 0, slot: 'hero', src: x('stamp_tree'), style: { right: -24, top: '46%', width: 62 }, wideOnly: true },

  { set: 0, slot: 'tasks', src: x('gift_pile_card_lantern'), style: { right: '15%', bottom: -6, width: 'min(360px, 34%)' }, wideOnly: true },

  { set: 0, slot: 'sidebar', src: x('gift_pile_sidebar'), style: { right: 18, bottom: 168, width: 150 }, tallOnly: true },

  { set: 0, slot: 'sidebar', src: sparkle(3), style: { right: 10, top: 58, width: 20, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(30), style: { right: 40, top: 96, width: 12, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(5), style: { right: 12, top: 240, width: 18, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(28), style: { right: 30, top: 296, width: 14, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(32), style: { left: 4, top: 322, width: 12, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(6), style: { right: 10, top: 398, width: 18, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(13), style: { right: 34, top: 452, width: 14, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(33), style: { left: 5, top: 478, width: 12, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(9), style: { right: 12, top: 552, width: 18, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(25), style: { right: 32, top: 606, width: 14, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(30), style: { left: 4, top: 632, width: 12, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(28), style: { right: 14, top: 700, width: 14, opacity: 0.8, imageRendering: 'auto' } },
  { set: 0, slot: 'sidebar', src: sparkle(5), style: { left: 6, top: 180, width: 14, opacity: 0.8, imageRendering: 'auto' } },

  ...SPARKLES.map((src, i): Placement => ({ set: 0, slot: 'page', src, style: scatter(i, 7) })),
]

const O = import.meta.glob<string>('../../assets/themes/ocean/**/*.png', { eager: true, import: 'default' })
/** 바다 테마 그림 주소를 이름으로 찾는다. */
const o = (name: string) => O[`../../assets/themes/ocean/${name}.png`]

const OCEAN: Placement[] = [
  { set: 0, slot: 'header', src: o('whale'), style: { left: '20.4%', top: 4, width: 211 } },
  { set: 0, slot: 'header', src: o('fish/fish_school_top'), style: { left: '37%', top: 52, width: 150 }, wideOnly: true },
  { set: 0, slot: 'header', src: o('bubbles/bubble_top_1'), style: { left: '34.6%', top: 36, width: 26 } },
  { set: 0, slot: 'header', src: o('bubbles/bubble_top_2'), style: { left: '20.2%', top: 70, width: 18 } },

  { set: 0, slot: 'hero', src: o('jellyfish'), style: { right: '12%', top: 10, width: 34 }, wideOnly: true },
  { set: 0, slot: 'hero', src: o('coral_card_blue'), style: { right: '15%', bottom: 4, width: 80 }, wideOnly: true },
  { set: 0, slot: 'hero', src: o('bubbles/bubble_card_1'), style: { right: '24.5%', bottom: 26, width: 18 }, wideOnly: true },

  { set: 0, slot: 'tasks', src: o('sea_turtle'), style: { right: '22.4%', top: 56, width: 110 }, wideOnly: true },
  { set: 0, slot: 'tasks', src: o('fish/fish_card_small'), style: { right: '34%', bottom: 26, width: 48 }, wideOnly: true },

  { set: 0, slot: 'notices', src: o('coral_bottom_right'), style: { right: 0, bottom: 0, width: 114 } },
  { set: 0, slot: 'notices', src: o('starfish'), style: { right: 56, bottom: 2, width: 62 } },

  { set: 0, slot: 'sidebar', src: o('fish/fish_sidebar_1'), style: { right: 56, top: 236, width: 64 } },
  { set: 0, slot: 'sidebar', src: o('fish/fish_sidebar_2'), style: { right: 46, top: 492, width: 64 } },
  { set: 0, slot: 'sidebar', src: o('seaweed_sidebar_left'), style: { left: 0, bottom: 150, width: 120, clipPath: 'inset(40% 0 0 0)' }, tallOnly: true },
  { set: 0, slot: 'sidebar', src: o('seaweed_sidebar_right'), style: { right: 0, bottom: 176, width: 52 }, tallOnly: true },
  { set: 0, slot: 'sidebar', src: o('coral_pink_sidebar'), style: { right: 40, bottom: 150, width: 74 }, tallOnly: true },
  { set: 0, slot: 'sidebar', src: o('seaweed_bottom_left'), style: { left: 0, bottom: 0, width: 70 } },
  { set: 0, slot: 'sidebar', src: o('seaweed_bottom_right'), style: { right: 0, bottom: 0, width: 56 } },
]

const SP = import.meta.glob<string>('../../assets/themes/space/*.png', { eager: true, import: 'default' })
/** 우주 테마 그림 주소를 이름으로 찾는다. */
const sp = (name: string) => SP[`../../assets/themes/space/${name}.png`]

const SPACE: Placement[] = [
  { set: 0, slot: 'header', src: sp('nebula'), style: { left: 376, top: -40, width: 560 }, drift: true },
  { set: 0, slot: 'header', src: sp('earth'), style: { left: 436, top: -150, width: 250 }, play: 'earth' },
  { set: 0, slot: 'header', src: sp('satellite'), style: { left: 276, top: 22, width: 130 }, wideOnly: true, play: 'satellite' },
  { set: 0, slot: 'page', src: sp('galaxy'), style: { left: 36, bottom: -18, width: 330 }, spin: { tilt: -29, squash: 0.38, period: 160, origin: '50% 47%' } },
  { set: 0, slot: 'schedule', src: sp('sparkles'), style: { right: 106, bottom: 4, width: 46 }, play: 'sparkles' },
  { set: 0, slot: 'notices', src: sp('turtle_sleep_glow'), style: { right: 21, bottom: 0, width: 124 }, play: 'turtleSleep' },
  { set: 0, slot: 'sidebar', src: sp('telescope'), style: { left: 112, bottom: 128, width: 130 }, tallOnly: true, play: 'telescope' },
  { set: 0, slot: 'sidebar', src: sp('turtle_hello_glow'), style: { left: 12, bottom: 120, width: 104 }, tallOnly: true, play: 'turtleHello' },
  { set: 0, slot: 'sidebar', src: sp('sparkles'), style: { left: 196, bottom: 460, width: 44 }, tallOnly: true, play: 'sparkles' },
]

const TWINKLES = Array.from({ length: 54 }, (_, i) => {
  const { left, top, transform } = scatter(i, 23)
  return { left, top, transform, big: i % 6 === 0, delay: -((i * 0.73) % 5), dur: 2.2 + (i % 5) * 0.7 }
})

const SETS: Partial<Record<ThemeId, ThemeObjectSet>> = {
  christmas: { pixel: true, items: CHRISTMAS },
  ocean: { items: OCEAN },
  space: { glow: true, items: SPACE },
}

/** 마우스가 닿으면 위쪽을 축으로 좌우로 흔들리다 멈추는 그림을 그린다. 그림은 본문 뒤라 마우스가 그림 안인지 직접 본다. */
function Swaying({ p }: { p: Placement }) {
  const ref = useRef<HTMLImageElement>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (on) return
    const move = (e: MouseEvent) => {
      const r = ref.current?.getBoundingClientRect()
      if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) setOn(true)
    }
    window.addEventListener('mousemove', move, { passive: true })
    return () => window.removeEventListener('mousemove', move)
  }, [on])
  return (
    <img
      ref={ref}
      src={p.src}
      alt=""
      draggable={false}
      className={`${s.sway} ${on ? s.swaying : ''} ${p.wideOnly ? s.wideOnly : ''}`}
      style={{ ...p.style, '--sway': `${p.sway}deg` } as CSSProperties}
      onAnimationEnd={() => setOn(false)}
    />
  )
}

const ROPE_POINTS = 9
const GRAVITY = 0.22
const DAMPING = 0.975
const PUSH_MAX = 0.9
const PUSH_GAP_MS = 350
const BREAK_HITS = 4
const ROPE_EDGE = '#8f9b94'
const ROPE_CORE = '#ffffff'
const ROPE_HURT = '#6b4a3a'

/** 끈의 마디 점(지금 위치와 이전 위치). */
type Pt = { x: number; y: number; px: number; py: number }

/** 길이 len 의 끈이 곧게 늘어진 마디 점들을 만든다. */
function restRope(len: number): Pt[] {
  return Array.from({ length: ROPE_POINTS }, (_, i) => {
    const y = (len * i) / (ROPE_POINTS - 1)
    return { x: 0, y, px: 0, py: y }
  })
}

/** 점과 선분 ab 사이 거리를 구한다. */
function distToSeg(px: number, py: number, a: Pt, b: Pt) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
}

/**
 * 끈에 매달린 장식을 그린다. 끈은 verlet 으로 계산하고, 마우스가 닿으면 밀리며
 * 클릭으로 한 마디가 여러 번 상하면 끊어져 아래쪽이 떨어진다.
 */
function Hanging({ p, rope, animate }: { p: Placement; rope: Rope; animate: boolean }) {
  const len = 40 - rope.top
  const seg = len / (ROPE_POINTS - 1)
  const box = useRef<HTMLDivElement>(null)
  const edges = useRef<(SVGLineElement | null)[]>([])
  const cores = useRef<(SVGLineElement | null)[]>([])
  const img = useRef<HTMLImageElement>(null)
  const pts = useRef<Pt[]>(restRope(len))
  const hits = useRef<number[]>(Array(ROPE_POINTS - 1).fill(0))
  const cut = useRef(-1)
  const fallen = useRef(false)
  const raf = useRef(0)
  const width = typeof p.style.width === 'number' ? p.style.width : 60
  const PAD = 60

  const draw = () => {
    const ps = pts.current
    for (let i = 0; i < ps.length - 1; i++) {
      const broken = cut.current === i
      const hurt = Math.min(1, hits.current[i] / BREAK_HITS)
      for (const [el, isEdge] of [[edges.current[i], true], [cores.current[i], false]] as const) {
        if (!el) continue
        el.setAttribute('x1', String(ps[i].x + rope.x + PAD))
        el.setAttribute('y1', String(ps[i].y))
        el.setAttribute('x2', String(ps[i + 1].x + rope.x + PAD))
        el.setAttribute('y2', String(ps[i + 1].y))
        el.style.display = broken ? 'none' : ''
        if (isEdge) {
          el.setAttribute('stroke', hurt > 0 ? ROPE_HURT : ROPE_EDGE)
          el.setAttribute('stroke-width', String(3 - hurt * 1.4))
        } else {
          el.setAttribute('stroke-width', String(1.2 - hurt * 0.9))
        }
      }
    }
    const a = ps[ps.length - 2]
    const b = ps[ps.length - 1]
    const ang = Math.atan2(b.x - a.x, b.y - a.y)
    if (img.current) img.current.style.transform = `translate(${b.x.toFixed(2)}px, ${(b.y - len).toFixed(2)}px) rotate(${(-ang * 180) / Math.PI}deg)`
  }

  const step = () => {
    const ps = pts.current
    let energy = 0
    for (let i = 1; i < ps.length; i++) {
      const q = ps[i]
      const vx = (q.x - q.px) * DAMPING
      const vy = (q.y - q.py) * DAMPING
      q.px = q.x
      q.py = q.y
      q.x += vx
      q.y += vy + GRAVITY
      energy += vx * vx + vy * vy
    }
    for (let k = 0; k < 8; k++) {
      for (let i = 0; i < ps.length - 1; i++) {
        if (i === cut.current) continue
        const a = ps[i]
        const b = ps[i + 1]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.hypot(dx, dy) || 1e-6
        const diff = (d - seg) / d
        const wa = i === 0 ? 0 : 1
        const wb = i + 1 === ps.length - 1 ? 0.3 : 1
        const sum = wa + wb
        a.x += dx * diff * (wa / sum)
        a.y += dy * diff * (wa / sum)
        b.x -= dx * diff * (wb / sum)
        b.y -= dy * diff * (wb / sum)
      }
    }
    draw()
    if (cut.current >= 0 && !fallen.current) {
      if (ps[ps.length - 1].y > 260) {
        fallen.current = true
        if (img.current) img.current.style.display = 'none'
        for (let i = cut.current + 1; i < ps.length - 1; i++) {
          edges.current[i]?.style.setProperty('display', 'none')
          cores.current[i]?.style.setProperty('display', 'none')
        }
      }
    }
    const settled = cut.current < 0 ? energy < 0.0004 && Math.abs(ps[ps.length - 1].x) < 0.05 : fallen.current && energy < 0.0004 * cut.current + 0.0004
    if (settled) {
      if (cut.current < 0) {
        pts.current = restRope(len)
        draw()
      }
      raf.current = 0
      return
    }
    raf.current = requestAnimationFrame(step)
  }

  const run = () => {
    if (!raf.current) raf.current = requestAnimationFrame(step)
  }

  useEffect(() => {
    draw()
    if (!animate) return
    let lastX = 0
    let lastPush = 0
    const pick = (e: MouseEvent): number => {
      const bx = box.current?.getBoundingClientRect()
      if (!bx || fallen.current) return -1
      const r = img.current?.getBoundingClientRect()
      if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && cut.current < 0) return ROPE_POINTS - 2
      const lx = e.clientX - bx.left - rope.x
      const ly = e.clientY - bx.top
      let best = -1
      let bestD = 6
      const ps = pts.current
      for (let i = 0; i < ps.length - 1; i++) {
        if (i === cut.current || (cut.current >= 0 && i > cut.current)) continue
        const d = distToSeg(lx, ly, ps[i], ps[i + 1])
        if (d < bestD) {
          bestD = d
          best = i
        }
      }
      return best
    }
    const move = (e: MouseEvent) => {
      const dx = e.clientX - lastX
      lastX = e.clientX
      if (pick(e) < 0) return
      const now = performance.now()
      if (now - lastPush < PUSH_GAP_MS) return
      lastPush = now
      const push = Math.max(-PUSH_MAX, Math.min(PUSH_MAX, (dx || (Math.random() < 0.5 ? -4 : 4)) * 0.25))
      const ps = pts.current
      const last = cut.current >= 0 ? cut.current : ps.length - 1
      for (let i = 1; i <= last; i++) ps[i].px -= (push * i) / (ps.length - 1)
      run()
    }
    const click = (e: MouseEvent) => {
      const i = pick(e)
      if (i < 0) return
      hits.current[i] += 1
      const ps = pts.current
      const kick = (Math.random() < 0.5 ? -1 : 1) * 0.6
      for (let j = 1; j < ps.length; j++) ps[j].px -= (kick * j) / (ps.length - 1)
      if (hits.current[i] >= BREAK_HITS && cut.current < 0) {
        cut.current = i
        for (let j = i + 1; j < ps.length; j++) ps[j].py += 1.5
      }
      draw()
      run()
    }
    window.addEventListener('mousemove', move, { passive: true })
    window.addEventListener('pointerdown', click, { passive: true })
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('pointerdown', click)
      cancelAnimationFrame(raf.current)
      raf.current = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate])

  const { left } = p.style
  const segs = Array.from({ length: ROPE_POINTS - 1 }, (_, i) => i)
  return (
    <div ref={box} className={`${s.hanging} ${p.wideOnly ? s.wideOnly : ''}`} style={{ left, top: rope.top, width }}>
      <svg className={s.rope} width={width + PAD * 2} height={len + 2} style={{ left: -PAD }} aria-hidden>
        {segs.map((i) => (
          <line key={`e${i}`} ref={(el) => { edges.current[i] = el }} stroke={ROPE_EDGE} strokeWidth={3} strokeLinecap="round" />
        ))}
        {segs.map((i) => (
          <line key={`c${i}`} ref={(el) => { cores.current[i] = el }} stroke={ROPE_CORE} strokeWidth={1.2} strokeLinecap="round" />
        ))}
      </svg>
      <img ref={img} src={p.src} alt="" draggable={false} className={s.hangingImg} style={{ width, top: len, transformOrigin: `${rope.x}px 0` }} />
    </div>
  )
}

const WAVE_TOP = 'M0 0H1200V30Q1050 60 900 30T600 30T300 30T0 30Z'
const WAVE_BOTTOM = 'M0 60H1200V30Q1050 0 900 30T600 30T300 30T0 30Z'
/** 바다 물결 한 겹을 SVG 로 그린다. */
function Wave({ d, className }: { d: string; className: string }) {
  return (
    <svg className={className} viewBox="0 0 1200 60" preserveAspectRatio="none">
      <path d={d} />
    </svg>
  )
}

/** 바다 테마 카드 안 내용 뒤에 꿀렁이는 물결을 그린다(light 는 밝은 카드용). */
function CardWaves({ light }: { light?: boolean }) {
  return (
    <div className={`${s.waves} ${light ? s.wavesLight : ''}`} aria-hidden>
      <Wave d={WAVE_TOP} className={`${s.wave} ${s.waveTopBack}`} />
      <Wave d={WAVE_TOP} className={`${s.wave} ${s.waveTop}`} />
      <Wave d={WAVE_BOTTOM} className={`${s.wave} ${s.waveBottomBack}`} />
      <Wave d={WAVE_BOTTOM} className={`${s.wave} ${s.waveBottom}`} />
    </div>
  )
}

/** 그 자리(slot)에 지금 테마의 켜진 오브젝트 묶음을 그린다. 앱 레이아웃 · 사이드바 · 홈 화면이 쓴다. */
export function ThemeObjects({ slot }: { slot: ObjectSlot }) {
  const { active, objects, effects } = useTheme()
  const live = effects && !prefersReducedMotion()
  const set = SETS[active]
  const items = (set?.items ?? []).filter((p) => p.slot === slot && objects[p.set])
  if (items.length === 0) return null
  return (
    <>
    {active === 'ocean' && (slot === 'hero' || slot === 'tasks') && <CardWaves light={slot === 'tasks'} />}
    <div className={`${s.slot} ${s[slot]} ${set?.pixel ? s.pixel : ''} ${set?.glow ? s.glow : ''}`} aria-hidden data-theme-objects={slot}>
      {items.map((p, i) => {
        const size = `${p.wideOnly ? s.wideOnly : ''} ${p.tallOnly ? s.tallOnly : ''}`
        return p.play && live ? (
          <Playful key={i} src={p.src} kind={p.play} className={size} style={p.style} />
        ) : p.spin ? (
          <span key={i} className={`${s.spinOuter} ${p.wideOnly ? s.wideOnly : ''}`} style={{ ...p.style, transformOrigin: p.spin.origin, '--tilt': `${p.spin.tilt}deg`, '--squash': p.spin.squash } as CSSProperties}>
            <img src={p.src} alt="" draggable={false} className={effects ? s.spinInner : undefined} style={{ transformOrigin: p.spin.origin, animationDuration: `${p.spin.period}s` }} />
          </span>
        ) : p.drift ? (
          <img key={i} src={p.src} alt="" draggable={false} className={`${effects ? s.drift : ''} ${p.wideOnly ? s.wideOnly : ''}`} style={p.style} />
        ) : p.rope ? (
          <Hanging key={i} p={p} rope={p.rope} animate={effects} />
        ) : p.sway && effects ? (
          <Swaying key={i} p={p} />
        ) : (
          <img key={i} src={p.src} alt="" draggable={false} className={size} style={p.style} />
        )
      })}
      {slot === 'page' &&
        active === 'space' &&
        TWINKLES.map((t, i) => (
          <span key={`star${i}`} className={`${s.star} ${t.big ? s.starBig : ''}`} style={{ left: t.left, top: t.top, transform: t.transform, animationDelay: `${t.delay}s`, animationDuration: `${t.dur}s` }} />
        ))}
      {slot === 'sidebar' && active === 'christmas' && <span className={s.snow} />}
      {slot === 'page' && active === 'christmas' && (
        <>
          <span className={`${s.snowfall} ${s.snowfallFar}`} />
          <span className={s.snowfall} />
        </>
      )}
    </div>
    </>
  )
}
