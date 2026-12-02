import { useEffect, useState, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, ChevronRight, X, type LucideIcon } from 'lucide-react'
import s from './ui.module.css'
import { Dropdown } from './Dropdown'
import { fileUrl, usePhotoOf } from '../../api/members'

export { Dropdown, type DropdownOption } from './Dropdown'
export { MemberPicker, type PickMember } from './MemberPicker'

// @jbkim4040 @gaeul2854
/** 참인 클래스 이름만 공백으로 잇는다. */
const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

/** 카드 상자를 그린다. */
export function Card({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={cx(s.card, className)} data-snow-ledge="" {...rest} />
}

/** 카드 머리 속성(아이콘 · 제목 · 오른쪽 덧붙임 · 링크). */
type SectionHeadProps = {
  icon?: LucideIcon
  title: ReactNode
  extra?: ReactNode
  link?: { to: string; label: string }
  onDark?: boolean
  onPage?: boolean
}
/** 카드 머리(아이콘 · 제목 · 오른쪽 링크)를 그린다. */
export function SectionHead({ icon: Icon, title, extra, link, onDark, onPage }: SectionHeadProps) {
  return (
    <div className={cx(s.sectionHead, onDark && s.onDark, onPage && s.onPage)}>
      {Icon && <Icon size={20} strokeWidth={2} />}
      <h2 className={s.sectionTitle} style={extra ? { flex: 'none' } : undefined}>
        {title}
      </h2>
      {extra}
      {link && (
        <Link to={link.to} className={s.sectionLink} style={{ marginLeft: 'auto' }}>
          {link.label}
          <ChevronRight size={16} />
        </Link>
      )}
    </div>
  )
}

/** 칩 색조. */
export type ChipTone = 'brand' | 'tint' | 'danger' | 'warning' | 'count' | 'muted' | 'positive' | 'gray' | 'plain'
/** 칩 속성. */
type ChipProps = { tone?: ChipTone; icon?: LucideIcon; children: ReactNode; className?: string }
/** 색조와 아이콘을 고를 수 있는 작은 칩을 그린다. */
export function Chip({ tone = 'brand', icon: Icon, children, className }: ChipProps) {
  return (
    <span className={cx(s.chip, s[`chip-${tone}`], className)}>
      {Icon && <Icon size={14} strokeWidth={2} />}
      {children}
    </span>
  )
}

const AVATAR_COLORS = ['var(--accent-3)', 'var(--accent-2)', 'var(--accent-line)', 'var(--accent)']
/** 프로필 사진 동그라미를 그린다. src 를 넘기지 않으면 이름으로 사진을 찾고, 없거나 못 불러오면 이름 첫 글자를 보인다. */
export function Avatar({ name, size = 26, colorIndex, src: given }: { name: string; size?: number; colorIndex?: number; src?: string | null }) {
  const idx = colorIndex ?? [...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % AVATAR_COLORS.length
  const [broken, setBroken] = useState<string | null>(null)
  const found = usePhotoOf(given ? undefined : name)
  const src = given ? fileUrl(given) : found
  if (src && broken !== src)
    return <img className={s.avatarImg} src={src} alt="" title={name} width={size} height={size} style={{ width: size, height: size }} onError={() => setBroken(src)} />
  return (
    <span
      className={s.avatar}
      style={{ width: size, height: size, background: AVATAR_COLORS[idx] }}
      title={name}
    >
      {name.slice(0, 1)}
    </span>
  )
}
/** 여러 사람의 아바타를 겹쳐 그린다. */
export function AvatarStack({ names, size = 26 }: { names: string[]; size?: number }) {
  return (
    <span className={s.avatarStack}>
      {names.map((n, i) => (
        <Avatar key={n + i} name={n} size={size} colorIndex={i % AVATAR_COLORS.length} />
      ))}
    </span>
  )
}

/** 버튼 속성(모양 · 아이콘). */
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'tint' | 'light' | 'ghost' | 'icon' | 'danger'
  icon?: LucideIcon
}
/** 모양(variant)과 아이콘을 고를 수 있는 버튼을 그린다. */
export function Button({ variant = 'primary', icon: Icon, className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={cx(s.button, s[`button-${variant}`], className)} {...rest}>
      {Icon && <Icon size={18} strokeWidth={2} />}
      {children}
    </button>
  )
}

/** 아이콘 버튼 속성(접근성 라벨 · 알림 점). */
type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon
  label: string
  dot?: boolean
}
/** 아이콘만 있는 버튼을 그린다(알림 점을 붙일 수 있다). */
export function IconButton({ icon: Icon, label, dot, className, ...rest }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} className={cx(s.iconButton, className)} {...rest}>
      <Icon size={20} strokeWidth={2} />
      {dot && <span className={s.dot} />}
    </button>
  )
}

