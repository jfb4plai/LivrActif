import { useMemo, useState } from 'react'
import type { Livre, PhraseIndexee } from '../core/format'
import { Feuille } from './Feuille'
import { rechercher } from './historique'
import { indexerNoms, nomsDansPhrase } from './noms'
import { chercherReglages } from './reglages-index'

export function PanneauRecherche({ livre, phrases, courante, onChoisir, onEcouter, onReglage, onFermer }: {
  livre: Livre
  phrases: PhraseIndexee[]
  /** Index de la phrase en cours : sert à proposer ses noms et à limiter la recherche à ce qui précède. */
  courante: number
  onChoisir(indexPhrase: number): void
  onEcouter(indexPhrase: number): void
  /** Ouvre un réglage (identifiant du contrôle) ou l'aide de l'appareil. */
  onReglage(cible: string): void
  onFermer(): void
}) {
  const [requete, setRequete] = useState('')
  // Par défaut on ne cherche que dans ce qui précède la position : comme si l'élève revenait en arrière dans son livre.
  const [avant, setAvant] = useState(true)
  const index = useMemo(() => indexerNoms(phrases), [phrases])
  const noms = useMemo(() => nomsDansPhrase(phrases[courante]?.texte ?? '', index), [phrases, courante, index])
  const resultats = useMemo(() => rechercher(phrases, requete, avant ? { avant: courante } : {}), [phrases, requete, avant, courante])
  const reglages = useMemo(() => chercherReglages(requete), [requete])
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
        <label htmlFor="recherche" className="plai-label">Rechercher dans ce que j’ai déjà lu</label>
        <input
          id="recherche"
          type="search"
          className="plai-input"
          placeholder="ex. : Jonas, le Receveur, ou : trop petit"
          value={requete}
          onChange={(e) => setRequete(e.target.value)}
          aria-describedby="aide-recherche"
          autoComplete="off"
        />
        <p id="aide-recherche" style={aide}>
          Sans tenir compte des accents ni des majuscules. Pour un personnage qui porte plusieurs noms, séparez-les par une virgule ou par « ou » : Jonas, le Receveur. Tapez au moins 3 lettres par nom. Cherche aussi dans les réglages : « trop petit », « le texte bouge ». Pour dicter, touchez le micro du clavier de votre téléphone.
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: '1rem' }}>
        <input id="recherche-avant" type="checkbox" aria-describedby="aide-avant" style={{ width: 28, height: 28, marginTop: 2, flexShrink: 0 }} checked={avant} onChange={(e) => setAvant(e.target.checked)} />
        <div>
          <label htmlFor="recherche-avant" className="plai-label">Seulement ce que j’ai déjà entendu (avant ma position)</label>
          <p id="aide-avant" style={aide}>Décochez pour chercher aussi dans la suite du livre : vous pourriez lire des passages que vous n’avez pas encore entendus.</p>
        </div>
      </div>

      {requete.trim() !== '' && !assez && <p>Tapez au moins 3 lettres.</p>}
      {reglages.length > 0 && (
        <div role="group" aria-labelledby="titre-reglages" style={{ marginBottom: '1rem' }}>
          <p id="titre-reglages" className="plai-label">Réglages correspondants</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {reglages.map((r) => (
              <button key={r.cible} type="button" className="plai-btn-ghost" onClick={() => onReglage(r.cible)}>
                {r.cible === 'aide-appareil' ? 'Ouvrir' : 'Régler'} : {r.nom}
              </button>
            ))}
          </div>
        </div>
      )}
      {(assez || reglages.length > 0) && (
        <p role="status" style={{ marginBottom: 8 }}>
          {reglages.length > 0 && `${reglages.length} réglage${reglages.length > 1 ? 's' : ''} trouvé${reglages.length > 1 ? 's' : ''}. `}
          {resultats.length === 0
            ? avant
              ? 'Aucun passage trouvé avant votre position. Décochez la case pour chercher aussi dans la suite du livre.'
              : 'Aucun passage trouvé.'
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
