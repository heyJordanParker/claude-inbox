import { FileText, Folder } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import plugin from '../../../.claude-plugin/plugin.json'
import { branchesOf, changeCounts, changeWords, diagramKindOf, diffOf, diffRowsOf, lineRange, statsOf, type Branch, type Mark, type TreeRow } from '../../../src/items/drawings.js'
import { projectName, whereLine, type ApiChange, type Change, type Drawing, type FileTree, type Page, type TableChange } from '../../../src/items/item.js'

export type OpenFile = (path: string, diff: string | undefined) => void

type RowKind = 'add' | 'remove' | 'context' | 'meta'

type Row = { readonly kind: RowKind; readonly text: string; readonly number?: number }

function diffRows(diff: string): Row[] {
  const rows: Row[] = []
  let isInHunk = false
  let oldLine = 0
  let newLine = 0
  for (const line of diff.split('\n')) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
    if (hunk !== null) {
      isInHunk = true
      oldLine = Number(hunk[1])
      newLine = Number(hunk[2])
      rows.push({ kind: 'meta', text: line })
    } else if (!isInHunk || line.startsWith('\\')) rows.push({ kind: 'meta', text: line })
    else if (line.startsWith('+')) rows.push({ kind: 'add', text: line.slice(1), number: newLine++ })
    else if (line.startsWith('-')) rows.push({ kind: 'remove', text: line.slice(1), number: oldLine++ })
    else rows.push({ kind: 'context', text: line.slice(1), number: (oldLine++, newLine++) })
  }
  return rows.at(-1)?.kind === 'meta' && rows.at(-1)?.text === '' ? rows.slice(0, -1) : rows
}

function plainRows(code: string, firstLine: number | undefined): Row[] {
  return code.split('\n').map((text, index) => ({ kind: 'context', text, ...(firstLine === undefined ? {} : { number: firstLine + index }) }))
}

const signs: Readonly<Record<RowKind, string>> = { add: '+', remove: '-', context: ' ', meta: '' }

function Rows({ rows, label }: { readonly rows: readonly Row[]; readonly label: string }): ReactNode {
  const numbered = rows.some((row) => row.number !== undefined)
  return (
    <pre className="block-raw item-code" aria-label={label}>
      {rows.map((row, index) => (
        <span key={index} className="item-line" data-kind={row.kind}>
          {numbered ? <span className="item-line-number">{row.number ?? ''}</span> : null}
          {signs[row.kind]}
          {row.text}
          {'\n'}
        </span>
      ))}
    </pre>
  )
}

export function DiffCode({ diff, path }: { readonly diff: string; readonly path?: string }): ReactNode {
  return <Rows rows={diffRows(diff)} label={path === undefined ? 'diff' : `diff of ${path}`} />
}

export function Code({ code, label, firstLine }: { readonly code: string; readonly label: string; readonly firstLine?: number }): ReactNode {
  return <Rows rows={plainRows(code, firstLine)} label={label} />
}

function Stats({ diffs }: { readonly diffs: readonly string[] }): ReactNode {
  if (diffs.length === 0) return null
  const { added, removed } = statsOf(diffs)
  return <span className="faint">{`+${added} -${removed}`}</span>
}

function Counted({ changes }: { readonly changes: readonly (Change | undefined)[] }): ReactNode {
  return changeCounts(changes).map(({ change, count }) => (
    <span key={change} className="faint">
      {count} {changeWords[change]}
    </span>
  ))
}

function Opener({ path, onOpen }: { readonly path: string; readonly onOpen: () => void }): ReactNode {
  return (
    <button type="button" className="text-link" onClick={onOpen}>
      {path}
    </button>
  )
}

export function DrawingSubject({ drawing, project, onFile }: { readonly drawing: Drawing; readonly project: string; readonly onFile: OpenFile }): ReactNode {
  if (drawing.kind === 'files')
    return (
      <>
        <span>{projectName(project)}</span>
        <Counted changes={drawing.files.map((file) => file.change)} />
        <Stats diffs={drawing.files.flatMap((file) => (file.diff === undefined ? [] : [file.diff]))} />
      </>
    )
  if (drawing.kind === 'api')
    return (
      <>
        <Opener path={drawing.path} onOpen={() => onFile(drawing.path, undefined)} />
        <Counted changes={drawing.changes.map((change) => change.change)} />
      </>
    )
  if (drawing.kind === 'diff')
    return (
      <>
        <Opener path={drawing.path} onOpen={() => onFile(drawing.path, undefined)} />
        <span className="faint">{lineRange(drawing)}</span>
        <Stats diffs={[diffOf(drawing)]} />
      </>
    )
  if (drawing.kind === 'table')
    return (
      <>
        <span>{drawing.table}</span>
        <Counted changes={drawing.columns.map((column) => column.change)} />
      </>
    )
  if (drawing.kind === 'diagram') return <span>{diagramKindOf(drawing)}</span>
  if (drawing.kind === 'page') return <span>{drawing.title}</span>
  return <span className="faint">{drawing.language}</span>
}

const markKinds: Readonly<Record<Mark, RowKind>> = { '+': 'add', '-': 'remove', ' ': 'context' }

