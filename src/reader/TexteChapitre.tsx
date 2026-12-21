import { Fragment, useEffect, useRef } from 'react'
import type { PhraseIndexee } from '../core/format'
import { nomNote, type Annotation, type Portee } from './annotations'
import { SURLIGNAGES } from './motifs'
import type { Ancrage, Defilement } from './reglages'

interface Props {
  phrases: PhraseIndexee[]
  courante: number
  onToucher(index: number): void
  /** Appui long ou clic droit sur une phrase : ouvre ses options. */
  onOptions(index: number): void
  /** Étiquette touchée : ouvre les notes de cette portée rattachées à la phrase. */
  onNote(index: number, portee: Portee): void
  annotations: Map<string, Annotation[]>
  defilement?: Defilement
  ancrage?: Ancrage
}

const BLOC: Record<Ancrage, ScrollLogicalPosition> = { haut: 'start', milieu: 'center', bas: 'end' }
/** Hauteur réservée en bas de l'écran par la barre audio. */
const BARRE_AUDIO = 120

const DUREE_APPUI_LONG = 600

const badge = { display: 'inline-block', marginRight: 6, padding: '0 6px', border: '1px solid #0f6e56', borderRadius: 4, background: '#e1f5ee', color: '#0f6e56', fontSize: 16, fontWeight: 700 } as const

const resetBouton = { background: 'none', border: 'none', font: 'inherit', color: 'inherit', textAlign: 'inherit', padding: 0, cursor: 'pointer' } as const

export function TexteChapitre({ phrases, courante, onToucher, onOptions, onNote, annotations, defilement = 'continu', ancrage = 'milieu' }: Props) {
  const refCourante = useRef<HTMLButtonElement>(null)
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null)
  const appuiLongFait = useRef(false)

  const annulerAppui = () => {
    if (minuteur.current) clearTimeout(minuteur.current)
    minuteur.current = null
  }

  // La phrase lue reste visible, selon le défilement choisi. Pas d'animation pour qui a demandé de réduire les mouvements.
  useEffect(() => {
    const el = refCourante.current
    if (!el || defilement === 'aucun') return
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    if (defilement === 'page') {
      // Le texte reste fixe tant que la phrase est à l'écran ; il change d'un coup quand elle en sort.
      const r = el.getBoundingClientRect()
      if (r.top >= 0 && r.bottom <= window.innerHeight - BARRE_AUDIO) return
      el.scrollIntoView?.({ block: BLOC[ancrage], behavior: 'auto' })
      return
    }
    el.scrollIntoView?.({ block: BLOC[ancrage], behavior: reduit ? 'auto' : 'smooth' })
  }, [courante, defilement, ancrage])

  if (phrases.length === 0) {
    return <p style={{ color: 'inherit', opacity: 0.8 }}>Ce chapitre ne contient pas de texte.</p>
  }

  // Les phrases consécutives de même rang de paragraphe forment un paragraphe ; un titre est seul.
  const blocs: PhraseIndexee[][] = []
  for (const p of phrases) {
    const dernier = blocs[blocs.length - 1]
    if (dernier && p.type === 'texte' && dernier[0].type === 'texte' && dernier[0].para === p.para) dernier.push(p)
    else blocs.push([p])
  }

  const bouton = (p: PhraseIndexee) => {
    const estCourante = p.index === courante
    const notes = annotations.get(p.id) ?? []
    const surlignage = notes.find((a) => a.type === 'surlignage' && a.couleur)
    const s = surlignage?.couleur ? SURLIGNAGES[surlignage.couleur] : undefined
    const ecrites = notes.filter((a) => a.type === 'note')
    const portees = [...new Set(ecrites.map((a): Portee => a.portee ?? 'phrase'))]
    // L'étiquette est voisine du bouton de la phrase : un bouton n'en contient jamais un autre.
    const etiquettes = portees.map((portee) => {
      const nom = nomNote({ portee })
      const apercu = ecrites.find((a) => (a.portee ?? 'phrase') === portee && a.texte)?.texte?.slice(0, 80)
      return (
        <button
          key={portee}
          type="button"
          aria-label={`Ouvrir : ${nom}`}
          title={apercu}
          onClick={() => onNote(p.index, portee)}
          style={{ ...resetBouton, minHeight: 44, minWidth: 44, verticalAlign: 'middle', fontSize: 16 }}
        >
          <span style={badge}>{nom}</span>
        </button>
      )
    })
    return (
      <Fragment key={p.id}>
      {etiquettes}
        <button
          ref={estCourante ? refCourante : undefined}
          type="button"
          aria-current={estCourante ? 'true' : undefined}
          data-surlignage={s ? surlignage!.couleur : undefined}
          data-motif={s?.motif}
          onPointerDown={() => {
            appuiLongFait.current = false
            annulerAppui()
            minuteur.current = setTimeout(() => {
              appuiLongFait.current = true
              onOptions(p.index)
            }, DUREE_APPUI_LONG)
          }}
          onPointerUp={annulerAppui}
          onPointerLeave={annulerAppui}
          onPointerCancel={annulerAppui}
          onContextMenu={(e) => {
            e.preventDefault()
            annulerAppui()
            appuiLongFait.current = true
            onOptions(p.index)
          }}
          onClick={() => {
            if (appuiLongFait.current) {
              appuiLongFait.current = false
              return
            }
            onToucher(p.index)
          }}
          style={{
            ...resetBouton,
            // Phrase lue : contour net + fond choisi dans les réglages (texte sombre, contrastes vérifiés dans reglages.test.ts). Un surlignage de l'élève garde sa couleur.
            ...(estCourante
              ? {
                  outline: '3px solid var(--lecture-contour, #0f6e56)',
                  outlineOffset: 1,
                  borderRadius: 4,
                  background: 'var(--lecture-phrase, #fde68a)',
                  color: 'var(--lecture-phrase-texte, #1a1814)',
                }
              : {}),
            ...(s
              ? {
                  background: s.fond,
                  color: '#1a1814',
                  textDecorationLine: 'underline',
                  textDecorationStyle: s.motif,
                  textDecorationThickness: 2,
                  textUnderlineOffset: 4,
                }
              : {}),
            minHeight: 44,
          }}
        >
          {notes.some((a) => a.type === 'signet') && <span style={badge}>Signet</span>}
          {p.texte}
        </button>
      </Fragment>
    )
  }

  return (
    <div>
      {blocs.map((bloc) =>
        bloc[0].type === 'titre' ? (
          <h3 key={bloc[0].id} style={{ fontFamily: 'inherit', fontWeight: 700, fontSize: '1.4em', lineHeight: 1.3, margin: '1.2em 0 0.6em' }}>
            {bouton(bloc[0])}
          </h3>
        ) : (
          <p key={bloc[0].id} style={{ margin: '0 0 1em' }}>
            {bloc.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ' '}
                {bouton(p)}
              </span>
            ))}
          </p>
        ),
      )}
    </div>
  )
}
