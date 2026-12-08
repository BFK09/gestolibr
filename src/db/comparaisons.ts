import { db } from './base'
import { beneficePeriode } from './depenses'
import { resumePeriode } from './statistiques'

// Les chiffres qu'on compare d'une période à l'autre.
export interface Chiffres { chiffreAffaires: number; marge: number; beneficeNet: number; tickets: number; panierMoyen: number }

export async function chiffres(debut: Date, fin: Date): Promise<Chiffres> {
  const [r, b] = await Promise.all([resumePeriode(debut.toISOString(), fin.toISOString()), beneficePeriode(debut.toISOString(), fin.toISOString())])
  return { chiffreAffaires: r.chiffreAffaires, marge: r.marge, beneficeNet: b.beneficeNet, tickets: r.tickets, panierMoyen: r.panierMoyen }
}

// Recule une date de n jours ou de n mois (le 31 devient le dernier jour d'un mois plus court).
function reculer(d: Date, jours: number, mois = 0) {
  const x = new Date(d)
  if (mois) {
    const jour = x.getDate()
    x.setDate(1); x.setMonth(x.getMonth() - mois)
    x.setDate(Math.min(jour, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()))
  }
  x.setDate(x.getDate() - jours)
  return x
}

export interface Reference { libelle: string; chiffres: Chiffres }

// Pour être juste, on compare « au même moment » : aujourd'hui jusqu'à maintenant contre hier
// jusqu'à la même heure, le mois en cours jusqu'à aujourd'hui contre le mois passé jusqu'au même jour.
export async function references(periode: 'jour' | 'semaine' | 'mois', debut: Date, maintenant = new Date()): Promise<Reference[]> {
  // Une période d'avant la toute première vente n'apprend rien (tout y vaut 0) : on ne l'affiche pas.
  const premiere = (await db.ventes.orderBy('date').first())?.date
  const fenetres: [string, number, number][] =
    periode === 'jour' ? [['hier', 1, 0], [`${maintenant.toLocaleDateString('fr-FR', { weekday: 'long' })} passé`, 7, 0]]
      : periode === 'semaine' ? [['7 jours d\'avant', 7, 0]]
        : [['mois passé', 0, 1]]
  const utiles = fenetres.filter(([, j, m]) => premiere && reculer(maintenant, j, m).toISOString() > premiere)
  return Promise.all(utiles.map(async ([libelle, j, m]) => ({ libelle, chiffres: await chiffres(reculer(debut, j, m), reculer(maintenant, j, m)) })))
}

// La phrase qui explique la comparaison, sous les tuiles.
export const EXPLICATIONS = {
  jour: "Comparé à hier et au même jour de la semaine passée, jusqu'à la même heure.",
  semaine: "Comparé aux 7 jours d'avant, jusqu'à la même heure.",
  mois: "Comparé au mois passé, du 1er jusqu'au même jour.",
}

// ---------- La rentrée scolaire ----------

export const RENTREE_PAR_DEFAUT = { debut: '08-15', fin: '10-15' } // MM-JJ

// Bornes de la rentrée d'une année : [début, lendemain de la fin[. Si la fin tombe avant le début
// dans le calendrier (rentrée à cheval sur deux années), elle est l'année suivante.
export function bornesRentree(annee: number, debut: string, fin: string): [Date, Date] {
  const [md, jd] = debut.split('-').map(Number)
  const [mf, jf] = fin.split('-').map(Number)
  const d = new Date(annee, md - 1, jd)
  const f = new Date(fin < debut ? annee + 1 : annee, mf - 1, jf + 1)
  return [d, f]
}

// La rentrée en cours (ou null si on n'est pas en période de rentrée).
export function rentreeEnCours(debut: string, fin: string, maintenant = new Date()) {
  for (const annee of [maintenant.getFullYear(), maintenant.getFullYear() - 1]) {
    const [d, f] = bornesRentree(annee, debut, fin)
    if (maintenant >= d && maintenant < f) return { annee, debut: d, fin: f }
  }
  return null
}

export interface BilanRentree {
  annee: number
  jour: number // jour de la rentrée (1 = premier jour)
  dureeJours: number
  cetteAnnee: Chiffres
  anPasse: Chiffres | null // null si l'application n'a aucune vente de la rentrée passée
  anPasseTotalSaisi: number | null // chiffre d'affaires de toute la rentrée passée, saisi à la main
  parJour: { jour: Date; cetteAnnee: number; anPasse: number }[] // les 7 derniers jours
  meilleurs: { designation: string; quantite: number; montant: number }[]
}

// Rentrée de cette année jusqu'à maintenant, contre la rentrée passée au même stade.
export async function bilanRentree(annee: number, debut: string, fin: string, manuel: Record<string, number> = {}, maintenant = new Date()): Promise<BilanRentree> {
  const [d, f] = bornesRentree(annee, debut, fin)
  const [dp] = bornesRentree(annee - 1, debut, fin)
  const decalage = (x: Date) => { const y = new Date(x); y.setFullYear(y.getFullYear() - 1); return y }
  const jour = Math.floor((maintenant.getTime() - d.getTime()) / 86_400_000) + 1
  const [cetteAnnee, anPasse, r] = await Promise.all([chiffres(d, maintenant), chiffres(dp, decalage(maintenant)), resumePeriode(d.toISOString(), maintenant.toISOString())])
  const ventesAnPasse = await db.ventes.where('date').between(dp.toISOString(), bornesRentree(annee - 1, debut, fin)[1].toISOString()).count()

  const parJour: BilanRentree['parJour'] = []
  for (let i = Math.min(6, jour - 1); i >= 0; i--) {
    const j = new Date(maintenant); j.setHours(0, 0, 0, 0); j.setDate(j.getDate() - i)
    const lendemain = new Date(j); lendemain.setDate(j.getDate() + 1)
    const ventes = await db.ventes.where('date').between(j.toISOString(), lendemain.toISOString(), true, false).toArray()
    const avant = await db.ventes.where('date').between(decalage(j).toISOString(), decalage(lendemain).toISOString(), true, false).toArray()
    parJour.push({ jour: j, cetteAnnee: ventes.reduce((s, v) => s + v.total, 0), anPasse: avant.reduce((s, v) => s + v.total, 0) })
  }
  return {
    annee,
    jour,
    dureeJours: Math.round((f.getTime() - d.getTime()) / 86_400_000),
    cetteAnnee,
    anPasse: ventesAnPasse ? anPasse : null,
    anPasseTotalSaisi: manuel[String(annee - 1)] ?? null,
    parJour,
    meilleurs: r.meilleurs,
  }
}