function Marked({ rows, label, onFile }: { readonly rows: readonly TreeRow[]; readonly label: string; readonly onFile: OpenFile }): ReactNode {
  return (
    <pre className="block-raw item-code" aria-label={label}>
      {rows.map(({ mark, line, path, diff }, index) => (
        <span key={index} className="item-line" data-kind={markKinds[mark]}>
          {mark}
          {path === undefined ? (
            line
          ) : (
            <button type="button" className="item-line-opener" onClick={() => onFile(path, diff)}>
              {line}
            </button>
          )}
          {'\n'}
        </span>
      ))}
    </pre>
  )
}

const changeOf = (branch: Branch): Change | 'folder' | 'context' => (branch.was !== undefined ? 'edit' : branch.mark === '+' ? 'add' : branch.mark === '-' ? 'remove' : branch.path !== undefined ? 'edit' : branch.children.length > 0 ? 'folder' : 'context')

function FileBranches({ branches, onFile }: { readonly branches: readonly Branch[]; readonly onFile: OpenFile }): ReactNode {
  return (
    <ul className="file-tree__level">
      {branches.map((branch, index) => {
        const { path, diff } = branch
        const name = branch.name.replace(/\*$/, '')
        return (
          <li key={index} className="file-tree__item">
            <div className="file-tree__row" data-change={changeOf(branch)}>
              {path === undefined ? <Folder className="file-tree__icon" size={14} strokeWidth={1.75} /> : <FileText className="file-tree__icon" size={14} strokeWidth={1.75} />}
              {path === undefined ? (
                <span className="file-tree__name">{name}</span>
              ) : (
                <button type="button" className="file-tree__name file-tree__opener" onClick={() => onFile(path, diff)}>
                  {name}
                </button>
              )}
              {branch.note === '' ? null : <span className="file-tree__note">{branch.note}</span>}
            </div>
            {branch.children.length === 0 ? null : <FileBranches branches={branch.children} onFile={onFile} />}
          </li>
        )
      })}
    </ul>
  )
}

function FileTreeView({ drawing, onFile }: { readonly drawing: FileTree; readonly onFile: OpenFile }): ReactNode {
  return (
    <div className="file-tree" aria-label="files">
      <FileBranches branches={branchesOf(drawing)} onFile={onFile} />
    </div>
  )
}

function ApiRows({ drawing }: { readonly drawing: ApiChange }): ReactNode {
  const rows = branchesOf(drawing).flatMap((file) => file.children)
  return (
    <ul className="api-rows" aria-label={`API of ${drawing.path}`}>
      {rows.map((row, index) => (
        <li key={index} className="api-rows__row" data-change={changeOf(row)}>
          {row.was === undefined ? null : <code className="api-rows__was">{row.was}</code>}
          <code className="api-rows__signature">{row.name}</code>
          {row.note === '' ? null : <p className="api-rows__note">{row.note}</p>}
        </li>
      ))}
    </ul>
  )
}