/** 진행 막대 속성. */
type ProgressProps = { value: number; height?: number; color?: string; track?: string }
/** 진행 막대를 그린다. */
export function Progress({ value, height = 8, color, track }: ProgressProps) {
  return (
    <div
      className={s.progress}
      style={{ height, background: track }}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={s.progressBar} style={{ width: `${value}%`, background: color }} />
    </div>
  )
}

/** 본문 + 오른쪽 사이드(기본 360px) 두 단을 그린다. */
export function Columns({ main, side, sideWidth = 360 }: { main: ReactNode; side: ReactNode; sideWidth?: number }) {
  return (
    <div className={s.columns} style={{ '--side-w': `${sideWidth}px` } as CSSProperties}>
      <div className={s.column}>{main}</div>
      <div className={s.column}>{side}</div>
    </div>
  )
}

/** 화면 위치 경로(빵 부스러기)를 그린다. */
export function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav className={s.crumb} aria-label="위치">
      {items.map((it, i) => (
        <span key={it.label} className={s.crumbItem}>
          {i > 0 && <ChevronRight size={14} />}
          {it.to ? <Link to={it.to}>{it.label}</Link> : <span>{it.label}</span>}
        </span>
      ))}
    </nav>
  )
}

/** 체크박스 속성. */
type CheckboxProps = {
  checked: boolean
  onChange?: (checked: boolean) => void
  color?: string
  size?: number
  children?: ReactNode
  className?: string
}
/** 색과 크기를 고를 수 있는 체크박스를 그린다. */
export function Checkbox({ checked, onChange, color = 'var(--accent-2)', size = 18, children, className }: CheckboxProps) {
  return (
    <label className={cx(s.checkbox, className)}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange?.(e.target.checked)} />
      <span
        className={s.checkboxBox}
        style={{
          width: size,
          height: size,
          background: checked ? color : 'var(--surface-card)',
          borderColor: checked ? color : 'var(--accent-2)',
        }}
      >
        {checked && <Check size={size - 6} strokeWidth={3} />}
      </span>
      {children}
    </label>
  )
}

