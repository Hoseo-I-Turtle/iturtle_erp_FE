import { useTheme } from '../../lib/theme'

// @gaeul2854
/**
 * iturtle 로고(거북이 + 글자)를 그린다. 테마가 로고 그림을 정했으면 거북이 자리에 그 그림을 쓴다.
 * onDark 면 어두운 바탕용 흰 로고, height 는 거북이 높이(px)다.
 */
export function BrandLogo({
  onDark = true,
  height = 48,
  gap,
  className,
}: {
  onDark?: boolean
  height?: number
  gap?: number
  className?: string
}) {
  const suffix = onDark ? '' : '-dark'
  const themed = useTheme().info.logoMark
  return (
    <span
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: gap ?? Math.round(height * 0.4) }}
    >
      <img src={themed ?? `/brand/iturtle-mark${suffix}.png`} alt="" style={{ height, width: 'auto', display: 'block' }} />
      <img
        src={`/brand/iturtle-wordmark${suffix}.png`}
        alt="iturtle"
        style={{ height: Math.round((height * 2) / 3), width: 'auto', display: 'block' }}
      />
    </span>
  )
}
