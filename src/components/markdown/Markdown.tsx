import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { Code, Download, Eye, Share2, TriangleAlert } from 'lucide-react'
import { MENTION_RE, usePeople } from '../../api/people'
import { FENCE, keyOfMatch, THREAD_LINK } from './threadLinks'
import s from './Markdown.module.css'

// @jemin6372 @gaeul2854
/** HTML 특수 문자를 문자 참조로 바꾼다. */
const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** 렌더된 HTML 의 코드 블록 · 태그 밖 글자에서 @로그인ID 를 이름 언급으로(ERP-34), 작업 키를 작업 링크로 바꾼다. */
function decorate(html: string, projectKey: string | undefined, names: Map<string, string>) {
  const parts = html.split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<[^>]+>)/g)
  return parts
    .map((p) =>
      p.startsWith('<')
        ? p
        : p
            .replace(MENTION_RE, (all: string, pre: string, raw: string) => {
              const id = raw.replace(/[._-]+$/, '')
              if (id.length < 4) return all
              const name = names.get(id)
              return `${pre}<span class="md-mention" title="@${id}">@${escapeHtml(name ?? id)}</span>${raw.slice(id.length)}`
            })
            .replace(/\b([A-Z][A-Z0-9]+-\d+)\b/g, (_, k: string) =>
              projectKey && k.startsWith(projectKey + '-')
                ? `<a class="md-task" href="/projects/${projectKey}/tasks/${k}">${k}</a>`
                : `<span class="md-task">${k}</span>`,
            ),
    )
    .join('')
}

/** 렌더할 조각: HTML · mermaid 다이어그램 · 끼워 넣을 카드. */
type Block = { kind: 'html'; html: string } | { kind: 'mermaid'; code: string } | { kind: 'embed'; key: string }

/** 렌더할 때 쓰는 프로젝트 키 · 언급 이름표 · 끼워 넣을 카드. */
type Ctx = { projectKey?: string; names: Map<string, string>; embeds?: Map<string, ReactNode> }

/** Markdown 을 mermaid 코드 블록과 나머지 HTML 조각으로 나눈다. */
function split(source: string, ctx: Ctx): Block[] {
  const blocks: Block[] = []
  const re = /```mermaid\n([\s\S]*?)```/g
  let last = 0
  for (const m of source.matchAll(re)) {
    blocks.push(...withEmbeds(source.slice(last, m.index), ctx))
    blocks.push({ kind: 'mermaid', code: m[1].trim() })
    last = m.index! + m[0].length
  }
  blocks.push(...withEmbeds(source.slice(last), ctx))
  return blocks
}

/** 스레드 링크가 있는 줄 바로 뒤에 그 스레드의 인용 카드를 둔다(ERP-32). 링크만 있는 줄은 카드로 바꾼다. */
function withEmbeds(md: string, ctx: Ctx): Block[] {
  if (!md.trim()) return []
  const embeds = ctx.embeds
  if (!embeds || embeds.size === 0) return [{ kind: 'html', html: render(md, ctx) }]
  const out: Block[] = []
  let buf: string[] = []
  const flush = () => {
    if (buf.join('\n').trim()) out.push({ kind: 'html', html: render(buf.join('\n'), ctx) })
    buf = []
  }
  let fence = false
  for (const line of md.split('\n')) {
    if (FENCE.test(line)) fence = !fence
    const keys = fence ? [] : [...line.matchAll(THREAD_LINK)].map(keyOfMatch).filter((k) => embeds.has(k))
    if (keys.length === 0) {
      buf.push(line)
      continue
    }
    const onlyLinks = !line.replace(THREAD_LINK, '').replace(/[\s,·*>-]/g, '')
    if (!onlyLinks) buf.push(line)
    flush()
    keys.forEach((key) => out.push({ kind: 'embed', key }))
  }
  flush()
  return out
}

/** Markdown 을 HTML 로 바꾸고 소독한 뒤 언급 · 작업 링크를 꾸민다. */
function render(md: string, ctx: Ctx) {
  const raw = marked.parse(md, { async: false, gfm: true, breaks: true })
  return DOMPurify.sanitize(decorate(raw, ctx.projectKey, ctx.names))
}

