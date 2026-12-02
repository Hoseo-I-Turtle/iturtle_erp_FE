import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { AuthLayout } from '../../layouts/AuthLayout'
import { getDataMode } from '../../lib/dataMode'
import { logout } from '../../api/client'
import s from './auth.module.css'

let started = false

// @jemin6372
/** /logout 을 화면 주소로 열었을 때 POST /logout 폼을 내서 로그아웃한다. 끝나면 백엔드가 /login?logout 으로 보낸다. */
export function LogoutPage() {
  const navigate = useNavigate()
  useEffect(() => {
    if (getDataMode() !== 'live') {
      navigate('/login?logout', { replace: true })
      return
    }
    if (started) return
    started = true
    void logout()
  }, [navigate])

  return (
    <AuthLayout>
      <h1 className={s.title}>로그아웃 중…</h1>
    </AuthLayout>
  )
}
