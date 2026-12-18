// Construit l'atelier : esbuild pour le processus principal et le pont, Vite pour l'interface.
import { build as esbuild } from 'esbuild'
import react from '@vitejs/plugin-react'
import { build as vite } from 'vite'
import { fileURLToPath } from 'node:url'
import { rm } from 'node:fs/promises'

const racine = fileURLToPath(new URL('.', import.meta.url))
await rm(`${racine}dist`, { recursive: true, force: true })

const commun = { bundle: true, platform: 'node', target: 'node20', format: 'cjs', external: ['electron'], sourcemap: false, logLevel: 'info' }
await esbuild({ ...commun, entryPoints: [`${racine}main/main.ts`], outfile: `${racine}dist/main.cjs` })
await esbuild({ ...commun, entryPoints: [`${racine}preload.ts`], outfile: `${racine}dist/preload.cjs` })

await vite({
  root: `${racine}renderer`,
  base: './',
  configFile: false,
  plugins: [react()],
  css: { postcss: racine },
  build: { outDir: `${racine}dist/renderer`, emptyOutDir: true },
})
