import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'
import { Check, Search, type LucideIcon } from 'lucide-react'
import s from './form.module.css'

// @gaeul2854
/** 참인 클래스 이름만 공백으로 잇는다. */
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

/** 입력 칸 묶음 속성(라벨 · 필수 · 도움말 · 오류). */
type FieldProps = {
  label: string
  required?: boolean
  hint?: ReactNode
  help?: ReactNode
  error?: string | null
  className?: string
  children: ReactNode
}
/** 라벨 + 입력 + 도움말 · 오류를 한 묶음으로 그린다. */
export function Field({ label, required, hint, help, error, className, children }: FieldProps) {
  return (
    <div className={cx(s.field, className)}>
      <span className={s.label}>
        {label}
        {required && <em aria-label="필수">*</em>}
        {hint && <small>{hint}</small>}
      </span>
      {children}
      {error ? <span className={s.error}>{error}</span> : help ? <span className={s.help}>{help}</span> : null}
    </div>
  )
}

/** 한 줄 입력 속성(값을 문자열로 돌려준다). */
type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  value: string
  onChange: (v: string) => void
  icon?: LucideIcon
  trailing?: ReactNode
  invalid?: boolean
}
/** 아이콘 · 뒤 꾸밈을 붙일 수 있는 한 줄 입력을 그린다. */
export function TextInput({ value, onChange, icon: Icon, trailing, invalid, className, ...rest }: TextInputProps) {
  return (
    <label className={cx(s.input, invalid && s.invalid, className)}>
      {Icon && <Icon size={16} />}
      <input value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
      {trailing && <span className={s.trailing}>{trailing}</span>}
    </label>
  )
}

/** 여러 줄 입력 속성. */
type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & {
  value: string
  onChange: (v: string) => void
  invalid?: boolean
}
/** 여러 줄 입력을 그린다. */
export function TextArea({ value, onChange, invalid, className, rows = 3, ...rest }: TextAreaProps) {
  return (
    <textarea
      className={cx(s.textarea, invalid && s.invalid, className)}
      value={value}
      rows={rows}
      onChange={(e) => onChange(e.target.value)}
      {...rest}
    />
  )
}

/** 켜고 끄는 알약 속성. */
type ToggleChipProps = {
  on: boolean
  onClick: () => void
  icon?: LucideIcon
  check?: boolean
  children: ReactNode
  disabled?: boolean
}
/** 대상 · 옵션을 켜고 끄는 알약 버튼을 그린다. */
export function ToggleChip({ on, onClick, icon: Icon, check, children, disabled }: ToggleChipProps) {
  return (
    <button type="button" className={cx(s.toggle, on && s.toggleOn)} aria-pressed={on} onClick={onClick} disabled={disabled}>
      {on && check ? <Check size={14} /> : Icon ? <Icon size={14} /> : null}
      {children}
    </button>
  )
}

/** 큰 선택 카드 속성. */
type OptionCardProps = {
  on: boolean
  onClick: () => void
  icon?: LucideIcon
  title: ReactNode
  desc?: ReactNode
  badge?: ReactNode
  disabled?: boolean
}
/** 둘 중 하나를 고르는 큰 선택 카드를 그린다. */
export function OptionCard({ on, onClick, icon: Icon, title, desc, badge, disabled }: OptionCardProps) {
  return (
    <button type="button" className={cx(s.option, on && s.optionOn)} aria-pressed={on} onClick={onClick} disabled={disabled}>
      {Icon && <Icon size={20} />}
      <span className={s.optionText}>
        <strong>
          {title}
          {badge}
        </strong>
        {desc && <small>{desc}</small>}
      </span>
    </button>
  )
}

/** 입력들을 가로로 나란히 놓는다. */
export function FormRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(s.row, className)}>{children}</div>
}

/** 폼 아래 버튼 줄(왼쪽 안내 + 오른쪽 버튼)을 그린다. */
export function FormActions({ note, children }: { note?: ReactNode; children: ReactNode }) {
  return (
    <div className={s.actions}>
      {note && <span className={s.actionsNote}>{note}</span>}
      <span className={s.actionsButtons}>{children}</span>
    </div>
  )
}

/** 저장 실패 안내를 그린다. */
export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p className={s.formError} role="alert">
      {children}
    </p>
  )
}

/** 검색창 속성. */
type SearchBoxProps = { value: string; onChange: (v: string) => void; placeholder: string; width?: number; className?: string }
/** 목록 위 검색창을 그린다. */
export function SearchBox({ value, onChange, placeholder, width = 260, className }: SearchBoxProps) {
  return (
    <label className={cx(s.searchBox, className)} style={{ width }}>
      <Search size={16} />
      <input type="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/** 작은 버튼 속성(아이콘 · 색조). */
type SmallButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon; tone?: 'default' | 'primary' | 'danger' }
/** 줄 안에 들어가는 작은 테두리 버튼을 그린다. */
export function SmallButton({ icon: Icon, tone = 'default', className, children, ...rest }: SmallButtonProps) {
  return (
    <button type="button" className={cx(s.small, tone !== 'default' && s[`small-${tone}`], className)} {...rest}>
      {Icon && <Icon size={14} />}
      {children}
    </button>
  )
}
