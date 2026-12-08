import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/base'
import { apercu, imprimerRawBT, type Largeur } from '../outils/imprimante'
import { lignesTicket } from '../vente/ticketImprime'
import type { Boutique } from '../db/types'

// Un ticket d'exemple, pour essayer l'imprimante sans faire de vente.
function exemple(boutique: Boutique | undefined, largeur: Largeur) {
  return lignesTicket({
    boutique,
    vente: { id: 'essai', numero: 0, date: new Date().toISOString(), total: 1550 },
    lignes: [
      { id: '1', venteId: 'essai', articleId: 'a', designation: 'Cahier 96 pages grand format', categorieId: '', quantite: 2, prixUnitaire: 500, coutUnitaire: 0 },
      { id: '2', venteId: 'essai', articleId: 'b', designation: 'Stylo bille bleu', categorieId: '', quantite: 1, prixUnitaire: 150, coutUnitaire: 0 },
      { id: '3', venteId: 'essai', articleId: 'c', designation: 'Règle plate 30 cm', categorieId: '', quantite: 1, prixUnitaire: 400, coutUnitaire: 0 },
    ],
    encaissements: [{ id: 'e', date: '', type: 'paiement', modePaiementId: 'm', montant: 1550 }],
    modes: new Map([['m', 'Espèces']]),
    titre: 'TICKET D\'ESSAI',
  }, largeur)
}

// Réglage de la mini imprimante Bluetooth (par l'appli RawBT).
export default function Imprimante() {
  const boutique = useLiveQuery(() => db.boutique.get('principale'), [])
  const largeur = boutique?.imprimanteLargeur
  const choisir = (l?: Largeur) => db.boutique.update('principale', { imprimanteLargeur: l })

  return (
    <div className="carte reglage-imprimante">
      <strong>Mini imprimante de tickets (Bluetooth)</strong>
      <div className="choix-imprimante" role="radiogroup" aria-label="Imprimante">
        <label><input type="radio" name="imprimante" checked={!largeur} onChange={() => choisir(undefined)} /> Pas de mini imprimante</label>
        <label><input type="radio" name="imprimante" checked={largeur === 32} onChange={() => choisir(32)} /> Mini imprimante 58 mm (la plus courante)</label>
        <label><input type="radio" name="imprimante" checked={largeur === 48} onChange={() => choisir(48)} /> Imprimante 80 mm</label>
      </div>

      <p className="info">Choisis une imprimante thermique qui accepte les commandes <b>ESC/POS</b> (c'est écrit sur la boîte ou chez le vendeur). Évite les petites imprimantes « photo » qui ne marchent qu'avec leur propre appli.</p>
      <ol className="etapes-imprimante">
        <li>Allume l'imprimante et appaire-la au téléphone : Paramètres Android › Bluetooth (code souvent 0000 ou 1234).</li>
        <li>Installe l'appli gratuite <b>RawBT</b> (Play Store). Dans RawBT, choisis ton imprimante comme imprimante par défaut.</li>
        <li>Choisis ta largeur ci-dessus, puis touche « Imprimer un ticket d'essai ».</li>
        <li>Après chaque vente, touche <b>Mini imprimante</b> sur le ticket.</li>
      </ol>

      {largeur && (
        <>
          <div className="boutons gauche"><button className="principal" onClick={() => imprimerRawBT(exemple(boutique, largeur), largeur)}>Imprimer un ticket d'essai</button></div>
          <p className="info">Aperçu de ce qui sort de l'imprimante (sans accents : beaucoup de mini imprimantes ne les ont pas) :</p>
          <pre className="apercu-ticket" style={{ width: `${largeur + 2}ch` }}>{apercu(exemple(boutique, largeur), largeur)}</pre>
        </>
      )}
      <p className="info">Cela marche sur Android. Sur iPhone, RawBT n'existe pas : utilise le bouton « Imprimer » ou WhatsApp.</p>
    </div>
  )
}
