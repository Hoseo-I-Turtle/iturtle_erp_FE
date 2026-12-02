import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Cloud, Eye, GitBranch, Lock, Plus, Settings, Shield, User, Users, type LucideIcon } from 'lucide-react'
import { Button } from '../components/ui'
import { useMe } from '../api/members'
import { PageHeader } from './PageHeader'
import { MemberAddButton } from '../pages/admin/members/MemberAddModal'
import { visibleAdminTabs } from './nav'
import s from './layout.module.css'

const TABS: { to: string; label: string; icon: LucideIcon; action?: string }[] = [
  { to: 'members', label: '구성원', icon: Users, action: '구성원 추가' },
  { to: 'presets', label: '권한 프리셋', icon: Shield, action: '프리셋 만들기' },
  { to: 'signups', label: '가입 신청', icon: User },
  { to: 'role-requests', label: '권한 신청', icon: Lock },
  { to: 'audit', label: '감사 로그', icon: Eye },
  { to: 'codes', label: '공통코드', icon: Settings, action: '코드 그룹 추가' },
  { to: 'github', label: 'GitHub', icon: GitBranch },
  { to: 'cloudflare', label: 'Cloudflare', icon: Cloud },
]

// @jemin6372 @gaeul2854
/**
 * 관리 화면 공통 틀(제목 + 탭). 탭은 내 역할로 볼 수 있는 것만 보이고(목업은 모두), 볼 탭이 없으면 홈으로,
 * 볼 수 없는 탭 주소면 볼 수 있는 첫 탭으로 보낸다. 실제 권한 검사는 서버가 한다.
 */
export function AdminLayout() {
  const { pathname } = useLocation()
  const me = useMe()
  const sub = pathname.split('/')[2]

  if (me.data === undefined) {
    return (
      <>
        <PageHeader title="관리" subtitle="구성원 · 권한 · 운영 설정" action={null} />
        {me.error && <p className={s.adminNotice}>{me.error}</p>}
      </>
    )
  }

  const visible = visibleAdminTabs(me.data?.roles ?? null)
  const tabs = TABS.filter((t) => visible.includes(t.to))
  if (tabs.length === 0) return <Navigate to="/" replace />
  const tab = tabs.find((t) => t.to === sub)
  if (!tab) return <Navigate to={`/admin/${tabs[0].to}`} replace />

  return (
    <>
      <PageHeader
        title="관리"
        subtitle={sub === 'members' ? '구성원 · 권한 · 운영 설정 (관리 역할이 있는 메뉴만 보여요)' : '구성원 · 권한 · 운영 설정'}
        action={tab.to === 'members' ? <MemberAddButton label="구성원 추가" /> : tab.action ? <Button icon={Plus}>{tab.action}</Button> : null}
      />
      <nav className={s.projectTabs} aria-label="관리 메뉴">
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={`/admin/${to}`}
            className={({ isActive }) => (isActive ? `${s.projectTab} ${s.projectTabOn}` : s.projectTab)}
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className={s.adminBody}>
        <Outlet />
      </div>
    </>
  )
}
