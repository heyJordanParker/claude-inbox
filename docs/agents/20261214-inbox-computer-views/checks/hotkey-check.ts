const [, , core] = process.argv as [string, string, string]
const { forClaudeCode } = (await import(`${core}/ui/elements.js`)) as { forClaudeCode: (table: unknown, surface: string) => { Button: (props: Record<string, unknown>) => unknown } }
const seen: Record<string, unknown>[] = []
const table = { Button: (props: Record<string, unknown>) => (seen.push(props), props), Box: (props: unknown) => props, Text: (props: unknown) => props }
const drawn = forClaudeCode(table, 'terminal')
for (const hotkey of ['n', 'up', 'down', 'left', 'right', 'backspace', 'delete', 'escape']) drawn.Button({ key: hotkey, label: hotkey, hotkey, onPress: () => undefined })
console.log(JSON.stringify(seen.map((each) => ({ key: each['key'], hotkey: each['hotkey'] ?? null }))))
