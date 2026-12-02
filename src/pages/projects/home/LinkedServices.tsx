import { AlertTriangle, Check, ChevronRight, FlaskConical, GitCommitHorizontal, LayoutGrid, Lock } from 'lucide-react'
import { Card, SectionHead } from '../../../components/ui'
import { api, serverRoot } from '../../../api/client'
import { useResource } from '../../../api/useResource'
import { getDataMode } from '../../../lib/dataMode'
import type { HomeService } from '../../../api/projects'
import type { ServiceCode } from '../../../mocks/projects'
import { ServiceIcon } from '../common'
import s from './LinkedServices.module.css'

const ORDER: ServiceCode[] = ['GITHUB', 'JENKINS', 'PENPOT', 'VAULT']

// @jemin6372 @gaeul2854
/** 서비스 하나와 그 서비스에 연결한 대상들을 한 칸으로 묶은 값이다. */
type Group = { code: ServiceCode; name: string; myPerm: string | null; items: HomeService[] }

/** 같은 서비스에 연결한 대상(저장소 둘, 젠킨스 작업 둘 …)을 서비스별 칸으로 모은다. */
function groupByService(services: HomeService[]): Group[] {
  const groups = new Map<ServiceCode, Group>()
  for (const sv of services) {
    const g = groups.get(sv.code) ?? { code: sv.code, name: sv.name, myPerm: sv.myPerm, items: [] }
    g.items.push(sv)
    groups.set(sv.code, g)
  }
  return [...groups.values()].sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code))
}

/**
 * 프로젝트 홈의 연동 서비스 카드로, 서비스마다 칸 하나 · 대상마다 줄 하나를 그리고 맨 아래에 QA 서버 칸을 붙인다.
 * 프로젝트 홈 화면이 쓴다.
 */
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

/**
 * 이 프로젝트가 QA 서버 프로젝트 목록에 있으면 QA 프로젝트 열기 줄을, 아니면 확인 중 · 실패 · 없음 문구를 보이는 칸이다.
 * 연동 서비스 카드와 연동 서비스 탭 화면이 쓴다.
 */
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
        <a className={`${s.row} ${s.link}`} href={`${qaRoot}/qa/projects/${encodeURIComponent(projectKey)}`}>
          <span className={s.target}>QA 프로젝트 열기</span>
          <ChevronRight size={16} className={s.chev} aria-hidden />
        </a>
      ) : (
        <div className={s.row}>{projects.loading ? '연결 확인 중…' : projects.error ? '연결을 확인하지 못했어요.' : '연결된 QA 프로젝트가 없어요.'}</div>
      )}
    </section>
  )
}

/** 연결 대상 하나와 상태를 한 줄로 그리고, 주소가 있으면 줄 전체를 새 탭 링크로 만든다. */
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

/** 연결 상태(성공 · 실패)나 서비스 종류(Vault · GitHub)에 맞는 작은 아이콘을 고른다. */
function StatusIcon({ sv }: { sv: HomeService }) {
  if (sv.status.ok === true) return <Check size={13} />
  if (sv.status.ok === false) return <AlertTriangle size={13} />
  if (sv.code === 'VAULT') return <Lock size={13} />
  if (sv.code === 'GITHUB') return <GitCommitHorizontal size={13} />
  return null
}
