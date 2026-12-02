import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, Search } from 'lucide-react'
import s from './Dropdown.module.css'

// @jbkim4040
/** 드롭다운 선택지 하나. */
export type DropdownOption<T> = {
  value: T
  label: string
  leading?: ReactNode
  meta?: string
}

/** 드롭다운 속성. */
type DropdownProps<T> = {
  value: T
  options: DropdownOption<T>[]
  onChange: (v: T) => void
  label: string
  trigger?: (selected: DropdownOption<T> | undefined, open: boolean) => ReactNode
  triggerClassName?: string
  triggerStyle?: CSSProperties
  disabled?: boolean
  searchable?: boolean | 'auto'
  menuWidth?: number
}

const GAP = 6
const MAX_H = 320

/** 값 하나를 고르는 드롭다운. 검색 칸 · 직접 만든 트리거를 쓸 수 있고, 구성원 고르기 · 작업 목록 등이 쓴다. */
export function Dropdown<T>({ value, options, onChange, label, trigger, triggerClassName, triggerStyle, disabled, searchable = false, menuWidth }: DropdownProps<T>) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [query, setQuery] = useState('')
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number; maxH: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const id = useId()
  const withSearch = searchable === 'auto' ? options.length > 7 : searchable
  const selectedIndex = options.findIndex((o) => Object.is(o.value, value))
  const selected = options[selectedIndex]

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? options.filter((o) => o.label.toLowerCase().includes(q) || (o.meta ?? '').toLowerCase().includes(q)) : options
  }, [options, query])

  const place = () => {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.max(r.width, menuWidth ?? 0)
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8))
    const below = window.innerHeight - r.bottom - GAP - 8
    const above = r.top - GAP - 8
    if (below < Math.min(MAX_H, 200) && above > below) setPos({ left, bottom: window.innerHeight - r.top + GAP, width, maxH: Math.min(MAX_H, above) })
    else setPos({ left, top: r.bottom + GAP, width, maxH: Math.min(MAX_H, below) })
  }

  const openMenu = (at?: number) => {
    if (disabled) return
    setQuery('')
    setActive(at ?? Math.max(0, selectedIndex))
    place()
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) btn.current?.focus()
  }
  const pick = (o: DropdownOption<T> | undefined) => {
    if (!o) return
    onChange(o.value)
    close()
  }

  useLayoutEffect(() => {
    if (!open) return
    if (withSearch) search.current?.focus()
    else list.current?.focus()
  }, [open, withSearch])

  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      const t = e.target as Node
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) close(false)
    }
    const move = (e: Event) => {
      if (menu.current?.contains(e.target as Node)) return
      place()
    }
    window.addEventListener('pointerdown', down)
    window.addEventListener('scroll', move, true)
    window.addEventListener('resize', move)
    return () => {
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('scroll', move, true)
      window.removeEventListener('resize', move)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const typeAhead = (ch: string) => {
    const now = performance.now()
    const t = typed.current
    t.text = now - t.at > 600 ? ch : t.text + ch
    t.at = now
    const q = t.text.toLowerCase()
    const n = shown.length
    const start = t.text.length === 1 ? active + 1 : active
    for (let k = 0; k < n; k++) {
      const i = (start + k) % n
      if (shown[i].label.toLowerCase().startsWith(q)) return i
    }
    return -1
  }

  const onListKey = (e: KeyboardEvent) => {
    const n = shown.length
    if (e.key === 'ArrowDown') setActive((a) => Math.min(n - 1, a + 1))
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1))
    else if (e.key === 'Home') setActive(0)
    else if (e.key === 'End') setActive(n - 1)
    else if (e.key === 'Enter' || (e.key === ' ' && !withSearch)) pick(shown[active])
    else if (e.key === 'Escape') close()
    else if (e.key === 'Tab') {
      close(false)
      return
    } else if (!withSearch && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const i = typeAhead(e.key)
      if (i >= 0) setActive(i)
    } else return
    e.preventDefault()
  }

  const onButtonKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      openMenu()
    } else if (!open && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const i = typeAhead(e.key)
      if (i >= 0 && shown[i]) onChange(shown[i].value)
    }
  }

  const optId = (i: number) => `${id}-o${i}`

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={triggerClassName}
        style={triggerStyle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        disabled={disabled}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onButtonKey}
      >
        {trigger ? trigger(selected, open) : selected?.label}
      </button>
      {open &&
        pos &&
        createPortal(
          <div ref={menu} className={s.menu} style={{ left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: pos.width, maxHeight: pos.maxH }}>
            {withSearch && (
              <div className={s.search}>
                <Search size={15} aria-hidden />
                <input
                  ref={search}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setActive(0)
                  }}
                  onKeyDown={onListKey}
                  aria-label={`${label} 찾기`}
                  aria-controls={`${id}-list`}
                  aria-activedescendant={shown[active] ? optId(active) : undefined}
                />
              </div>
            )}
            <ul
              ref={list}
              id={`${id}-list`}
              className={s.list}
              role="listbox"
              aria-label={label}
              tabIndex={-1}
              aria-activedescendant={shown[active] ? optId(active) : undefined}
              onKeyDown={onListKey}
            >
              {shown.map((o, i) => {
                const on = Object.is(o.value, value)
                return (
                  <li
                    key={i}
                    id={optId(i)}
                    data-i={i}
                    role="option"
                    aria-selected={on}
                    className={`${s.option} ${i === active ? s.active : ''} ${on ? s.selected : ''}`}
                    onPointerMove={() => i !== active && setActive(i)}
                    onClick={() => pick(o)}
                  >
                    {o.leading}
                    <span className={s.label}>{o.label}</span>
                    {o.meta && <span className={s.meta}>{o.meta}</span>}
                    <Check size={15} className={s.check} aria-hidden />
                  </li>
                )
              })}
            </ul>
          </div>,
          document.body,
        )}
    </>
  )
}
