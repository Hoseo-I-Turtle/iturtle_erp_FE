import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Empty, Loadable } from '../../components/ui'
import { whenLive } from '../../api/useResource'
import {
  accountAction,
  applyPreset,
  errorText,
  isLive,
  onMembersChanged,
  patchMember,
  resetPassword,
  saveMemberRoles,
  typeCode,
  useAdminMemberDetail,
  useAdminMembers,
  useRoleConflicts,
  type AdminMembersData,
  type AdminRow,
} from '../../api/admin'
import { AccountActionsCard } from './members/AccountActionsCard'
import { GraduateModal } from './members/GraduateModal'
import { MemberDetailCard } from './members/MemberDetailCard'
import { MemberTable, type MemberFilter } from './members/MemberTable'
import type { SelectedMember } from './members/types'
import a from './admin.module.css'

// @jemin6372 @gaeul2854
/** 관리 › 구성원 화면. 데이터를 불러오는 동안 · 오류를 보여 주고 다 받으면 관리 화면을 그린다. */
export function AdminMembersPage() {
  const res = useAdminMembers()
  useEffect(() => onMembersChanged(res.reload), [res.reload])
  return (
    <Loadable resource={res} label="구성원 목록">
      {(d) => <AdminMembersView data={d} />}
    </Loadable>
  )
}

