import { describe, expect, it } from 'vitest'
import { contientEntree, lirePrononciation, motsAVerifier, pourLaVoix, romainVersEntier } from './prononciation'

describe('lirePrononciation', () => {
  it('lit deux entrées séparées par ;', () => {
    expect(lirePrononciation('XIVe;quatorzième\nONU;o n u')).toEqual([
      { ecrit: 'XIVe', dit: 'quatorzième' },
      { ecrit: 'ONU', dit: 'o n u' },
    ])
  })
  it('ignore en-tête, lignes vides et écrit vide', () => {
    expect(lirePrononciation('ecrit;dit\r\n\r\n;rien\r\nSNCF;s n c f\r\n')).toEqual([{ ecrit: 'SNCF', dit: 's n c f' }])
  })
  it('gère les guillemets CSV', () => {
    expect(lirePrononciation('"a;b";"dit ""x"""')).toEqual([{ ecrit: 'a;b', dit: 'dit "x"' }])
  })
})

describe('pourLaVoix', () => {
  it('remplace un mot entier', () => {
    expect(pourLaVoix('Louis XIV est né en 1638.', [{ ecrit: 'XIV', dit: 'quatorze' }])).toBe('Louis quatorze est né en 1638.')
  })
  it('ne touche pas Loup avec Lou', () => {
    expect(pourLaVoix('Loup et Lou', [{ ecrit: 'Lou', dit: 'Lou-i' }])).toBe('Loup et Lou-i')
  })
  it('prend . et ( littéralement', () => {
    expect(pourLaVoix('M. Dupont (dir.) a dit', [{ ecrit: 'M.', dit: 'monsieur' }, { ecrit: '(dir.)', dit: 'directeur' }])).toBe(
      'monsieur Dupont directeur a dit',
    )
  })
  it('est sensible à la casse', () => {
    expect(pourLaVoix('XIV xiv', [{ ecrit: 'XIV', dit: 'quatorze' }])).toBe('quatorze xiv')
  })
  it('insère dit littéralement ($&)', () => {
    expect(pourLaVoix('a XIV', [{ ecrit: 'XIV', dit: '$& $1' }])).toBe('a $& $1')
  })
  it('applique les entrées longues d’abord', () => {
    expect(pourLaVoix('XIVe', [{ ecrit: 'XIV', dit: 'quatorze' }, { ecrit: 'XIVe', dit: 'quatorzième' }])).toBe('quatorzième')
  })
  it('ne modifie pas l’entrée', () => {
    const t = 'Louis XIV'
    pourLaVoix(t, [{ ecrit: 'XIV', dit: 'quatorze' }])
    expect(t).toBe('Louis XIV')
  })
})

describe('motsAVerifier', () => {
  it('classe XIVe avant 3 et ignore les mots courants', () => {
    const r = motsAVerifier(['Le XIVe siècle', 'Le XIVe encore', 'Il a 3 chats'])
    const mots = r.map((x) => x.mot)
    expect(mots.indexOf('XIVe')).toBeLessThan(mots.indexOf('3'))
    expect(r.find((x) => x.mot === 'XIVe')).toMatchObject({ occurrences: 2, raison: 'ordinal', exemple: 'Le XIVe siècle' })
    expect(mots).not.toContain('Le')
    expect(mots).not.toContain('Il')
  })
  it('détecte chiffre romain, sigle, majuscules, ordinal arabe, nombres', () => {
    const r = motsAVerifier(['Louis XIV, l’ONU et la SNCF.', 'Le 1er mai, 2e, 3ème.', 'Coût : 12,5 € ou 50 % de 1 000.', 'ATTENTION danger', 'OK'])
    const raison = (m: string) => r.find((x) => x.mot === m)?.raison
    expect(raison('XIV')).toBe('chiffre_romain')
    expect(raison('ONU')).toBe('sigle')
    expect(raison('SNCF')).toBe('sigle')
    expect(raison('1er')).toBe('ordinal')
    expect(raison('2e')).toBe('ordinal')
    expect(raison('3ème')).toBe('ordinal')
    expect(raison('12,5')).toBe('nombre')
    expect(raison('50')).toBe('nombre')
    expect(raison('ATTENTION')).toBe('majuscules')
    expect(raison('OK')).toBe('sigle')
  })
  it('ignore I, V, X seuls et les mots ordinaires', () => {
    const r = motsAVerifier(['I V X Chapitre Il Le'])
    expect(r).toEqual([])
  })
  it('propose Ier, Ve, Xe (une seule lettre romaine avec suffixe) en ordinal', () => {
    const r = motsAVerifier(['Napoléon Ier', 'le Ve siècle', 'Xe siècle'])
    for (const m of ['Ier', 'Ve', 'Xe']) expect(r.find((x) => x.mot === m)?.raison).toBe('ordinal')
  })
  it('limite connue : L, C, D, M seuls + e (Le, De, Ce, Me) ne sont jamais proposés', () => {
    expect(motsAVerifier(['Le chat. De loin. Ce soir. Me voici.'])).toEqual([])
  })
  it('garde 1 000 et 1 000 000 en un seul jeton nombre (espaces, insécable, fine)', () => {
    const r = motsAVerifier(['Il coûte 1 000 €.', 'Soit 1\u00A0000 ou 4\u202F000 et 1 000 000 de fois'])
    const mots = r.map((x) => x.mot)
    expect(mots).not.toContain('000')
    expect(mots).not.toContain('1')
    expect(r.find((x) => x.mot === '1 000')).toMatchObject({ raison: 'nombre', occurrences: 2 })
    expect(r.find((x) => x.mot === '4 000')?.raison).toBe('nombre')
    expect(r.find((x) => x.mot === '1 000 000')?.raison).toBe('nombre')
  })
  it('garde 3,50 € et 12,5 % comme jetons nombre', () => {
    const mots = motsAVerifier(['3,50 € et 12,5 %']).map((x) => x.mot)
    expect(mots).toEqual(expect.arrayContaining(['3,50', '12,5']))
  })
  it('ne modifie pas les textes', () => {
    const t = ['Le XIVe']
    const copie = [...t]
    motsAVerifier(t)
    expect(t).toEqual(copie)
  })
})

