import { useEffect, useState } from 'react'
import { Link, Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { Info, Lock, Menu, X } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { BrandLogo } from '../components/ui'
import { ThemeDecor } from '../components/theme/ThemeDecor'
import { ThemeObjects } from '../components/theme/ThemeObjects'
import { MouseEffects } from '../components/theme/MouseEffects'
import { getDataMode, MODE_SWITCHABLE } from '../lib/dataMode'
import { fetchSsoAppName } from '../api/members'
import { UploadModalHost } from '../pages/library/upload/UploadModalHost'
import s from './layout.module.css'

const SERVICE_NAME: Record<string, string> = { vault: 'Vault', jenkins: 'Jenkins', penpot: 'Penpot' }

// @jemin6372 @gaeul2854
/** SSO 로 서비스에 들어가려다 접근 역할이 없어 /?denied=<client_id> 로 돌아왔을 때 띄우는 안내 띠를 그린다. */
function DeniedBanner({ clientId, live, onClose }: { clientId: string; live: boolean; onClose: () => void }) {
  const [name, setName] = useState<string | null>(null)
  useEffect(() => {
    if (!live) return
    let alive = true
    fetchSsoAppName(clientId)
      .then((n) => alive && setName(n))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [clientId, live])

  return (
    <div className={s.deniedBanner} role="alert">
      <Lock size={16} />
      <span>
        {name ?? SERVICE_NAME[clientId] ?? clientId} 에 들어갈 권한이 없어요. <Link to="/profile">내 프로필</Link>의 서비스 권한에서 확인 · 신청할 수
        있어요.
      </span>
      <button type="button" aria-label="안내 닫기" onClick={onClose}>
        <X size={16} />
      </button>
    </div>
  )
}

/** 로그인한 뒤 화면 공통 틀(사이드바 · 본문 · 테마 장식 · 마우스 효과)을 그린다. 라우터가 모든 앱 화면을 이 안에 둔다. */
export function AppLayout() {
  const mode = getDataMode()
  const [params, setParams] = useSearchParams()
  const [navOpen, setNavOpen] = useState(false)
  const { pathname } = useLocation()
  const [seenPath, setSeenPath] = useState(pathname)
  if (pathname !== seenPath) {
    setSeenPath(pathname)
    setNavOpen(false)
  }
  useEffect(() => {
    if (!navOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNavOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navOpen])
  if (!mode) return <Navigate to="/start" replace />

  const denied = params.get('denied')

  return (
    <div className={s.app}>
      <ThemeDecor area="page" />
      <ThemeObjects slot="page" />
      <MouseEffects />
      <Sidebar mode={mode} open={navOpen} onClose={() => setNavOpen(false)} />
      {navOpen && <button type="button" className={s.scrim} aria-label="메뉴 닫기" onClick={() => setNavOpen(false)} />}
      <main className={s.main}>
        <ThemeObjects slot="header" />
        <div className={s.mobileBar}>
          <button type="button" aria-label="메뉴 열기" aria-expanded={navOpen} onClick={() => setNavOpen(true)}>
            <Menu size={24} />
          </button>
          <BrandLogo height={28} gap={10} />
        </div>
        {denied && (
          <DeniedBanner
            clientId={denied}
            live={mode === 'live'}
            onClose={() => {
              const next = new URLSearchParams(params)
              next.delete('denied')
              setParams(next, { replace: true })
            }}
          />
        )}
        {MODE_SWITCHABLE && mode === 'live' && (
          <div className={s.liveBanner}>
            <Info size={16} />
            실서버 모드예요. API 를 아직 연결하지 않은 화면은 목업 데이터를 보여 줘요.
          </div>
        )}
        <Outlet />
      </main>
      <UploadModalHost />
    </div>
  )
}
