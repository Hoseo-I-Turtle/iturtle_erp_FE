// @jbkim4040
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowUpRight, BookOpenCheck, ChevronRight, ClipboardCheck, GitCommitHorizontal, History,
  ListChecks, Plus, RefreshCw, ShieldCheck, Smartphone,
} from 'lucide-react'
import {
  usePolicySources, useStoreReleases,
  type Platform, type ReleaseItem, type ReleaseList, type StoreApp, type StoreRelease,
} from '../../../api/storeReleases'
import { Button, Card, Chip, Empty, Loadable, Progress, SectionHead, Select, ToggleChip } from '../../../components/ui'
import { getDataMode } from '../../../lib/dataMode'
import { appleStateLabel, editable, progress, releaseSelection, resolved, scopes, states, statuses, storeNames } from './checklist'
import { ReleaseDialog, SourceLink, type Dialog } from './ReleaseDialog'
import { RegisterAppDialog } from './RegisterAppDialog'
import s from './StoreReleasesPage.module.css'

const platforms: Platform[] = ['ANDROID', 'IOS']
const policyStates = { CHANGED: '변경', UNAVAILABLE: '확인 불가', PENDING: '확인 대기', UNCHANGED: '변경 없음' }
const formatDate = (value: string) => new Date(value).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })
const buildName = (release: StoreRelease) => `${release.version} · 빌드 ${release.buildNumber}`

export function StoreReleasesPage() {
  const { key } = useParams()
  if (!key) return null
  if (getDataMode() !== 'live') return <Card><Empty>실서버 모드에서 스토어 배포를 관리할 수 있어요.</Empty></Card>
  return <Releases key={key} projectKey={key} />
}

// @jbkim4040
function AppleObservation({ app }: { app: StoreApp }) {
  return (
    <section className={s.observation} aria-label="App Store Connect 확인 결과">
      <div className={s.row}>
        <strong>App Store Connect</strong>
        <span>{appleStateLabel(app.storeState)}</span>
      </div>
      <div className={s.row}>
        <span className={s.meta}>
          {app.storeVersion ? `버전 ${app.storeVersion}` : '버전 미확인'}
          {' · '}{app.storeBuildNumber ? `빌드 ${app.storeBuildNumber}` : '빌드 미확인'}
        </span>
        <small>{app.storeCheckedAt ? `마지막 확인 ${formatDate(app.storeCheckedAt)}` : '확인 기록 없음'}</small>
      </div>
      <small>스토어에서 마지막으로 확인한 앱 정보예요. ERP 후보의 승인과 심사 이력은 별도로 관리해요.</small>
    </section>
  )
}

