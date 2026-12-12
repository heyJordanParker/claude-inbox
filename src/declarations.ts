import type { Declaration } from './items/item.js'

const modifier = String.raw`(?:export|default|declare|public|protected|internal|static|async|abstract|final|sealed|open|override|readonly|inline|pub(?:\([^)]*\))?|unsafe|extern)\s+`

const keyword = String.raw`(?:function\*?|class|interface|type|enum|struct|trait|impl|fn|func|def|const|let|var|val|module|namespace|protocol|object|record|union|macro_rules!)`

const anywhere = new Set(['def', 'fn', 'func'])

const declared = new RegExp(String.raw`^(\s*)((?:${modifier})*)(${keyword})\s+([A-Za-z_$][\w$]*)`)

const method = new RegExp(String.raw`^\s+((?:${modifier}|get\s+|set\s+)*)\*?([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\(`)

const statements = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'function', 'with', 'elif', 'else', 'do', 'try', 'await', 'yield', 'new', 'throw', 'super', 'typeof', 'match'])

export function declarationsOf(text: string): Declaration[] {
  return text.split('\n').flatMap((source, index) => {
    const name = nameOf(source)
    return name === undefined ? [] : [{ name, header: headerOf(source), line: index + 1 }]
  })
}

function nameOf(source: string): string | undefined {
  if (/\bprivate\b/.test(source)) return undefined
  const found = declared.exec(source)
  if (found !== null) {
    const [, indent = '', , kind = '', name] = found
    return indent === '' || anywhere.has(kind) ? name : undefined
  }
  const member = method.exec(source)
  if (member === null || !/[{:]\s*$/.test(source) || source.includes('=')) return undefined
  const name = member[2] ?? ''
  return statements.has(name) || name.startsWith('#') ? undefined : name
}

function headerOf(source: string): string {
  const line = source.trim()
  return line.endsWith('{') ? `${line} … }` : line
}
