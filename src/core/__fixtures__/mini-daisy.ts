// Mini DAISY 2.02 « texte intégral » en mémoire, pour les tests.
import type { SourceDaisy } from '../daisy-texte'

const enc = (s: string, latin1 = false) => (latin1 ? new Uint8Array(Buffer.from(s, 'latin1')) : new TextEncoder().encode(s))

export interface OptionsMini {
  multimediaType?: string
  latin1?: boolean
}

export function fichiersMini(o: OptionsMini = {}): Map<string, Uint8Array> {
  const l1 = !!o.latin1
  const ncc = `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" lang="fr"><head><title>Mini</title>
<meta name="dc:title" content="Mini" /><meta name="dc:creator" content="Auteur" />
<meta name="dc:identifier" content="FR-MINI-1" /><meta name="dc:publisher" content="Éd." />
<meta name="ncc:narrator" content="Manon, HQ 22k, French, Acapela-cloud TTS" />
<meta name="ncc:multimediaType" content="${o.multimediaType ?? 'audioFullText'}" /></head><body>
<h1 id="n1"><a href="c1.smil#par_c1_0">Chapitre 1</a></h1>
<span class="page-normal" id="pg1"><a href="c1.smil#par_c1_1">1</a></span>
<h1 id="n2"><a href="c2.smil#par_c2_0">Chapitre 2</a></h1>
</body></html>`
  const smil = (k: string, pars: string) =>
    `<?xml version="1.0" encoding="${l1 ? 'iso-8859-1' : 'UTF-8'}"?><!DOCTYPE smil PUBLIC "-//W3C//DTD SMIL 1.0//EN" "SMIL10.dtd"><smil><head><meta name="dc:title" content="Mini"/></head><body><seq>${pars}</seq></body></smil>`
  const par = (id: string, texte: string, audios: [string, string][]) =>
    `<par endsync="last" id="${id}"><text src="livre.html#${texte}" id="tts_${id}"/><seq>${audios
      .map(([b, e], i) => `<audio src="${id.startsWith('par_c1') ? 'c1.mp3' : 'c2.mp3'}" clip-begin="npt=${b}s" clip-end="npt=${e}s" id="a_${id}_${i}"/>`)
      .join('')}</seq></par>`
  const c1 = smil(
    'c1',
    par('par_c1_0', 't1', [['0.050000', '1.363000']]) +
      par('par_c1_1', 's1', [['1.363000', '4.892000']]) +
      par('par_c1_2', 's2', [['4.892000', '8.132000']]) +
      par('par_c1_3', 's4', [['8.132000', '9.000000'], ['9.000000', '10.000000']]),
  )
  const c2 = smil('c2', par('par_c2_0', 't2', [['0.000000', '1.200000']]) + par('par_c2_1', 's3', [['1.200000', '5.000000']]))
  const html = `<?xml version="1.0" encoding="${l1 ? 'iso-8859-1' : 'UTF-8'}"?><html xmlns="http://www.w3.org/1999/xhtml"><head><meta http-equiv="content-type" content="text/html; charset=${l1 ? 'iso-8859-1' : 'UTF-8'}" /></head><body>
<h1 id="t1">Chapitre 1</h1><p id="p1"><span class="sentence" id="s1">On était presque en décembre.</span> <span class="sentence" id="s2">Il l’avait vu les deux fois ${l1 ? 'cet été' : '.'}</span></p>
<p id="p2"><span class="sentence" id="s4">Un autre paragraphe.</span></p>
<h1 id="t2">Chapitre 2</h1><p id="p3"><span class="sentence" id="s3">Pour tous les enfants, à qui nous conﬁons l’avenir.</span></p></body></html>`
  const m = new Map<string, Uint8Array>()
  m.set('ncc.html', enc(ncc))
  m.set('c1.smil', enc(c1, l1))
  m.set('c2.smil', enc(c2, l1))
  // En latin1, l'apostrophe typographique et la ligature n'existent pas : on les remplace avant d'encoder.
  m.set('livre.html', enc(l1 ? html.replace(/’/g, "'").replace(/ﬁ/g, 'fi').replace('fois cet été', 'fois cet été.') : html, l1))
  m.set('c1.mp3', new Uint8Array([1, 2, 3]))
  m.set('c2.mp3', new Uint8Array([4, 5, 6]))
  return m
}

export function sourceDe(fichiers: Map<string, Uint8Array>, absents: string[] = []): SourceDaisy {
  return {
    async lire(chemin) {
      const f = fichiers.get(chemin)
      if (!f) throw new Error(`fichier absent : ${chemin}`)
      return f
    },
    async existe(chemin) {
      return fichiers.has(chemin) && !absents.includes(chemin)
    },
  }
}
