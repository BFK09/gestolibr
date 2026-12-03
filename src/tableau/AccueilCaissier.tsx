import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/base'
import { debutDuJour, etatDuStock } from '../db/statistiques'
import { fcfa } from '../outils/format'
import { useDroits } from '../profils/session'

// L'accueil d'un caissier : ses propres ventes du jour (pour compter sa caisse) et les ruptures.
// Ni marge, ni bénéfice, ni valeur du stock.
export default function AccueilCaissier() {
  const { profil } = useDroits()
  const d = useLiveQuery(async () => {
    const ventes = await db.ventes.where('date').aboveOrEqual(debutDuJour().toISOString()).filter((v) => v.vendeurId === profil?.id).toArray()
    const encaissements = await db.encaissements.where('venteId').anyOf(ventes.map((v) => v.id)).toArray()
    const modes = await db.modesPaiement.toCollection().sortBy('ordre')
    const stock = await etatDuStock()
    return { ventes, encaissements, modes, alertes: stock.alertes }
  }, [profil?.id])
  if (!d) return <p>Chargement…</p>

  const annulees = new Set(d.ventes.map((v) => v.annuleVenteId).filter(Boolean))
  const tickets = d.ventes.filter((v) => !v.annuleVenteId && !v.retourVenteId && !annulees.has(v.id)).length
  const total = d.ventes.reduce((s, v) => s + v.total, 0)
  const parMode = d.modes
    .map((m) => ({ nom: m.nom, montant: d.encaissements.filter((e) => e.modePaiementId === m.id).reduce((s, e) => s + e.montant, 0) }))
    .filter((m) => m.montant !== 0)

  return (
    <section className="tableau">
      <div className="entete-ecran"><h2>Bonjour {profil?.nom}</h2></div>
      <div className="tuiles">
        <div className="tuile"><small>Tes tickets aujourd'hui</small><strong>{tickets}</strong></div>
        <div className="tuile"><small>Tes ventes aujourd'hui</small><strong>{fcfa(total)}</strong></div>
      </div>

      <div className="carte">
        <strong>Ce que tu as encaissé aujourd'hui</strong>
        {parMode.length === 0 ? <p className="info">Aucune vente pour l'instant.</p> : (
          <table className="tableau-simple">
            <tbody>{parMode.map((m) => <tr key={m.nom}><td>{m.nom}</td><td>{fcfa(m.montant)}</td></tr>)}</tbody>
          </table>
        )}
        <p className="info">Compare avec l'argent de ta caisse en fin de journée. « Crédit » = vendu à crédit, pas encore payé.</p>
      </div>

      <div className="carte">
        <strong>Articles à signaler au patron</strong>
        {d.alertes.length === 0 ? <p className="info">Aucun article sous son seuil d'alerte.</p> : (
          <table className="tableau-simple">
            <tbody>
              {d.alertes.map((a) => (
                <tr key={a.code}>
                  <td><span className="code">{a.code}</span> {a.designation}</td>
                  <td className="alerte">⚠ {a.stock < 0 ? `stock négatif (${a.stock})` : `reste ${a.stock}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
