import { Check } from 'lucide-react'
import s from './admin.module.css'

// @gaeul2854
/**
 * 역할 코드 하나를 칩으로 그린다. 켜져 있으면 체크와 진한 배경을 보이고, 누르면 켜고 끈다.
 * 구성원 상세 카드(MemberDetailCard)가 역할 편집에 쓴다.
 */
export function RoleChip({ code, on, onToggle, title }: { code: string; on: boolean; onToggle?: () => void; title?: string }) {
  return (
    <button
      type="button"
      className={on ? `${s.role} ${s.roleOn}` : s.role}
      onClick={onToggle}
      aria-pressed={on}
      title={title}
      disabled={!onToggle}
    >
      {on && <Check size={14} />}
      {code}
    </button>
  )
}
