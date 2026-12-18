// Mini DAISY 2.02 « audio seul » (audioNCC) en mémoire, façon Firmin : un seul <par> par .smil
// contenant plusieurs <audio>, ids phrase_000001 répétés d'un .smil à l'autre, un .mp3 partagé.
import { sourceDe } from './mini-daisy'
export { sourceDe }

export interface OptionsMiniAudio {
  multimediaType?: string
  clipNul?: boolean
}

const latin1 = (s: string) => new Uint8Array(Buffer.from(s, 'latin1'))

export function fichiersMiniAudio(o: OptionsMiniAudio = {}): Map<string, Uint8Array> {
  const ncc = `<?xml version="1.0" encoding="iso-8859-1"?><html xmlns="http://www.w3.org/1999/xhtml" lang="fr"><head><title>Mini audio</title>
<meta name="dc:title" content="Mini audio" /><meta name="dc:creator" content="Auteur" />
<meta name="dc:identifier" content="FR-MINI-AUDIO-1" /><meta name="dc:publisher" content="Éditions Voix" />
<meta name="ncc:narrator" content="Michèle Thomas" />
<meta name="ncc:multimediaType" content="${o.multimediaType ?? 'audioNCC'}" /></head><body>
<h1 id="n1"><a href="ptk000001.smil#phrase_000001">Un</a></h1>
<h1 id="n2"><a href="ptk000002.smil#phrase_000001">Deux</a></h1>
<h2 id="n2b"><a href="ptk000002.smil#phrase_000001">Deux bis</a></h2>
<h1 id="n3"><a href="ptk000003.smil#phrase_000001">Trois</a></h1>
</body></html>`
  const clip = (mp3: string, b: string, e: string) => `<audio src="${mp3}" clip-begin="npt=${b}s" clip-end="npt=${e}s" id="a"/>`
  const smil = (titre: string, audios: string) =>
    `<?xml version="1.0" encoding="iso-8859-1"?><!DOCTYPE smil PUBLIC "-//W3C//DTD SMIL 1.0//EN" "SMIL10.dtd"><smil><head><meta name="dc:title" content="${titre}"/></head><body><seq><par endsync="last" id="phrase_000001"><text src="ptk.html#t" id="x"/><seq>${audios}</seq></par></seq></body></smil>`

  const s1 = smil('Un', clip('a000001.mp3', '0.000', '1.500') + clip('a000001.mp3', '1.500', '4.000'))
  const s2 = smil(
    'Deux',
    clip('a000002.mp3', '0.000', '2.000') + clip('a000002.mp3', '2.000', '3.500') + clip('a000002.mp3', '3.500', '7.000') + clip('a000002.mp3', '7.000', '9.250'),
  )
  const s3 = smil('Trois', clip('a000002.mp3', '9.250', '12.000') + (o.clipNul ? clip('a000002.mp3', '12.000', '12.000') : ''))

  const m = new Map<string, Uint8Array>()
  m.set('ncc.html', latin1(ncc))
  m.set('ptk000001.smil', latin1(s1))
  m.set('ptk000002.smil', latin1(s2))
  m.set('ptk000003.smil', latin1(s3))
  m.set('a000001.mp3', new Uint8Array([1, 2, 3]))
  m.set('a000002.mp3', new Uint8Array([4, 5, 6]))
  return m
}
