import { useLiveQuery } from 'dexie-react-hooks'
import { bilanRentree } from '../db/comparaisons'
import { fcfa } from '../outils/format'

const ecart = (a: number, b: number) => (b > 0 ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)} %` : '')

// Pendant la rentrée : cette rentrée jusqu'à aujourd'hui contre la rentrée passée au même stade.
export default function CarteRentree({ annee, debut, fin, manuel }: { annee: number; debut: string; fin: string; manuel?: Record<string, number> }) {
  const b = useLiveQuery(() => bilanRentree(annee, debut, fin, manuel), [annee, debut, fin, JSON.stringify(manuel ?? {})])
  if (!b) return null
  const ca = b.cetteAnnee.chiffreAffaires
  return (
    <div className="carte carte-rentree">
      <strong>Rentrée {annee} {b.anPasse ? `contre rentrée ${annee - 1}` : ''}</strong>
      <p className="info">Jour {b.jour} sur {b.dureeJours} de la rentrée.</p>
      <div className="rentree-chiffres">
        <div>
          <small>Ventes de la rentrée {annee}</small>
          <strong>{fcfa(ca)}</strong>
          {b.anPasse && <small className={`evolution ${ca >= b.anPasse.chiffreAffaires ? 'hausse' : 'baisse'}`}>{ca >= b.anPasse.chiffreAffaires ? '▲' : '▼'} {ecart(ca, b.anPasse.chiffreAffaires)}</small>}
        </div>
        {b.anPasse ? (
          <div><small>Rentrée {annee - 1} au même jour</small><strong>{fcfa(b.anPasse.chiffreAffaires)}</strong></div>
        ) : b.anPasseTotalSaisi ? (
          <div><small>Rentrée {annee - 1} entière (saisie)</small><strong>{fcfa(b.anPasseTotalSaisi)}</strong></div>
        ) : (
          <div><small>Rentrée {annee - 1}</small><strong>—</strong><small>Pas de ventes dans l'application. Tu peux saisir son total dans Réglages &gt; Rentrée.</small></div>
        )}
        <div><small>Tickets</small><strong>{b.cetteAnnee.tickets}</strong>{b.anPasse && <small>{annee - 1} : {b.anPasse.tickets}</small>}</div>
        <div><small>Bénéfice net</small><strong>{fcfa(b.cetteAnnee.beneficeNet)}</strong>{b.anPasse && <small>{annee - 1} : {fcfa(b.anPasse.beneficeNet)}</small>}</div>
      </div>
      {!b.anPasse && b.anPasseTotalSaisi && (
        <>
          <div className="barre-progression" role="img" aria-label={`${Math.round((ca / b.anPasseTotalSaisi) * 100)} % de la rentrée ${annee - 1}`}>
            <span style={{ width: `${Math.min(100, (ca / b.anPasseTotalSaisi) * 100)}%` }} />
          </div>
          <p className="info">Déjà {Math.round((ca / b.anPasseTotalSaisi) * 100)} % de toute la rentrée {annee - 1}.</p>
        </>
      )}
      {b.parJour.length > 0 && (
        <details>
          <summary>Jour par jour (7 derniers jours)</summary>
          <table className="tableau-simple">
            <tbody>
              {b.parJour.map((j) => (
                <tr key={j.jour.toISOString()}>
                  <td>{j.jour.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                  <td>{fcfa(j.cetteAnnee)}</td>
                  {b.anPasse && <td><small>{annee - 1} : {fcfa(j.anPasse)}</small></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {b.meilleurs.length > 0 && (
        <>
          <small className="info">Ce qui se vend le plus depuis le début de la rentrée :</small>
          <table className="tableau-simple">
            <tbody>
              {b.meilleurs.map((m) => <tr key={m.designation}><td>{m.designation}</td><td>{m.quantite} vendu(s)</td><td>{fcfa(m.montant)}</td></tr>)}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
