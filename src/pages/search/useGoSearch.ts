import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { lookupTasks, TASK_KEY_PATTERN } from '../../api/tasks'

// @jemin6372
/**
 * 검색창 Enter 동작을 돌려준다. 작업 번호(DEFME-12)면 그 작업으로 바로 가고, 아니거나 볼 수 없는 번호면 /search?q= 통합 검색으로 간다.
 * 페이지 머리 검색창과 검색 화면이 쓴다.
 */
export function useGoSearch() {
  const navigate = useNavigate()
  return useCallback(
    async (raw: string) => {
      const q = raw.trim()
      if (!q) return
      const key = q.toUpperCase()
      if (TASK_KEY_PATTERN.test(key)) {
        try {
          const [hit] = await lookupTasks([key])
          if (hit) {
            navigate(`/projects/${hit.projectKey}/tasks/${hit.taskKey}`)
            return
          }
        } catch {
        }
      }
      navigate(`/search?q=${encodeURIComponent(q)}`)
    },
    [navigate],
  )
}
