import type { ReactNode } from 'react'
import { wording } from '../../../src/items/item.js'
import { api } from './api.js'
import { toast } from './inspector/chrome.ts'
import { WordsForm } from './item.js'

export function MarkComposer({ thread }: { readonly thread: string }): ReactNode {
  const send = async (words: string): Promise<boolean> => {
    if (words.trim() === '') return false
    try {
      await api.answerMark(thread, words)
      return true
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error))
      return false
    }
  }
  return (
    <div className="composer">
      <div className="composer-box">
        <WordsForm id={`answer:${thread}`} label={wording.answer} words="" placeholder={wording.answerPlaceholder} submit="Send" hint="⌘↵ sends" onSend={send} />
      </div>
    </div>
  )
}
