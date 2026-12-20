import { useMemo, useState } from 'react'
import type { ProjetEpub } from '../../src/core/assemblage'
import { lirePrononciation, motsAVerifier, type MotAVerifier } from '../../src/core/prononciation'
import { fusionnerPrononciation, retirerPrononciation } from './etat-voix'

const PAR_PAGE = 50
const TAILLE_MAX_CSV = 200 * 1024
const ENTREES_MAX = 2000
const NATURES: Record<MotAVerifier['raison'], string> = {
  chiffre_romain: 'chiffre romain', sigle: 'sigle', nombre: 'nombre', ordinal: 'nombre ordinal', majuscules: 'mot en majuscules',
}
const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const
const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`

export function PanneauPrononciation({ projet, onChange, ecouter }: { projet: ProjetEpub; onChange(p: ProjetEpub): void; ecouter(texte: string): Promise<void> }) {
  const [page, setPage] = useState(0)
  const [brouillons, setBrouillons] = useState<Record<string, string>>({})
  const [bilan, setBilan] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [erreurEcoute, setErreurEcoute] = useState<string | null>(null)

  const mots = useMemo(() => motsAVerifier(projet.livre.chapitres.flatMap((c) => c.phrases.map((p) => p.texte))), [projet.livre])
  const pages = Math.max(1, Math.ceil(mots.length / PAR_PAGE))
  const courante = Math.min(page, pages - 1)
  const visibles = mots.slice(courante * PAR_PAGE, (courante + 1) * PAR_PAGE)
  const dit = (mot: string) => brouillons[mot] ?? projet.prononciation.find((e) => e.ecrit === mot)?.dit ?? ''

  function valider(mot: string) {
    const texte = dit(mot).trim()
    if (texte === '') return
    setBilan(null)
    setErreur(null)
    onChange(fusionnerPrononciation(projet, [{ ecrit: mot, dit: texte }]).projet)
    oublier([mot])
  }
  /** Fait entendre ce que l'enseignant vient de saisir (brouillon rogné) ; à défaut, le mot lui-même. L'écran Voix le lit tel quel, sans y réappliquer le dictionnaire. */
  async function ecouterLigne(mot: string) {
    setErreurEcoute(null)
    try {
      await ecouter(dit(mot).trim() || mot)
    } catch (e) {
      setErreurEcoute((e as Error).message)
    }
  }
  function oublier(mots: string[]) {
    setBrouillons((b) => { const n = { ...b }; for (const m of mots) delete n[m]; return n })
  }

  async function importer(fichier: File | undefined) {
    setBilan(null)
    setErreur(null)
    if (!fichier) return
    if (fichier.size > TAILLE_MAX_CSV) {
      setErreur('Ce fichier dépasse 200 Ko : il ne s’agit probablement pas d’un dictionnaire de prononciation. Rien n’a été importé.')
      return
    }
    try {
      const lues = lirePrononciation(new TextDecoder('utf-8').decode(await fichier.arrayBuffer()))
      const entrees = lues.filter((e) => e.dit.trim() !== '')
      const ignorees = lues.length - entrees.length
      if (entrees.length === 0) {
        setErreur('Aucune entrée lue : chaque ligne doit être de la forme « écrit;dit », par exemple XIVe;quatorzième. Rien n’a été importé.')
        return
      }
      if (entrees.length > ENTREES_MAX) {
        setErreur(`Ce fichier contient ${entrees.length} entrées : le maximum est 2 000 entrées. Rien n’a été importé.`)
        return
      }
      onChange(fusionnerPrononciation(projet, entrees).projet)
      oublier(entrees.map((e) => e.ecrit))
      setBilan(`${pluriel(entrees.length, 'entrée importée', 'entrées importées')}.${ignorees > 0 ? ` ${pluriel(ignorees, 'ligne ignorée', 'lignes ignorées')} : pas de prononciation après le point-virgule.` : ''}`)
    } catch (e) {
      setErreur(`Impossible de lire ce fichier : ${(e as Error).message}`)
    }
  }

  return (
    <section className="plai-card" aria-label="Prononciation" style={{ marginTop: 24 }}>
      <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 24 }}>Prononciation</h2>
      <p style={aide}>Corrigez ce que la voix dit de travers. Le texte affiché à l’élève ne change jamais.</p>

      <h3 style={{ fontSize: 20, marginTop: 16 }}>Mots à vérifier</h3>
      {mots.length === 0 ? (
        <p className="plai-empty">Aucun mot à vérifier dans ce livre.</p>
      ) : (
        <>
          <ul aria-label="Mots à vérifier" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 12 }}>
            {visibles.map((m) => {
              const id = `dit-${m.mot.replace(/[^\p{L}\p{N}]/gu, '_')}`
              return (
                <li key={m.mot} aria-label={`Mot à vérifier : ${m.mot}`} style={{ borderBottom: '1px solid var(--border)', paddingBottom: 12 }}>
                  <p><strong>{m.mot}</strong> — {NATURES[m.raison]} · {pluriel(m.occurrences, 'occurrence', 'occurrences')}</p>
                  <label htmlFor={id} className="plai-label">Se dit</label>
                  <input id={id} className="plai-input" value={dit(m.mot)} placeholder="quatorzième" aria-describedby={`${id}-aide`}
                    onChange={(e) => setBrouillons({ ...brouillons, [m.mot]: e.target.value })}
                    onKeyDown={(e) => { if (e.key === 'Enter') valider(m.mot) }} />
                  <p id={`${id}-aide`} style={aide}>Ne change que la voix, pas le texte affiché.</p>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button type="button" className="plai-btn-ghost" aria-label={`Écouter ${m.mot}`} onClick={() => void ecouterLigne(m.mot)}>Écouter</button>
                    <button type="button" className="plai-btn" disabled={dit(m.mot).trim() === ''} onClick={() => valider(m.mot)}>Valider</button>
                  </div>
                </li>
              )
            })}
          </ul>
          {erreurEcoute && <p role="alert" className="plai-error">{erreurEcoute}</p>}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
            <button type="button" className="plai-btn-ghost" disabled={courante === 0} onClick={() => setPage(courante - 1)}>Précédent</button>
            <span>Page {courante + 1} sur {pages} ({mots.length} mots)</span>
            <button type="button" className="plai-btn-ghost" disabled={courante >= pages - 1} onClick={() => setPage(courante + 1)}>Suivant</button>
          </div>
        </>
      )}

      <h3 style={{ fontSize: 20, marginTop: 24 }}>Entrées enregistrées</h3>
      {projet.prononciation.length === 0 ? (
        <p className="plai-empty">Aucune correction pour l’instant.</p>
      ) : (
        <ul aria-label="Entrées enregistrées" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
          {projet.prononciation.map((e) => (
            <li key={e.ecrit} aria-label={`Entrée : ${e.ecrit}`} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>{e.ecrit} → {e.dit}</span>
              <button type="button" className="plai-btn-ghost" aria-label={`Retirer ${e.ecrit}`} onClick={() => { onChange(retirerPrononciation(projet, e.ecrit)); oublier([e.ecrit]) }}>Retirer</button>
            </li>
          ))}
        </ul>
      )}

      <div style={{ marginTop: 24 }}>
        <label htmlFor="prononciation-csv" className="plai-label">Importer un CSV</label>
        <input id="prononciation-csv" type="file" accept=".csv,.txt" aria-describedby="prononciation-csv-aide"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void importer(f) }} />
        <p id="prononciation-csv-aide" style={aide}>Un fichier texte, une ligne par mot : écrit;dit. Exemple : XIVe;quatorzième. Une entrée déjà présente est remplacée ; les chapitres concernés sont à refaire.</p>
        {bilan && <p role="status">{bilan}</p>}
        {erreur && <p role="alert" className="plai-error">{erreur}</p>}
      </div>
    </section>
  )
}
