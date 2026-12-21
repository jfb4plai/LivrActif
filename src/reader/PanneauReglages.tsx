import { useEffect } from 'react'
import { Feuille } from './Feuille'
import { COULEURS_PHRASE, LIMITES, REGLAGES_DEFAUT, variablesCss, type Ancrage, type Borne, type CouleurPhrase, type Defilement, type Fond, type Police, type Reglages } from './reglages'
import { marqueLecture } from './motifs'

interface Props {
  reglages: Reglages
  onChange(r: Reglages): void
  onFermer(): void
  /** Identifiant du contrôle à mettre en avant à l'ouverture (venu de la recherche de réglages). */
  cible?: string
  onAide?(): void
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

const PHRASES: [CouleurPhrase, string][] = [
  ['ambre', 'Ambre (par défaut)'],
  ['bleu', 'Bleu clair'],
  ['vert', 'Vert clair'],
  ['rose', 'Rose clair'],
  ['gris', 'Gris clair'],
  ['ardoise', 'Ardoise (foncé, moins éblouissant)'],
]
const DEFILEMENTS: [Defilement, string][] = [
  ['continu', 'Continu (le texte glisse doucement)'],
  ['page', 'Par page (le texte reste fixe, puis change d’un coup)'],
  ['aucun', 'Aucun (je fais défiler moi-même)'],
]
const ANCRAGES: [Ancrage, string][] = [
  ['haut', 'En haut de l’écran'],
  ['milieu', 'Au milieu de l’écran'],
  ['bas', 'En bas de l’écran'],
]

/** Rabat dans les bornes et aligne sur le pas, sans erreur de virgule flottante. */
function arrondir(v: number, b: Borne): number {
  const borne = Math.min(b.max, Math.max(b.min, v))
  return Number((Math.round((borne - b.min) / b.pas) * b.pas + b.min).toFixed(2))
}

const fmt = (n: number, decimales: number) => n.toLocaleString('fr-BE', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })

