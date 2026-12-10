import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { build } from 'esbuild'
import { readCurrentReleaseNotice } from './release-notes.mjs'

const root = process.cwd()
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
// Package exports are the canonical artwork used by the DSH component list.
const providerIcons = Object.fromEntries(Object.entries(pkg.exports)
  .filter(([entry]) => entry.startsWith('./providers/') && entry.endsWith('/icon'))
  .map(([entry, path]) => {
    const mime = path.endsWith('.svg') ? 'image/svg+xml' : 'image/png'
    // Git may materialize text assets with CRLF on Windows. Keep the embedded bytes reproducible.
    const raw = readFileSync(resolve(root, path))
    const bytes = mime === 'image/svg+xml' ? Buffer.from(raw.toString('utf8').replaceAll('\r\n', '\n')) : raw
    return [entry, `data:${mime};base64,${bytes.toString('base64')}`]
  }))
const releaseNotice = readCurrentReleaseNotice(root)
const output = resolve(root, 'lib/client.js')
const result = await build({
  entryPoints: [resolve(root, 'src/client/index.ts')],
  outfile: resolve(root, '.client-build/client.cjs'),
  bundle: true,
  // DSH supplies its own Client modules and React. The directory's wire
  // schema is bundled because hosts do not expose Zod as a Client module.
  external: ['react', 'react-dom', '@deepseek-ai/*'],
  format: 'cjs',
  platform: 'browser',
  target: 'es2022',
  define: {
    __DSH_SYSTEM1_PROVIDER_ICONS__: JSON.stringify(providerIcons),
    __DSH_SYSTEM1_RELEASE_NOTICE_JSON__: JSON.stringify(JSON.stringify(releaseNotice)),
  },
  write: false,
  legalComments: 'none',
})
const entry = result.outputFiles[0]?.text
if (!entry) throw new Error('esbuild did not emit the client entry.')

// DSH expects a lazy CommonJS factory in ModuleLoader. Its clientBundle
// build preset is not published, so esbuild handles TypeScript and package
// resolution while this wrapper supplies DSH's small runtime format boundary.
const bundle = `window.__ModuleLoader__.load({
  id: ${JSON.stringify(pkg.name)},
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
${entry
  .split('\n')
  .map((line) => `    ${line}`.trimEnd())
  .join('\n')}
    return module.exports;
  },
});
`

mkdirSync(dirname(output), { recursive: true })
writeFileSync(output, bundle)
