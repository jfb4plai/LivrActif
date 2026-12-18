import { useState } from 'react'
import { Feuille } from './Feuille'
import { AIDE, NOMS_SYSTEMES, detecterSysteme, type Systeme } from './aide-appareil'

export function PanneauAideAppareil({ systemeInitial, onFermer }: { systemeInitial?: Systeme; onFermer(): void }) {
  const [systeme, setSysteme] = useState<Systeme>(() => systemeInitial ?? detecterSysteme(navigator))
  const aide = { color: 'var(--text2)', fontSize: 16, marginTop: 4 } as const

  return (
    <Feuille titre="Aide de l’appareil" onFermer={onFermer} hauteur="75vh">
      <p style={{ marginBottom: '1rem' }}>
        Votre téléphone ou votre ordinateur sait lire l’écran à voix haute, agrandir et mieux contraster. LivrActif ne peut pas les allumer à votre place : voici comment faire.
      </p>
      <div style={{ marginBottom: '1.25rem' }}>
        <label htmlFor="aide-systeme" className="plai-label">Mon appareil</label>
        <select id="aide-systeme" className="plai-input" value={systeme} aria-describedby="aide-systeme-aide" onChange={(e) => setSysteme(e.target.value as Systeme)}>
          {(Object.keys(NOMS_SYSTEMES) as Systeme[]).map((s) => <option key={s} value={s}>{NOMS_SYSTEMES[s]}</option>)}
        </select>
        <p id="aide-systeme-aide" style={aide}>Choisissez votre appareil si la détection automatique se trompe : les étapes changent d’un appareil à l’autre.</p>
      </div>
      {AIDE[systeme].map((section) => (
        <section key={section.titre} style={{ marginBottom: '1.25rem' }}>
          <h3 style={{ fontSize: 18, marginBottom: 6 }}>{section.titre}</h3>
          <ol style={{ paddingLeft: '1.75rem', listStyleType: 'decimal' }}>
            {section.etapes.map((e) => <li key={e} style={{ marginBottom: 6 }}>{e}</li>)}
          </ol>
        </section>
      ))}
      <p style={aide}>
        Les noms des menus peuvent changer selon la version et la marque. Si vous ne trouvez pas un menu, cherchez le mot « Accessibilité » dans les réglages de votre appareil. Ces étapes n’ont pas été vérifiées sur tous les appareils.
      </p>
    </Feuille>
  )
}
