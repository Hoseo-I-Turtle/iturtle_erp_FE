import { useEffect } from 'react'
import { getDataMode } from '../lib/dataMode'
import { projectDetail } from '../mocks/projectDetail'
import { tasks as mockTasks } from '../mocks/tasks'
import { api } from './client'
import { getProject, type TaskListResponse } from './projects'
import { useResource } from './useResource'

const OPEN = 'iturtle:milestone-create'
const CHANGED = 'iturtle:milestones-changed'

// @jemin6372
/** 마일스톤 만들기 창을 열라는 신호를 window 에 보낸다. */
export const openMilestoneCreate = () => window.dispatchEvent(new Event(OPEN))

/** 마일스톤 만들기 창 열기 신호가 오면 open 을 부르도록 구독한다. */
export function useMilestoneCreateRequests(open: () => void) {
  useEffect(() => {
    window.addEventListener(OPEN, open)
    return () => window.removeEventListener(OPEN, open)
  }, [open])
}

/** 마일스톤이 바뀌었다는 신호를 window 에 보낸다. */
export const notifyMilestonesChanged = () => window.dispatchEvent(new Event(CHANGED))

/** 마일스톤이 바뀌었다는 신호가 오면 reload 를 부르도록 구독한다. */
export function useMilestonesChanged(reload: () => void) {
  useEffect(() => {
    window.addEventListener(CHANGED, reload)
    return () => window.removeEventListener(CHANGED, reload)
  }, [reload])
}

/** 마일스톤 탭 목록 한 줄(기간 · 진행률 · 남은 작업 수). */
export type MilestoneRow = {
  id: number
  name: string
  description: string
  startOn: string | null
  dueOn: string | null
  closed: boolean
  overdue: boolean
  done: number
  total: number
  openTasks: number
}
/** 마일스톤 목록과 지금 사용자가 마일스톤을 관리할 수 있는지. */
export type MilestoneList = { rows: MilestoneRow[]; canManage: boolean }

/** GET /projects/{key}/milestones 응답의 마일스톤 한 건. */
type MilestoneDto = {
  milestoneId: number
  name: string
  description: string | null
  startOn: string | null
  dueOn: string | null
  status: 'OPEN' | 'CLOSED'
  overdue: boolean
  progress: { done: number; total: number; ratio: number }
  openTaskCount: number
}

/** 목업의 "월/일" 기한을 2026 년 YYYY-MM-DD 로 바꾼다. */
const mockDue = (md: string) => `2026-${md.split('/').map((x) => x.padStart(2, '0')).join('-')}`

/** 프로젝트의 마일스톤 목록과 관리 권한을 불러온다(P-28). 목업은 프로젝트 상세 목업에서 만든다. */
export function useMilestones(key: string | undefined) {
  return useResource<MilestoneList>(
    ['milestones', key],
    () => ({
      rows: projectDetail.milestones.map((m) => ({
        id: m.id,
        name: m.name,
        description: '',
        startOn: null,
        dueOn: mockDue(m.due),
        closed: m.closed,
        overdue: false,
        done: m.done,
        total: m.total,
        openTasks: m.total - m.done,
      })),
      canManage: true,
    }),
    async () => {
      const k = encodeURIComponent(key ?? '')
      const [d, list] = await Promise.all([getProject(key ?? ''), api<{ milestones: MilestoneDto[] }>(`/projects/${k}/milestones`)])
      return {
        rows: list.milestones.map((m) => ({
          id: m.milestoneId,
          name: m.name,
          description: m.description ?? '',
          startOn: m.startOn,
          dueOn: m.dueOn,
          closed: m.status === 'CLOSED',
          overdue: m.overdue,
          done: m.progress.done,
          total: m.progress.total,
          openTasks: m.openTaskCount,
        })),
        canManage: d.permissions.canManage,
      }
    },
  )
}

/** 마일스톤에 묶을 후보 작업 하나. */
export type TaskPick = { taskKey: string; title: string; milestone: string | null }

/** 마일스톤에 묶을 후보로 끝나지 않은 작업을 기한 순으로 불러온다. */
export function useTaskPicks(key: string | undefined) {
  return useResource<TaskPick[]>(
    ['milestone-task-picks', key],
    () =>
      mockTasks
        .filter((t) => t.status !== 'DONE')
        .map((t) => ({ taskKey: t.taskKey, title: t.title, milestone: t.milestone ?? null })),
    async () => {
      const r = await api<TaskListResponse>('/tasks', {
        query: { projectKey: key, statuses: 'TODO,IN_PROGRESS,REVIEW', sort: 'dueOn', size: 100 },
      })
      return r.page.content.map((t) => ({ taskKey: t.taskKey, title: t.title, milestone: t.milestone?.name ?? null }))
    },
  )
}

/** 마일스톤 만들기 창의 입력값. */
export type MilestoneForm = { name: string; description: string; startOn: string | null; dueOn: string | null; taskKeys: string[] }

/** POST 로 마일스톤을 만들면서 taskKeys 의 작업을 묶는다(P-29). 목업 모드에서는 보내지 않는다. */
export async function createMilestone(key: string, f: MilestoneForm) {
  if (getDataMode() !== 'live') return
  await api(`/projects/${encodeURIComponent(key)}/milestones`, {
    method: 'POST',
    body: {
      name: f.name.trim(),
      description: f.description.trim() || null,
      startOn: f.startOn,
      dueOn: f.dueOn,
      taskKeys: f.taskKeys,
    },
  })
}

/** 마일스톤 고치기 · 닫기 · 다시 열기 요청 본문. 끝나지 않은 작업이 남은 채 닫으려면 openTasks 로 옮기거나 비운다(P038). */
export type MilestonePatch = {
  name?: string
  description?: string | null
  startOn?: string | null
  dueOn?: string | null
  status?: 'OPEN' | 'CLOSED'
  openTasks?: { action: 'MOVE' | 'CLEAR'; targetMilestoneId?: number }
}

/** PATCH 로 마일스톤을 고치거나 닫거나 다시 연다(P-30). 목업 모드에서는 보내지 않고 화면이 바로 바꾼다. */
export async function updateMilestone(key: string, milestoneId: number, patch: MilestonePatch) {
  if (getDataMode() !== 'live') return
  await api(`/projects/${encodeURIComponent(key)}/milestones/${milestoneId}`, { method: 'PATCH', body: patch })
}
