import { useMemo, useState } from 'react'
import { corrigerParDictionnaire } from '../../src/core/assemblage'
import { lireDictionnaire, type Entree } from '../../src/core/dictionnaire'
import { useAtelier } from './contexte'
import { perimerSiTexteChange } from './etat-relecture'

export function PanneauDictionnaire({ onFermer }: { onFermer(): void }) {
  const { api, projet, dossier, changerProjet } = useAtelier()
  const [fichier, setFichier] = useState('')
  const [dico, setDico] = useState<Entree[] | null>(null)
  const [modifiees, setModifiees] = useState<number | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  const apercu = useMemo(() => (projet && dico && dico.length > 0 ? corrigerParDictionnaire(projet.livre, dico) : null), [projet, dico])
  if (!projet || !dossier) return null
  const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const

  async function choisir() {
    setErreur(null)
    setModifiees(null)
    const chemin = await api.choisirFichier('Dictionnaire du livre', ['csv', 'txt'])
    if (!chemin) return
    try {
      setDico(lireDictionnaire(new TextDecoder('utf-8').decode(await api.lireFichier(chemin))))
      setFichier(chemin)
    } catch (e) {
      setErreur(`Impossible de lire ce fichier : ${(e as Error).message}`)
    }
  }
  async function appliquer() {
    if (!apercu || !projet || !dossier) return
    const resultat = perimerSiTexteChange(projet, { ...projet, livre: apercu.livre })
    changerProjet(resultat)
    await api.sauverProjet(dossier, resultat)
    setModifiees(apercu.ids.length)
  }

  return (
    <section className="plai-card" aria-label="Dictionnaire du livre" style={{ margin: '1rem 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ fontSize: 20 }}>Dictionnaire du livre</h3>
        <button type="button" className="plai-btn-ghost" onClick={onFermer}>Fermer</button>
      </div>
      <label htmlFor="dico-fichier" className="plai-label">Fichier du dictionnaire</label>
      <input id="dico-fichier" className="plai-input" readOnly value={fichier} placeholder="ex. : dictionnaire-firmin.csv" aria-describedby="dico-fichier-aide" />
      <p id="dico-fichier-aide" style={aide}>Une ligne par mot : le bon mot, puis les erreurs à corriger, séparés par des virgules. Exemple : Firmin,Fermin,Fermaine. Même format que VolubilActif.</p>
      <button type="button" className="plai-btn" style={{ marginTop: 8 }} onClick={() => void choisir()}>Choisir le fichier…</button>
      {erreur && <p role="alert" className="plai-error">{erreur}</p>}

      {dico && dico.length === 0 && <p role="status" style={{ marginTop: 12 }}>Ce fichier ne contient aucune entrée.</p>}
      {dico && dico.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <p>{dico.length} {dico.length > 1 ? 'entrées lues' : 'entrée lue'} :</p>
          <ul style={{ paddingLeft: '1.5rem' }}>{dico.map((e) => <li key={e.correct}>{e.correct} ← {e.variantes.join(', ')}</li>)}</ul>
          {apercu && (
            <div role="status">
              <p>{apercu.ids.length} {apercu.ids.length > 1 ? 'phrases non relues seraient modifiées' : 'phrase non relue serait modifiée'}.</p>
              {apercu.relues > 0 && <p>{apercu.relues} {apercu.relues > 1 ? 'phrases relues seront laissées telles quelles' : 'phrase relue sera laissée telle quelle'}.</p>}
            </div>
          )}
          <button type="button" className="plai-btn" style={{ marginTop: 8 }} disabled={!apercu || apercu.ids.length === 0} onClick={() => void appliquer()}>Appliquer aux phrases non relues</button>
          {modifiees !== null && <p role="status">{modifiees} {modifiees > 1 ? 'phrases modifiées' : 'phrase modifiée'}.</p>}
        </div>
      )}
    </section>
  )
}
