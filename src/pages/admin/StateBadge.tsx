import type { ReactNode } from 'react'
import a from './admin.module.css'

// @jemin6372
/** 상태 배지의 색 톤 종류다. */
export type StateTone = 'ok' | 'warn' | 'bad' | 'off' | 'info'

/**
 * 관리 화면의 상태(재실 · 잠김 · 대기 · 승인 등)를 톤별 색 배지로 그린다.
 * Cloudflare · GitHub · 역할 신청 화면과 구성원 표가 쓴다.
 */
export function StateBadge({ tone, children }: { tone: StateTone; children: ReactNode }) {
  return <span className={`${a.state} ${a[tone]}`}>{children}</span>
}
