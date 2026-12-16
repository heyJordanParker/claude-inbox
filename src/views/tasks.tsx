import { sessions, type BoardMessage, type Mod, type View, type ViewInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Progress } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, Button, Input, Markdown, Text, type TextProps } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { goalTextIn, itemsIn } from '../actions.js'
import { setTyped } from '../answers.js'
import { Fold } from '../components/fold.js'
import { changeGoal, correct, isUnfolded, submitField, toggleField, toggleUnfolded } from '../fields.js'
import { current, senderOf } from '../items/item.js'
import { progressMarkdown } from '../progress.js'
import type { InboxState } from '../state.js'
import { countsOf, fieldsOf, stateOf, type TaskState } from '../items/tasks.js'
import { taskIn, tasksIn, waitsOnOf } from '../tasks.js'

type OpenItem = (mod: Mod<InboxState>, id: string) => unknown

type Focus = View['focus']

const goalField = 'tasks:goal'

const wordColumns = 8

const indent = 2

const words: Readonly<Record<TaskState, string>> = { active: 'Active', 'waiting on you': 'Waiting', 'waiting after': 'Waiting', planned: 'Planned', done: 'Done', dropped: 'Dropped' }

const looks: Readonly<Record<TaskState, TextProps>> = { active: { bold: true }, 'waiting on you': { bold: true, color: 'claude' }, 'waiting after': { dimColor: true }, planned: { dimColor: true }, done: { color: 'success' }, dropped: { dimColor: true } }

function detailOf(mod: Mod<InboxState>, task: BoardMessage): string | undefined {
  const on = waitsOnOf(task)
  const item = on === undefined ? undefined : itemsIn(mod).find((each) => each.id === on)
  if (item !== undefined) return `on you: ${current(item).title}`
  if (stateOf(task) !== 'waiting after') return undefined
  return `after: ${fieldsOf(task)
    .needs.map((id) => taskIn(mod, id)?.text ?? id)
    .join(', ')}`
}

function Aside({ mod, task, onOpen }: { readonly mod: Mod<InboxState>; readonly task: BoardMessage; readonly onOpen: OpenItem }): JSX.Element | null {
  const state = stateOf(task)
  const on = waitsOnOf(task)
  if (on !== undefined) return <Button key={`open:${task.id}`} label="Open" onPress={() => void onOpen(mod, on)} />
  if (state === 'done') return <Fold mod={mod} foldKey={`evidence:${task.id}`} label="✓ evidence" />
  if (state === 'dropped') return <Fold mod={mod} foldKey={`reason:${task.id}`} label="reason" />
  return null
}

function Unfolded({ mod, task }: { readonly mod: Mod<InboxState>; readonly task: BoardMessage }): JSX.Element | null {
  const { result, reason } = fieldsOf(task)
  const state = stateOf(task)
  if (state === 'dropped' && isUnfolded(mod, `reason:${task.id}`)) {
    return (
      <Text dimColor wrap="wrap">
        {reason ?? ''}
      </Text>
    )
  }
  if (state !== 'done' || !isUnfolded(mod, `evidence:${task.id}`)) return null
  return (
    <Box flexDirection="column">
      {(result ?? '').split('\n').map((each) => (
        <Text wrap="wrap">{`• ${each}`}</Text>
      ))}
    </Box>
  )
}

function Correction({ mod, task, focus }: { readonly mod: Mod<InboxState>; readonly task: BoardMessage; readonly focus: Focus }): JSX.Element {
  const field = `tasks:correct:${task.id}`
  return (
    <Box flexDirection="column">
      <Box>
        <Button key={`${field}:open`} label="Correct…" onPress={() => toggleField(mod, field, focus)} />
      </Box>
      {mod.state.session.openField === field ? <Input key={field} placeholder="What to change, in your words" submitLabel="send" rows={3} onSubmit={(text) => submitField(mod, () => correct(task, text))} /> : null}
    </Box>
  )
}

