import { BelowPrompt, type Mod, type WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Button, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { goalTextIn } from '../actions.js'
import type { InboxState } from '../state.js'
import { countsOf } from '../items/tasks.js'
import { tasksIn } from '../tasks.js'

function goalLine(mod: Mod<InboxState>): string | undefined {
  const goal = goalTextIn(mod)
  const { done, tasks, waitingOnYou } = countsOf(tasksIn(mod))
  if (goal === '' && tasks === 0) return undefined
  return [`Goal: ${goal === '' ? 'not set' : goal}`, ...(tasks === 0 ? [] : [`${done} of ${tasks} done`]), ...(waitingOnYou === 0 ? [] : [`${waitingOnYou} waits on you`])].join(' · ')
}

export function goalWidget(onOpen: () => Promise<void>): WidgetInit<InboxState> {
  return {
    id: 'goal-summary',
    title: 'Goal and tasks done',
    areas: [BelowPrompt],
    place: { size: 'fill' },
    render: (mod) => {
      const line = goalLine(mod)
      if (line === undefined) return undefined
      return (
        <Button plain key="open-goal" onPress={onOpen}>
          <Text wrap="truncate-end">{line}</Text>
        </Button>
      )
    },
  }
}
