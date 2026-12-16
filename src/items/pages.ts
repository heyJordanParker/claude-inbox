export const longestPage = 512_000

const loadAttributes = ['src', 'srcset', 'poster', 'data', 'action', 'formaction']

const remoteUrl = String.raw`(?:https?:)?\/\/[^\s"'<>)]+`

const loads = [
  new RegExp(String.raw`\b(?:${loadAttributes.join('|')})\s*=\s*["']?\s*(${remoteUrl})`, 'gi'),
  new RegExp(String.raw`<link\b[^>]*\bhref\s*=\s*["']?\s*(${remoteUrl})`, 'gi'),
  new RegExp(String.raw`url\(\s*["']?\s*(${remoteUrl})`, 'gi'),
  new RegExp(String.raw`@import\s+["']\s*(${remoteUrl})`, 'gi'),
]

const plainLink = new RegExp(String.raw`<a\b[^>]*\bhref\s*=\s*["']?\s*((?:http:)?\/\/[^\s"'<>]+)`, 'gi')

const viewportHeight = /\b(?:html|body)\b[^{}]*\{[^}]*\b(?:min-|max-)?height\s*:\s*(?:\d*\.?\d+(?:d|s|l)?vh|100%)/i

function found(pattern: RegExp, html: string): string[] {
  return [...html.matchAll(pattern)].flatMap((match) => (match[1] === undefined ? [] : [match[1]]))
}

export function pageRefusals(html: string): string[] {
  const tooLong = html.length > longestPage ? [`The page holds ${html.length} characters, and a page holds at most ${longestPage}.`] : []
  const loaded = [...new Set(loads.flatMap((pattern) => found(pattern, html)))].map((url) => `The page loads ${url}, and a page reaches no network. Inline it, an image as a data: URI.`)
  const linked = [...new Set(found(plainLink, html))].map((url) => `The page links to ${url}, and a page opens only https: links.`)
  const sized = viewportHeight.test(html) ? ['The page sizes html or body with vh or height: 100%, which loops in a frame that fits its page. Let the content set the height.'] : []
  return [...tooLong, ...loaded, ...linked, ...sized]
}

type Palette = Readonly<Record<string, string>>

const light: Palette = {
  background: '#fafafa',
  foreground: '#040404',
  muted: '#f0f0f0',
  'muted-foreground': '#646464',
  card: '#f0f0f0',
  'card-foreground': '#040404',
  popover: '#fafafa',
  'popover-foreground': '#040404',
  secondary: '#f0f0f0',
  'secondary-foreground': '#040404',
  border: '#d9d9d9',
  input: '#d9d9d9',
  ring: 'rgba(4, 4, 4, 0.14)',
  primary: '#040404',
  'primary-foreground': '#fafafa',
  accent: '#e3e3e3',
  'accent-foreground': '#040404',
  destructive: '#c70000',
  warning: '#d97706',
  success: '#10b981',
  info: '#3b82f6',
  'code-background': '#f0f0f0',
  'chart-1': '#0d9488',
  'chart-2': '#d97706',
  'chart-3': '#9333ea',
  'chart-4': '#e11d48',
  'chart-5': '#65a30d',
  'chart-6': '#040404',
}

const dark: Palette = {
  background: '#040404',
  foreground: '#fafafa',
  muted: '#161616',
  'muted-foreground': '#909090',
  card: '#161616',
  'card-foreground': '#fafafa',
  popover: '#040404',
  'popover-foreground': '#fafafa',
  secondary: '#161616',
  'secondary-foreground': '#fafafa',
  border: '#252525',
  input: '#252525',
  ring: 'rgba(250, 250, 250, 0.22)',
  primary: '#fafafa',
  'primary-foreground': '#040404',
  accent: '#1b1b1b',
  'accent-foreground': '#fafafa',
  destructive: '#ff7b72',
  warning: '#fbbf24',
  success: '#10b981',
  info: '#3b82f6',
  'code-background': '#161616',
  'chart-1': '#2dd4bf',
  'chart-2': '#fbbf24',
  'chart-3': '#c084fc',
  'chart-4': '#fb7185',
  'chart-5': '#a3e635',
  'chart-6': '#fafafa',
}

const fonts = "--radius: 4px; --font-sans: 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace; --font-mono: 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace;"

const declared = (palette: Palette) =>
  Object.entries(palette)
    .map(([name, value]) => `--${name}: ${value};`)
    .join(' ')

const theme = `<style data-inbox-theme>:root { color-scheme: light dark; ${declared(light)} ${fonts} } @media (prefers-color-scheme: dark) { :root { ${declared(dark)} } } html, body { margin: 0; background: var(--background); color: var(--foreground); font-family: var(--font-sans); }</style>`

const bridge = `<script data-inbox-bridge>(function () {
  if (window.parent === window) return;
  var sent;
  function size() {
    var root = document.documentElement, height = Math.ceil(root.scrollHeight > root.clientHeight ? root.scrollHeight : root.getBoundingClientRect().height);
    if (height === sent) return;
    sent = height;
    window.parent.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/size-changed', params: { height: height } }, '*');
  }
  var next = 0;
  document.addEventListener('click', function (event) {
    var link = event.isTrusted ? event.composedPath().find(function (each) { return each && each.matches && each.matches('a[href]'); }) : null;
    if (!link) return;
    var url;
    try { url = new URL(link.getAttribute('href'), document.baseURI); } catch (error) { return; }
    if (url.protocol !== 'https:') return;
    event.preventDefault();
    window.parent.postMessage({ jsonrpc: '2.0', id: 'inbox-link-' + (++next), method: 'ui/open-link', params: { url: url.href } }, '*');
  }, true);
  if (window.ResizeObserver) new ResizeObserver(size).observe(document.documentElement);
  document.addEventListener('DOMContentLoaded', size);
  window.addEventListener('load', size);
})();</script>`

export const pagePolicy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'"

const policy = `<meta http-equiv="Content-Security-Policy" content="${pagePolicy}">`

function withPolicy(document: string): string {
  const doctype = /^\s*<!doctype[^>]*>/i.exec(document)
  const at = doctype === null ? 0 : doctype[0].length
  return `${document.slice(0, at)}${policy}${document.slice(at)}`
}

export function pageDocument(html: string): string {
  const head = /<head\b[^>]*>/i.exec(html)
  if (head !== null) return withPolicy(`${html.slice(0, head.index + head[0].length)}${theme}${bridge}${html.slice(head.index + head[0].length)}`)
  const root = /<html\b[^>]*>/i.exec(html)
  if (root !== null) return withPolicy(`${html.slice(0, root.index + root[0].length)}<head>${theme}${bridge}</head>${html.slice(root.index + root[0].length)}`)
  return withPolicy(`<!doctype html><html><head>${theme}${bridge}</head><body>${html}</body></html>`)
}
