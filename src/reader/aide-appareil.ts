// Aide à activer les aides de l'appareil (lecteur d'écran, grossissement, texte plus lisible).
// Une page web ne peut ni lancer un lecteur d'écran ni ouvrir les réglages du système : on guide, étape par étape.
// Les noms de menus varient selon la version et la marque ; les étapes ne sont pas vérifiées sur tous les appareils.

export type Systeme = 'ios' | 'android' | 'mac' | 'windows' | 'autre'

export const NOMS_SYSTEMES: Record<Systeme, string> = {
  ios: 'iPhone ou iPad',
  android: 'Téléphone ou tablette Android',
  mac: 'Mac',
  windows: 'Ordinateur Windows',
  autre: 'Autre appareil',
}

export function detecterSysteme(nav: { userAgent: string; maxTouchPoints?: number }): Systeme {
  const ua = nav.userAgent.toLowerCase()
  if (/iphone|ipad|ipod/.test(ua)) return 'ios'
  if (/android/.test(ua)) return 'android'
  // Un iPad en « mode bureau » se présente comme un Mac, mais il a un écran tactile.
  if (/macintosh|mac os x/.test(ua)) return (nav.maxTouchPoints ?? 0) > 1 ? 'ios' : 'mac'
  if (/windows/.test(ua)) return 'windows'
  return 'autre'
}

export interface SectionAide {
  titre: string
  etapes: string[]
}

export const AIDE: Record<Systeme, SectionAide[]> = {
  ios: [
    {
      titre: 'Lecteur d’écran VoiceOver (il lit à voix haute ce que tu touches)',
      etapes: [
        'Ouvre Réglages sur l’iPhone ou l’iPad.',
        'Touche Accessibilité, puis VoiceOver.',
        'Active VoiceOver. Avec VoiceOver, un toucher sélectionne un élément et un double toucher l’active.',
      ],
    },
    {
      titre: 'Raccourci pour l’allumer ou l’éteindre vite',
      etapes: [
        'Dans Réglages, touche Accessibilité, puis Raccourci d’accessibilité.',
        'Coche VoiceOver.',
        'Ensuite, appuie trois fois de suite sur le bouton latéral (ou sur le bouton principal, sur les modèles qui en ont un) pour allumer ou éteindre VoiceOver.',
      ],
    },
    {
      titre: 'Texte plus lisible',
      etapes: [
        'Réglages, Accessibilité, Affichage et taille du texte : active Texte en gras ou Texte plus grand, ou Inverser les couleurs.',
        'Pour agrandir une partie de l’écran : Réglages, Accessibilité, Zoom.',
      ],
    },
  ],
  android: [
    {
      titre: 'Lecteur d’écran TalkBack (il lit à voix haute ce que tu touches)',
      etapes: [
        'Ouvre Paramètres, puis Accessibilité.',
        'Touche TalkBack, puis active Utiliser TalkBack.',
        'Avec TalkBack, un toucher sélectionne un élément et un double toucher l’active.',
      ],
    },
    {
      titre: 'Raccourci pour l’allumer ou l’éteindre vite',
      etapes: [
        'Dans Paramètres, Accessibilité, TalkBack, active le raccourci TalkBack.',
        'Ensuite, maintiens les deux touches de volume enfoncées pendant 3 secondes. Selon la marque du téléphone, le geste peut être différent : regarde ce que propose l’écran du raccourci.',
      ],
    },
    {
      titre: 'Texte plus lisible',
      etapes: [
        'Paramètres, Accessibilité : Taille de la police, Taille d’affichage, Texte à contraste élevé.',
        'Pour agrandir une partie de l’écran : Paramètres, Accessibilité, Agrandissement.',
      ],
    },
  ],
  mac: [
    {
      titre: 'Lecteur d’écran VoiceOver',
      etapes: [
        'Appuie sur Commande (⌘) + F5 pour allumer ou éteindre VoiceOver.',
        'Pour le configurer : Réglages Système, Accessibilité, VoiceOver.',
      ],
    },
    {
      titre: 'Texte plus lisible',
      etapes: ['Réglages Système, Accessibilité, Affichage : taille du curseur, contraste. Zoom : même menu Accessibilité.'],
    },
  ],
  windows: [
    {
      titre: 'Lecteur d’écran Narrateur',
      etapes: [
        'Appuie sur Windows + Ctrl + Entrée pour allumer ou éteindre le Narrateur.',
        'Pour le configurer : Paramètres, Accessibilité, Narrateur.',
      ],
    },
    {
      titre: 'Texte plus lisible',
      etapes: ['Pour agrandir l’écran, appuie sur Windows + le signe plus (+) : la Loupe s’ouvre.', 'Paramètres, Accessibilité, Taille du texte.'],
    },
  ],
  autre: [
    {
      titre: 'Où chercher',
      etapes: [
        'Cherche le mot Accessibilité dans les réglages de ton appareil.',
        'Tu y trouveras un lecteur d’écran (il lit l’écran à voix haute), un grossissement de l’écran et des réglages de texte et de contraste.',
        'Sur certains appareils, un raccourci permet de l’allumer vite (touches de volume, ou plusieurs appuis sur un bouton).',
      ],
    },
  ],
}
