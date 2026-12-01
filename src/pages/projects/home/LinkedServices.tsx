import { AlertTriangle, Check, ChevronRight, FlaskConical, GitCommitHorizontal, LayoutGrid, Lock } from 'lucide-react'
import { Card, SectionHead } from '../../../components/ui'
import { api, serverRoot } from '../../../api/client'
import { useResource } from '../../../api/useResource'
import { getDataMode } from '../../../lib/dataMode'
import type { HomeService } from '../../../api/projects'
import type { ServiceCode } from '../../../mocks/projects'
import { ServiceIcon } from '../common'
import s from './LinkedServices.module.css'

/** 화면에 보이는 서비스 순서 */
const ORDER: ServiceCode[] = ['GITHUB', 'JENKINS', 'PENPOT', 'VAULT']

type Group = { code: ServiceCode; name: string; myPerm: string | null; items: HomeService[] }

/** 같은 서비스(저장소 둘, 젠킨스 작업 둘 …)는 한 칸에 모은다 */
function groupByService(services: HomeService[]): Group[] {
  const groups = new Map<ServiceCode, Group>()
  for (const sv of services) {
    const g = groups.get(sv.code) ?? { code: sv.code, name: sv.name, myPerm: sv.myPerm, items: [] }
    g.items.push(sv)
    groups.set(sv.code, g)
  }
  return [...groups.values()].sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code))
}

/** 프로젝트 홈 · 연동 서비스: 서비스마다 칸 하나, 대상(저장소 · 작업 · 파일 · 경로)마다 누르면 새 탭으로 열리는 줄 하나 */
export function LinkedServices({ services, manageTo, projectKey }: { services: HomeService[]; manageTo: string; projectKey: string }) {
  const groups = groupByService(services)
  return (
    <Card>
      <SectionHead icon={LayoutGrid} title="연동 서비스" link={{ to: manageTo, label: '관리' }} />
      {groups.map((g) => (
        <section key={g.code} className={s.group} aria-label={g.name}>
          <header className={s.head}>
            <span className={s.badge}>
              <ServiceIcon code={g.code} size={16} />
            </span>
            <strong className={s.name}>{g.name}</strong>
            <span className={s.count}>{g.items.length}</span>
            {g.myPerm && <span className={s.perm}>{g.myPerm}</span>}
          </header>
          {g.items.map((sv, i) => (
            <ServiceRow key={`${sv.target}-${i}`} sv={sv} />
          ))}
        </section>
      ))}
      <QaService projectKey={projectKey} />
    </Card>
  )
}

export function QaService({ projectKey }: { projectKey: string }) {
  const projects = useResource(
    'qa-projects',
    () => [{ projectKey: 'DEFME' }],
    () => api<{ projectKey: string }[]>('/qa/projects'),
  )
  const connected = !projects.loading && !projects.error && projects.data?.some((project) => project.projectKey === projectKey)
  const qaRoot = getDataMode() === 'live' ? serverRoot().replace(/\/$/, '') : 'https://lab.iturtle.win'
  return (
    <section className={s.group} aria-label="QA 서버">
      <header className={s.head}>
        <span className={s.badge}><FlaskConical size={16} /></span>
        <strong className={s.name}>QA 서버</strong>
      </header>
      {connected ? (
        <a className={`${s.row} ${s.link}`} href={`${qaRoot}/qa/projects/${encodeURIComponent(projectKey)}`} target="_blank" rel="noopener noreferrer">
          <span className={s.target}>QA 프로젝트 열기</span>
          <ChevronRight size={16} className={s.chev} aria-hidden />
        </a>
      ) : (
        <div className={s.row}>{projects.loading ? '연결 확인 중…' : projects.error ? '연결을 확인하지 못했어요.' : '연결된 QA 프로젝트가 없어요.'}</div>
      )}
    </section>
  )
}

function ServiceRow({ sv }: { sv: HomeService }) {
  const tone = sv.status.ok === true ? s.ok : sv.status.ok === false ? s.fail : ''
  const body = (
    <>
      <span className={s.text}>
        <span className={s.target} title={sv.ref}>
          {sv.target}
        </span>
        {sv.status.text && (
          <span className={`${s.status} ${tone}`}>
            <StatusIcon sv={sv} />
            {sv.status.text}
          </span>
        )}
      </span>
      {sv.url && <ChevronRight size={16} className={s.chev} aria-hidden />}
    </>
  )
  // 주소가 있으면 줄 전체가 그 서비스로 가는 링크, 없으면 그냥 줄
  return sv.url ? (
    <a
      className={`${s.row} ${s.link}`}
      href={sv.url}
      target="_blank"
      rel="noopener noreferrer"
      title={sv.ref ? `${sv.ref} — ${sv.name} 열기` : `${sv.name} 열기`}
    >
      {body}
    </a>
  ) : (
    <div className={s.row}>{body}</div>
  )
}

function StatusIcon({ sv }: { sv: HomeService }) {
  if (sv.status.ok === true) return <Check size={13} />
  if (sv.status.ok === false) return <AlertTriangle size={13} />
  if (sv.code === 'VAULT') return <Lock size={13} />
  if (sv.code === 'GITHUB') return <GitCommitHorizontal size={13} />
  return null
}