describe('contientEntree', () => {
  it('mots entiers, sensible à la casse, comme pourLaVoix', () => {
    expect(contientEntree('Sous Louis XIV, la cour.', 'XIV')).toBe(true)
    expect(contientEntree('Le XIVe siècle.', 'XIV')).toBe(false)
    expect(contientEntree('xiv', 'XIV')).toBe(false)
    expect(contientEntree('a (3.5) b', '3.5')).toBe(true)
    expect(contientEntree('rien', '')).toBe(false)
  })
})

describe('romainVersEntier', () => {
  it.each([['I', 1], ['IV', 4], ['IX', 9], ['XIV', 14], ['XL', 40], ['XC', 90], ['XCIX', 99], ['C', 100], ['CXCIX', 199], ['CLXXXVIII', 188]])('%s = %i', (r, n) => {
    expect(romainVersEntier(r)).toBe(n)
  })
  it.each(['', 'IIII', 'VX', 'IC', 'MI', 'CC', 'CCI', 'iv', 'Xi', 'IIV', 'VV', 'XXXX', 'ABC', 'D'])('%s refusé', (r) => {
    expect(romainVersEntier(r)).toBeNull()
  })
  it('chaque entier de 1 à 199 : aller-retour avec une écriture de référence', () => {
    const ecrire = (n: number) => {
      const t: [number, string][] = [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
      let s = ''
      for (const [v, l] of t) while (n >= v) { s += l; n -= v }
      return s
    }
    for (let n = 1; n <= 199; n++) expect(romainVersEntier(ecrire(n))).toBe(n)
  })
})

describe('pourLaVoix : chiffres romains des titres', () => {
  it.each([
    ['CHAPITRE I. Comment Candide…', 'CHAPITRE 1. Comment Candide…'],
    ['Chapitre XIV', 'Chapitre 14'],
    ['Livre II', 'Livre 2'],
    ['chapitre iv', 'chapitre iv'],
    ['Tome III, partie IV : Acte V, Scène II', 'Tome 3, partie 4 : Acte 5, Scène 2'],
    ['Scene I et Volume X et Section C et Canto XL', 'Scene 1 et Volume 10 et Section 100 et Canto 40'],
    ['SCÈNE II', 'SCÈNE 2'],
    ['Le chapitre\u00A0IX commence', 'Le chapitre\u00A09 commence'],
    ['Chapitre I', 'Chapitre 1'],
    ['Chapitre I\u2019', 'Chapitre 1\u2019'],
  ])('%s', (entree, sortie) => {
    expect(pourLaVoix(entree, [])).toBe(sortie)
  })
  it.each(['Chapitre Iris', 'Livre Il', 'Acte Vous', 'Chapitre IIII', 'Chapitre VX', 'Chapitre IC', 'Chapitre MI', 'Chapitre CC', 'Chapitres I', 'Prochapitre I', 'Chapitre', 'Livre  ', 'Chapitre Xe', 'Chapitre I2', 'Chapitre Ier'])('inchangé : %s', (t) => {
    expect(pourLaVoix(t, [])).toBe(t)
  })
  it('les entrées du dictionnaire gardent la priorité et ne sont pas retraitées', () => {
    expect(pourLaVoix('Chapitre I', [{ ecrit: 'Chapitre I', dit: 'premier chapitre' }])).toBe('premier chapitre')
    expect(pourLaVoix('Chapitre I', [{ ecrit: 'I', dit: 'un' }])).toBe('Chapitre un')
    expect(pourLaVoix('Livre X', [{ ecrit: 'X', dit: 'Chapitre II' }])).toBe('Livre Chapitre II')
    expect(pourLaVoix('Acte X et Livre II', [{ ecrit: 'Acte X', dit: 'Acte V' }])).toBe('Acte V et Livre 2')
  })
  it('ne touche que la voix : le texte d’origine n’est pas modifié', () => {
    const t = 'CHAPITRE I. Comment Candide'
    pourLaVoix(t, [])
    expect(t).toBe('CHAPITRE I. Comment Candide')
  })
  it('motsAVerifier : CHAPITRE reste proposé, I seul jamais ; XIV proposé comme avant', () => {
    const r = motsAVerifier(['CHAPITRE I. Comment', 'Chapitre XIV'])
    expect(r.find((x) => x.mot === 'CHAPITRE')?.raison).toBe('majuscules')
    expect(r.find((x) => x.mot === 'I')).toBeUndefined()
    expect(r.find((x) => x.mot === 'XIV')?.raison).toBe('chiffre_romain')
  })
})

describe('pourLaVoix — nombres à la belge', () => {
  const belge = { nombresBelges: true }
  it('option active : septante, nonante ; texte écrit inchangé', () => {
    const texte = 'Il avait 99 ans en 1975.'
    expect(pourLaVoix(texte, [], belge)).toBe('Il avait nonante-neuf ans en mille neuf cent septante-cinq.')
    expect(texte).toBe('Il avait 99 ans en 1975.')
  })
  it('option absente ou fausse : aucun changement', () => {
    expect(pourLaVoix('Il avait 99 ans.', [])).toBe('Il avait 99 ans.')
    expect(pourLaVoix('Il avait 99 ans.', [], { nombresBelges: false })).toBe('Il avait 99 ans.')
  })
  it('décimaux, ordinaux, collés aux lettres : inchangés', () => {
    expect(pourLaVoix('3,75 € ; 70.5 ; 90ème ; 70e ; 1er ; A90', [], belge)).toBe('3,75 € ; 70.5 ; 90ème ; 70e ; 1er ; A90')
  })
  it('l’entrée du dictionnaire de l’enseignant pour « 90 » l’emporte et n’est pas retraitée', () => {
    expect(pourLaVoix('Il a 90 ans et 91 jours.', [{ ecrit: '90', dit: 'quatre-vingt-dix' }], belge)).toBe('Il a quatre-vingt-dix ans et nonante et un jours.')
    expect(pourLaVoix('Il a 90 ans.', [{ ecrit: '90', dit: '99' }], belge)).toBe('Il a 99 ans.')
  })
  it('« Chapitre XC » : le titre romain passe en 90 puis en nonante', () => {
    expect(pourLaVoix('Chapitre XC', [], belge)).toBe('Chapitre nonante')
  })
})

describe('pourLaVoix — wagon à la belge', () => {
  it('wagon, wagons, wagonnet(s), wagon-lit, wagon-restaurant : « ou » au lieu de « v », casse et pluriel conservés', () => {
    expect(pourLaVoix('Un wagon, des Wagons, WAGON, un wagonnet, deux wagonnets.', [])).toBe('Un ouagon, des Ouagons, OUAGON, un ouagonnet, deux ouagonnets.')
    expect(pourLaVoix('Le wagon-lit et les wagons-lits, le wagon-restaurant.', [])).toBe('Le ouagon-lit et les ouagons-lits, le ouagon-restaurant.')
  })
  it('mot plus long contenant « wagon » : non touché', () => {
    expect(pourLaVoix('Les Wagonland et superwagon.', [])).toBe('Les Wagonland et superwagon.')
  })
  it('l’entrée du dictionnaire pour « wagon » est prioritaire et protégée', () => {
    expect(pourLaVoix('un wagon', [{ ecrit: 'wagon', dit: 'vagon' }])).toBe('un vagon')
  })
})
