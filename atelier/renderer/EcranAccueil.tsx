import { useCallback, useEffect, useState } from 'react'
import { assemblerLivre, type ProjetDaisy } from '../../src/core/assemblage'
import { lireDaisyAudio, type DaisyAudio } from '../../src/core/daisy-audio'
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

const exempleHandy = () =>
  /windows/i.test(navigator.userAgent) ? 'C:\\Users\\vous\\AppData\\Local\\Handy\\handy.exe' : '/Applications/Handy.app/Contents/MacOS/handy'

export function EcranAccueil() {
  const { api, projet, aller, ouvrirProjet } = useAtelier()
  const [handy, setHandy] = useState<EtatHandy | null>(null)
  const [saisie, setSaisie] = useState('')
  const [dossierChoisi, setDossierChoisi] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enAttente, setEnAttente] = useState<EnAttente | null>(null)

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
    const dossier = await api.choisirDossier('Dossier du livre DAISY')
    if (!dossier) return
    setDossierChoisi(dossier)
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

  const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const
  const nbPhrases = projet ? projet.livre.chapitres.reduce((n, c) => n + c.phrases.length, 0) : 0

  return (
    <section className="plai-container" style={{ padding: '1.5rem', maxWidth: 760 }}>
      <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 28 }}>Préparer un livre</h2>

      <div className="plai-card" style={{ margin: '1rem 0' }}>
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
      </div>

      <div className="plai-card" style={{ margin: '1rem 0' }}>
        <h3 style={{ fontSize: 20 }}>Livre</h3>
        <label htmlFor="dossier-daisy" className="plai-label">Dossier du livre DAISY</label>
        <input id="dossier-daisy" className="plai-input" readOnly value={dossierChoisi} placeholder="ex. : Firmin_-_Autobiographie_d_un_grignoteur_de_livre" aria-describedby="dossier-daisy-aide" />
        <p id="dossier-daisy-aide" style={aide}>Le dossier qui contient le fichier ncc.html.</p>
        <button type="button" className="plai-btn" style={{ marginTop: 8 }} onClick={() => void ouvrirDaisy()}>Ouvrir un livre DAISY</button>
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

      {projet && (
        <div className="plai-card" style={{ margin: '1rem 0' }}>
          <p role="status">Livre ouvert : {projet.livre.titre} — {nbPhrases} phrases.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            <button type="button" className="plai-btn" disabled={!handy?.chemin} onClick={() => aller('transcription')}>Transcrire</button>
            <button type="button" className="plai-btn" onClick={() => aller('relecture')}>Relire</button>
            <button type="button" className="plai-btn" onClick={() => aller('export')}>Exporter</button>
          </div>
          {!handy?.chemin && <p style={aide}>Handy manque : indiquez son emplacement ci-dessus pour transcrire. Vous pouvez déjà relire un projet existant.</p>}
        </div>
      )}
    </section>
  )
}
