import { SETTINGS_MENU, type SettingsMenuItem } from './menu'
import s from '../ProjectSettingsPage.module.css'

// @jemin6372
/**
 * 프로젝트 설정 왼쪽 메뉴를 그리고 고른 항목을 알린다.
 * 프로젝트 설정 화면이 쓴다.
 */
export function SettingsMenu({ value, onChange }: { value: SettingsMenuItem; onChange: (m: SettingsMenuItem) => void }) {
  return (
    <nav className={s.menu}>
      {SETTINGS_MENU.map((m) => (
        <button key={m} type="button" className={m === value ? `${s.menuItem} ${s.menuOn}` : s.menuItem} onClick={() => onChange(m)}>
          {m}
        </button>
      ))}
    </nav>
  )
}
