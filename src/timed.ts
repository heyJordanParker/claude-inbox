import type { Mod } from '../node_modules/@cmodjs/core/mod.js'

const slowMs = 200

export function timed<Args extends unknown[], Result>(mod: Pick<Mod<never>, 'log'>, name: string, run: (...args: Args) => Result): (...args: Args) => Result {
  return (...args) => {
    const started = performance.now()
    const result = run(...args)
    const held = performance.now() - started
    if (held > slowMs) mod.log(`inbox held the hooks worker ${Math.round(held)} ms in ${name}`, { level: 'warning' })
    return result
  }
}
