import { useEffect, useRef } from 'react'
import { LIMITES, REGLAGES_DEFAUT, variablesCss, type Borne, type Fond, type Police, type Reglages } from './reglages'

interface Props {
  reglages: Reglages
  onChange(r: Reglages): void
  onFermer(): void
}

const POLICES: [Police, string][] = [
  ['systeme', 'Police de l’appareil'],
  ['atkinson', 'Atkinson Hyperlegible'],
  ['lexend', 'Lexend'],
  ['opendyslexic', 'OpenDyslexic'],
]
const FONDS: [Fond, string][] = [
  ['clair', 'Blanc'],
  ['creme', 'Crème'],
  ['jaune', 'Jaune pâle'],
  ['sombre', 'Sombre'],
]

/** Rabat dans les bornes et aligne sur le pas, sans erreur de virgule flottante. */
function arrondir(v: number, b: Borne): number {
  const borne = Math.min(b.max, Math.max(b.min, v))
  return Number((Math.round((borne - b.min) / b.pas) * b.pas + b.min).toFixed(2))
}

const fmt = (n: number, decimales: number) => n.toLocaleString('fr-BE', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })

export function PanneauReglages({ reglages, onChange, onFermer }: Props) {
  const panneau = useRef<HTMLDivElement>(null)

  // À l'ouverture, le focus entre dans le panneau ; à la fermeture, il revient là où il était (le bouton Réglages).
  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null
    panneau.current?.focus()
    return () => avant?.focus()
  }, [])

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFermer()
    }
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [onFermer])

  const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const
  const champ = { marginBottom: '1.25rem' } as const

  return (
    <div
      ref={panneau}
      role="dialog"
      aria-label="Réglages de lecture"
      tabIndex={-1}
      style={{
        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 50, maxHeight: '60vh', overflowY: 'auto',
        background: 'var(--surface)', color: 'var(--text)', borderTop: '2px solid var(--teal)', padding: '1rem 1.25rem 1.5rem',
        fontFamily: "'DM Sans', sans-serif", fontSize: 16, lineHeight: 1.5, boxShadow: '0 -4px 16px rgba(0,0,0,0.15)',
      }}
    >
      <div style={{ maxWidth: 560, marginInline: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 22 }}>Réglages de lecture</h2>
          <button className="plai-btn-ghost" type="button" onClick={onFermer}>Fermer</button>
        </div>

        <div style={champ}>
          <label htmlFor="reg-police" className="plai-label">Police</label>
          <select id="reg-police" className="plai-input" value={reglages.police} aria-describedby="aide-police"
            onChange={(e) => onChange({ ...reglages, police: e.target.value as Police })}>
            {POLICES.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
          </select>
          <p id="aide-police" style={aide}>
            Change la forme des lettres. Aucune police n’est la meilleure pour tout le monde : gardez celle que vous lisez le plus facilement.
          </p>
        </div>

        <div style={champ}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <label htmlFor="reg-taille" className="plai-label">Taille du texte</label>
            <output htmlFor="reg-taille"><strong>{reglages.taille} px</strong></output>
          </div>
          <input id="reg-taille" type="range" style={{ width: '100%', minHeight: 44 }} aria-describedby="aide-taille"
            min={LIMITES.taille.min} max={LIMITES.taille.max} step={LIMITES.taille.pas} value={reglages.taille}
            onChange={(e) => onChange({ ...reglages, taille: arrondir(Number(e.target.value), LIMITES.taille) })} />
          <p id="aide-taille" style={aide}>Agrandit ou réduit les lettres du livre. Le texte ne devient jamais plus petit que {LIMITES.taille.min} px.</p>
        </div>

        <div style={champ}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <label htmlFor="reg-interligne" className="plai-label">Espace entre les lignes</label>
            <output htmlFor="reg-interligne"><strong>{fmt(reglages.interligne, 1)}</strong></output>
          </div>
          <input id="reg-interligne" type="range" style={{ width: '100%', minHeight: 44 }} aria-describedby="aide-interligne"
            min={LIMITES.interligne.min} max={LIMITES.interligne.max} step={LIMITES.interligne.pas} value={reglages.interligne}
            onChange={(e) => onChange({ ...reglages, interligne: arrondir(Number(e.target.value), LIMITES.interligne) })} />
          <p id="aide-interligne" style={aide}>Aère le texte : plus l’espace est grand, moins les lignes se mélangent.</p>
        </div>

        <div style={champ}>
          <label htmlFor="reg-fond" className="plai-label">Couleur de fond</label>
          <select id="reg-fond" className="plai-input" value={reglages.fond} aria-describedby="aide-fond"
            onChange={(e) => onChange({ ...reglages, fond: e.target.value as Fond })}>
            {FONDS.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
          </select>
          <p id="aide-fond" style={aide}>Change la couleur de la page de lecture. Les lettres s’adaptent pour rester lisibles.</p>
        </div>

        <div
          data-apercu
          style={{
            ...Object.fromEntries([
              ['fontFamily', variablesCss(reglages)['--lecture-police']],
              ['fontSize', variablesCss(reglages)['--lecture-taille']],
              ['lineHeight', variablesCss(reglages)['--lecture-interligne']],
              ['background', variablesCss(reglages)['--lecture-fond']],
              ['color', variablesCss(reglages)['--lecture-texte']],
            ]),
            padding: '0.75rem 1rem', borderRadius: 8, border: '1px solid var(--border2)', marginBottom: '1.25rem',
          }}
        >
          <p><strong>Aperçu</strong></p>
          <p>On était presque en décembre, et l’appréhension de Jonas grandissait.</p>
        </div>

        <button className="plai-btn-ghost" type="button" onClick={() => onChange({ ...REGLAGES_DEFAUT, vitesse: reglages.vitesse })}>
          Rétablir les réglages d’origine
        </button>
        <p style={aide}>La vitesse de la voix se règle dans la barre de lecture et n’est pas modifiée.</p>
      </div>
    </div>
  )
}
