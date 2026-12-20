import { describe, expect, it } from 'vitest'
import { nombreEnMotsBelge, nombresALaBelge } from './nombres-belges'

describe('nombreEnMotsBelge', () => {
  it.each([
    [0, 'zéro'], [1, 'un'], [16, 'seize'], [17, 'dix-sept'], [21, 'vingt et un'], [22, 'vingt-deux'], [31, 'trente et un'], [61, 'soixante et un'], [69, 'soixante-neuf'],
    [70, 'septante'], [71, 'septante et un'], [72, 'septante-deux'], [79, 'septante-neuf'],
    [80, 'quatre-vingts'], [81, 'quatre-vingt-un'], [89, 'quatre-vingt-neuf'],
    [90, 'nonante'], [91, 'nonante et un'], [92, 'nonante-deux'], [99, 'nonante-neuf'],
    [100, 'cent'], [101, 'cent un'], [170, 'cent septante'], [171, 'cent septante et un'], [175, 'cent septante-cinq'],
    [180, 'cent quatre-vingts'], [190, 'cent nonante'], [191, 'cent nonante et un'], [199, 'cent nonante-neuf'],
    [200, 'deux cents'], [205, 'deux cent cinq'], [271, 'deux cent septante et un'], [280, 'deux cent quatre-vingts'], [900, 'neuf cents'],
    [1000, 'mille'], [1971, 'mille neuf cent septante et un'], [1975, 'mille neuf cent septante-cinq'],
    [2000, 'deux mille'], [2090, 'deux mille nonante'], [2091, 'deux mille nonante et un'],
    [17075, 'dix-sept mille septante-cinq'], [70000, 'septante mille'], [71000, 'septante et un mille'], [80075, 'quatre-vingt mille septante-cinq'],
    [90000, 'nonante mille'], [200000, 'deux cent mille'], [200070, 'deux cent mille septante'], [999999, 'neuf cent nonante-neuf mille neuf cent nonante-neuf'],
  ])('%i -> %s', (n, mots) => {
    expect(nombreEnMotsBelge(n)).toBe(mots)
  })
})

describe('nombreEnMotsBelge 0 à 1000', () => {
  it('aucun nombre ne contient « soixante-dix », « quatre-vingt-dix », ni de chiffre', () => {
    for (let n = 0; n <= 1000; n++) {
      const m = nombreEnMotsBelge(n)
      expect(m, String(n)).toMatch(/^[a-zéè -]+$/)
      expect(m, String(n)).not.toMatch(/soixante-dix|soixante et onze|quatre-vingt-dix|quatre-vingt-onze/)
    }
  })
})

describe('nombresALaBelge', () => {
  it('convertit seulement les nombres finissant par 70-79 ou 90-99', () => {
    expect(nombresALaBelge('Il avait 99 ans en 1975.')).toBe('Il avait nonante-neuf ans en mille neuf cent septante-cinq.')
    expect(nombresALaBelge('80 élèves, 1980, 81, 12, 100')).toBe('80 élèves, 1980, 81, 12, 100')
  })
  it('laisse décimaux, ordinaux, collés aux lettres, zéros de tête', () => {
    expect(nombresALaBelge('3,75 et 70.5 et 90,5')).toBe('3,75 et 70.5 et 90,5')
    expect(nombresALaBelge('le 70e, le 90ème, 1er, 70km, A70, 070')).toBe('le 70e, le 90ème, 1er, 70km, A70, 070')
  })
  it('groupe de milliers avec espaces normaux, insécables ou fins : un seul nombre', () => {
    expect(nombresALaBelge('en 1 975, et 12\u00A0090 et 1\u202F071')).toBe('en mille neuf cent septante-cinq, et douze mille nonante et mille septante et un')
  })
  it('pourcentage, monnaie, ponctuation', () => {
    expect(nombresALaBelge('90 % pour 70 €, vers 91.')).toBe('nonante % pour septante €, vers nonante et un.')
  })
  it('nombres de un million ou plus : inchangés', () => {
    expect(nombresALaBelge('1000075 et 12 345 678')).toBe('1000075 et 12 345 678')
  })
})
