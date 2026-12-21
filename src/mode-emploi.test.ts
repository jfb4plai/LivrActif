// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { DOMParser } from 'linkedom'

const html = readFileSync(join(__dirname, '../public/mode-emploi.html'), 'utf8')
const doc = new DOMParser().parseFromString(html, 'text/html')

const source = (dir: string): string =>
  readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? [source(join(dir, e.name))] : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [readFileSync(join(dir, e.name), 'utf8')] : []))
    .join('\n')
const code = source(join(__dirname, 'reader')) + readFileSync(join(__dirname, 'MiseAJour.tsx'), 'utf8')

describe('mode d’emploi en ligne', () => {
  it('est une page française avec titre, viewport et sans appel externe', () => {
    expect(doc.documentElement.getAttribute('lang')).toBe('fr')
    expect(doc.querySelector('title')?.textContent).toMatch(/Mode d.emploi/)
    expect(doc.querySelector('meta[name="viewport"]')).not.toBeNull()
    expect(html).not.toMatch(/(src|href)="https?:/)
    expect(html).not.toMatch(/fonts\.googleapis/)
  })

  it('chaque entrée du sommaire pointe vers une section existante', () => {
    const liens = [...doc.querySelectorAll('nav a[href^="#"]')]
    expect(liens.length).toBeGreaterThanOrEqual(10)
    for (const a of liens) expect(doc.getElementById(a.getAttribute('href')!.slice(1)), a.getAttribute('href')!).not.toBeNull()
  })

  it('les sections sont repliables et lisibles sans JavaScript', () => {
    expect(doc.querySelectorAll('details > summary').length).toBeGreaterThanOrEqual(10)
  })

  it('le texte courant fait au moins 16 px', () => {
    const tailles = [...html.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]))
    expect(Math.min(...tailles)).toBeGreaterThanOrEqual(16)
  })

  it('les boutons cités existent vraiment dans l’application', () => {
    const cites = [...doc.querySelectorAll('.bouton')].map((b) => b.textContent!.trim())
    expect(cites.length).toBeGreaterThanOrEqual(12)
    for (const nom of cites) expect(code, nom).toContain(nom)
  })

  it('dit que Chapitres, Rechercher, Annoter et Mes notes sont toujours en bas de l’écran, et que la recherche se limite à ce qui précède', () => {
    const texte = doc.body.textContent!
    expect(texte).toMatch(/toujours visibles/i)
    expect(doc.getElementById('chercher')!.textContent).toMatch(/par défaut/i)
    expect(doc.getElementById('chercher')!.textContent).toMatch(/décoche/i)
    expect(texte).not.toMatch(/Cette phrase/)
    expect(texte).not.toMatch(/Menu<\/span>, puis/)
    expect(texte).not.toMatch(/Menu, puis (Chapitres|Rechercher|Mes notes)/)
  })

  it('place la vitesse de la voix dans le Menu, plus dans la barre de lecture', () => {
    const texte = doc.body.textContent!
    expect(texte).toMatch(/Menu[^.]*Vitesse|Vitesse[^.]*Menu/)
    expect(texte).not.toMatch(/sous les boutons/)
    expect(texte).not.toMatch(/se règle dans la barre de lecture/)
  })
})

it('prévient que la dictée peut envoyer la voix sur internet, après le conseil de dictée', () => {
  const html = readFileSync('public/mode-emploi.html', 'utf8')
  expect(html).toMatch(/outil de dictée\. La dictée peut envoyer ta voix sur internet : demande à un adulte\./)
})