/** 구성원 관리 화면: 목록 거르기 · 고른 구성원의 권한 고치기와 계정 처리를 맡는다. ?member= 로 오면 그 사람을 먼저 고른다. */
function AdminMembersView({ data }: { data: AdminMembersData }) {
  const ROLES = data.roles
  const [members, setMembers] = useState(data.members)
  const [filter, setFilter] = useState<MemberFilter>('ACTIVE')
  const [q, setQ] = useState('')
  const [params] = useSearchParams()
  const linked = Number(params.get('member'))
  const [selectedId, setSelectedId] = useState(() =>
    linked && data.members.some((m) => m.memberId === linked) ? linked : isLive() ? (data.members[0]?.memberId ?? 0) : 3,
  )
  const [draftRoles, setDraftRoles] = useState<string[] | null>(null)
  const [tempPw, setTempPw] = useState<string | null>(null)
  const [graduating, setGraduating] = useState(false)
  const [presetPick, setPresetPick] = useState<string | null>(null)
  const [err, setErr] = useState('')

  const counts = {
    ACTIVE: members.filter((m) => !m.graduated && m.state !== 'DISABLED').length,
    GRADUATED: data.graduatedTotal,
    DISABLED: members.filter((m) => m.state === 'DISABLED').length,
    LOCKED: members.filter((m) => m.state === 'LOCKED').length,
  }
  const list = useMemo(
    () =>
      members.filter((m) => {
        const byFilter =
          filter === 'ACTIVE' ? !m.graduated && m.state !== 'DISABLED' : filter === 'GRADUATED' ? m.graduated : m.state === filter
        const needle = q.trim()
        return byFilter && (!needle || [m.name, m.loginId, m.memberNo].some((x) => x.includes(needle)))
      }),
    [members, filter, q],
  )
  const base = members.find((m) => m.memberId === selectedId) ?? members[0]
  const detail = useAdminMemberDetail(base)
  const conflicts = useRoleConflicts()
  if (!base) return <Empty>구성원이 없어요.</Empty>
  const sel: SelectedMember = { ...base, ...(detail.data ?? {}) }
  const roles = draftRoles ?? sel.roles
  const pick = presetPick ?? data.presets.find((p) => sel.presets.includes(p.name))?.id ?? data.presets[0]?.id ?? ''

  const update = (id: number, patch: Partial<SelectedMember>) => {
    const p = patch.roles ? { ...patch, roleCount: patch.roles.length } : patch
    setMembers((ms) => ms.map((m) => (m.memberId === id ? { ...m, ...p } : m)))
    if (id === base.memberId) detail.setData((d) => ({ ...d, ...p }))
  }
  const run = async (call: () => Promise<unknown>, revert: () => void) => {
    setErr('')
    try {
      await whenLive(call)
    } catch (e) {
      setErr(errorText(e))
      revert()
    }
  }

  const select = (id: number) => {
    setSelectedId(id)
    setDraftRoles(null)
    setTempPw(null)
    setPresetPick(null)
    setErr('')
  }
  const toggleRole = (code: string) => setDraftRoles(roles.includes(code) ? roles.filter((r) => r !== code) : [...roles, code])

  const applyPresets = async () => {
    const p = data.presets.find((x) => x.id === pick)
    if (!p) return setErr('적용할 프리셋을 골라 주세요.')
    if (!isLive()) return setDraftRoles([...p.roles])
    const id = sel.memberId
    setErr('')
    try {
      const r = await applyPreset(id, Number(p.id))
      update(id, {
        roles: r.roles,
        presets: [p.name],
        presetIds: [Number(p.id)],
      })
      setDraftRoles(null)
      conflicts.reload()
    } catch (e) {
      setErr(errorText(e))
    }
  }

  const saveRoles = async () => {
    const id = sel.memberId
    const prev = sel.roles
    update(id, { roles })
    setDraftRoles(null)
    setErr('')
    try {
      const saved = await whenLive(() => saveMemberRoles(id, roles))
      if (saved) update(id, { roles: saved })
      conflicts.reload()
    } catch (e) {
      setErr(errorText(e))
      update(id, { roles: prev })
    }
  }

  const issueTempPw = async () => {
    const id = sel.memberId
    setErr('')
    try {
      const pw = (await whenLive(() => resetPassword(id))) ?? Math.random().toString(36).slice(2, 10) + '!A'
      setTempPw(pw)
      update(id, { state: sel.state === 'LOCKED' ? 'ACTIVE' : sel.state, failCount: 0, tempPassword: true })
    } catch (e) {
      setErr(errorText(e))
    }
  }

  const toggleEnabled = () => {
    const id = sel.memberId
    const prev = sel.state
    const disabling = prev !== 'DISABLED'
    update(id, { state: disabling ? 'DISABLED' : 'ACTIVE' })
    run(
      () => accountAction(id, disabling ? 'disable' : 'enable'),
      () => update(id, { state: prev }),
    )
  }

  const saveEmail = async (email: string) => {
    const id = sel.memberId
    setErr('')
    try {
      await whenLive(() => patchMember(id, { email }))
      update(id, { email, noEmail: false })
      return true
    } catch (e) {
      setErr(errorText(e, '이메일을 저장하지 못했어요.'))
      return false
    }
  }

  const unlock = () => {
    const id = sel.memberId
    const prev = { state: sel.state, failCount: sel.failCount }
    update(id, { state: 'ACTIVE', failCount: 0 })
    run(
      () => accountAction(id, 'unlock'),
      () => update(id, prev),
    )
  }

  const changeMemberType = (v: AdminRow['memberType']) => {
    const id = sel.memberId
    const prev = sel.memberType
    update(id, { memberType: v })
    run(
      () => patchMember(id, { memberType: typeCode(v) }),
      () => update(id, { memberType: prev }),
    )
  }

  return (
    <div className={a.layout}>
      <MemberTable
        list={list}
        counts={counts}
        filter={filter}
        onFilter={setFilter}
        q={q}
        onQuery={setQ}
        selectedId={sel.memberId}
        onSelect={select}
        conflictIds={conflicts.data?.members.map((m) => m.memberId) ?? []}
      />

      <div className={a.col}>
        <Loadable resource={detail} label="구성원 상세">
          {() => (
            <>
              <MemberDetailCard
                member={sel}
                roles={roles}
                allRoles={ROLES}
                presets={data.presets}
                presetPick={pick}
                onPresetPick={setPresetPick}
                err={err}
                dirty={!!draftRoles}
                onMemberType={changeMemberType}
                onToggleRole={toggleRole}
                onApplyPreset={applyPresets}
                onSaveRoles={saveRoles}
                conflictRules={conflicts.data?.rules ?? []}
                onSaveEmail={saveEmail}
              />
              <AccountActionsCard
                member={sel}
                tempPw={tempPw}
                onIssueTempPw={issueTempPw}
                onUnlock={unlock}
                onGraduate={() => setGraduating(true)}
                onToggleEnabled={toggleEnabled}
              />
            </>
          )}
        </Loadable>
      </div>

      {graduating && (
        <GraduateModal
          member={sel}
          others={members.filter((m) => m.memberId !== sel.memberId && !m.graduated).map((m) => m.name)}
          onClose={() => setGraduating(false)}
          onDone={(revoked) => {
            update(sel.memberId, {
              graduated: true,
              roles: sel.roles.filter((r) => (revoked ? !revoked.includes(r) : r !== 'penpot-member')),
            })
            setGraduating(false)
          }}
        />
      )}
    </div>
  )
}
