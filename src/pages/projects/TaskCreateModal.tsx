import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Calendar, CalendarRange, Check, FlaskConical, ListChecks, Plus, SquareCheck, X } from 'lucide-react'
import { Button, Chip, Loadable, MemberPicker, Modal, Switch } from '../../components/ui'
import { ApiError } from '../../api/client'
import { createTask, notifyTasksChanged, useTaskFormOptions, type TaskCreateOpen, type TaskDraft, type TaskFormOptions } from '../../api/tasks'
import { PRIORITY_NAME, type TaskPriority } from '../../mocks/tasks'
import s from './TaskCreateModal.module.css'

const TITLE_MAX = 200
const CHECKLIST_MAX = 50
const PRIORITIES: TaskPriority[] = ['URGENT', 'HIGH', 'NORMAL', 'LOW']

// @jemin6372 @jbkim4040 @gaeul2854
/** 서버 오류 코드를 붙여 보여 줄 폼 칸(상태 · 체크리스트 · 기간 · 폼 전체)이다. */
type ErrorSlot = 'status' | 'checklist' | 'period' | 'form'
const SLOT_OF: Record<string, ErrorSlot> = {
  P103: 'status',
  P105: 'status',
  P121: 'checklist',
  P128: 'period',
}

/** TaskCreateModal 이 받는 프로젝트 키 · 열 때 옵션 · 닫기 콜백을 묶는다. */
type Props = { projectKey: string; open: TaskCreateOpen; onClose: () => void }

/**
 * 작업 만들기 창을 연다. 폼 선택지(유형 · 담당자 · 라벨 등)를 불러와 폼을 그린다.
 * 프로젝트 레이아웃이 띄운다.
 */
export function TaskCreateModal({ projectKey, open, onClose }: Props) {
  const options = useTaskFormOptions(projectKey)
  return (
    <Modal title="새 작업" onClose={onClose} width={900} badge={options.data && <Chip tone="tint">{options.data.projectName}</Chip>}>
      <Loadable resource={options} label="작업 만들기">
        {(o) => (o ? <TaskForm o={o} open={open} onClose={onClose} /> : null)}
      </Loadable>
    </Modal>
  )
}

/** 새 작업 빈 초안을 만든다. 담당자는 내가 참여자면 나로, 처음 상태는 열 때 옵션을 따른다. */
const emptyDraft = (o: TaskFormOptions, open: TaskCreateOpen): TaskDraft => ({
  projectKey: o.projectKey,
  title: '',
  description: '',
  typeCode: o.types[0]?.code ?? 'TASK',
  priority: 'NORMAL',
  assigneeMemberId: o.members.some((m) => m.id === o.me.id) ? o.me.id : null,
  startOn: null,
  dueOn: null,
  milestoneId: null,
  labelIds: [],
  checklist: [],
  initialStatus: open.initialStatus ?? 'TODO',
})

/**
 * 작업 만들기 폼이다. 입력을 검사해 작업을 만들고, 이어 만들기면 폼을 비우고 아니면 새 작업으로 간다.
 * 서버 오류는 해당 칸에 붙인다.
 */
