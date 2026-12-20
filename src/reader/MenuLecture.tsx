import { Feuille } from './Feuille'
import { LIMITES } from './reglages'

/** Menu : ce qu'on règle de temps en temps pendant la lecture. Les accès au livre sont dans la barre du bas. */
export function MenuLecture({ vitesse, onVitesse, onReglages, onFermer }: { vitesse: number; onVitesse(v: number): void; onReglages(): void; onFermer(): void }) {
  return (
    <Feuille titre="Menu" onFermer={onFermer} hauteur="60vh">
      <div style={{ marginBottom: 16 }}>
        <label htmlFor="vitesse" className="plai-label">
          Vitesse : <strong>{vitesse.toLocaleString('fr-BE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×</strong>
        </label>
        <input
          id="vitesse"
          type="range"
          min={LIMITES.vitesse.min}
          max={LIMITES.vitesse.max}
          step={LIMITES.vitesse.pas}
          value={vitesse}
          onChange={(e) => onVitesse(Number(e.target.value))}
          style={{ width: '100%', minHeight: 44 }}
          aria-label="Vitesse"
        />
        <p style={{ color: 'var(--text2)', fontSize: 16 }}>Ralentit ou accélère la voix sans la déformer.</p>
      </div>
      <button type="button" className="plai-btn-ghost" style={{ width: '100%', minHeight: 56, textAlign: 'left', display: 'block', height: 'auto', padding: '10px 14px' }} onClick={onReglages} aria-describedby="aide-menu-reglages">
        Réglages
      </button>
      <span id="aide-menu-reglages" style={{ display: 'block', color: 'var(--text2)', fontSize: 16, marginTop: 2, paddingInline: 4 }}>Taille du texte, police, couleurs, défilement.</span>
    </Feuille>
  )
}
