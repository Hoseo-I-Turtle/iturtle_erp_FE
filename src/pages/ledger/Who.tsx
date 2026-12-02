import type { LedgerMember } from '../../api/ledger'
import { Avatar } from '../../components/ui'
import { memberName } from './common'
import s from './LedgerPage.module.css'

// @jemin6372
/**
 * 구성원 아바타와 이름을 나란히 보여 주고, 사람이 없으면 — 를 그린다.
 * 장부 · 거래 창에서 낸 사람 · 적은 사람을 보여 줄 때 쓴다.
 */
export function Who({ m, size = 20 }: { m: LedgerMember | null | undefined; size?: number }) {
  if (!m) return <span>—</span>
  return (
    <span className={s.who}>
      <Avatar name={memberName(m)} size={size} /> {memberName(m)}
    </span>
  )
}
