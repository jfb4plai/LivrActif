import { useMemo, useState } from 'react'
import type { Livre, PhraseIndexee } from '../core/format'
import { Feuille } from './Feuille'
import { rechercher } from './historique'

export function PanneauRecherche({ livre, phrases, onChoisir, onFermer }: {
  livre: Livre
  phrases: PhraseIndexee[]
  onChoisir(indexPhrase: number): void
  onFermer(): void
}) {
  const [requete, setRequete] = useState('')
  const resultats = useMemo(() => rechercher(phrases, requete), [phrases, requete])
  const assez = requete.trim().length >= 3

  return (
    <Feuille titre="Recherche" onFermer={onFermer} hauteur="70vh">
      <div style={{ marginBottom: '1rem' }}>
        <label htmlFor="recherche" className="plai-label">Rechercher dans le livre</label>
        <input
          id="recherche"
          type="search"
          className="plai-input"
          placeholder="ex. : élargis"
          value={requete}
          onChange={(e) => setRequete(e.target.value)}
          aria-describedby="aide-recherche"
          autoComplete="off"
        />
        <p id="aide-recherche" style={{ color: 'var(--text2)', marginTop: 4 }}>
          Cherche dans tout le livre, sans tenir compte des accents. Tapez au moins 3 lettres.
        </p>
      </div>
      {requete.trim() !== '' && !assez && <p>Tapez au moins 3 lettres.</p>}
      {assez && resultats.length === 0 && <p>Aucun passage trouvé.</p>}
      {resultats.length === 50 && <p>Seuls les 50 premiers passages sont affichés. Précisez votre recherche.</p>}
      <ul style={{ listStyle: 'none' }}>
        {resultats.map((p) => (
          <li key={p.id} style={{ marginBottom: 6 }}>
            <button type="button" className="plai-btn-ghost" style={{ width: '100%', textAlign: 'left', height: 'auto', padding: '8px 12px' }} onClick={() => onChoisir(p.index)}>
              <span style={{ display: 'block', color: 'var(--text2)' }}>{livre.chapitres[p.chapitre]?.titre}</span>
              <span>{p.texte}</span>
            </button>
          </li>
        ))}
      </ul>
    </Feuille>
  )
}
