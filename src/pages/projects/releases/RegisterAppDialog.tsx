// @jbkim4040
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../../api/client'
import { registerStoreApp, type Platform, type ReleaseProfile, type StoreApp } from '../../../api/storeReleases'
import { Button, Field, FormError, Modal, Select, TextInput } from '../../../components/ui'
import { storeNames } from './checklist'
import s from './StoreReleasesPage.module.css'

type Props = {
  projectKey: string
  platform: Platform
  repositories: string[]
  profiles: ReleaseProfile[]
  close: () => void
  saved: (app: StoreApp) => void
}

// @jbkim4040
export function RegisterAppDialog({ projectKey, platform, repositories, profiles, close, saved }: Props) {
  const [appId, setAppId] = useState('')
  const [repo, setRepo] = useState(repositories[0])
  const [profile, setProfile] = useState<StoreApp['profile']>('STANDARD')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const idLabel = platform === 'ANDROID' ? 'Android 패키지 이름' : 'iOS Bundle ID'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!repo || busy) return
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,179}$/.test(appId.trim())) {
      return setError('앱 식별자는 영문 또는 숫자로 시작하고 마침표, 밑줄, 하이픈만 사용할 수 있어요.')
    }
    setError(null)
    setBusy(true)
    try {
      saved(await registerStoreApp(projectKey, { platform, appId: appId.trim(), repository: repo, profile }))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '앱을 등록하지 못했어요. 연결 상태를 확인해 주세요.')
      setBusy(false)
    }
  }

  return (
    <Modal title={`${storeNames[platform]} 앱 등록`} width={500} onClose={() => { if (!busy) close() }}>
      {repositories.length === 0 ? (
        <>
          <p>이 프로젝트에 GitHub 앱이 설치된 저장소를 먼저 연결해 주세요.</p>
          <Link className={s.link} to="../linked-services">연동 서비스 설정 열기</Link>
        </>
      ) : (
        <form className={s.form} onSubmit={submit}>
          <Field label={idLabel} required>
            <TextInput aria-label={idLabel} placeholder="com.example.app" value={appId} onChange={setAppId}
              autoFocus autoCapitalize="none" required spellCheck={false} maxLength={180} />
          </Field>
          <Field label="연동 저장소" required>
            <Select block label="연동 저장소" options={repositories.map((value) => ({ value, label: value }))} value={repo} onChange={setRepo} />
          </Field>
          {profiles.length > 1 && (
            <Field label="점검 기준" help="프로젝트 전용 점검이 필요할 때만 공통 기준을 변경하세요.">
              <Select block label="점검 기준" value={profile} onChange={setProfile}
                options={profiles.map(({ id, label }) => ({ value: id, label }))} />
            </Field>
          )}
          <FormError>{error}</FormError>
          <div className={s.actions}>
            <Button variant="secondary" onClick={close} disabled={busy}>취소</Button>
            <Button type="submit" disabled={busy || !appId.trim()}>{busy ? '등록 중…' : '앱 등록'}</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
