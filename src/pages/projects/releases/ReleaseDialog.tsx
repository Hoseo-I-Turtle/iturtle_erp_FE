// @jbkim4040
import { useState, type FormEvent } from 'react'
import { ExternalLink } from 'lucide-react'
import { ApiError } from '../../../api/client'
import {
  approveRelease, createCandidate, revokeRelease, saveItem,
  type CheckStatus, type StoreApp, type ReleaseItem, type StoreRelease,
} from '../../../api/storeReleases'
import { Button, Field, FormError, Modal, Select, TextArea, TextInput } from '../../../components/ui'
import { candidateError, validQaRun, scopes, statuses, storeNames } from './checklist'
import s from './StoreReleasesPage.module.css'

export type Dialog =
  | { kind: 'create'; app: StoreApp }
  | { kind: 'item'; release: StoreRelease; item: ReleaseItem; canEdit: boolean }
  | { kind: 'approve' | 'revoke'; release: StoreRelease }

const titles = { create: '배포 후보 등록', approve: '심사 제출 승인', revoke: '제출 승인 철회' }
const actions = { create: '후보 등록', approve: '제출 승인', revoke: '승인 철회', item: '점검 저장' }

export function SourceLink({ url, label }: { url: string; label: string }) {
  if (!/^https:\/\//i.test(url)) return <span>{label}</span>
  return <a className={s.link} href={url} target="_blank" rel="noopener noreferrer">{label}<ExternalLink size={13} /></a>
}

type Props = {
  projectKey: string
  dialog: Dialog
  close: () => void
  saved: (release: StoreRelease) => void
  reload: () => void
}

// @jbkim4040
export function ReleaseDialog({ projectKey, dialog, close, saved, reload }: Props) {
  const { kind } = dialog
  const [version, setVersion] = useState('')
  const [build, setBuild] = useState('')
  const [commit, setCommit] = useState('')
  const [status, setStatus] = useState<CheckStatus>(kind === 'item' ? dialog.item.status : 'PENDING')
  const [text, setText] = useState(kind === 'item' ? dialog.item.evidence ?? '' : '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState(false)
  const { platform, appId } = kind === 'create' ? dialog.app : dialog.release
  const readOnly = kind === 'item' && !dialog.canEdit
  const required = kind !== 'item' || status === 'DONE' || status === 'NA'
  const title = kind === 'item' ? `${dialog.item.id} · ${dialog.item.title}` : titles[kind]
  const evidenceLabel = kind === 'approve' ? 'QA 실행 ID 또는 링크' : kind === 'revoke' ? '철회 사유' : status === 'NA' ? '해당 없음 사유' : '확인 기록과 증빙'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || conflict || readOnly) return
    setError(null)
    const candidate = { platform, appId, version: version.trim(), buildNumber: build.trim(), commit: commit.trim().toLowerCase() }
    const validation = kind === 'create' ? candidateError(candidate) : required && !text.trim() ? '근거를 입력해 주세요.' : null
    if (validation) return setError(validation)
    if (kind === 'approve' && !validQaRun(projectKey, text.trim())) return setError(`${projectKey} QA 실행 번호 또는 Lab 실행 상세 주소를 입력해 주세요.`)
    setBusy(true)
    try {
      if (kind === 'create') saved(await createCandidate(projectKey, candidate))
      else if (kind === 'item') saved(await saveItem(projectKey, dialog.release, dialog.item.id, status, text.trim()))
      else if (kind === 'approve') saved(await approveRelease(projectKey, dialog.release, text.trim()))
      else saved(await revokeRelease(projectKey, dialog.release, text.trim()))
    } catch (e) {
      setConflict(e instanceof ApiError && e.status === 409)
      setError(e instanceof ApiError ? e.message : '저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.')
      setBusy(false)
    }
  }

  return (
    <Modal title={title} width={540} onClose={() => { if (!busy) close() }}>
      <form className={s.form} onSubmit={submit}>
        <p className={s.meta}>
          {storeNames[platform]} · {appId}
          {kind !== 'create' && ` · ${dialog.release.version} (빌드 ${dialog.release.buildNumber})`}
          {kind === 'item' && ` · ${scopes[dialog.item.scope]} · ${dialog.item.owner}`}
        </p>
        {kind === 'create' ? (
          <>
            <Field label="앱 버전" required>
              <TextInput aria-label="앱 버전" value={version} onChange={setVersion} placeholder="1.2.0" maxLength={20} required autoFocus />
            </Field>
            <Field label="빌드 번호" required>
              <TextInput aria-label="빌드 번호" value={build} onChange={setBuild} placeholder="123" inputMode="numeric" maxLength={10} required />
            </Field>
            <Field label="Git 커밋 SHA" required help="Jenkins가 빌드한 커밋의 전체 SHA 40자리를 입력해 주세요.">
              <TextInput aria-label="Git 커밋 SHA" value={commit} onChange={setCommit} autoCapitalize="none" spellCheck={false} required />
            </Field>
          </>
        ) : (
          <>
            {kind === 'item' ? (
              <>
                <p>{dialog.item.criteria}</p>
                <div className={s.links}>{dialog.item.sources.map((source) => <SourceLink key={source.url} {...source} />)}</div>
                {readOnly ? <strong>{statuses[status]}</strong> : (
                  <Field label="점검 상태">
                    <Select<CheckStatus>
                      label="점검 상태" block value={status} onChange={setStatus}
                      options={(Object.keys(statuses) as CheckStatus[])
                        .filter((value) => value !== 'NA' || dialog.item.scope !== 'REQUIRED')
                        .map((value) => ({ value, label: statuses[value] }))}
                    />
                  </Field>
                )}
              </>
            ) : (
              <>
                <code className={s.hash}>{dialog.release.commit}</code>
                <p>{kind === 'approve'
                  ? '커밋 SHA와 QA 통과 결과를 대조해 주세요. 승인한 빌드는 Jenkins에서 따로 제출해요.'
                  : '제출 승인을 철회하면 체크리스트를 다시 수정할 수 있어요.'}</p>
              </>
            )}
            {readOnly ? <p className={s.record}>{text || '아직 확인 기록이 없어요.'}</p> : (
              <Field label={evidenceLabel} required={required} help="비밀번호, 인증 키, 개인정보는 입력하지 마세요.">
                <TextArea aria-label={evidenceLabel} value={text} onChange={setText} required={required} maxLength={2000} rows={4}
                  placeholder={kind === 'approve' ? `예) 123 또는 https://lab.iturtle.win/qa/projects/${projectKey}/runs/123` : kind === 'item' && status !== 'NA' ? dialog.item.evidenceHint : evidenceLabel} />
              </Field>
            )}
          </>
        )}
        <FormError>{error}</FormError>
        <div className={s.actions}>
          <Button variant="secondary" onClick={close} disabled={busy}>{readOnly ? '닫기' : '취소'}</Button>
          {conflict ? <Button onClick={reload}>최신 상태 보기</Button> : !readOnly && (
            <Button type="submit" variant={kind === 'revoke' ? 'danger' : 'primary'} disabled={busy || (kind !== 'create' && required && !text.trim())}>
              {busy ? '저장 중…' : actions[kind]}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  )
}
