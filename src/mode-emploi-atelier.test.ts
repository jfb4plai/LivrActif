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
    expect(html).not.toMatch(/src="https?:/)
    // seuls des liens (a) vers des sites cités nommément, ouverts sans transmettre la page d'origine
    for (const lien of doc.querySelectorAll('[href^="http"]')) {
      expect(lien.tagName, lien.getAttribute('href')!).toBe('A')
      expect(lien.getAttribute('href')!).toMatch(/^https:\/\/(www\.)?(swisstransfer\.com|infomaniak\.com)\//)
      expect(lien.getAttribute('rel') ?? '').toContain('noopener')
    }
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

  it('présente SwissTransfer avec ses précautions et ses liens officiels, sans le donner pour approuvé par écrit par Eole', () => {
    const exporter = doc.getElementById('exporter')!.textContent!
    expect(exporter).toMatch(/SwissTransfer/)
    expect(exporter).toMatch(/Eole/)
    expect(exporter).toMatch(/Eole fait confiance au Pôle/)
    expect(exporter).toMatch(/aucune confirmation écrite/)
    expect(exporter).toMatch(/durée de validité/)
    expect(exporter).toMatch(/même message/)
    const liens = [...doc.querySelectorAll('#exporter a[href^="https://"]')].map((a) => a.getAttribute('href')!)
    expect(liens.some((h) => h.startsWith('https://www.swisstransfer.com/'))).toBe(true)
    expect(liens.some((h) => h.includes('infomaniak.com/'))).toBe(true)
  })

  describe('section EPUB et voix Piper', () => {
    const epub = () => doc.getElementById('epub')!.textContent!.replace(/\s+/g, ' ')

    it('explique l’option « nombres à la belge » : défaut, exemples, limites', () => {
      expect(epub()).toContain('Lire les nombres à la belge')
      expect(epub()).toMatch(/cochée par défaut pour un nouveau projet/)
      expect(epub()).toMatch(/1975.*mille neuf cent septante-cinq/)
      expect(epub()).toMatch(/ne change pas : les décimaux.*les ordinaux/)
    })

    it('dit que « wagon » est lu « ouagon »', () => {
      expect(epub()).toMatch(/« wagon ».*« ouagon »/)
    })

    it('est dans le sommaire et ses sous-titres existent', () => {
      expect(doc.querySelector('nav a[href="#epub"]')).not.toBeNull()
      const titres = [...doc.querySelectorAll('#epub h3')].map((h) => h.textContent!)
      expect(titres.length).toBeGreaterThanOrEqual(6)
      for (const h of doc.querySelectorAll('#epub h3')) expect(h.getAttribute('id')).toBeTruthy()
    })

    it('dit que l’EPUB protégé est refusé sans contournement', () => {
      expect(epub()).toMatch(/EPUB protégé est refusé/)
      expect(epub()).toMatch(/ne cherche jamais à contourner/)
    })

    it('explique l’installation de Piper : Python 3.12, place, GPL, jamais embarqué', () => {
      expect(epub()).toMatch(/Python 3\.12/)
      expect(epub()).toMatch(/500 Mo/)
      expect(epub()).toMatch(/GPL/)
      expect(epub()).toMatch(/pas fourni avec l’atelier/)
      expect(doc.getElementById('epub')!.innerHTML).toContain('piper-tts')
      expect(doc.getElementById('epub')!.innerHTML).toContain('download_voices')
    })

    it('couvre les mots à vérifier, l’écran Voix, la reprise et l’export avec droits', () => {
      expect(epub()).toMatch(/mots à vérifier/)
      expect(epub()).toMatch(/Vitesse de lecture/)
      expect(epub()).toMatch(/ne sont pas refaits/)
      expect(epub()).toMatch(/La case est obligatoire/)
      expect(epub()).toMatch(/facultatif/)
    })

    it('explique le choix des chapitres, la voix liée au projet et ce qui reste impossible', () => {
      expect(epub()).toMatch(/Inclure dans la voix/)
      expect(epub()).toMatch(/licence, préface, table des matières/)
      expect(epub()).toMatch(/pas possible de retirer une partie d’un chapitre/)
      expect(epub()).toMatch(/Refaire tout le livre avec ce réglage/)
      expect(epub()).toMatch(/saisi deux fois|saisir deux fois/)
      expect(epub()).not.toMatch(/Relisez le début du livre/)
    })

    it('reprend les crédits des voix et dit que le partage dans les mêmes conditions n’est pas tranché', () => {
      expect(epub()).toMatch(/CC BY-SA 4\.0/)
      expect(epub()).toMatch(/upmc/)
      expect(epub()).toMatch(/ouvert, pas réglé/)
      expect(epub()).toMatch(/lamejs/)
    })

    it('dit ce que l’outil ne fait pas bien et demande d’écouter', () => {
      expect(epub()).toMatch(/Noms étrangers/)
      expect(epub()).toMatch(/Pas de pause à l’intérieur d’une phrase/)
      expect(epub()).toMatch(/Écoutez au moins un passage/)
    })

    it('dit que les pauses suivent la vitesse et que Chapitre I est lu comme un nombre', () => {
      expect(epub()).toMatch(/pauses entre les phrases suivent la vitesse/)
      expect(epub()).toMatch(/« Chapitre I », « Livre II »/)
      expect(epub()).toMatch(/siècles, rois/)
    })

    it('donne la durée mesurée de la voix et la présente comme indicative', () => {
      const temps = doc.getElementById('temps')!.textContent!
      expect(temps).toMatch(/Voix Piper/)
      expect(temps).toMatch(/170 secondes par heure/)
    })

    it('les chemins et noms cités dans le texte correspondent à l’atelier (étiquettes de l’écran Accueil et Voix)', () => {
      for (const libelle of ['Chemin du programme Piper', 'Chemin du modèle de voix', 'Phrase d’essai', 'Vitesse de lecture', 'Mots à vérifier', 'Se dit']) {
        expect(code, libelle).toContain(libelle)
      }
    })
  })
})
