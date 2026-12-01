import { RefreshCw } from 'lucide-react'
import { Button, Card } from '../../../components/ui'
import type { CodeGroupView } from '../../../api/admin'
import a from '../admin.module.css'
import s from '../CodesPage.module.css'

// @jemin6372
/** 그룹 목록이 받는 값이다. 그룹들 · 고른 그룹 · 고르기와 캐시 비우기 콜백 · 캐시 결과 문구를 담는다. */
type Props = { groups: CodeGroupView[]; selected: string; onPick: (code: string) => void; onEvict: () => void; cacheMsg: string }

/**
 * 왼쪽에 공통코드 그룹 목록과 캐시 비우기 버튼을 그린다.
 * 공통코드 화면(CodesPage)이 쓴다.
 */
export function CodeGroupList({ groups, selected, onPick, onEvict, cacheMsg }: Props) {
  return (
    <Card className={s.groups}>
      <div className={a.muted}>그룹</div>
      {groups.map((c) => (
        <button key={c.code} type="button" className={c.code === selected ? `${s.group} ${s.groupOn}` : s.group} onClick={() => onPick(c.code)}>
          <strong>
            {c.code}
            {c.isNew && <span className={s.new}>새</span>}
          </strong>
          <small>{c.name}</small>
        </button>
      ))}
      <Button variant="secondary" icon={RefreshCw} onClick={onEvict}>
        캐시 비우기
      </Button>
      {cacheMsg && <span className={a.muted}>{cacheMsg}</span>}
    </Card>
  )
}
