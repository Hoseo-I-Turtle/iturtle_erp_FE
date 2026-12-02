import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { prefersReducedMotion, useTheme, type ThemeId } from '../../lib/theme'
import s from './ThemeDecor.module.css'

// @gaeul2854
/** 장식을 그리는 자리: 본문 · 사이드바. */
type Area = 'page' | 'sidebar'

const BEAMS = [
  { angle: -8, width: 130, height: 400, alpha: 0.65, at: 0 },
  { angle: 24, width: 150, height: 430, alpha: 0.57, at: 0 },
  { angle: -38, width: 140, height: 420, alpha: 0.57, at: 0.05 },
  { angle: 52, width: 160, height: 470, alpha: 0.53, at: 0.1 },
  { angle: 8, width: 70, height: 340, alpha: 0.53, at: 0.3 },
  { angle: -22, width: 80, height: 360, alpha: 0.49, at: 0.35 },
  { angle: 38, width: 90, height: 400, alpha: 0.49, at: 0.4 },
  { angle: -54, width: 110, height: 440, alpha: 0.49, at: 0.5 },
  { angle: 64, width: 120, height: 520, alpha: 0.46, at: 0.55 },
  { angle: -66, width: 100, height: 460, alpha: 0.42, at: 0.65 },
  { angle: 72, width: 110, height: 600, alpha: 0.42, at: 0.7 },
]

/** 바다 테마의 수면에서 내려오는 빛줄기를 그린다. 마우스 좌우 위치로 기울고 수면에 가까울수록 진해지며, 마우스 효과가 꺼져 있으면 가만히 있다. */
function OceanRays() {
  const ref = useRef<HTMLDivElement>(null)
  const { effects } = useTheme()
  useEffect(() => {
    const el = ref.current
    if (!el || !effects || prefersReducedMotion()) return
    let frame = 0
    const move = (e: MouseEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const x = e.clientX / window.innerWidth - 0.5
        const depth = Math.min(1, Math.max(0, e.clientY / window.innerHeight))
        el.style.setProperty('--ray-turn', `${(-x * 14).toFixed(1)}deg`)
        document.documentElement.style.setProperty('--ray-bright', (1 - depth).toFixed(2))
      })
    }
    window.addEventListener('mousemove', move, { passive: true })
    return () => {
      window.removeEventListener('mousemove', move)
      cancelAnimationFrame(frame)
      el.style.removeProperty('--ray-turn')
      document.documentElement.style.removeProperty('--ray-bright')
    }
  }, [effects])
  return (
    <div ref={ref} className={s.rays}>
      <span className={s.surface} />
      {BEAMS.map((b, i) => (
        <span key={i} className={s.beam} style={{ width: b.width, height: b.height, marginLeft: -b.width / 2, '--beam-angle': `${b.angle}deg`, '--beam-alpha': b.alpha, '--beam-at': b.at } as CSSProperties} />
      ))}
    </div>
  )
}

/** 우주 테마 배경의 잔별을 그린다. 점 무늬 세 겹이 다른 박자로 깜빡이고, 테마 바탕이라 오브젝트를 꺼도 보인다. */
function Starfield() {
  return (
    <>
      <span className={`${s.stars} ${s.starsA}`} />
      <span className={`${s.stars} ${s.starsB}`} />
      <span className={`${s.stars} ${s.starsC}`} />
    </>
  )
}

const OCEAN: Record<Area, ReactNode> = {
  page: <OceanRays />,
  sidebar: null,
}

const DECOR: Partial<Record<ThemeId, Record<Area, ReactNode>>> = { ocean: OCEAN }

/** 테마별 장식(눌리지 않는 층)을 그린다. area='page' 는 본문 뒤 화면 가득, 'sidebar' 는 사이드바 안 아래쪽이며 앱 레이아웃 · 사이드바가 쓴다. */
export function ThemeDecor({ area }: { area: Area }) {
  const { active, objects } = useTheme()
  const d = objects[0] ? DECOR[active] : undefined
  const base = area === 'page' && active === 'space' ? <Starfield /> : null
  if (!d && !base) return null
  return (
    <div className={area === 'page' ? s.page : s.sidebar} aria-hidden>
      {base}
      {d?.[area]}
    </div>
  )
}
