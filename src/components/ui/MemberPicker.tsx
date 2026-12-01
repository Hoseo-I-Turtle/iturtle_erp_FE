import { ChevronDown, UserRound } from 'lucide-react'
import { Avatar } from './index'
import { Dropdown } from './Dropdown'
import s from './MemberPicker.module.css'

// @jbkim4040
/** 고를 수 있는 구성원(사진 · 흐린 글자로 보일 역할이나 팀). */
export type PickMember = { id: number; name: string; photoUrl?: string | null; meta?: string }

/** 구성원 고르기 속성. */
type Props = {
  value: number | null
  members: PickMember[]
  onChange: (id: number | null) => void
  label: string
  noneLabel?: string
  triggerClassName?: string
  avatarSize?: number
  disabled?: boolean
}

/** "미지정" 선택지에 쓰는 빈 아바타를 그린다. */
function NoOne({ size }: { size: number }) {
  return (
    <span className={s.none} style={{ width: size, height: size }} aria-hidden>
      <UserRound size={Math.round(size * 0.6)} />
    </span>
  )
}

/** 아바타와 이름으로 구성원 한 명(또는 미지정)을 고르는 드롭다운. 작업 담당 고르기 등에서 쓴다. */
export function MemberPicker({ value, members, onChange, label, noneLabel = '미지정', triggerClassName, avatarSize = 22, disabled }: Props) {
  const options = [
    { value: null as number | null, label: noneLabel, leading: <NoOne size={24} /> },
    ...members.map((m) => ({ value: m.id as number | null, label: m.name, meta: m.meta, leading: <Avatar name={m.name} src={m.photoUrl} size={24} /> })),
  ]
  return (
    <Dropdown
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      searchable={members.length > 7}
      disabled={disabled}
      menuWidth={220}
      triggerClassName={`${s.trigger} ${triggerClassName ?? s.boxed}`}
      trigger={(sel, open) => {
        const m = members.find((x) => x.id === value)
        return (
          <>
            {m ? <Avatar name={m.name} src={m.photoUrl} size={avatarSize} /> : <NoOne size={avatarSize} />}
            <span className={m ? s.name : `${s.name} ${s.muted}`}>{m ? m.name : (sel?.label ?? noneLabel)}</span>
            {!disabled && <ChevronDown size={14} className={open ? `${s.chev} ${s.chevOpen}` : s.chev} />}
          </>
        )
      }}
    />
  )
}
