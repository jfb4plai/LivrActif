import { useMemo, useState } from 'react'
import { annulerRemplacement, remplacerPartout } from '../../src/core/assemblage'
import type { Projet } from '../../src/core/assemblage'
import { perimerSiTexteChange } from './etat-relecture'
import { useAtelier } from './contexte'

const APERCU = 5

export function PanneauRemplacer({ onFermer }: { onFermer(): void }) {
  const { api, projet, dossier, changerProjet } = useAtelier()
  const [ancien, setAncien] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [motEntier, setMotEntier] = useState(true)
  const [casse, setCasse] = useState(false)
  // Le dernier remplacement reste annulable tant que le projet n'a pas changé depuis (une correction l'invalide).
  const [dernier, setDernier] = useState<{ resultat: Projet; ids: string[]; ancien: string; nouveau: string; avant: Record<string, string> } | null>(null)

  const apercu = useMemo(
    () => (projet && ancien !== '' ? remplacerPartout(projet.livre, { ancien, nouveau, motEntier, casse }) : null),
    [projet, ancien, nouveau, motEntier, casse],
  )
  if (!projet || !dossier) return null

  const textesAvant = new Map(projet.livre.chapitres.flatMap((c) => c.phrases).map((p) => [p.id, p]))
  const touchees = apercu?.ids.length ?? 0
  const dejaRelues = apercu ? apercu.ids.filter((id) => textesAvant.get(id)?.statut === 'relue').length : 0
  const annulable = dernier !== null && dernier.resultat === projet
  const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const

  async function appliquer() {
    if (!apercu || !projet || !dossier || touchees === 0) return
    const resultat = perimerSiTexteChange(projet, { ...projet, livre: apercu.livre })
    changerProjet(resultat)
    await api.sauverProjet(dossier, resultat)
    setDernier({ resultat, ids: apercu.ids, ancien, nouveau, avant: apercu.avant })
  }
  async function annuler() {
    if (!dernier || !projet || !dossier) return
    const resultat = perimerSiTexteChange(projet, { ...projet, livre: annulerRemplacement(projet.livre, dernier.ids, dernier.ancien, dernier.nouveau, dernier.avant) })
    changerProjet(resultat)
    await api.sauverProjet(dossier, resultat)
    setDernier(null)
  }

  return (
    <section className="plai-card" aria-label="Remplacer partout" style={{ margin: '1rem 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ fontSize: 20 }}>Remplacer partout</h3>
        <button type="button" className="plai-btn-ghost" onClick={onFermer}>Fermer</button>
      </div>

      <label htmlFor="rempl-ancien" className="plai-label">Mot ou expression à remplacer</label>
      <input id="rempl-ancien" className="plai-input" value={ancien} placeholder="ex. : Fermin" aria-describedby="rempl-ancien-aide" onChange={(e) => setAncien(e.target.value)} />
      <p id="rempl-ancien-aide" style={aide}>Le mot mal transcrit, tel que Parakeet l’a écrit. Il est cherché dans tout le livre, même dans les phrases déjà relues.</p>

      <label htmlFor="rempl-nouveau" className="plai-label" style={{ marginTop: 12, display: 'block' }}>Remplacer par</label>
      <input id="rempl-nouveau" className="plai-input" value={nouveau} placeholder="ex. : Firmin" aria-describedby="rempl-nouveau-aide" onChange={(e) => setNouveau(e.target.value)} />
      <p id="rempl-nouveau-aide" style={aide}>Le mot correct, écrit comme l’élève le lira. Les caractères spéciaux sont pris tels quels.</p>

      <div style={{ marginTop: 12 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={motEntier} onChange={(e) => setMotEntier(e.target.checked)} /> Mot entier
        </label>
        <p style={aide}>Seuls les mots entiers sont remplacés : « Lou » ne touche pas « Loup ». Décochez pour remplacer aussi à l’intérieur des mots.</p>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <input type="checkbox" checked={casse} onChange={(e) => setCasse(e.target.checked)} /> Respecter les majuscules
        </label>
      </div>

      {apercu && (
        <div role="status" style={{ marginTop: 12 }}>
          {touchees === 0 ? (
            <p>Aucune phrase ne correspond.</p>
          ) : (
            <>
              <p>{touchees} {touchees > 1 ? 'phrases seront modifiées' : 'phrase sera modifiée'}{dejaRelues > 0 ? `, dont ${dejaRelues} déjà ${dejaRelues > 1 ? 'relues' : 'relue'}` : ''}. Leur statut ne change pas.{projet.kind === 'epub' ? ' La voix des chapitres touchés sera à refaire.' : ''}</p>
              <ul aria-label="Aperçu" style={{ paddingLeft: '1.5rem' }}>
                {apercu.ids.slice(0, APERCU).map((id) => <li key={id}>{textesAvant.get(id)?.texte} → {apercu.livre.chapitres.flatMap((c) => c.phrases).find((p) => p.id === id)?.texte}</li>)}
              </ul>
              {touchees > APERCU && <p style={aide}>… et {touchees - APERCU} autres.</p>}
            </>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button type="button" className="plai-btn" disabled={touchees === 0} onClick={() => void appliquer()}>Remplacer partout{touchees > 0 ? ` (${touchees})` : ''}</button>
        {annulable && <button type="button" className="plai-btn-ghost" onClick={() => void annuler()}>Annuler ce remplacement</button>}
      </div>
      {annulable && dernier && <p role="status" style={aide}>{dernier.ids.length} {dernier.ids.length > 1 ? 'phrases modifiées' : 'phrase modifiée'}. Vous pouvez annuler jusqu’à votre prochaine correction.</p>}
    </section>
  )
}
