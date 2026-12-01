import { FolderKanban, GitBranch } from 'lucide-react'
import type { GithubActivity, MyWeekReport, ReportTaskChip } from '../../../api/content'
import { TaskBox } from './TaskBox'
import s from '../WeeklyReportPage.module.css'

// @jemin6372
/** GitHub 활동 표의 줄 목록 타입이다. */
type GithubRows = GithubActivity['rows']
/** 작업 칩을 읽기만 할지, 빼고 되돌리는 동작을 줄지 정하는 값이다. */
type ActivityActions = {
  readOnly?: boolean
  onRemoveTask?: (key: string) => void
  onRestoreTask?: (key: string) => void
}

/**
 * 프로젝트 하나의 그 주 작업 칩과 GitHub 저장소 · 브랜치별 커밋 · 증감 줄을 그린다.
 * 보고 프로젝트 칸이 쓴다.
 */
export function ProjectActivity({
  tasks,
  excluded = [],
  githubRows,
  readOnly,
  onRemoveTask,
  onRestoreTask,
}: ActivityActions & { tasks: ReportTaskChip[]; excluded?: ReportTaskChip[]; githubRows: GithubRows }) {
  return (
    <>
      {(tasks.length > 0 || excluded.length > 0) && (
        <TaskBox tasks={tasks} excluded={excluded} onRemove={onRemoveTask} onRestore={onRestoreTask} readOnly={readOnly} />
      )}
      {githubRows.length > 0 && (
        <div>
          <div className={s.boxHead}>
            <GitBranch size={16} />
            <strong>GitHub 활동</strong>
          </div>
          <ul className={s.sectionGithub}>
            {githubRows.map((r) => (
              <li key={JSON.stringify([r.repo, r.branch])}>
                <span>
                  {r.repo} {r.branch && <span className={s.branch}>{r.branch}</span>}
                </span>
                <span>커밋 {r.commits}</span>
                <span className={s.add}>+{r.add}</span>
                <span className={s.del}>−{r.del}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

/**
 * 보고 칸이 없는 프로젝트의 그 주 작업과 GitHub 활동을 프로젝트별 구역으로 따로 보여 준다.
 * 주간 보고 화면과 남의 보고 보기가 쓴다.
 */
export function AdditionalProjectActivity({
  report,
  github,
  ...actions
}: ActivityActions & {
  report: Pick<MyWeekReport, 'sections' | 'tasks'> & Partial<Pick<MyWeekReport, 'excluded'>>
  github?: GithubActivity
}) {
  const sectionKeys = new Set(report.sections.map((section) => section.projectKey))
  const tasks = report.tasks.filter((task) => !sectionKeys.has(task.projectKey))
  const excluded = actions.readOnly ? [] : (report.excluded ?? []).filter((task) => !sectionKeys.has(task.projectKey))
  const rows = github?.rows ?? []
  const projects = new Set([...tasks.map((t) => t.projectKey), ...excluded.map((t) => t.projectKey)])
  for (const row of rows) {
    if (row.projectKey && !sectionKeys.has(row.projectKey)) projects.add(row.projectKey)
  }

  return [...projects].map((projectKey) => (
    <section key={projectKey} className={s.section}>
      <h3 className={s.sectionHead}>
        <FolderKanban size={16} />
        <strong>{projectKey}</strong>
      </h3>
      <div className={s.sectionBody}>
        <ProjectActivity
          tasks={tasks.filter((task) => task.projectKey === projectKey)}
          excluded={excluded.filter((task) => task.projectKey === projectKey)}
          githubRows={rows.filter((row) => row.projectKey === projectKey)}
          {...actions}
        />
      </div>
    </section>
  ))
}
