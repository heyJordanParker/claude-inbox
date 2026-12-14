import { Working, type WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Button, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { InboxState } from '../state.js'
import { countsOf, stateOf } from '../items/tasks.js'
import { tasksIn } from '../tasks.js'

export function taskWidget(onOpen: () => Promise<void>): WidgetInit<InboxState> {
  return {
    id: 'active-task',
    title: 'Active task',
    areas: [Working],
    place: { size: 'fill' },
    render: (mod) => {
      const tasks = tasksIn(mod)
      const active = tasks.filter((task) => stateOf(task) === 'active' && mod.state.session.claims[task.id] !== undefined).at(-1)
      if (active === undefined) return undefined
      const { done, tasks: count } = countsOf(tasks)
      return (
        <Button plain key="open-tasks" onPress={onOpen}>
          <Text wrap="truncate-end">{[active.text, `${done} of ${count}`].join(' · ')}</Text>
        </Button>
      )
    },
  }
}
