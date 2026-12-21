/** Demandée avant de jeter un enregistrement. Le choix par défaut le garde. */
export function ConfirmationAbandon({ onGarder, onJeter }: { onGarder(): void; onJeter(): void }) {
  return (
    <div className="plai-card" style={{ marginBottom: '1rem', borderColor: '#f97316', borderWidth: 2 }}>
      <p role="alert">Ton enregistrement n’est pas sauvé. Le jeter ?</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        <button className="plai-btn" type="button" autoFocus onClick={onGarder}>Non, le garder</button>
        <button className="plai-btn-ghost" type="button" onClick={onJeter}>Oui, le jeter</button>
      </div>
    </div>
  )
}
