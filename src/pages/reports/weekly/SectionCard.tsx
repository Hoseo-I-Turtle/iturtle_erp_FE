import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, FolderKanban } from 'lucide-react'
import { Chip } from '../../../components/ui'
import type { GithubActivity, MyWeekReport, ReportFields, ReportSectionView } from '../../../api/content'
import { FIELDS, sectionReady } from './constants'
import { ProjectActivity } from './ProjectActivity'
import s from '../WeeklyReportPage.module.css'

// @jemin6372
/**
 * 보고의 프로젝트 칸 하나(한 일 · 계획 · 이슈와 그 프로젝트 작업 · GitHub 활동)를 접고 펼 수 있게 그린다.
 * 읽기 전용(지난 주 · 남의 보고)이면 글은 읽기만, 작업은 칩만 보인다. 주간 보고 화면과 남의 보고 보기가 쓴다.
 */
export function SectionCard({
  section,
  report,
  github,
  editable,
  onEdit,
  onRemoveTask,
  onRestoreTask,
  readOnly = false,
  children,
}: {
  section: ReportSectionView
  report: Pick<MyWeekReport, 'tasks'> & Partial<Pick<MyWeekReport, 'excluded'>>
  github: GithubActivity | undefined
  editable: boolean
  onEdit?: (projectKey: string, key: keyof ReportFields, value: string) => void
  onRemoveTask?: (key: string) => void
  onRestoreTask?: (key: string) => void
  readOnly?: boolean
  children?: ReactNode
}) {
  const [open, setOpen] = useState(true)
  const tasks = report.tasks.filter((t) => t.projectKey === section.projectKey)
  const excluded = readOnly ? [] : (report.excluded ?? []).filter((t) => t.projectKey === section.projectKey)
  const rows = github?.rows.filter((r) => r.projectKey === section.projectKey) ?? []
  const ready = sectionReady(section)
  return (
    <section className={s.section}>
      <button type="button" className={s.sectionHead} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <FolderKanban size={16} />
        <strong>{section.projectName}</strong>
        <span className={s.sectionKey}>{section.projectKey}</span>
        <span className={s.grow} />
        {section.detached ? (
          <Chip tone="muted">진행 중 아님 · 쓴 내용만 남김</Chip>
        ) : readOnly ? null : ready ? (
          <Chip tone="tint">채움</Chip>
        ) : (
          <Chip tone="warning">한 일 · 계획을 채워야 제출할 수 있어요</Chip>
        )}
      </button>
      {open && (
        <div className={s.sectionBody}>
          {FIELDS.map(({ key, label }) =>
            readOnly ? (
              <div key={key} className={s.field}>
                <span>{label}</span>
                <p className={s.readonly}>{section.fields[key] || '—'}</p>
              </div>
            ) : (
              <label key={key} className={s.field}>
                <span>
                  {label}
                  {key !== 'issues' && !section.detached && ' *'}
                </span>
                <textarea
                  value={section.fields[key]}
                  rows={2}
                  readOnly={!editable}
                  onChange={(e) => onEdit?.(section.projectKey, key, e.target.value)}
                />
              </label>
            ),
          )}
          <ProjectActivity
            tasks={tasks}
            excluded={excluded}
            githubRows={rows}
            onRemoveTask={onRemoveTask}
            onRestoreTask={onRestoreTask}
            readOnly={readOnly}
          />
          {children}
        </div>
      )}
    </section>
  )
}