function DataTable({ drawing }: { readonly drawing: TableChange }): ReactNode {
  const hasNotes = drawing.columns.some((column) => (column.note ?? '') !== '')
  return (
    <div className="data-table">
      <table aria-label={`${drawing.table} columns`}>
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            {hasNotes ? <th>Note</th> : null}
          </tr>
        </thead>
        <tbody>
          {drawing.columns.map((column) => (
            <tr key={column.name} data-change={column.change ?? 'context'}>
              <td>
                <code>{column.name}</code>
              </td>
              <td>
                {column.change === 'edit' && column.was !== undefined ? <del className="data-table__was">{column.was}</del> : null}
                <code>{column.type}</code>
              </td>
              {hasNotes ? <td>{column.note ?? ''}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type Renderer = { readonly renderMermaidSVG: (text: string, options: Readonly<Record<string, string | boolean>>) => string }

let renderer: Promise<Renderer> | undefined

const rendererAt = '/mermaid.js'

function loadRenderer(): Promise<Renderer> {
  renderer ??= import(rendererAt) as Promise<Renderer>
  return renderer
}

const diagramColors = { bg: 'var(--diagram-bg)', fg: 'var(--diagram-fg)', line: 'var(--diagram-line)', muted: 'var(--diagram-muted)', border: 'var(--diagram-border)', surface: 'var(--diagram-surface)', font: 'system-ui', transparent: true }

function DiagramView({ mermaid, label }: { readonly mermaid: string; readonly label: string }): ReactNode {
  const [drawn, setDrawn] = useState<{ readonly svg: string } | { readonly error: string } | undefined>(undefined)
  const full = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    let isCurrent = true
    setDrawn(undefined)
    loadRenderer()
      .then(({ renderMermaidSVG }) => isCurrent && setDrawn({ svg: renderMermaidSVG(mermaid, diagramColors).replace(/@import url\([^)]*\);/g, '') }))
      .catch((error: unknown) => isCurrent && setDrawn({ error: error instanceof Error ? error.message : String(error) }))
    return () => {
      isCurrent = false
    }
  }, [mermaid])
  if (drawn === undefined || 'error' in drawn)
    return (
      <>
        {drawn === undefined ? null : <p className="block-raw error-text">{drawn.error}</p>}
        <Code code={mermaid} label={label} />
      </>
    )
  return (
    <>
      <button type="button" className="diagram" aria-label={label} title="Open at full size" onClick={() => full.current?.showModal()} dangerouslySetInnerHTML={{ __html: drawn.svg }} />
      <dialog ref={full} className="diagram-full" aria-label={label} onClick={() => full.current?.close()} dangerouslySetInnerHTML={{ __html: drawn.svg }} />
    </>
  )
}

const appsVersion = '2026-01-26'

const tallestPage = 20_000

type PageMessage = { readonly jsonrpc?: string; readonly id?: string | number; readonly method?: string; readonly params?: { readonly height?: unknown; readonly url?: unknown } }

function answerOf(message: PageMessage): object {
  if (message.method === 'ui/initialize') return { result: { protocolVersion: appsVersion, hostCapabilities: { openLinks: {} }, hostInfo: { name: 'inbox', version: plugin.version }, hostContext: { displayMode: 'inline' } } }
  if (message.method === 'ui/open-link') {
    const url = typeof message.params?.url === 'string' ? URL.parse(message.params.url) : null
    if (url?.protocol !== 'https:') return { error: { code: -32602, message: 'The inbox opens only https: links.' } }
    window.open(url.href, '_blank', 'noopener')
    return { result: {} }
  }
  return { error: { code: -32601, message: `The inbox runs a page with no server behind it, so it answers no ${String(message.method)}.` } }
}

function PageFrame({ page, src }: { readonly page: Page; readonly src: string }): ReactNode {
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(page.height)
  useEffect(() => {
    const heard = (event: MessageEvent) => {
      const view = frame.current?.contentWindow
      if (view === null || view === undefined || event.source !== view) return
      const message = (typeof event.data === 'object' && event.data !== null ? event.data : {}) as PageMessage
      if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') return
      if (message.method === 'ui/notifications/size-changed' && typeof message.params?.height === 'number') setHeight(Math.min(tallestPage, Math.max(1, Math.ceil(message.params.height))))
      if (message.id === undefined) return
      view.postMessage({ jsonrpc: '2.0', id: message.id, ...answerOf(message) }, '*')
    }
    window.addEventListener('message', heard)
    return () => window.removeEventListener('message', heard)
  }, [])
  return <iframe ref={frame} className="item-page" src={src} sandbox="allow-scripts" referrerPolicy="no-referrer" title={page.title} style={{ height }} />
}

export function DrawingView({ drawing, onFile, page }: { readonly drawing: Drawing; readonly onFile: OpenFile; readonly page?: string }): ReactNode {
  if (drawing.kind === 'page') return page === undefined ? <span className="faint">{drawing.title}</span> : <PageFrame page={drawing} src={page} />
  if (drawing.kind === 'files') return <FileTreeView drawing={drawing} onFile={onFile} />
  if (drawing.kind === 'api') return <ApiRows drawing={drawing} />
  if (drawing.kind === 'diff') return <DiffCode diff={diffOf(drawing)} path={drawing.path} />
  if (drawing.kind === 'table') return <DataTable drawing={drawing} />
  if (drawing.kind === 'diagram') return <DiagramView mermaid={drawing.mermaid} label={`${diagramKindOf(drawing)} diagram`} />
  if (drawing.language === 'diff') return <Marked rows={diffRowsOf(drawing.code)} label="diff" onFile={onFile} />
  return <Code code={drawing.code} label={`${drawing.language} code`} />
}

export type ShownFile = { readonly id: string; readonly project: string; readonly path: string; readonly diff: string | undefined }

export function FileView({ file, read, onClose }: { readonly file: ShownFile; readonly read: (id: string, path: string) => Promise<string>; readonly onClose: () => void }): ReactNode {
  const [text, setText] = useState<{ readonly text: string } | { readonly error: string } | undefined>(file.diff === undefined ? undefined : { text: file.diff })
  useEffect(() => {
    if (file.diff !== undefined) return setText({ text: file.diff })
    setText(undefined)
    let isCurrent = true
    read(file.id, file.path)
      .then((read) => isCurrent && setText({ text: read }))
      .catch((error: unknown) => isCurrent && setText({ error: error instanceof Error ? error.message : String(error) }))
    return () => {
      isCurrent = false
    }
  }, [file, read])
  return (
    <section className="item-part" aria-label={file.path}>
      <div className="acts">
        <button type="button" className="act" onClick={onClose}>
          ← Back to the item
        </button>
      </div>
      <div className="block">
        <div className="block-head">
          <span className="block-schema">{file.path}</span>
          <span className="faint">{whereLine(file.project, file.diff !== undefined)}</span>
        </div>
        {text === undefined ? null : 'error' in text ? <p className="block-raw error-text">{text.error}</p> : file.diff === undefined ? <Code code={text.text} label={file.path} firstLine={1} /> : <DiffCode diff={text.text} path={file.path} />}
      </div>
    </section>
  )
}
