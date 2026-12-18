import { fileURLToPath } from 'node:url'

// Chemins absolus via import.meta.url : évite que Tailwind ne trouve aucun fichier selon le dossier de lancement.
const racine = fileURLToPath(new URL('.', import.meta.url))

export default {
  content: [`${racine}renderer/index.html`, `${racine}renderer/**/*.{ts,tsx}`],
  theme: {
    extend: {
      colors: { teal: { plai: '#0f6e56' }, orange: { plai: '#f97316' } },
      fontFamily: { texte: ['"DM Sans"', 'sans-serif'], titre: ['"DM Serif Display"', 'serif'] },
    },
  },
  plugins: [],
}