export function PanneauReglages({ reglages, onChange, onFermer, cible, onAide }: Props) {
  // Feuille met le focus sur son cadre à l'ouverture : on attend qu'elle ait fini avant d'aller au réglage demandé.
  useEffect(() => {
    if (!cible) return
    const t = setTimeout(() => {
      const el = document.getElementById(cible)
      el?.focus()
      el?.scrollIntoView?.({ block: 'center' })
    }, 0)
    return () => clearTimeout(t)
  }, [cible])

  const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const
  const champ = { marginBottom: '1.25rem' } as const

  return (
    <Feuille titre="Réglages de lecture" onFermer={onFermer}>
        <div style={champ}>
          <label htmlFor="reg-police" className="plai-label">Police</label>
          <select id="reg-police" className="plai-input" value={reglages.police} aria-describedby="aide-police"
            onChange={(e) => onChange({ ...reglages, police: e.target.value as Police })}>
            {POLICES.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
          </select>
          <p id="aide-police" style={aide}>
            Change la forme des lettres. Aucune police n’est la meilleure pour tout le monde : garde celle que tu lis le plus facilement.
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
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <label htmlFor="reg-lettres" className="plai-label">Espace entre les lettres</label>
            <output htmlFor="reg-lettres"><strong>{fmt(reglages.espLettres, 2)} em</strong></output>
          </div>
          <input id="reg-lettres" type="range" style={{ width: '100%', minHeight: 44 }} aria-describedby="aide-lettres"
            min={LIMITES.espLettres.min} max={LIMITES.espLettres.max} step={LIMITES.espLettres.pas} value={reglages.espLettres}
            onChange={(e) => onChange({ ...reglages, espLettres: arrondir(Number(e.target.value), LIMITES.espLettres) })} />
          <p id="aide-lettres" style={aide}>Écarte les lettres les unes des autres. Utile quand les lettres semblent se serrer ou se mélanger.</p>
        </div>

        <div style={champ}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <label htmlFor="reg-mots" className="plai-label">Espace entre les mots</label>
            <output htmlFor="reg-mots"><strong>{fmt(reglages.espMots, 2)} em</strong></output>
          </div>
          <input id="reg-mots" type="range" style={{ width: '100%', minHeight: 44 }} aria-describedby="aide-mots"
            min={LIMITES.espMots.min} max={LIMITES.espMots.max} step={LIMITES.espMots.pas} value={reglages.espMots}
            onChange={(e) => onChange({ ...reglages, espMots: arrondir(Number(e.target.value), LIMITES.espMots) })} />
          <p id="aide-mots" style={aide}>Sépare davantage les mots, pour mieux voir où l’un finit et où l’autre commence.</p>
        </div>

        <div style={champ}>
          <label htmlFor="reg-fond" className="plai-label">Couleur de fond</label>
          <select id="reg-fond" className="plai-input" value={reglages.fond} aria-describedby="aide-fond"
            onChange={(e) => onChange({ ...reglages, fond: e.target.value as Fond })}>
            {FONDS.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
          </select>
          <p id="aide-fond" style={aide}>Change la couleur de la page de lecture. Les lettres s’adaptent pour rester lisibles.</p>
        </div>

        <div style={champ}>
          <label htmlFor="reg-phrase" className="plai-label">Couleur de la phrase lue</label>
          <select id="reg-phrase" className="plai-input" value={reglages.phrase} aria-describedby="aide-phrase"
            onChange={(e) => onChange({ ...reglages, phrase: e.target.value as CouleurPhrase })}>
            {PHRASES.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
          </select>
          <p id="aide-phrase" style={aide}>
            Colore la phrase que la voix est en train de lire, pour suivre sans perdre sa place. Le texte y reste sombre et lisible (fort contraste), et un contour entoure toujours la phrase, quelle que soit la couleur choisie.
          </p>
        </div>

        <div style={champ}>
          <label htmlFor="reg-defilement" className="plai-label">Défilement du texte</label>
          <select id="reg-defilement" className="plai-input" value={reglages.defilement} aria-describedby="aide-defilement"
            onChange={(e) => onChange({ ...reglages, defilement: e.target.value as Defilement })}>
            {DEFILEMENTS.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
          </select>
          <p id="aide-defilement" style={aide}>
            Quand la voix passe à la suite, le texte peut glisser sans cesse, ne changer que par page (il ne bouge plus entre-temps), ou ne pas bouger. « Par page » fatigue moins les yeux qui suivent difficilement un texte en mouvement.
          </p>
        </div>

        <div style={champ}>
          <label htmlFor="reg-ancrage" className="plai-label">Position de la phrase lue</label>
          <select id="reg-ancrage" className="plai-input" value={reglages.ancrage} aria-describedby="aide-ancrage"
            onChange={(e) => onChange({ ...reglages, ancrage: e.target.value as Ancrage })}>
            {ANCRAGES.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
          </select>
          <p id="aide-ancrage" style={aide}>Choisis où la phrase lue vient se placer sur l’écran. Garde la position où tes yeux sont le plus à l’aise ; elle sert aussi au mode « une phrase à la fois ».</p>
        </div>

        <div style={{ ...champ, display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <input id="reg-une-phrase" type="checkbox" style={{ width: 28, height: 28, marginTop: 4, flexShrink: 0 }} aria-describedby="aide-une-phrase"
            checked={reglages.unePhrase} onChange={(e) => onChange({ ...reglages, unePhrase: e.target.checked })} />
          <div>
            <label htmlFor="reg-une-phrase" className="plai-label">Une phrase à la fois</label>
            <p id="aide-une-phrase" style={aide}>N’affiche que la phrase lue, en grand et toujours au même endroit. Le reste du texte est masqué : rien d’autre ne bouge ni ne distrait.</p>
          </div>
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
              ['letterSpacing', variablesCss(reglages)['--lecture-lettres']],
              ['wordSpacing', variablesCss(reglages)['--lecture-mots']],
            ]),
            padding: '0.75rem 1rem', borderRadius: 8, border: '1px solid var(--border2)', marginBottom: '1.25rem',
          }}
        >
          <p><strong>Aperçu</strong></p>
          <p>
            <span
              data-apercu-phrase
              style={{ ...marqueLecture(COULEURS_PHRASE[reglages.phrase].fond), ['--lecture-contour' as string]: variablesCss(reglages)['--lecture-contour'], background: COULEURS_PHRASE[reglages.phrase].fond, color: COULEURS_PHRASE[reglages.phrase].texte }}
            >
              On était presque en décembre, et l’appréhension de Jonas grandissait.
            </span>{' '}
            Le jour de la Cérémonie approchait.
          </p>
        </div>

        <button className="plai-btn-ghost" type="button" onClick={() => onChange({ ...REGLAGES_DEFAUT, vitesse: reglages.vitesse })}>
          Rétablir les réglages d’origine
        </button>
      <p style={aide}>La vitesse de la voix se règle dans le Menu de lecture et n’est pas modifiée.</p>
      {onAide && (
        <div style={{ marginTop: '1.25rem' }}>
          <button className="plai-btn-ghost" type="button" onClick={onAide}>Aide de l’appareil</button>
          <p style={aide}>Lecteur d’écran, texte plus grand, raccourcis : comment régler ton téléphone ou ton ordinateur.</p>
        </div>
      )}
    </Feuille>
  )
}
