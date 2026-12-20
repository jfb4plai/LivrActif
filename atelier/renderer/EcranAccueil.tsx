import { useCallback, useEffect, useState } from 'react'
import { assemblerLivre, type ProjetDaisy } from '../../src/core/assemblage'
import { lireDaisyAudio, type DaisyAudio } from '../../src/core/daisy-audio'
import { ErreurEpub, lireEpub, type EpubLu } from '../../src/core/epub'
import { construireLivreEpub, resumerChapitresEpub, voixDecrite } from '../../src/core/livre-epub'
import { useAtelier } from './contexte'

interface EtatHandy {
  chemin: string | null
  essais: string[]
}
interface EnAttente {
  daisy: DaisyAudio
  dossierSource: string
  existant: { id: string; titre: string; dossier: string }
}

interface EtatPiper {
  programme: string | null
  modele: string | null
  locuteur: number
  essais: string[]
}
interface EpubChoisi {
  nom: string
  epub: EpubLu
  chapitres: { id: string; titre: string; phrases: number; caracteres: number }[]
  /** Identifiants EPUB des chapitres que l'enseignant ne veut pas faire lire (licence, préface...). */
  exclus: ReadonlySet<string>
  existant: { id: string; titre: string; dossier: string } | null
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`

const exempleHandy = () =>
  /windows/i.test(navigator.userAgent) ? 'C:\\Users\\vous\\AppData\\Local\\Handy\\handy.exe' : '/Applications/Handy.app/Contents/MacOS/handy'

export function EcranAccueil() {
  const { api, projet, aller, ouvrirProjet } = useAtelier()
  const [handy, setHandy] = useState<EtatHandy | null>(null)
  const [saisie, setSaisie] = useState('')
  const [dossierChoisi, setDossierChoisi] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enAttente, setEnAttente] = useState<EnAttente | null>(null)
  const [genre, setGenre] = useState<'daisy' | 'epub'>(projet?.kind === 'epub' ? 'epub' : 'daisy')
  const [epubChoisi, setEpubChoisi] = useState<EpubChoisi | null>(null)
  const [piper, setPiper] = useState<EtatPiper | null>(null)
  const [piperProgramme, setPiperProgramme] = useState('')
  const [piperModele, setPiperModele] = useState('')
  const [piperLocuteur, setPiperLocuteur] = useState('0')
  const [erreursPiper, setErreursPiper] = useState<{ programme?: string; modele?: string; locuteur?: string }>({})
  const [piperEnregistre, setPiperEnregistre] = useState(false)

  const chargerPiper = useCallback(async () => {
    const p = await api.piper()
    setPiper(p)
    setPiperProgramme(p.programme ?? '')
    setPiperModele(p.modele ?? '')
    setPiperLocuteur(String(p.locuteur))
  }, [api])
  useEffect(() => {
    if (genre === 'epub') void chargerPiper()
  }, [genre, chargerPiper])

  async function enregistrerPiper() {
    const e: typeof erreursPiper = {}
    if (piperProgramme.trim() === '') e.programme = 'Indiquez le chemin du programme Piper.'
    if (piperModele.trim() === '') e.modele = 'Indiquez le chemin du modèle de voix (fichier .onnx).'
    const n = Number(piperLocuteur)
    if (piperLocuteur.trim() === '' || !Number.isInteger(n) || n < 0) e.locuteur = 'Indiquez un numéro de locuteur entier : 0 ou 1.'
    setErreursPiper(e)
    setPiperEnregistre(false)
    if (Object.keys(e).length > 0) return
    await api.definirPiper(piperProgramme.trim(), piperModele.trim(), n)
    await chargerPiper()
    setPiperEnregistre(true)
  }

  async function ouvrirEpub() {
    setErreur(null)
    setEnAttente(null)
    setEpubChoisi(null)
    const choix = await api.choisirEpub()
    if (!choix) return
    setGenre('epub')
    try {
      const epub = lireEpub(choix.octets)
      const existant = (await api.projets()).find((p) => p.id === epub.id) ?? null
      setEpubChoisi({ nom: choix.nom, epub, chapitres: resumerChapitresEpub(epub), exclus: new Set(), existant })
    } catch (e) {
      // ErreurEpub : message déjà rédigé pour l'enseignant (protégé, illisible, sans texte)
      setErreur(e instanceof ErreurEpub ? e.message : `Ce fichier n’a pas pu être ouvert : ${(e as Error).message}`)
    }
  }

  async function creerProjetEpub() {
    if (!epubChoisi || epubChoisi.existant) return
    if (epubChoisi.chapitres.every((c) => epubChoisi.exclus.has(c.id))) return // le message est déjà affiché sous la liste
    setErreur(null)
    try {
      const nouveau = construireLivreEpub(epubChoisi.epub, voixDecrite(piper), epubChoisi.exclus)
      const dossierProjet = await api.dossierDe(nouveau.livre.id) // même assainissement que pour le DAISY, fait côté principal
      await api.sauverProjet(dossierProjet, nouveau)
      setEpubChoisi(null)
      ouvrirProjet(dossierProjet, nouveau)
      aller('relecture')
    } catch (e) {
      setErreur((e as Error).message)
    }
  }

  async function reprendreEpub() {
    if (!epubChoisi?.existant) return
    const p = await api.lireProjet(epubChoisi.existant.dossier)
    if (!p) {
      setErreur('Le projet existant est introuvable ou illisible.')
      return
    }
    ouvrirProjet(epubChoisi.existant.dossier, p)
    setEpubChoisi(null)
    aller('relecture')
  }

  const chargerHandy = useCallback(async () => {
    const h = await api.handy()
    setHandy(h)
    setSaisie(h.chemin ?? '')
  }, [api])
  useEffect(() => void chargerHandy(), [chargerHandy])

  async function choisirHandy() {
    const c = await api.choisirFichier('Handy', ['*'])
    if (!c) return
    await api.definirHandy(c)
    await chargerHandy()
  }
  async function enregistrerChemin() {
    if (saisie.trim() === '') return
    await api.definirHandy(saisie.trim())
    await chargerHandy()
  }

  async function ouvrirDaisy() {
    setErreur(null)
    setEnAttente(null)
    setEpubChoisi(null)
    const dossier = await api.choisirDossier('Dossier du livre DAISY')
    if (!dossier) return
    setDossierChoisi(dossier)
    setGenre('daisy')
    try {
      const daisy = await lireDaisyAudio({
        lire: (c) => api.lireFichier(`${dossier}/${c}`),
        existe: (c) => api.existe(`${dossier}/${c}`),
      })
      const existant = (await api.projets()).find((p) => p.id === daisy.id)
      if (existant) {
        setEnAttente({ daisy, dossierSource: dossier, existant })
        return
      }
      const nouveau: ProjetDaisy = { ...assemblerLivre(daisy, []), dossierSource: dossier }
      const dossierProjet = await api.dossierDe(daisy.id)
      await api.sauverProjet(dossierProjet, nouveau)
      ouvrirProjet(dossierProjet, nouveau)
    } catch (e) {
      setErreur((e as Error).message)
    }
  }

  async function reprendre() {
    if (!enAttente) return
    const { existant, dossierSource } = enAttente
    const p = await api.lireProjet(existant.dossier)
    if (!p) {
      setErreur('Le projet existant est introuvable ou illisible.')
      return
    }
    setEnAttente(null)
    ouvrirProjet(existant.dossier, { ...p, dossierSource })
  }

  function basculerChapitre(id: string) {
    setEpubChoisi((e) => {
      if (!e) return e
      const exclus = new Set(e.exclus)
      if (!exclus.delete(id)) exclus.add(id)
      return { ...e, exclus }
    })
  }

  const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const
  const retenus = epubChoisi?.chapitres.filter((c) => !epubChoisi.exclus.has(c.id)) ?? []
  const aucunChapitre = epubChoisi !== null && !epubChoisi.existant && retenus.length === 0
  const nbPhrases = projet ? projet.livre.chapitres.reduce((n, c) => n + c.phrases.length, 0) : 0

  return (
    <section className="plai-container" style={{ padding: '1.5rem', maxWidth: 760 }}>
      <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 28 }}>Préparer un livre</h2>

      {genre === 'daisy' && <div className="plai-card" style={{ margin: '1rem 0' }}>
        <h3 style={{ fontSize: 20 }}>Handy</h3>
        <p style={aide}>Handy transcrit l’audio sur cet ordinateur. Rien n’est envoyé sur Internet.</p>
        {handy && (handy.chemin ? (
          <p role="status" style={{ margin: '8px 0' }}>Handy est prêt.</p>
        ) : (
          <div role="status" style={{ margin: '8px 0' }}>
            <p className="plai-error">Handy n’est pas trouvé. Montez son disque ou installez-le, puis indiquez son emplacement.</p>
            <p>Emplacements essayés :</p>
            <ul style={{ paddingLeft: '1.5rem' }}>{handy.essais.map((e) => <li key={e}>{e}</li>)}</ul>
          </div>
        ))}
        <label htmlFor="handy-chemin" className="plai-label">Emplacement de Handy</label>
        <input id="handy-chemin" className="plai-input" value={saisie} placeholder={`ex. : ${exempleHandy()}`} aria-describedby="handy-chemin-aide" onChange={(e) => setSaisie(e.target.value)} />
        <p id="handy-chemin-aide" style={aide}>Le fichier de l’application Handy sur votre ordinateur. Il est retenu : vous ne le saisissez qu’une fois.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
          <button type="button" className="plai-btn-ghost" onClick={() => void choisirHandy()}>Choisir Handy…</button>
          <button type="button" className="plai-btn-ghost" onClick={() => void enregistrerChemin()}>Enregistrer ce chemin</button>
        </div>
      </div>}

      {genre === 'epub' && (
        <div className="plai-card" style={{ margin: '1rem 0' }}>
          <h3 style={{ fontSize: 20 }}>Piper (la voix)</h3>
          <p style={aide}>Piper lit le livre à voix haute sur cet ordinateur. Aucun texte ni aucun son ne part sur Internet.</p>
          {piper && !piper.programme && (
            <p role="status" className="plai-error" style={{ margin: '8px 0' }}>Piper n’est pas trouvé. Emplacements essayés : {piper.essais.join(' ; ')}</p>
          )}
          <label htmlFor="piper-programme" className="plai-label">Chemin du programme Piper</label>
          <input id="piper-programme" className="plai-input" value={piperProgramme} placeholder="ex. : /Users/prenom/livractif-piper/venv312/bin/piper" aria-describedby={`piper-programme-aide${erreursPiper.programme ? ' piper-programme-erreur' : ''}`} aria-invalid={erreursPiper.programme ? true : undefined} onChange={(e) => setPiperProgramme(e.target.value)} />
          <p id="piper-programme-aide" style={aide}>Le fichier qui lance Piper sur cet ordinateur. Sans lui, l’atelier ne peut pas fabriquer la voix du livre. Il est retenu : vous ne le saisissez qu’une fois.</p>
          {erreursPiper.programme && <p id="piper-programme-erreur" role="alert" className="plai-error">{erreursPiper.programme}</p>}

          <label htmlFor="piper-modele" className="plai-label" style={{ marginTop: 12 }}>Chemin du modèle de voix (.onnx)</label>
          <input id="piper-modele" className="plai-input" value={piperModele} placeholder="ex. : /Users/prenom/livractif-piper/voix/fr_FR-upmc-medium.onnx" aria-describedby={`piper-modele-aide${erreursPiper.modele ? ' piper-modele-erreur' : ''}`} aria-invalid={erreursPiper.modele ? true : undefined} onChange={(e) => setPiperModele(e.target.value)} />
          <p id="piper-modele-aide" style={aide}>Le fichier de la voix (extension .onnx). Il décide de la langue et du timbre. Après un changement, l’écran Voix vous proposera de refaire tout le livre pour qu’il garde une seule voix.</p>
          {erreursPiper.modele && <p id="piper-modele-erreur" role="alert" className="plai-error">{erreursPiper.modele}</p>}

          <label htmlFor="piper-locuteur" className="plai-label" style={{ marginTop: 12 }}>Locuteur (0 = Jessica, 1 = Pierre)</label>
          <input id="piper-locuteur" type="number" min={0} step={1} className="plai-input" value={piperLocuteur} placeholder="ex. : 0" aria-describedby={`piper-locuteur-aide${erreursPiper.locuteur ? ' piper-locuteur-erreur' : ''}`} aria-invalid={erreursPiper.locuteur ? true : undefined} onChange={(e) => setPiperLocuteur(e.target.value)} />
          <p id="piper-locuteur-aide" style={aide}>Le modèle upmc contient deux voix : 0 pour Jessica, 1 pour Pierre. Après un changement, l’écran Voix vous proposera de refaire tout le livre pour qu’il garde une seule voix.</p>
          {erreursPiper.locuteur && <p id="piper-locuteur-erreur" role="alert" className="plai-error">{erreursPiper.locuteur}</p>}

          <button type="button" className="plai-btn" style={{ marginTop: 12 }} onClick={() => void enregistrerPiper()}>Enregistrer</button>
          {piperEnregistre && <p role="status" style={{ marginTop: 8 }}>Réglage de Piper enregistré.</p>}
        </div>
      )}

      <div className="plai-card" style={{ margin: '1rem 0' }}>
        <h3 style={{ fontSize: 20 }}>Livre</h3>
        <label htmlFor="dossier-daisy" className="plai-label">Dossier du livre DAISY</label>
        <input id="dossier-daisy" className="plai-input" readOnly value={dossierChoisi} placeholder="ex. : Firmin_-_Autobiographie_d_un_grignoteur_de_livre" aria-describedby="dossier-daisy-aide" />
        <p id="dossier-daisy-aide" style={aide}>Le dossier qui contient le fichier ncc.html.</p>
        <button type="button" className="plai-btn" style={{ marginTop: 8 }} onClick={() => void ouvrirDaisy()}>Ouvrir un livre DAISY</button>
        <p style={{ ...aide, marginTop: 16 }}>Ou un livre numérique au format EPUB, sans protection (DRM). Le fichier est lu sur cet ordinateur et n’est pas copié dans le projet.</p>
        <button type="button" className="plai-btn" style={{ marginTop: 8 }} onClick={() => void ouvrirEpub()}>Ouvrir un EPUB</button>
        {erreur && <p role="alert" className="plai-error" style={{ marginTop: 12 }}>{erreur}</p>}
        {enAttente && (
          <div role="status" style={{ marginTop: 12 }}>
            <p>{enAttente.existant.titre} a déjà un projet sur cet ordinateur. Vos transcriptions et corrections sont conservées.</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button type="button" className="plai-btn" onClick={() => void reprendre()}>Reprendre le projet</button>
              <button type="button" className="plai-btn-ghost" onClick={() => setEnAttente(null)}>Annuler</button>
            </div>
          </div>
        )}
      </div>

      {epubChoisi && (
        <section className="plai-card" aria-label="Résumé du livre" style={{ margin: '1rem 0' }}>
          <h3 style={{ fontSize: 20 }}>{epubChoisi.epub.titre}</h3>
          <p>{epubChoisi.epub.auteur || 'Auteur non indiqué'}</p>
          <ul style={{ paddingLeft: '1.5rem', margin: '8px 0' }}>
            <li>{pluriel(retenus.length, 'chapitre', 'chapitres')}</li>
            <li>{pluriel(retenus.reduce((n, c) => n + c.phrases, 0), 'phrase', 'phrases')}</li>
            <li>{pluriel(retenus.reduce((n, c) => n + c.caracteres, 0), 'caractère', 'caractères')}</li>
          </ul>
          {!epubChoisi.existant && (
            <fieldset aria-describedby="chapitres-aide" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, margin: '12px 0' }}>
              <legend style={{ fontWeight: 600, padding: '0 4px' }}>Chapitres à lire à voix haute</legend>
              <p id="chapitres-aide" style={{ ...aide, marginTop: 0 }}>Décochez ce qui ne doit pas être lu : licence, préface, table des matières… Impossible de retirer une partie d’un chapitre : il est lu en entier, notes et numéros de notes compris.</p>
              {epubChoisi.chapitres.map((c) => (
                <label key={c.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 8, fontSize: 16 }}>
                  <input type="checkbox" checked={!epubChoisi.exclus.has(c.id)} onChange={() => basculerChapitre(c.id)} style={{ marginTop: 6 }} />
                  <span>Inclure dans la voix : {c.titre} ({pluriel(c.phrases, 'phrase', 'phrases')})</span>
                </label>
              ))}
              {aucunChapitre && <p role="alert" className="plai-error">Choisissez au moins un chapitre à lire à voix haute.</p>}
            </fieldset>
          )}
          {epubChoisi.epub.avertissements.length > 0 && (
            <>
              <p>À savoir :</p>
              <ul style={{ paddingLeft: '1.5rem' }}>{epubChoisi.epub.avertissements.map((a) => <li key={a}>{a}</li>)}</ul>
            </>
          )}
          {epubChoisi.existant ? (
            <div role="status" style={{ marginTop: 12 }}>
              <p>{epubChoisi.existant.titre} a déjà un projet sur cet ordinateur. Vos relectures et votre voix sont conservées : rien n’est écrasé.</p>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" className="plai-btn" onClick={() => void reprendreEpub()}>Reprendre le projet existant</button>
                <button type="button" className="plai-btn-ghost" onClick={() => setEpubChoisi(null)}>Annuler</button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button type="button" className="plai-btn" onClick={() => void creerProjetEpub()}>Créer le projet</button>
              <button type="button" className="plai-btn-ghost" onClick={() => setEpubChoisi(null)}>Annuler</button>
            </div>
          )}
        </section>
      )}

      {projet && (
        <div className="plai-card" style={{ margin: '1rem 0' }}>
          <p role="status">Livre ouvert : {projet.livre.titre} — {nbPhrases} phrases.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            {projet.kind === 'epub' ? (
              <>
                <button type="button" className="plai-btn" onClick={() => aller('relecture')}>Relire</button>
                <button type="button" className="plai-btn" onClick={() => aller('voix')}>Voix</button>
              </>
            ) : (
              <>
                <button type="button" className="plai-btn" disabled={!handy?.chemin} onClick={() => aller('transcription')}>Transcrire</button>
                <button type="button" className="plai-btn" onClick={() => aller('relecture')}>Relire</button>
              </>
            )}
            <button type="button" className="plai-btn" onClick={() => aller('export')}>Exporter</button>
          </div>
          {projet.kind !== 'epub' && !handy?.chemin && <p style={aide}>Handy manque : indiquez son emplacement ci-dessus pour transcrire. Vous pouvez déjà relire un projet existant.</p>}
        </div>
      )}
    </section>
  )
}
