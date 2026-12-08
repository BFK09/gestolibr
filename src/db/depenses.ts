import { db, nouvelId } from './base'
import { resumePeriode } from './statistiques'
import type { Depense } from './types'

// Midi du jour choisi (AAAA-MM-JJ), en ISO : la dépense reste dans le bon jour quel que soit le fuseau.
export const dateDepense = (jour: string) => new Date(jour + 'T12:00:00').toISOString()

export async function enregistrerDepense(d: Omit<Depense, 'id'> & { id?: string }) {
  if (!Number.isInteger(d.montant) || d.montant <= 0) throw new Error('Le montant doit être un nombre entier plus grand que 0.')
  if (!d.categorieId) throw new Error('Choisis une catégorie.')
  const depense: Depense = { ...d, id: d.id ?? nouvelId(), note: d.note?.trim() || undefined }
  await db.depenses.put(depense)
  return depense
}

// Dépenses de la période [debut, fin[, les plus récentes d'abord.
export async function depensesPeriode(debut: string, fin: string) {
  const liste = await db.depenses.where('date').between(debut, fin, true, false).toArray()
  return liste.sort((a, b) => b.date.localeCompare(a.date))
}

// Valeur des pertes et de la casse de la période, au coût moyen d'achat de l'article
// (le même calcul que l'écran Stock > Pertes).
export async function pertesPeriode(debut: string, fin: string) {
  const pertes = await db.mouvementsStock.where('date').between(debut, fin, true, false).filter((m) => m.type === 'perte').toArray()
  const articles = new Map((await db.articles.toArray()).map((a) => [a.id, a]))
  const lignes = pertes.map((m) => {
    const a = articles.get(m.articleId)
    return { date: m.date, code: a?.code ?? '', designation: a?.designation ?? '?', quantite: -m.quantite, motif: m.motif ?? '', valeur: -m.quantite * (a?.coutMoyen ?? 0) }
  }).sort((a, b) => a.date.localeCompare(b.date))
  return { lignes, total: lignes.reduce((s, l) => s + l.valeur, 0) }
}

export interface Benefice {
  chiffreAffaires: number
  marge: number
  pertes: number
  depenses: number
  parCategorie: { id: string; nom: string; montant: number }[]
  beneficeNet: number // marge − pertes − dépenses
}

// Le bénéfice net d'une période : ce qui reste vraiment après la marchandise, la casse et les frais.
export async function beneficePeriode(debut: string, fin: string): Promise<Benefice> {
  const [resume, depenses, pertes, categories] = await Promise.all([
    resumePeriode(debut, fin), depensesPeriode(debut, fin), pertesPeriode(debut, fin), db.categoriesDepenses.toArray(),
  ])
  const noms = new Map(categories.map((c) => [c.id, c.nom]))
  const parCat = new Map<string, number>()
  for (const d of depenses) parCat.set(d.categorieId, (parCat.get(d.categorieId) ?? 0) + d.montant)
  const parCategorie = [...parCat].map(([id, montant]) => ({ id, nom: noms.get(id) ?? '—', montant })).sort((a, b) => b.montant - a.montant)
  const totalDepenses = depenses.reduce((s, d) => s + d.montant, 0)
  return {
    chiffreAffaires: resume.chiffreAffaires,
    marge: resume.marge,
    pertes: pertes.total,
    depenses: totalDepenses,
    parCategorie,
    beneficeNet: resume.marge - pertes.total - totalDepenses,
  }
}

// Bornes d'un mois (annee, mois de 0 à 11) en ISO : [1er du mois, 1er du mois suivant[.
export function bornesMois(annee: number, mois: number): [string, string] {
  return [new Date(annee, mois, 1).toISOString(), new Date(annee, mois + 1, 1).toISOString()]
}

// Les dépenses fixes (loyer, salaires…) du mois d'avant, à recopier sur le mois choisi.
// Chacune garde son jour du mois (le 31 devient le dernier jour si le mois est plus court).
export async function propositionsMoisPasse(annee: number, mois: number) {
  const fixes = new Set((await db.categoriesDepenses.filter((c) => c.fixe).toArray()).map((c) => c.id))
  const avant = await depensesPeriode(...bornesMois(annee, mois - 1))
  const deja = new Set((await depensesPeriode(...bornesMois(annee, mois))).map((d) => d.categorieId))
  const dernierJour = new Date(annee, mois + 1, 0).getDate()
  return avant.filter((d) => fixes.has(d.categorieId)).reverse().map((d) => {
    const jour = Math.min(new Date(d.date).getDate(), dernierJour)
    const date = new Date(annee, mois, jour, 12).toISOString()
    return { ...d, id: nouvelId(), date, dejaSaisie: deja.has(d.categorieId) }
  })
}