/** Markdown 보기 속성(원문 · 프로젝트 키 · 끼워 넣을 카드). */
type Props = {
  source: string
  projectKey?: string
  embeds?: Map<string, ReactNode>
}

/** Markdown 본문을 안전한 HTML 로 보여 준다. 공지 · 자료 · 작업 상세 · 편집기 미리 보기가 쓴다. */
export function Markdown({ source, projectKey, embeds }: Props) {
  const people = usePeople()
  const names = useMemo(() => new Map(people.map((p) => [p.loginId, p.name])), [people])
  const blocks = useMemo(() => split(source, { projectKey, names, embeds }), [source, projectKey, names, embeds])
  return (
    <div className={s.md}>
      {blocks.map((b, i) =>
        b.kind === 'html' ? (
          <div key={i} dangerouslySetInnerHTML={{ __html: b.html }} />
        ) : b.kind === 'embed' ? (
          <div key={i} className={s.embed}>
            {embeds?.get(b.key)}
          </div>
        ) : (
          <Mermaid key={i} code={b.code} />
        ),
      )}
    </div>
  )
}

let seq = 0
/** mermaid 렌더 결과(SVG 또는 오류). */
type MermaidState = { code: string; svg?: string; error?: string }

/** mermaid 다이어그램을 그린다. 무거운 mermaid 는 다이어그램이 있을 때만 불러온다. */
export function Mermaid({ code }: { code: string }) {
  const [state, setState] = useState<MermaidState>({ code })
  const [showCode, setShowCode] = useState(false)
  const [zoom, setZoom] = useState(false)
  const kind = code.split('\n')[0].trim()

  useEffect(() => {
    let alive = true
    import('mermaid').then(async ({ default: mermaid }) => {
      mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'strict', fontFamily: 'inherit', suppressErrorRendering: true })
      const id = `mmd-${++seq}`
      try {
        const { svg } = await mermaid.render(id, code)
        if (alive) setState({ code, svg })
      } catch (e) {
        const msg = e instanceof Error ? e.message.split('\n').slice(0, 2).join(' ') : String(e)
        if (alive) setState({ code, error: msg })
      } finally {
        document.getElementById(`d${id}`)?.remove()
        document.getElementById(id)?.remove()
      }
    })
    return () => {
      alive = false
    }
  }, [code])

  const current = state.code === code ? state : { code }

  if (current.error)
    return (
      <div className={s.mmdError} role="alert">
        <strong>
          <TriangleAlert size={14} /> 다이어그램을 그리지 못했어요 · {current.error}
        </strong>
        <pre>{code}</pre>
      </div>
    )

  const download = () => {
    if (!current.svg) return
    const url = URL.createObjectURL(new Blob([current.svg], { type: 'image/svg+xml' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'diagram.svg'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className={zoom ? `${s.mmd} ${s.mmdZoom}` : s.mmd}>
      <div className={s.mmdBar}>
        <span className={s.mmdTag}>
          <Share2 size={12} /> mermaid
        </span>
        <span className={s.mmdKind}>{kind}</span>
        <span className={s.grow} />
        <button type="button" onClick={() => setShowCode(!showCode)}>
          <Code size={14} /> {showCode ? '그림 보기' : '코드 보기'}
        </button>
        <button type="button" onClick={() => setZoom(!zoom)}>
          <Eye size={14} /> {zoom ? '닫기' : '크게 보기'}
        </button>
        <button type="button" onClick={download} disabled={!current.svg}>
          <Download size={14} /> SVG
        </button>
      </div>
      {showCode ? (
        <pre className={s.mmdCode}>{code}</pre>
      ) : current.svg ? (
        <div className={s.mmdSvg} dangerouslySetInnerHTML={{ __html: current.svg }} />
      ) : (
        <div className={s.mmdLoading}>그리는 중…</div>
      )}
    </div>
  )
}
