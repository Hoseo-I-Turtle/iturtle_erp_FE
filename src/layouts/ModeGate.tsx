import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { getDataMode } from '../lib/dataMode'

// @jemin6372 @gaeul2854
/** 개발 서버에서 목업 · 실서버를 아직 고르지 않았으면 시작 화면으로 보낸다. 운영 빌드는 늘 실서버라 그대로 통과한다. */
export function ModeGate({ children }: { children: ReactNode }) {
  if (!getDataMode()) return <Navigate to="/start" replace />
  return <>{children}</>
}
