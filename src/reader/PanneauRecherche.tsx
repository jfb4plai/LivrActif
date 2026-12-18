import { useMemo, useState } from 'react'
import type { Livre, PhraseIndexee } from '../core/format'
import { Feuille } from './Feuille'
import { rechercher } from './historique'
import { indexerNoms, nomsDansPhrase } from './noms'

export function PanneauRecherche({ livre, phrases, courante, onChoisir, onEcouter, onFermer }: {
  livre: Livre
  phrases: PhraseIndexee[]
  /** Index de la phrase en cours : sert à proposer ses noms et à limiter la recherche à ce qui précède. */
  courante: number
  onChoisir(indexPhrase: number): void
  onEcouter(indexPhrase: number): void
  onFermer(): void
}) {
  const [requete, setRequete] = useState('')
  const [avant, setAvant] = useState(false)
  const index = useMemo(() => indexerNoms(phrases), [phrases])
  const noms = useMemo(() => nomsDansPhrase(phrases[courante]?.texte ?? '', index), [phrases, courante, index])
  const resultats = useMemo(() => rechercher(phrases, requete, avant ? { avant: courante } : {}), [phrases, requete, avant, courante])
  const assez = requete.split(/[,;]|\s+ou\s+/i).some((t) => t.trim().length >= 3)
  const aide = { color: 'var(--text2)', marginTop: 4 } as const

  function chercherNom(nom: string) {
    setRequete(nom)
    setAvant(true)
  }

  return (
    <Feuille titre="Recherche" onFermer={onFermer} hauteur="70vh">
      {noms.length > 0 ? (
        <div role="group" aria-labelledby="titre-noms" style={{ marginBottom: '1rem' }}>
          <p id="titre-noms" className="plai-label">Noms de la phrase en cours</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {noms.map((nom) => (
              <button key={nom} type="button" className="plai-btn-ghost" onClick={() => chercherNom(nom)}>{nom}</button>
            ))}
          </div>
          <p style={aide}>Touchez un nom pour retrouver où vous l’avez déjà entendu, sans lire la suite de l’histoire.</p>
        </div>
      ) : (
        <p style={{ ...aide, marginBottom: '1rem' }}>Aucun nom propre repéré dans cette phrase. Tapez un mot ci-dessous.</p>
      )}

      <div style={{ marginBottom: '1rem' }}>
        <label htmlFor="recherche" className="plai-label">Rechercher dans le livre</label>
        <input
          id="recherche"
          type="search"
          className="plai-input"
          placeholder="ex. : Jonas, le Receveur"
          value={requete}
          onChange={(e) => setRequete(e.target.value)}
          aria-describedby="aide-recherche"
          autoComplete="off"
        />
        <p id="aide-recherche" style={aide}>
          Sans tenir compte des accents ni des majuscules. Pour un personnage qui porte plusieurs noms, séparez-les par une virgule ou par « ou » : Jonas, le Receveur. Tapez au moins 3 lettres par nom.
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: '1rem' }}>
        <input id="recherche-avant" type="checkbox" style={{ width: 28, height: 28, marginTop: 2, flexShrink: 0 }} checked={avant} onChange={(e) => setAvant(e.target.checked)} />
        <label htmlFor="recherche-avant" className="plai-label">Seulement ce que j’ai déjà entendu (avant ma position)</label>
      </div>

      {requete.trim() !== '' && !assez && <p>Tapez au moins 3 lettres.</p>}
      {assez && (
        <p role="status" style={{ marginBottom: 8 }}>
          {resultats.length === 0
            ? 'Aucun passage trouvé.'
            : `${resultats.length} passage${resultats.length > 1 ? 's' : ''} trouvé${resultats.length > 1 ? 's' : ''}${avant ? ', le plus récent d’abord' : ''}.`}
          {resultats.length === 50 && ' Seuls 50 passages sont affichés : précisez votre recherche.'}
        </p>
      )}
      <ul style={{ listStyle: 'none' }}>
        {resultats.map((p) => (
          <li key={p.id} style={{ marginBottom: 6, display: 'flex', gap: 8, alignItems: 'stretch' }}>
            <button type="button" className="plai-btn-ghost" style={{ flex: 1, textAlign: 'left', height: 'auto', padding: '8px 12px' }} onClick={() => onChoisir(p.index)}>
              <span className="sr-only">Aller à ce passage : </span>
              <span style={{ display: 'block', color: 'var(--text2)' }}>{livre.chapitres[p.chapitre]?.titre}</span>
              <span>{p.texte}</span>
            </button>
            <button type="button" className="plai-btn-ghost" style={{ height: 'auto' }} onClick={() => onEcouter(p.index)}>
              Écouter<span className="sr-only"> : {p.texte}</span>
            </button>
          </li>
        ))}
      </ul>
    </Feuille>
  )
}
