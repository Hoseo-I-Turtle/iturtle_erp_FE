import type { KeyboardEvent, ReactNode } from 'react'
import { Search } from 'lucide-react'
import { BellMenu } from './BellMenu'
import { NewMenu } from './NewMenu'
import { useGoSearch } from '../pages/search/useGoSearch'
import s from './layout.module.css'

// @jemin6372 @gaeul2854
/** 화면 머리 속성(제목 · 부제 · 오른쪽 버튼). */
type Props = {
  title: string
  subtitle?: string
  action?: ReactNode
}

/** 화면 머리(제목 · 검색 · 새로 만들기 · 알림 종)를 그린다. 관리 · 프로젝트 레이아웃과 여러 화면이 쓴다. */
export function PageHeader({ title, subtitle, action }: Props) {
  const goSearch = useGoSearch()
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    void goSearch(e.currentTarget.value)
  }
  return (
    <header className={s.header}>
      <div className={s.headerTitle}>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <label className={s.search}>
        <Search size={18} strokeWidth={2} />
        <input type="search" placeholder="공지, 작업, 자료, 구성원 검색" aria-label="통합 검색" enterKeyHint="search" onKeyDown={onKeyDown} />
      </label>
      <BellMenu />
      {action === undefined ? <NewMenu /> : action}
    </header>
  )
}
