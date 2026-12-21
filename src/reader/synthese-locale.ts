// Le son des notes : voix de synthèse de l'appareil et enregistrements de l'élève. Seules les voix locales sont utilisées : rien ne sort de l'appareil.
import { useEffect, useState } from 'react'

/** Certains navigateurs Android écrivent « fr_FR ». */
const langue = (l: string) => l.replace('_', '-')

/** Voix française installée sur l'appareil : fr-BE de préférence, puis fr-FR. */
export function voixLocale(voix: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const francaises = voix.filter((v) => v.localService === true && langue(v.lang).toLowerCase().startsWith('fr'))
  const en = (code: string) => francaises.find((v) => langue(v.lang).toLowerCase() === code)
  return en('fr-be') ?? en('fr-fr') ?? francaises[0]
}

const choisir = () => (globalThis.speechSynthesis ? voixLocale(speechSynthesis.getVoices()) : undefined)

/** Les voix arrivent parfois après l'affichage : suit l'événement « voiceschanged ». */
export function useVoixLocale(): SpeechSynthesisVoice | undefined {
  const [voix, setVoix] = useState(choisir)
  useEffect(() => {
    const moteur = globalThis.speechSynthesis
    if (!moteur) return
    const maj = () => setVoix(choisir())
    maj()
    moteur.addEventListener('voiceschanged', maj)
    return () => moteur.removeEventListener('voiceschanged', maj)
  }, [])
  return voix
}

export function dire(texte: string, voix: SpeechSynthesisVoice): void {
  taire()
  const enonce = new SpeechSynthesisUtterance(texte)
  enonce.voice = voix
  enonce.lang = langue(voix.lang)
  speechSynthesis.speak(enonce)
}

/** Arrête l'enregistrement lancé par `jouer` et libère son adresse. */
let arreterVoix: (() => void) | undefined

/** Fait entendre un enregistrement de l'élève. */
export function jouer(voix: Blob, onEchec: () => void): void {
  taire()
  const adresse = URL.createObjectURL(voix)
  const audio = new Audio(adresse)
  const arreter = () => {
    if (arreterVoix !== arreter) return
    arreterVoix = undefined
    audio.pause()
    URL.revokeObjectURL(adresse)
  }
  arreterVoix = arreter
  audio.onended = arreter
  audio.play().catch(() => {
    // Arrêté entre-temps : la promesse est rejetée aussi, ce n'est pas un échec.
    if (arreterVoix !== arreter) return
    arreter()
    onEchec()
  })
}

/** Fait taire tout ce qui lit une note. `sauf` : le lecteur audio que l'élève vient de lancer. */
export function taire(sauf?: EventTarget): void {
  globalThis.speechSynthesis?.cancel()
  arreterVoix?.()
  globalThis.document?.querySelectorAll('audio').forEach((a) => {
    if (a !== sauf) a.pause()
  })
}
