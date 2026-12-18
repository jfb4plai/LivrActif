import { useEffect, useRef, useState } from 'react'

export function DemandeMotDePasse({ essai, erreur, onValider, onAnnuler }: {
  essai: number
  erreur?: string
  onValider(motDePasse: string): void
  onAnnuler(): void
}) {
  const [mdp, setMdp] = useState('')
  const champ = useRef<HTMLInputElement>(null)
  useEffect(() => champ.current?.focus(), [essai])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mdp-titre"
      className="plai-card"
      style={{ margin: '1rem 0' }}
      onKeyDown={(e) => { if (e.key === 'Escape') onAnnuler() }}
    >
      <h3 id="mdp-titre" style={{ fontSize: 20 }}>Ce livre est protégé</h3>
      <form onSubmit={(e) => { e.preventDefault(); if (mdp) { onValider(mdp); setMdp('') } }}>
        <label htmlFor="mdp-livre" className="plai-label">Mot de passe du livre</label>
        <input
          ref={champ}
          id="mdp-livre"
          type="password"
          autoComplete="off"
          className="plai-input"
          value={mdp}
          placeholder="ex. : le mot de passe donné par votre enseignant"
          aria-describedby="mdp-aide"
          onChange={(e) => setMdp(e.target.value)}
        />
        <p id="mdp-aide" style={{ color: 'var(--text2)', fontSize: 16, marginTop: 4 }}>
          Votre enseignant ou votre famille vous l’a donné avec le fichier. Il ne sert qu’à ouvrir le fichier : ensuite, le livre se lit sans mot de passe.
        </p>
        <p style={{ fontSize: 16 }}>Essai {essai} sur 3</p>
        {erreur && <p role="alert" className="plai-error">{erreur}</p>}
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button type="submit" className="plai-btn" disabled={!mdp}>Ouvrir</button>
          <button type="button" className="plai-btn-ghost" onClick={onAnnuler}>Annuler</button>
        </div>
      </form>
    </div>
  )
}