/** 세그먼트 버튼 속성. */
type SegmentedProps<T extends string> = {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}
/** 여러 값 중 하나를 고르는 세그먼트 버튼을 그린다. */
export function Segmented<T extends string>({ value, options, onChange }: SegmentedProps<T>) {
  return (
    <div className={s.segmented} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className={cx(s.segment, o.value === value && s.segmentOn)}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** 알약 탭 속성(개수 포함). */
type PillTabsProps<T extends string> = {
  value: T
  options: { value: T; label: string; count?: number }[]
  onChange: (v: T) => void
}
/** 진한 선택 탭과 개수를 보이는 알약 탭을 그린다. */
export function PillTabs<T extends string>({ value, options, onChange }: PillTabsProps<T>) {
  return (
    <div className={s.pillTabs} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className={cx(s.pillTab, o.value === value && s.pillTabOn)}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined && <span className={s.pillCount}>{o.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** 알약 드롭다운 속성. */
type FilterSelectProps = {
  label: string
  value: string
  options: string[]
  onChange: (v: string) => void
}
/** '전체' 를 앞에 둔 알약 모양 거르기 드롭다운을 그린다. */
export function FilterSelect({ label, value, options, onChange }: FilterSelectProps) {
  const opts = [{ value: '', label: `${label}: 전체` }, ...options.map((o) => ({ value: o, label: o }))]
  return (
    <Dropdown
      value={value}
      options={opts}
      onChange={onChange}
      label={label}
      searchable="auto"
      triggerClassName={cx(s.filter, value && s.filterOn)}
      trigger={(_, open) => (
        <>
          <span>{value || label}</span>
          <ChevronDown size={14} className={open ? s.chevOpen : undefined} />
        </>
      )}
    />
  )
}

/** 목록 행 속성(앞 · 제목 · 설명 · 뒤 · 링크). */
type ListItemProps = {
  title: ReactNode
  meta?: ReactNode
  leading?: ReactNode
  trailing?: ReactNode
  to?: string
  onClick?: () => void
  plain?: boolean
  className?: string
}
/** 연한 배경 목록 행을 그린다. to 가 있으면 링크, onClick 이 있으면 버튼이 된다. */
export function ListItem({ title, meta, leading, trailing, to, onClick, plain, className }: ListItemProps) {
  const body = (
    <>
      {leading}
      <span className={s.liText}>
        <span className={s.liTitle}>{title}</span>
        {meta && <span className={s.liMeta}>{meta}</span>}
      </span>
      {trailing}
    </>
  )
  const cls = cx(s.li, plain && s.liPlain, (to || onClick) && s.liLink, className)
  if (to)
    return (
      <Link to={to} className={cls}>
        {body}
      </Link>
    )
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {body}
      </button>
    )
  return <div className={cls}>{body}</div>
}

/** 연한 안내 상자(정보 · 주의)를 그린다. */
export function Note({ icon: Icon, children, tone = 'info' }: { icon: LucideIcon; children: ReactNode; tone?: 'info' | 'warning' }) {
  return (
    <div className={cx(s.note, tone === 'warning' && s.noteWarning)}>
      <Icon size={18} />
      <span>{children}</span>
    </div>
  )
}

/** 켜고 끄는 스위치를 그린다. */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={cx(s.switch, checked && s.switchOn)}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  )
}

/** 테두리 드롭다운 속성. */
type SelectProps<T extends string> = {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label?: string
  width?: number
  block?: boolean
}
/** 테두리 있는 드롭다운을 그린다. */
export function Select<T extends string>({ value, options, onChange, label, width, block }: SelectProps<T>) {
  return (
    <Dropdown
      value={value}
      options={options}
      onChange={onChange}
      label={label ?? ''}
      searchable="auto"
      triggerClassName={cx(s.select, block && s.selectBlock)}
      triggerStyle={{ width }}
      trigger={(sel, open) => (
        <>
          <span className={s.selectText}>{sel?.label ?? ''}</span>
          <ChevronDown size={14} className={open ? s.chevOpen : undefined} />
        </>
      )}
    />
  )
}

/** 모달 창 속성. */
type ModalProps = {
  title: ReactNode
  badge?: ReactNode
  onClose: () => void
  footer?: ReactNode
  width?: number
  children: ReactNode
  offsetX?: number
}
/** 모달 창을 그린다. Esc 를 누르거나 바깥 막을 누르면 닫힌다. */
export function Modal({ title, badge, onClose, footer, width = 1120, offsetX, children }: ModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className={s.backdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={s.modal} style={{ maxWidth: width, translate: offsetX ? `${offsetX}px 0` : undefined }} role="dialog" aria-modal="true">
        <header className={s.modalHead}>
          <h2>{title}</h2>
          {badge}
          <button type="button" className={s.modalClose} onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>
        <div className={s.modalBody}>{children}</div>
        {footer && <footer className={s.modalFoot}>{footer}</footer>}
      </div>
    </div>
  )
}

/** 확인 창 속성. */
type ConfirmProps = {
  title: ReactNode
  children: ReactNode
  confirmLabel: string
  icon?: LucideIcon
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}
/** 지우기 · 되살리기처럼 한 번 더 묻는 작은 확인 창을 그린다. */
export function ConfirmDialog({ title, children, confirmLabel, icon, danger, busy, onConfirm, onClose }: ConfirmProps) {
  return (
    <Modal
      title={title}
      width={460}
      onClose={onClose}
      footer={
        <div className={s.confirmFoot}>
          <Button variant="secondary" onClick={onClose}>
            취소
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} icon={icon} onClick={onConfirm} disabled={busy}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className={s.confirmBody}>{children}</div>
    </Modal>
  )
}

/** 비어 있음 안내를 그린다. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className={s.empty}>{children}</p>
}

/** 이름 · 값 목록을 그린다. */
export function KeyValue({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className={s.kv}>
      {items.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export { Loadable } from './Loadable'
export { Field, FormActions, FormError, FormRow, OptionCard, SearchBox, SmallButton, TextArea, TextInput, ToggleChip } from './form'
export { BrandLogo } from './BrandLogo'
