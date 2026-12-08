import { db } from './base'
import { chiffres } from './comparaisons'
import { beneficePeriode } from './depenses'
import { debutDuJour, etatDuStock, resumePeriode } from './statistiques'
import { dettesParClient } from './clients'
import { fcfa } from '../outils/format'

// Le bilan à envoyer par WhatsApp : un texte prêt à partir, que le patron envoie lui-même.
// « jour » = aujourd'hui jusqu'à maintenant, comparé à hier à la même heure.
// « semaine » = la semaine passée complète (lundi à dimanche), comparée à celle d'avant.
export type TypeBilan = 'jour' | 'semaine'

// Lundi 0 h de la semaine de la date donnée.
export function debutSemaine(d = new Date()) {
  const x = debutDuJour(d)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}

export function periodeBilan(type: TypeBilan, maintenant = new Date()) {
  if (type === 'jour') {
    const debut = debutDuJour(maintenant)
    const hier = new Date(debut); hier.setDate(hier.getDate() - 1)
    const hierMaintenant = new Date(maintenant); hierMaintenant.setDate(hierMaintenant.getDate() - 1)
    return { debut, fin: maintenant, refDebut: hier, refFin: hierMaintenant }
  }
  const fin = debutSemaine(maintenant)
  const debut = new Date(fin); debut.setDate(debut.getDate() - 7)
  const refDebut = new Date(debut); refDebut.setDate(refDebut.getDate() - 7)
  return { debut, fin, refDebut, refFin: debut }
}

// « ▲ +12 % » ou « ▼ −8 % » par rapport à la période d'avant (rien si elle vaut 0).
function ecart(valeur: number, avant: number) {
  if (avant <= 0) return ''
  const r = (valeur - avant) / avant
  if (r === 0) return ' (=)'
  const pct = r >= 9 ? `× ${Math.round(valeur / avant)}` : `${r > 0 ? '+' : '−'}${Math.abs(Math.round(r * 100))} %`
  return ` (${r > 0 ? '▲' : '▼'} ${pct})`
}

const dateLongue = (d: Date) => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

export async function texteBilan(type: TypeBilan, maintenant = new Date()): Promise<string> {
  const p = periodeBilan(type, maintenant)
  const [debut, fin] = [p.debut.toISOString(), p.fin.toISOString()]
  const [boutique, r, b, ref, stock, dettes, premiere] = await Promise.all([
    db.boutique.get('principale'), resumePeriode(debut, fin), beneficePeriode(debut, fin),
    chiffres(p.refDebut, p.refFin), etatDuStock(), dettesParClient(), db.ventes.orderBy('date').first(),
  ])
  // Pas de comparaison avec une période d'avant la toute première vente.
  const comparer = !!premiere && premiere.date < p.refFin.toISOString()
  const e = (v: number, a: number) => (comparer ? ecart(v, a) : '')
  const nomRef = type === 'jour' ? 'hier à la même heure' : 'la semaine d\'avant'

  const dernierJour = new Date(p.fin); dernierJour.setDate(dernierJour.getDate() - 1)
  const titre = type === 'jour'
    ? `📊 *Bilan du jour* · ${boutique?.nom ?? 'Librairie'}\n${dateLongue(p.debut)}, à ${maintenant.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
    : `📊 *Bilan de la semaine* · ${boutique?.nom ?? 'Librairie'}\ndu ${dateLongue(p.debut)} au ${dateLongue(dernierJour)}`

  const l: string[] = [titre, '']
  l.push(`💰 Ventes : *${fcfa(r.chiffreAffaires)}*${e(r.chiffreAffaires, ref.chiffreAffaires)}`)
  l.push(`🧾 Tickets : ${r.tickets}${e(r.tickets, ref.tickets)} · panier moyen ${fcfa(r.panierMoyen)}`)
  l.push(`📈 Marge : ${fcfa(r.marge)}`)
  if (b.depenses + b.pertes > 0) l.push(`💸 Dépenses et pertes : ${fcfa(b.depenses + b.pertes)}`)
  l.push(`✅ Bénéfice net : *${fcfa(b.beneficeNet)}*${e(b.beneficeNet, ref.beneficeNet)}`)
  if (comparer) l.push(`_Comparé à ${nomRef}._`)

  const modes = r.parMode.filter((m) => m.montant !== 0)
  if (modes.length) {
    l.push('', '*Encaissements*')
    for (const m of modes) l.push(`• ${m.nom} : ${fcfa(m.montant)}`)
  }
  if (r.remboursements > 0) l.push(`• Crédits remboursés : ${fcfa(r.remboursements)}`)

  if (r.meilleurs.length) {
    l.push('', '*Meilleures ventes*')
    r.meilleurs.slice(0, 3).forEach((m, i) => l.push(`${i + 1}. ${m.designation} : ${m.quantite} vendu(s), ${fcfa(m.montant)}`))
  }

  if (stock.alertes.length) {
    l.push('', `⚠️ *À recommander* (${stock.alertes.length})`)
    for (const a of stock.alertes.slice(0, 5)) l.push(`• ${a.designation} : ${a.stock < 0 ? `stock négatif (${a.stock})` : `reste ${a.stock}`}`)
    if (stock.alertes.length > 5) l.push(`… et ${stock.alertes.length - 5} autre(s)`)
  }

  const totalDettes = [...dettes.values()].filter((d) => d > 0).reduce((s, d) => s + d, 0)
  if (totalDettes > 0) l.push('', `📒 Crédits clients encore dus : ${fcfa(totalDettes)}`)

  if (r.tickets === 0 && r.chiffreAffaires === 0) l.splice(2, 0, 'Aucune vente sur cette période.', '')
  l.push('', '_Envoyé depuis GESTOLIBR_')
  return l.join('\n')
}
