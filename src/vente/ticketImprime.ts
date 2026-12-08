import type { Boutique, Client, Encaissement, LigneVente, Vente } from '../db/types'
import { fcfa } from '../outils/format'
import { couper, gaucheDroite, separateur, type Largeur, type LigneImprimee } from '../outils/imprimante'

export interface DonneesTicket {
  boutique?: Boutique
  vente: Vente
  lignes: LigneVente[]
  encaissements: Encaissement[]
  modes: Map<string, string>
  client?: Client
  titre?: string // ANNULATION…, RETOUR…
}

// Le ticket de caisse pour une mini imprimante : 32 caractères de large en 58 mm, 48 en 80 mm.
export function lignesTicket(d: DonneesTicket, largeur: Largeur): LigneImprimee[] {
  const t = (texte: string, plus: Partial<LigneImprimee> = {}) => ({ texte, ...plus })
  const l: LigneImprimee[] = [t((d.boutique?.nom ?? 'Librairie').toUpperCase(), { grand: true, centre: true, gras: true })]
  if (d.boutique?.adresse) l.push(t(d.boutique.adresse, { centre: true }))
  if (d.boutique?.telephone) l.push(t(`Tel. ${d.boutique.telephone}`, { centre: true }))
  l.push(separateur(largeur))
  if (d.titre) l.push(t(d.titre, { gras: true, centre: true }))
  l.push(...gaucheDroite(`Ticket n° ${d.vente.numero}`, new Date(d.vente.date).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }), largeur).map((x) => t(x)))
  if (d.client) l.push(t(`Client : ${d.client.nom}`))
  if (d.vente.vendeurNom) l.push(t(`Servi par : ${d.vente.vendeurNom}`))
  l.push(separateur(largeur))
  for (const x of d.lignes) {
    l.push(...couper(x.designation, largeur).map((y) => t(y)))
    l.push(...gaucheDroite(`  ${x.quantite} x ${fcfa(x.prixUnitaire)}`, fcfa(x.quantite * x.prixUnitaire), largeur).map((y) => t(y)))
  }
  l.push(separateur(largeur))
  // Le total en grand : la moitié de la largeur.
  l.push(...gaucheDroite('TOTAL', fcfa(d.vente.total), largeur / 2).map((y) => t(y, { grand: true, gras: true })))
  for (const e of d.encaissements) l.push(...gaucheDroite(`${e.type === 'rendu' ? 'Rendu ' : ''}${d.modes.get(e.modePaiementId) ?? ''}`, fcfa(e.montant), largeur).map((y) => t(y)))
  l.push(t(''))
  if (!d.titre) l.push(t('Merci de votre visite !', { centre: true }))
  return l
}
