// @vitest-environment node
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { DOMParser } from 'linkedom'

const html = readFileSync(join(__dirname, '../public/mode-emploi-atelier.html'), 'utf8')
const doc = new DOMParser().parseFromString(html, 'text/html')

const source = (dir: string): string =>
  readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? [source(join(dir, e.name))] : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [readFileSync(join(dir, e.name), 'utf8')] : []))
    .join('\n')
const code = source(join(__dirname, '../atelier/renderer'))

describe('mode d’emploi de l’atelier', () => {
  it('est une page française sans appel externe', () => {
    expect(doc.documentElement.getAttribute('lang')).toBe('fr')
    expect(doc.querySelector('title')?.textContent).toMatch(/Atelier/)
    expect(html).not.toMatch(/(src|href)="https?:/)
  })

  it('chaque entrée du sommaire pointe vers une section existante', () => {
    const liens = [...doc.querySelectorAll('nav a[href^="#"]')]
    expect(liens.length).toBeGreaterThanOrEqual(8)
    for (const a of liens) expect(doc.getElementById(a.getAttribute('href')!.slice(1)), a.getAttribute('href')!).not.toBeNull()
  })

  it('le texte courant fait au moins 16 px', () => {
    const tailles = [...html.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]))
    expect(Math.min(...tailles)).toBeGreaterThanOrEqual(16)
  })

  it('les boutons cités existent vraiment dans l’atelier', () => {
    const cites = [...doc.querySelectorAll('.bouton')].map((b) => b.textContent!.trim())
    expect(cites.length).toBeGreaterThanOrEqual(15)
    for (const nom of cites) expect(code, nom).toContain(nom)
  })

  it('donne des durées indicatives par 20 pages et dit qu’elles ne sont pas garanties', () => {
    expect(html).toMatch(/20 pages/)
    expect(html).toMatch(/indicati/)
  })

  it('illustre l’ouverture et l’export par des captures locales décrites en texte', () => {
    const captures = [...doc.querySelectorAll('main figure img')]
    expect(captures.length).toBeGreaterThanOrEqual(5)
    for (const img of captures) {
      const src = img.getAttribute('src')!
      expect(src, src).toMatch(/^\/captures\/.+\.jpg$/)
      expect(existsSync(join(__dirname, '../public', src)), src).toBe(true)
      expect((img.getAttribute('alt') ?? '').length, src).toBeGreaterThanOrEqual(30)
      expect(img.closest('figure')!.querySelector('figcaption'), src).not.toBeNull()
    }
  })
})