// @jbkim4040
function Releases({ projectKey }: { projectKey: string }) {
  const resource = useStoreReleases(projectKey)
  const policies = usePolicySources(projectKey)
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [registering, setRegistering] = useState<Platform | null>(null)
  const select = (platform: Platform, appId?: string, id?: number) => {
    setParams({ store: platform, ...(appId ? { app: appId } : {}), ...(id ? { release: String(id) } : {}) }, { replace: true })
  }
  const appSaved = (app: StoreApp) => {
    resource.setData((prev) => prev.apps.some((a) => a.id === app.id) ? prev : { ...prev, apps: [...prev.apps, app] })
    select(app.platform, app.appId)
    setRegistering(null)
  }
  const reload = () => {
    setDialog(null)
    resource.reload()
    policies.reload()
  }
  const saved = (release: StoreRelease) => {
    resource.setData((prev) => ({
      ...prev,
      releases: prev.releases.some((r) => r.id === release.id)
        ? prev.releases.map((r) => r.id === release.id ? release : r)
        : [release, ...prev.releases],
    }))
    select(release.platform, release.appId, release.id)
    setDialog(null)
  }

  return (
    <Loadable resource={resource} label="배포 관리">
      {(list) => {
        const { platform, apps, app, options, release, missing } = releaseSelection(list, params)
        const linked = app && list.repositories.some((repo) => repo.toLowerCase() === app.repository.toLowerCase())
        return (
          <div className={s.page}>
            <Card className={s.top}>
              <div className={s.row}>
                <SectionHead title="스토어 배포" icon={Smartphone} />
                <div className={s.actions}>
                  <Button variant="icon" aria-label="배포 상태 새로고침" title="배포 상태 새로고침" icon={RefreshCw} onClick={reload} />
                  {list.canApprove && <Button icon={Plus} variant={app ? 'secondary' : 'primary'} onClick={() => setRegistering(platform)}>앱 등록</Button>}
                  {list.canEdit && app && linked && !missing && <Button icon={Plus} onClick={() => setDialog({ kind: 'create', app })}>후보 등록</Button>}
                </div>
              </div>
              <div className={s.stores}>
                {platforms.map((p) => {
                  const selected = p === platform
                  const candidate = selected ? release : list.releases.find((r) => r.platform === p)
                  return (
                    <button type="button" aria-pressed={selected} className={s.store} key={p} onClick={() => { if (!selected) select(p) }}>
                      <span>{storeNames[p]}{candidate && <Chip tone={candidate.state === 'REJECTED' ? 'danger' : 'tint'}>{states[candidate.state]}</Chip>}</span>
                      <small>{list.apps.filter((a) => a.platform === p).length}개 앱{candidate && ` · ERP 후보 ${buildName(candidate)}`}</small>
                    </button>
                  )
                })}
              </div>
              {missing ? (
                <div className={s.row} role="alert">
                  <span>이 프로젝트에서 지정한 앱 또는 배포 후보를 찾을 수 없어요.</span>
                  <Button variant="secondary" onClick={() => select(platform)}>현재 목록 보기</Button>
                </div>
              ) : app ? (
                <>
                  <div className={s.pickers}>
                    <div className={s.appPicker}>
                      <Select label="배포 앱" block options={apps.map((a) => ({ value: a.appId, label: a.appId }))}
                        value={app.appId} onChange={(appId) => select(platform, appId)} />
                    </div>
                    {release && (
                      <div className={s.version}>
                        <Select label="배포 후보" block options={options.map((r) => ({ value: String(r.id), label: buildName(r) }))}
                          value={String(release.id)} onChange={(id) => select(platform, app.appId, Number(id))} />
                      </div>
                    )}
                  </div>
                  <div className={s.row}>
                    <span className={s.meta}>{app.repository} · {list.profiles.find((p) => p.id === app.profile)?.label ?? app.profile}</span>
                    {release && <span className={s.commit}><GitCommitHorizontal size={16} /><code>{release.commit}</code></span>}
                  </div>
                  {app.platform === 'IOS' && <AppleObservation app={app} />}
                  {!linked && <p className={s.warning}>GitHub 앱 설치와 프로젝트 저장소 연결을 확인해야 새 후보를 등록할 수 있어요.</p>}
                  {!release && linked && <Empty>이 앱에 배포 후보가 없어요. {list.canEdit && '버전과 빌드 번호, 커밋을 등록해 점검을 시작하세요.'}</Empty>}
                </>
              ) : <Empty>{storeNames[platform]}에 등록된 앱이 없어요. {list.canApprove ? '앱 등록에서 저장소와 점검 기준을 선택하세요.' : '프로젝트 관리자에게 등록을 요청하세요.'}</Empty>}
              {!list.canEdit && !list.canApprove && <p className={s.meta}>조회 권한으로 보고 있어요.</p>}
            </Card>
            <Card>
              <Loadable resource={policies} label="공식 정책 확인">
                {(data) => {
                  const changed = data.sources.filter((source) => source.status === 'CHANGED')
                  const failed = data.sources.filter((source) => source.status === 'UNAVAILABLE')
                  const pending = data.sources.filter((source) => source.status === 'PENDING')
                  return (
                    <details className={s.policy}>
                      <summary><ChevronRight size={16} /><BookOpenCheck size={18} />공식 정책 확인
                        <Chip tone={changed.length ? 'warning' : 'tint'}>변경 {changed.length}</Chip>
                        <Chip tone={failed.length ? 'danger' : 'tint'}>확인 불가 {failed.length}</Chip>
                        {pending.length > 0 && <Chip tone="tint">대기 {pending.length}</Chip>}
                        <small>{data.checkedAt ? formatDate(data.checkedAt) : '첫 확인 대기'}</small>
                      </summary>
                      <p className={s.meta}>점검 기준 {data.revision} · 원문이 바뀌어도 기존 점검 기준은 자동으로 변경되지 않아요. 관련 항목과 원문을 함께 확인하세요.</p>
                      <ul className={s.documents}>
                        {[...changed, ...failed, ...pending, ...data.sources.filter((s) => s.status === 'UNCHANGED')].map((source) => (
                          <li key={source.id}>
                            <span>{policyStates[source.status]}</span>
                            <SourceLink label={source.title} url={source.url} />
                            <small>{source.items.join(' · ')}</small>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )
                }}
              </Loadable>
            </Card>
            {release && <CandidateDetail key={release.id} release={release} list={list} linked={!!linked} open={setDialog} />}
            {registering && <RegisterAppDialog projectKey={projectKey} platform={registering} repositories={list.repositories} profiles={list.profiles}
              close={() => setRegistering(null)} saved={appSaved} />}
            {dialog && <ReleaseDialog projectKey={projectKey} dialog={dialog} close={() => setDialog(null)} saved={saved} reload={reload} />}
          </div>
        )
      }}
    </Loadable>
  )
}

type DetailProps = { release: StoreRelease; list: ReleaseList; linked: boolean; open: (dialog: Dialog) => void }
const filters = [
  { label: '전체', matches: () => true },
  { label: '미완료', matches: (item: ReleaseItem) => !resolved(item) && !item.postRelease },
  { label: '차단', matches: (item: ReleaseItem) => item.status === 'BLOCKED' },
  { label: '출시 후', matches: (item: ReleaseItem) => item.postRelease },
]

function CandidateDetail({ release, list, linked, open }: DetailProps) {
  const [filter, setFilter] = useState(0)
  const items = release.items.filter(filters[filter].matches)
  const { total, done, blocked, ready } = progress(release.items)
  const canChange = editable(release.state)
  const [loadedAt] = useState(() => Date.now())
  const lockTime = release.reservedUntil && Date.parse(release.reservedUntil) > loadedAt ? formatDate(release.reservedUntil) : null
  const reason = blocked ? `차단된 항목 ${blocked}개를 해결해 주세요.`
    : !total ? '점검 기준을 불러올 수 없어요.'
    : !ready ? `필수·조건 항목 ${total - done}개를 더 확인해 주세요.`
    : '필수·조건 항목을 모두 확인했어요.'
  return (
    <div className={s.content}>
      <Card className={s.gate}>
        <div className={s.row}>
          <SectionHead title="제출 준비" icon={ShieldCheck} />
          <Chip tone={release.state === 'REJECTED' ? 'danger' : 'tint'}>{states[release.state]}</Chip>
        </div>
        <div className={s.row}><span>필수·조건 점검</span><strong>{done} / {total}</strong></div>
        <Progress value={total ? Math.round(done * 100 / total) : 0} />
        {canChange && <p className={blocked ? s.warning : s.meta}>{reason}</p>}
        {release.approvedBy != null && <span>{release.state === 'REJECTED' ? '이전 승인자' : '승인자'} #{release.approvedBy}</span>}
        {release.qaEvidence && <p className={s.record}>QA · {release.qaEvidence}</p>}
        {canChange && (list.canApprove ? (
          <Button icon={ClipboardCheck} disabled={!ready || !linked} onClick={() => open({ kind: 'approve', release })}>심사 제출 승인</Button>
        ) : <p className={s.meta}>프로젝트 승인 담당자만 제출을 승인할 수 있어요.</p>)}
        {list.canApprove && release.state === 'APPROVED' && (
          lockTime ? <p className={s.meta}>Jenkins가 제출을 준비하고 있어요. {lockTime} 이후 새로고침해 주세요.</p>
            : <Button variant="secondary" onClick={() => open({ kind: 'revoke', release })}>승인 철회</Button>
        )}
        <p className={s.meta}>점검 기준 {release.checklistRevision} · {formatDate(release.updatedAt)} 갱신</p>
      </Card>
      <Card className={s.checklist}>
        <div className={s.row}>
          <SectionHead title="체크리스트" icon={ListChecks} />
          <div className={s.filters}>
            {filters.map(({ label, matches }, index) => (
              <ToggleChip key={label} on={index === filter} onClick={() => setFilter(index)}>{label} {release.items.filter(matches).length}</ToggleChip>
            ))}
          </div>
        </div>
        {!items.length && <Empty>이 조건에 맞는 점검 항목이 없어요.</Empty>}
        <ul>{items.map((item) => {
          const canEdit = list.canEdit && (item.postRelease ? release.state === 'RELEASED' : canChange)
          return (
            <li className={s.item} key={item.id}>
              <button type="button" onClick={() => open({ kind: 'item', item, canEdit, release })}>
                <span className={s.number}>{item.id}</span>
                <span className={s.name}>
                  <strong>{item.title}</strong>
                  <small>{item.phase} · {scopes[item.scope]} · {item.owner}</small>
                </span>
                <Chip tone={item.status === 'BLOCKED' ? 'danger' : item.status === 'DONE' ? 'positive' : item.status === 'IN_PROGRESS' ? 'warning' : 'tint'}>
                  {statuses[item.status]}
                </Chip>
                {canEdit ? <ChevronRight size={16} /> : <ArrowUpRight size={16} />}
              </button>
            </li>
          )
        })}</ul>
      </Card>
      <Card className={s.history}>
        <SectionHead title="배포 이력" icon={History} />
        {!release.history.length && <Empty>아직 이력이 없어요.</Empty>}
        <ol>{release.history.toReversed().map((event, index) => (
          <li key={index}>
            <strong>{states[event.state]}</strong>
            <small>{event.actorId == null ? '자동 기록' : `#${event.actorId}`} · {formatDate(event.createdAt)}</small>
            {event.note && <p className={s.record}>{event.note}</p>}
            {event.taskKey && <Link className={s.link} to={`../tasks/${encodeURIComponent(event.taskKey)}`}>수정 작업 {event.taskKey}</Link>}
          </li>
        ))}</ol>
      </Card>
    </div>
  )
}
