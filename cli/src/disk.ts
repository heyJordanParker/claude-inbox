import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { Disk } from '../../src/progress.js'

export const disk: Disk = {
  read: (path) => readFile(path, 'utf8'),
  async write(path, text) {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, text)
  },
  exists: (path) =>
    stat(path).then(
      () => true,
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return false
        throw error
      },
    ),
}

export async function run(argv: readonly string[]): Promise<{ readonly exitCode: number; readonly stdout: string }> {
  const child = Bun.spawn([...argv], { stdout: 'pipe', stderr: 'inherit' })
  const [stdout, exitCode] = await Promise.all([new Response(child.stdout).text(), child.exited])
  return { exitCode, stdout }
}
