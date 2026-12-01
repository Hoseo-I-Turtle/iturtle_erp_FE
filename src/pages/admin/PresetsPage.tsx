import { useState } from 'react'
import { Check } from 'lucide-react'
import { Button, Card, Loadable } from '../../components/ui'
import { missingPenpot } from '../../mocks/admin'
import { whenLive } from '../../api/useResource'
import {
  createPreset,
  errorText,
  isLive,
  presetBody,
  updatePreset,
  usePresetMembers,
  usePresetsAdmin,
  type PresetsData,
  type PresetView,
} from '../../api/admin'
import { PresetFields, PresetRoleGrid, PropagateBox } from './presets/PresetEditorParts'
import { PresetList } from './presets/PresetList'
import a from './admin.module.css'
import s from './PresetsPage.module.css'

const NEW_ID = 'new'
const BLANK: PresetView = { id: NEW_ID, name: '', desc: '', defaultFor: null, roles: [], applied: [], active: true, appliedCount: 0 }

// @jemin6372 @gaeul2854
/**
 * 관리 › 역할 프리셋 화면이다. 프리셋과 역할 목록을 불러와 다 받으면 본문을 그린다.
 * 라우터(App)가 관리 메뉴에 둔다.
 */
export function PresetsPage() {
  const res = usePresetsAdmin()
  return (
    <Loadable resource={res} label="권한 프리셋">
      {(d) => <PresetsView data={d} />}
    </Loadable>
  )
}

/** 프리셋 목록에서 하나를 골라 들어 있는 역할을 켜고 끄며 편집하고, 새로 만들거나 저장한다. 적용된 구성원 미리보기도 함께 보여 준다. */
function PresetsView({ data }: { data: PresetsData }) {
  const ROLES = data.roles
  const [presets, setPresets] = useState(data.presets)
  const [id, setId] = useState(() => (isLive() ? (data.presets[0]?.id ?? NEW_ID) : 'student'))
  const saved = id === NEW_ID ? BLANK : (presets.find((p) => p.id === id) ?? presets[0] ?? BLANK)
  const [draft, setDraft] = useState<PresetView>(saved)
  const [propagate, setPropagate] = useState(true)
  const [err, setErr] = useState('')
  const isNew = draft.id === NEW_ID
  const applied = usePresetMembers(saved)

  const pick = (p: PresetView) => {
    setId(p.id)
    setDraft(p)
    setErr('')
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const added = draft.roles.filter((r) => !saved.roles.includes(r))
  const affected = propagate
    ? (applied.data ?? []).filter((m) => draft.roles.some((r) => !m.roles.includes(r)) || m.roles.some((r) => !draft.roles.includes(r)))
    : []
  const preview = !isLive() && added.length === 0 && saved.id === 'student' && !dirty ? missingPenpot : affected.map((m) => m.name)

  const toggle = (code: string) =>
    setDraft({ ...draft, roles: draft.roles.includes(code) ? draft.roles.filter((r) => r !== code) : [...draft.roles, code] })

  const save = async () => {
    setErr('')
    if (isNew) {
      try {
        const created = (await whenLive(() => createPreset(presetBody(draft, null)))) ?? { ...draft, id: `local-${presets.length + 1}` }
        setPresets((ps) => [...ps, created])
        pick(created)
      } catch (e) {
        setErr(errorText(e))
      }
      return
    }
    const prev = presets
    const body = presetBody(draft, saved)
    if (propagate && draft.active && affected.length > 0) body.propagateToMemberIds = affected.map((m) => m.memberId)
    setPresets((ps) => ps.map((p) => (p.id === draft.id ? draft : p)))
    try {
      const updated = await whenLive(() => updatePreset(draft.id, body))
      if (updated) {
        setPresets((ps) => ps.map((p) => (p.id === updated.id ? updated : p)))
        setDraft(updated)
        if (body.propagateToMemberIds) applied.reload()
      }
    } catch (e) {
      setErr(errorText(e))
      setPresets(prev)
    }
  }

  return (
    <div className={a.layoutNarrow}>
      <PresetList presets={presets} selectedId={id} onPick={pick} onNew={() => pick(BLANK)} />

      <Card className={s.editor}>
        <PresetFields draft={draft} isNew={isNew} onChange={setDraft} />
        <PresetRoleGrid roles={ROLES} draft={draft} saved={saved} onToggle={toggle} />
        {!isNew && <PropagateBox propagate={propagate} onPropagate={setPropagate} applied={applied} preview={preview} />}
        {err && <p className={a.err}>{err}</p>}
        <div className={a.actions}>
          <Button variant="secondary" onClick={() => setDraft(saved)} disabled={!dirty}>
            취소
          </Button>
          <Button icon={Check} disabled={!dirty || (isNew && (!draft.name.trim() || draft.roles.length === 0))} onClick={save}>
            {isNew ? '만들기' : `저장${propagate && affected.length > 0 ? ` · ${affected.length}명에게 반영` : ''}`}
          </Button>
        </div>
      </Card>
    </div>
  )
}