function TaskForm({ o, open, onClose }: { o: TaskFormOptions; open: TaskCreateOpen; onClose: () => void }) {
  const navigate = useNavigate()
  const [d, setD] = useState<TaskDraft>(() => emptyDraft(o, open))
  const [again, setAgain] = useState(false)
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  const memberTags = [...new Set(o.members.flatMap((m) => m.tags))]
  const candidates = o.members.filter((m) => !tagFilter || m.tags.includes(tagFilter) || m.id === d.assigneeMemberId)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<{ slot: ErrorSlot; message: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [newItem, setNewItem] = useState('')
  const [pickLabel, setPickLabel] = useState(false)
  const set = <K extends keyof TaskDraft>(k: K, v: TaskDraft[K]) => {
    setD((x) => ({ ...x, [k]: v }))
    setError(null)
  }

  const titleOk = d.title.trim().length > 0 && d.title.length <= TITLE_MAX
  const noAssigneeInProgress = d.initialStatus === 'IN_PROGRESS' && !d.assigneeMemberId
  const badPeriod = !!d.startOn && !!d.dueOn && d.dueOn < d.startOn
  const tooMany = d.checklist.length > CHECKLIST_MAX
  const errorAt = (slot: ErrorSlot) => (error?.slot === slot ? error.message : null)

  const addItem = () => {
    const v = newItem.trim()
    if (!v || d.checklist.length >= CHECKLIST_MAX) return
    set('checklist', [...d.checklist, v])
    setNewItem('')
  }

  const submit = async () => {
    if (!titleOk || noAssigneeInProgress || badPeriod || tooMany || saving) return
    setSaving(true)
    setError(null)
    try {
      const r = await createTask(d)
      notifyTasksChanged()
      if (again) {
        setD((x) => ({ ...x, title: '', description: '', checklist: [] }))
        setNotice(`${r.taskKey} 를 만들었어요.`)
      } else {
        onClose()
        navigate(`/projects/${o.projectKey}/tasks/${r.taskKey}`)
      }
    } catch (e) {
      if (e instanceof ApiError) setError({ slot: SLOT_OF[e.code] ?? 'form', message: e.message })
      else setError({ slot: 'form', message: '작업을 만들지 못했어요. 잠시 뒤 다시 해 주세요.' })
    } finally {
      setSaving(false)
    }
  }

  const labelById = new Map(o.labels.map((l) => [l.id, l]))
  const restLabels = o.labels.filter((l) => !d.labelIds.includes(l.id))
  const periodMsg = errorAt('period') ?? (badPeriod ? '기한은 시작일과 같거나 뒤여야 해요' : null)
  const statusMsg = errorAt('status') ?? (noAssigneeInProgress ? '담당자가 없으면 진행 중으로 시작할 수 없어요' : null)
  const checklistMsg = errorAt('checklist') ?? (d.checklist.length >= CHECKLIST_MAX ? `체크리스트는 ${CHECKLIST_MAX}개까지 만들 수 있어요` : null)

  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <label className={s.field}>
        <span className={s.label}>제목</span>
        <span className={s.input}>
          <input
            autoFocus
            value={d.title}
            maxLength={TITLE_MAX}
            placeholder="무엇을 할지 한 줄로 적어 주세요"
            onChange={(e) => set('title', e.target.value)}
          />
          <small>
            {d.title.length} / {TITLE_MAX}
          </small>
        </span>
      </label>

      <label className={s.desc}>
        <span className={s.descHead}>
          <span className={s.label}>설명</span>
          <small>Markdown · @이름 · {o.projectKey}-12 링크</small>
        </span>
        <textarea value={d.description} rows={4} placeholder="배경, 할 일, 끝났다고 볼 기준을 적어 주세요" onChange={(e) => set('description', e.target.value)} />
      </label>

      <div className={s.grid}>
        <SelectField label="유형" icon={<SquareCheck size={16} />} value={d.typeCode} onChange={(v) => set('typeCode', v)}>
          {o.types.map((t) => (
            <option key={t.code} value={t.code}>
              {t.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="우선순위" value={d.priority} onChange={(v) => set('priority', v as TaskPriority)}>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_NAME[p]}
            </option>
          ))}
        </SelectField>
        <div className={s.field}>
          <span className={s.label}>담당자</span>
          <MemberPicker
            label="담당자"
            value={d.assigneeMemberId}
            members={candidates.map((m) => ({ id: m.id, name: m.name, photoUrl: m.photoUrl, meta: [m.id === o.me.id ? '나' : '', ...m.tags].filter(Boolean).join(' · ') || undefined }))}
            onChange={(id) => set('assigneeMemberId', id)}
            triggerClassName={`${s.input} ${s.pickInput}`}
            avatarSize={24}
          />
        </div>
        {memberTags.length > 0 && (
          <div className={s.tagFilter} role="group" aria-label="맡은 일로 담당 찾기">
            <span>맡은 일</span>
            {memberTags.map((t) => (
              <button
                key={t}
                type="button"
                className={tagFilter === t ? `${s.tagChip} ${s.tagChipOn}` : s.tagChip}
                onClick={() => setTagFilter(tagFilter === t ? null : t)}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        <label className={s.field}>
          <span className={s.label}>시작일 (선택)</span>
          <span className={s.input}>
            <CalendarRange size={16} />
            <input type="date" value={d.startOn ?? ''} max={d.dueOn ?? undefined} onChange={(e) => set('startOn', e.target.value || null)} />
          </span>
          <small className={periodMsg ? s.hintBad : s.hint}>{periodMsg ?? '일정표 막대가 이 날부터 그려져요'}</small>
        </label>
        <label className={s.field}>
          <span className={s.label}>기한</span>
          <span className={s.input}>
            <Calendar size={16} />
            <input type="date" value={d.dueOn ?? ''} min={d.startOn ?? undefined} onChange={(e) => set('dueOn', e.target.value || null)} />
          </span>
        </label>
        <SelectField
          label="마일스톤"
          icon={<FlaskConical size={16} />}
          value={d.milestoneId ? String(d.milestoneId) : ''}
          onChange={(v) => set('milestoneId', v ? Number(v) : null)}
        >
          <option value="">없음</option>
          {o.milestones.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </SelectField>

        <SelectField
          label="처음 상태"
          value={d.initialStatus}
          onChange={(v) => set('initialStatus', v as TaskDraft['initialStatus'])}
          hint={statusMsg ?? '담당자가 없으면 진행 중으로 시작할 수 없어요'}
          bad={!!statusMsg}
        >
          <option value="TODO">할 일</option>
          <option value="IN_PROGRESS">진행 중</option>
        </SelectField>
      </div>

      <div className={s.labels}>
        <span className={s.label}>라벨</span>
        {d.labelIds.map((id) => (
          <button key={id} type="button" className={s.labelChip} onClick={() => set('labelIds', d.labelIds.filter((x) => x !== id))} aria-label={`${labelById.get(id)?.name} 빼기`}>
            <X size={13} />
            {labelById.get(id)?.name}
          </button>
        ))}
        {pickLabel && restLabels.length > 0 ? (
          <select
            className={s.labelPick}
            autoFocus
            value=""
            onBlur={() => setPickLabel(false)}
            onChange={(e) => {
              if (e.target.value) set('labelIds', [...d.labelIds, Number(e.target.value)])
              setPickLabel(false)
            }}
          >
            <option value="">라벨 고르기</option>
            {restLabels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        ) : (
          <button type="button" className={s.addChip} disabled={restLabels.length === 0} onClick={() => setPickLabel(true)}>
            <Plus size={13} />
            {o.labels.length === 0 ? '라벨 없음 (설정에서 만들어요)' : '라벨 추가'}
          </button>
        )}
      </div>

      <div className={s.checklist}>
        <div className={s.checkHead}>
          <ListChecks size={16} />
          <strong>체크리스트</strong>
          <small>0 / {d.checklist.length}</small>
        </div>
        {d.checklist.map((c, i) => (
          <div key={`${i}-${c}`} className={s.checkItem}>
            <span className={s.box} />
            <span className={s.checkText}>{c}</span>
            <button type="button" aria-label={`${c} 빼기`} onClick={() => set('checklist', d.checklist.filter((_, j) => j !== i))}>
              <X size={14} />
            </button>
          </div>
        ))}
        {d.checklist.length < CHECKLIST_MAX && (
          <div className={s.checkAdd}>
            <Plus size={14} />
            <input
              value={newItem}
              maxLength={200}
              placeholder="항목 추가 (Enter)"
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addItem()
                }
              }}
              onBlur={addItem}
            />
          </div>
        )}
        {checklistMsg && <small className={s.hintBad}>{checklistMsg}</small>}
      </div>

      {(errorAt('form') || notice) && <p className={errorAt('form') ? s.error : s.notice}>{errorAt('form') ?? notice}</p>}

      <div className={s.foot}>
        <Switch checked={again} onChange={setAgain} label="만들고 하나 더" />
        <span className={s.again}>만들고 하나 더</span>
        <span className={s.footNote}>· 요청자는 나({o.me.name})로 기록돼요</span>
        <span className={s.grow} />
        <Button variant="secondary" type="button" onClick={onClose}>
          취소
        </Button>
        <Button icon={Check} type="submit" disabled={!titleOk || noAssigneeInProgress || badPeriod || tooMany || saving || !o.canWrite}>
          {saving ? '만드는 중…' : '작업 만들기'}
        </Button>
      </div>
      {!o.canWrite && <p className={s.error}>이 프로젝트에 작업을 만들 권한이 없어요.</p>}
    </form>
  )
}

/** 라벨 · 아이콘 · 안내 글이 붙은 select 입력 칸을 그린다. */
function SelectField({
  label,
  icon,
  value,
  onChange,
  hint,
  bad,
  children,
}: {
  label: string
  icon?: ReactNode
  value: string
  onChange: (v: string) => void
  hint?: string
  bad?: boolean
  children: ReactNode
}) {
  return (
    <label className={s.field}>
      <span className={s.label}>{label}</span>
      <span className={s.input}>
        {icon}
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {children}
        </select>
      </span>
      {hint && <small className={bad ? s.hintBad : s.hint}>{hint}</small>}
    </label>
  )
}