function TaskRow({ mod, task, onOpen, focus }: { readonly mod: Mod<InboxState>; readonly task: BoardMessage; readonly onOpen: OpenItem; readonly focus: Focus }): JSX.Element {
  const state = stateOf(task)
  const detail = detailOf(mod, task)
  const foldKey = `task:${task.id}`
  return (
    <Box flexDirection="column">
      <Box justifyContent="space-between" columnGap={2}>
        <Box columnGap={1} flexShrink={1}>
          <Box width={wordColumns} minWidth={wordColumns} flexShrink={0}>
            <Text {...looks[state]}>{words[state]}</Text>
          </Box>
          <Box key={`${foldKey}-area`} flexShrink={1}>
            <Button plain key={foldKey} hover={{ inverse: true }} onPress={() => toggleUnfolded(mod, foldKey)}>
              <Text wrap="wrap" dimColor={state === 'done' || state === 'dropped'}>
                {task.text}
              </Text>
            </Button>
          </Box>
        </Box>
        <Box flexShrink={0}>
          <Aside mod={mod} task={task} onOpen={onOpen} />
        </Box>
      </Box>
      <Box flexDirection="column" paddingLeft={wordColumns + 1}>
        {detail === undefined ? null : (
          <Text dimColor wrap="wrap">
            {detail}
          </Text>
        )}
        <Unfolded mod={mod} task={task} />
        {isUnfolded(mod, foldKey) ? <Correction mod={mod} task={task} focus={focus} /> : null}
      </Box>
    </Box>
  )
}

function Goal({ mod, focus }: { readonly mod: Mod<InboxState>; readonly focus: Focus }): JSX.Element {
  const goal = goalTextIn(mod)
  const save = (text: string) => submitField(mod, () => changeGoal(mod, text))
  if (mod.state.session.openField === goalField) {
    return (
      <Box flexDirection="column" gap={1}>
        <Input key={goalField} value={goal} placeholder="What this session is for" submitLabel="save" rows={3} onInput={(text) => setTyped(mod, goalField, text)} onSubmit={save} />
        <Box>
          <Button key="tasks:goal:save" label={`Save and tell ${sessions.current.agentType ?? 'Claude'}`} onPress={() => save(mod.state.session.typed[goalField] ?? goal)} />
        </Box>
      </Box>
    )
  }
  return (
    <Box justifyContent="space-between" columnGap={2}>
      <Box flexShrink={1}>
        <Text wrap="wrap" {...(goal === '' ? { dimColor: true } : {})}>
          {goal === '' ? 'No goal yet' : goal}
        </Text>
      </Box>
      <Button key="tasks:goal:edit" label="Edit goal" onPress={() => toggleField(mod, goalField, focus)} />
    </Box>
  )
}

function Header({ mod, columns }: { readonly mod: Mod<InboxState>; readonly columns: number }): JSX.Element {
  const { title } = senderOf({ session: sessions.current.id }, sessions.current.project, mod.state.memory.senders)
  const { done, tasks } = countsOf(tasksIn(mod))
  return (
    <Box flexDirection="column">
      <Box justifyContent="space-between" columnGap={2}>
        <Box flexShrink={1}>
          <Text bold wrap="truncate-end">{`Tasks · ${title}`}</Text>
        </Box>
        {tasks === 0 ? null : <Text dimColor>{`${done} of ${tasks} done`}</Text>}
      </Box>
      {tasks === 0 ? null : <Progress value={(done / tasks) * 100} width={columns} />}
    </Box>
  )
}

export function tasksView(onOpen: OpenItem, focus: Focus): ViewInit<InboxState> {
  return {
    id: 'tasks',
    title: 'Tasks',
    render: (mod, { columns }) => {
      const tasks = tasksIn(mod)
      const progress = mod.state.memory.progress
      return (
        <Box flexDirection="column" gap={1}>
          <Header mod={mod} columns={columns} />
          <Goal mod={mod} focus={focus} />
          {tasks.length === 0 ? (
            <Text dimColor wrap="wrap">
              No tasks yet. They show here as Claude plans the work.
            </Text>
          ) : (
            <Box flexDirection="column">
              {tasks.map((task) => (
                <TaskRow mod={mod} task={task} onOpen={onOpen} focus={focus} />
              ))}
            </Box>
          )}
          {progress === null || progress.blocks.length === 0 ? null : (
            <Box flexDirection="column">
              <Text bold>Progress</Text>
              <Box paddingLeft={indent}>
                <Markdown key="progress" text={progressMarkdown(progress)} />
              </Box>
            </Box>
          )}
        </Box>
      )
    },
  }
}
