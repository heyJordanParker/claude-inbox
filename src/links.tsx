import type { StyleProps } from '../node_modules/@cmodjs/core/mod.js'
import { Markdown } from '../node_modules/@cmodjs/core/ui/elements.js'
import type { List, Paragraph } from '../node_modules/@cmodjs/core/ui/markdown.js'

const itemLink = /\]\((http:\/\/127\.0\.0\.1:\d+\/items\/([^)\s/?#]+))\)/g

export function itemLinks(source: string): { readonly href: string; readonly id: string }[] {
  if (!source.includes('/items/')) return []
  return [...source.matchAll(itemLink)].map(([, href = '', id = '']) => ({ href, id: decodeURIComponent(id) }))
}

const scheme = 'inbox:'

export function LinkedBlock({ props, onOpen }: { readonly props: StyleProps<typeof Paragraph> | StyleProps<typeof List>; readonly onOpen: (id: string) => void }): JSX.Element {
  const links = itemLinks(props.source)
  if (links.length === 0) return <props.Default />
  const text = links.reduce((source, { href, id }) => source.replaceAll(`](${href})`, `](${scheme}${encodeURIComponent(id)})`), props.source)
  const pressable = links.map(({ id }) => `${scheme}${encodeURIComponent(id)}`)
  return <Markdown key={`item-links:${props.source}`} text={text} pressableLinks={pressable} onLinkPress={({ href }) => onOpen(decodeURIComponent(href.slice(scheme.length)))} />
}
