import { useEffect, useRef, useState, type ReactNode } from 'react'
import { attachmentFile } from './inspector/board.js'
import { fileSize } from './inspector/words.ts'
import { devicesBack } from './api.js'
import { changeCounts, changeWords, diagramKindOf, diffOf, diffRowsOf, lineRange, statsOf, treeOf, type Mark, type TreeRow } from '../../../src/items/drawings.js'
import { projectName, whereLine, type Attachment, type Change, type Drawing } from '../../../src/items/item.js'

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
  if (drawing.kind === 'attachment') return null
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

export function DrawingView({ drawing, onFile }: { readonly drawing: Drawing; readonly onFile: OpenFile }): ReactNode {
  if (drawing.kind === 'files') return <Marked rows={treeOf(drawing)} label="files" onFile={onFile} />
  if (drawing.kind === 'api') return <Marked rows={treeOf(drawing)} label={`API of ${drawing.path}`} onFile={onFile} />
  if (drawing.kind === 'diff') return <DiffCode diff={diffOf(drawing)} path={drawing.path} />
  if (drawing.kind === 'table') return <DiffCode diff={diffOf(drawing)} />
  if (drawing.kind === 'diagram') return <Code code={drawing.drawn === '' ? drawing.mermaid : drawing.drawn} label={`${diagramKindOf(drawing)} diagram`} />
  if (drawing.kind === 'attachment') return <AttachedFile drawing={drawing} />
  if (drawing.language === 'diff') return <Marked rows={diffRowsOf(drawing.code)} label="diff" onFile={onFile} />
  return <Code code={drawing.code} label={`${drawing.language} code`} />
}

const offline = /^(.+?) (?:is|are) offline, so /

function unreadLine(reason: string): string {
  const device = offline.exec(reason)?.[1]
  return device === undefined ? reason : `The file is on ${device}, which is offline. It shows when ${device} is back.`
}

const pdfModule = '/pdf.js'

type Pdfjs = typeof import('pdfjs-dist')

let pdfjs: Promise<Pdfjs> | undefined

function loadedPdfjs(): Promise<Pdfjs> {
  pdfjs ??= (import(pdfModule) as Promise<Pdfjs>).then((loaded) => {
    loaded.GlobalWorkerOptions.workerSrc = '/pdf-worker.js'
    return loaded
  })
  return pdfjs
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

function PdfPages({ blob, alt }: { readonly blob: Blob; readonly alt: string }): ReactNode {
  const pages = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | undefined>(undefined)
  useEffect(() => {
    let isCurrent = true
    const holder = pages.current
    const opened = Promise.all([loadedPdfjs(), blob.arrayBuffer()]).then(([loaded, bytes]) => loaded.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }))
    opened
      .then(async (task) => {
        const pdf = await task.promise
        for (let number = 1; number <= pdf.numPages && isCurrent && holder !== null; number += 1) {
          const page = await pdf.getPage(number)
          const natural = page.getViewport({ scale: 1 })
          const viewport = page.getViewport({ scale: holder.clientWidth / natural.width })
          const ratio = Math.min(2, window.devicePixelRatio || 1)
          const canvas = document.createElement('canvas')
          canvas.width = Math.ceil(viewport.width * ratio)
          canvas.height = Math.ceil(viewport.height * ratio)
          canvas.setAttribute('aria-label', `Page ${number} of ${pdf.numPages}: ${alt}`)
          await page.render({ canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0], background: 'white' }).promise
          if (isCurrent) holder.append(canvas)
        }
      })
      .catch((failed: unknown) => isCurrent && setError(reasonOf(failed)))
    return () => {
      isCurrent = false
      holder?.replaceChildren()
      void opened.then((task) => task.destroy(), () => undefined)
    }
  }, [blob, alt])
  return (
    <div className="item-pdf" ref={pages} aria-label={alt}>
      {error !== undefined && <p className="faint">{`The PDF did not open: ${error}`}</p>}
    </div>
  )
}

function AttachedFile({ drawing }: { readonly drawing: Attachment }): ReactNode {
  const [shown, setShown] = useState<{ readonly url: string; readonly blob: Blob } | { readonly error: string } | undefined>(undefined)
  useEffect(() => {
    let isCurrent = true
    const read = () =>
      attachmentFile(drawing.file).then(
        (file) => isCurrent && setShown(file),
        (error: unknown) => isCurrent && setShown({ error: reasonOf(error) }),
      )
    void read()
    devicesBack.addEventListener('back', read)
    return () => {
      isCurrent = false
      devicesBack.removeEventListener('back', read)
    }
  }, [drawing.file])
  if (shown !== undefined && 'url' in shown) {
    const type = shown.blob.type
    if (type.startsWith('image/'))
      return (
        <a className="item-attachment" href={shown.url} target="_blank" rel="noopener" title={`${drawing.alt} · click to open`}>
          <img src={shown.url} alt={drawing.alt} />
        </a>
      )
    if (type.startsWith('video/')) return <video className="item-attachment" src={shown.url} controls preload="metadata" aria-label={drawing.alt} />
    if (type === 'application/pdf') return <PdfPages blob={shown.blob} alt={drawing.alt} />
    return (
      <a className="item-attachment item-attachment-file" href={`/api/attachments/${encodeURIComponent(drawing.file)}`} download>
        <span>{drawing.alt}</span>
        <span className="faint">{`Download · ${fileSize(shown.blob.size)}`}</span>
      </a>
    )
  }
  return (
    <figure className="item-attachment" data-state={shown === undefined ? 'loading' : 'unread'}>
      <figcaption>{drawing.alt}</figcaption>
      {shown !== undefined && <p className="faint">{unreadLine(shown.error)}</p>}
    </figure>
  )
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
