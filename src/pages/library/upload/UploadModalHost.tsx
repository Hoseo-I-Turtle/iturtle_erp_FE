import { useCallback, useState } from 'react'
import { useUploadRequests, type UploadOpen } from '../../../api/documents'
import { UploadModal } from './UploadModal'

// @jemin6372
/** openUpload() 요청을 받아 자료 올리기 창을 띄운다. AppLayout 에 한 번 두어 자료실 버튼 · 프로젝트 자료 탭 · 새로 만들기 메뉴 어디서든 연다. */
export function UploadModalHost() {
  const [open, setOpen] = useState<UploadOpen | null>(null)
  useUploadRequests(useCallback((d: UploadOpen) => setOpen(d), []))
  return open ? <UploadModal projectKey={open.projectKey ?? null} onClose={() => setOpen(null)} /> : null
}
