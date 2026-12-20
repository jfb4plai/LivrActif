import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Projet } from '../../src/core/assemblage'
import type { Signal } from '../../src/core/signalement'
import { useAtelier } from './contexte'
import { alternativesDe, corriger, decompte, filePour, phrasesDuChapitre, signauxDe, validerChapitre, type File } from './etat-relecture'
import { jouerClip } from './lecteur-clip'
import { PanneauDictionnaire } from './PanneauDictionnaire'
import { PanneauRemplacer } from './PanneauRemplacer'

const DELAI_ENREGISTREMENT_MS = 1000

const FILTRES: { valeur: File | 'toutes'; nom: string }[] = [
  { valeur: 'toutes', nom: 'Toutes' },
  { valeur: 'priorite', nom: 'À relire en priorité' },
  { valeur: 'non_relues', nom: 'Non relues' },
  { valeur: 'relues', nom: 'Relues' },
]
const NOMS_SIGNAUX: Record<Signal, string> = {
  vide: 'Vide', erreur: 'Erreur', divergence: 'Moteurs en désaccord', court: 'Clip court', un_moteur_vide: 'Un moteur muet',
}

export function EcranRelecture() {
  const { api, projet, dossier, changerProjet } = useAtelier()
  const [chapitre, setChapitre] = useState(0)
  const [filtre, setFiltre] = useState<File | 'toutes'>('toutes')
  const [selection, setSelection] = useState<string | null>(null)
  const [brouillon, setBrouillon] = useState('')
  const [confirmation, setConfirmation] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [outil, setOutil] = useState<'remplacer' | 'dictionnaire' | null>(null)

  // Enregistrement différé : la frappe n'attend jamais le disque ; la fermeture de l'écran force l'écriture.
  const attente = useRef<{ projet: Projet; minuteur: ReturnType<typeof setTimeout> } | null>(null)
  const apiRef = useRef({ api, dossier })
  apiRef.current = { api, dossier }
  const ecrireMaintenant = useCallback(() => {
    const a = attente.current
    if (!a) return
    clearTimeout(a.minuteur)
    attente.current = null
    if (apiRef.current.dossier) void apiRef.current.api.sauverProjet(apiRef.current.dossier, a.projet)
  }, [])
  const enregistrer = useCallback(
    (p: Projet) => {
      changerProjet(p)
      if (attente.current) clearTimeout(attente.current.minuteur)
      attente.current = { projet: p, minuteur: setTimeout(ecrireMaintenant, DELAI_ENREGISTREMENT_MS) }
    },
    [changerProjet, ecrireMaintenant],
  )
  useEffect(() => ecrireMaintenant, [ecrireMaintenant])

  const octets = useRef(new Map<string, Uint8Array>())
  const lecture = useRef<{ arreter(): void } | null>(null)
  useEffect(() => () => lecture.current?.arreter(), [])

  const ids = useMemo(() => (projet ? phrasesDuChapitre(projet, chapitre, filtre) : []), [projet, chapitre, filtre])
  const phrases = useMemo(() => new Map((projet?.livre.chapitres[chapitre]?.phrases ?? []).map((p) => [p.id, p])), [projet, chapitre])

  function choisir(id: string | null) {
    setSelection(id)
    setBrouillon(id ? (phrases.get(id)?.texte ?? '') : '')
    setErreur(null)
  }

  if (!projet || !dossier) return <p className="plai-empty" style={{ padding: '1.5rem' }}>Ouvrez d’abord un livre depuis l’accueil.</p>

  const courante = selection ? phrases.get(selection) : undefined
  const alt = selection ? alternativesDe(projet, selection) : undefined
  const propositions = alt?.whisper !== undefined && alt.whisper.trim() !== (alt.parakeet ?? '').trim() ? alt : null
  const d = decompte(projet, chapitre)
  const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const

  function valider() {
    if (!projet || !selection) return
    const apres = corriger(projet, selection, brouillon.trim())
    const suivant = ids[ids.indexOf(selection) + 1] ?? null
    enregistrer(apres)
    // Le texte de la phrase suivante vient du projet corrigé : on le lit avant que l'écran ne se redessine.
    const p = suivant ? apres.livre.chapitres[chapitre].phrases.find((x) => x.id === suivant) : undefined
    setSelection(suivant)
    setBrouillon(p?.texte ?? '')
  }

  async function ecouter() {
    if (!projet || !selection) return
    if (projet.kind !== 'daisy-audio') return
    const clip = projet.daisy.clips.find((c) => c.id === selection)
    if (!clip) return
    try {
      let b = octets.current.get(clip.fichier)
      if (!b) {
        b = await api.lireFichier(`${projet.dossierSource}/${clip.fichier}`)
        octets.current.set(clip.fichier, b)
      }
      lecture.current?.arreter()
      lecture.current = jouerClip(b, clip.debut, clip.fin)
    } catch (e) {
      setErreur(`Impossible de lire l’audio : ${(e as Error).message}`)
    }
  }

  return (
    <section style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 300px) 1fr', gap: 24, padding: '1.5rem' }}>
      <nav aria-label="Chapitres">
        <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 24, marginBottom: 8 }}>Chapitres</h2>
        <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
          {projet.livre.chapitres.map((c, i) => {
            const n = decompte(projet, i)
            const perime = projet.kind === 'epub' && !projet.voixAJour[c.id]
            return (
              <li key={c.id}>
                <button type="button" className={i === chapitre ? 'plai-btn' : 'plai-btn-ghost'} aria-current={i === chapitre ? 'true' : undefined} style={{ width: '100%', textAlign: 'left' }}
                  onClick={() => { setChapitre(i); choisir(null); setConfirmation(false) }}>
                  {c.titre}{perime ? ' — voix à refaire pour ce chapitre' : ''} — {n.priorite} à relire en priorité · {n.non_relues} non relues{n.relues > 0 ? ` · ${n.relues} relues` : ''}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <button type="button" className="plai-btn-ghost" onClick={() => setOutil('remplacer')}>Remplacer partout</button>
          <button type="button" className="plai-btn-ghost" onClick={() => setOutil('dictionnaire')}>Dictionnaire du livre</button>
        </div>
        {outil === 'remplacer' && <PanneauRemplacer onFermer={() => setOutil(null)} />}
        {outil === 'dictionnaire' && <PanneauDictionnaire onFermer={() => setOutil(null)} />}
        <div role="group" aria-label="Phrases à afficher" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {FILTRES.map((f) => (
            <button key={f.valeur} type="button" className={filtre === f.valeur ? 'plai-btn' : 'plai-btn-ghost'} aria-pressed={filtre === f.valeur} onClick={() => setFiltre(f.valeur)}>{f.nom}</button>
          ))}
        </div>

        {ids.length === 0 ? (
          <p className="plai-empty">Aucune phrase dans cette liste.</p>
        ) : (
          <ul aria-label="Phrases" style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 6, maxHeight: '40vh', overflowY: 'auto' }}>
            {ids.map((id) => {
              const ph = phrases.get(id)!
              const signaux = signauxDe(projet, id)
              return (
                <li key={id}>
                  <button type="button" className="plai-btn-ghost" aria-current={id === selection ? 'true' : undefined} style={{ width: '100%', textAlign: 'left', borderColor: id === selection ? 'var(--teal)' : undefined }} onClick={() => choisir(id)}>
                    {ph.texte === '' ? '(phrase vide)' : ph.texte}
                    {ph.statut === 'relue' ? ' — relue' : signaux.length > 0 ? ` — ${signaux.map((s) => NOMS_SIGNAUX[s]).join(', ')}` : ''}
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {courante && selection && (
          <div className="plai-card" style={{ marginTop: 16 }}>
            <label htmlFor="texte-phrase" className="plai-label">Texte de la phrase</label>
            <textarea id="texte-phrase" className="plai-input" rows={3} value={brouillon} placeholder="ex. : Firmin se glissa entre les pages du livre." aria-describedby="texte-phrase-aide"
              onChange={(e) => setBrouillon(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); valider() } }} />
            <p id="texte-phrase-aide" style={aide}>
              {projet.kind === 'epub'
                ? 'Ce que l’élève lira à l’écran et ce que la voix dira. Modifier le texte oblige à refaire la voix du chapitre.'
                : 'Ce que l’élève lira à l’écran. Corrigez ce que la narratrice dit vraiment.'}
            </p>
            <p style={aide}>Entrée valide la phrase et passe à la suivante de la liste. Statut : {filePour(projet, selection) === 'relues' ? 'relue' : 'à relire'}.</p>
            {propositions && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                {propositions.parakeet !== undefined && <button type="button" className="plai-btn-ghost" onClick={() => setBrouillon(propositions.parakeet ?? '')}>Parakeet : {propositions.parakeet || '(vide)'}</button>}
                <button type="button" className="plai-btn-ghost" onClick={() => setBrouillon(propositions.whisper ?? '')}>Whisper : {propositions.whisper || '(vide)'}</button>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              {projet.kind === 'daisy-audio' && <button type="button" className="plai-btn-ghost" onClick={() => void ecouter()}>Écouter</button>}
              <button type="button" className="plai-btn" onClick={valider}>Valider</button>
            </div>
            {erreur && <p role="alert" className="plai-error">{erreur}</p>}
          </div>
        )}

        <div style={{ marginTop: 24 }}>
          <button type="button" className="plai-btn-ghost" onClick={() => setConfirmation(true)}>Marquer le chapitre comme relu</button>
          {confirmation && (
            <div role="alertdialog" aria-label="Confirmer" className="plai-card" style={{ marginTop: 8 }}>
              <p>{d.non_relues} phrases non signalées n’ont pas été relues une par une.</p>
              {d.priorite > 0 && <p>{d.priorite} {d.priorite > 1 ? 'phrases signalées restent' : 'phrase signalée reste'} à relire en priorité.</p>}
              <p style={aide}>Les élèves verront un avertissement tant que des phrases ne sont pas relues.</p>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" className="plai-btn" onClick={() => { enregistrer(validerChapitre(projet, chapitre)); setConfirmation(false); choisir(null) }}>Confirmer</button>
                <button type="button" className="plai-btn-ghost" onClick={() => setConfirmation(false)}>Annuler</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
