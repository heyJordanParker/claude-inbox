const [, , core] = process.argv as [string, string, string]
const { htmlOf } = (await import(`${core}/runtime/web.js`)) as { htmlOf: (tree: unknown, style: () => undefined) => string }
const text = '> [!NOTE]\n> Read this first.\n\nThe parser <mark>Passed 12/12</mark>.\n\n<details><summary>Evidence</summary>\n\n- Ran the suite\n\n</details>'
console.log(htmlOf({ $cmodElement: 'Markdown', props: { text } }, () => undefined))
