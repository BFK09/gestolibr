import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/base'
import { RENTREE_PAR_DEFAUT } from '../db/comparaisons'
import { fcfa, lireEntier } from '../outils/format'

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

// Un jour et un mois (MM-JJ), choisis avec deux listes.
function JourMois({ titre, valeur, onChange }: { titre: string; valeur: string; onChange: (v: string) => void }) {
  const [m, j] = valeur.split('-').map(Number)
  const max = new Date(2024, m, 0).getDate()
  const changer = (mm: number, jj: number) => onChange(`${String(mm).padStart(2, '0')}-${String(Math.min(jj, new Date(2024, mm, 0).getDate())).padStart(2, '0')}`)
  return (
    <label>{titre}
      <span className="jour-mois">
        <select value={j} onChange={(e) => changer(m, Number(e.target.value))} aria-label={`${titre} : jour`}>
          {Array.from({ length: max }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
        </select>
        <select value={m} onChange={(e) => changer(Number(e.target.value), j)} aria-label={`${titre} : mois`}>
          {MOIS.map((nom, i) => <option key={nom} value={i + 1}>{nom}</option>)}
        </select>
      </span>
    </label>
  )
}

// Paramètres > Rentrée : les dates de la rentrée, et le chiffre d'une rentrée passée saisi à la main.
export default function Rentree() {
  const boutique = useLiveQuery(() => db.boutique.get('principale'), [])
  const [debut, setDebut] = useState(RENTREE_PAR_DEFAUT.debut)
  const [fin, setFin] = useState(RENTREE_PAR_DEFAUT.fin)
  const [annee, setAnnee] = useState(String(new Date().getFullYear() - (new Date().getMonth() < 7 ? 1 : 0)))
  const [montant, setMontant] = useState('')
  const [message, setMessage] = useState('')
  const [erreur, setErreur] = useState('')
  useEffect(() => {
    if (boutique) { setDebut(boutique.rentreeDebut ?? RENTREE_PAR_DEFAUT.debut); setFin(boutique.rentreeFin ?? RENTREE_PAR_DEFAUT.fin) }
  }, [boutique])
  if (!boutique) return <p>Chargement…</p>
  const saisies = Object.entries(boutique.rentreesSaisies ?? {}).sort((a, b) => b[0].localeCompare(a[0]))

  async function enregistrerDates() {
    setErreur(''); setMessage('')
    if (debut === fin) return setErreur('Le début et la fin doivent être différents.')
    await db.boutique.update('principale', { rentreeDebut: debut, rentreeFin: fin })
    setMessage('Dates de la rentrée enregistrées.')
  }

  async function ajouterSaisie() {
    setErreur(''); setMessage('')
    const m = lireEntier(montant)
    const a = Number(annee)
    if (!Number.isInteger(a) || a < 2000 || a > new Date().getFullYear()) return setErreur('Indique une année valable.')
    if (!m || Number.isNaN(m)) return setErreur('Indique le chiffre d\'affaires (un nombre entier).')
    await db.boutique.update('principale', { rentreesSaisies: { ...(boutique!.rentreesSaisies ?? {}), [String(a)]: m } })
    setMontant(''); setMessage(`Rentrée ${a} enregistrée : ${fcfa(m)}.`)
  }

  async function retirer(a: string) {
    const copie = { ...(boutique!.rentreesSaisies ?? {}) }
    delete copie[a]
    await db.boutique.update('principale', { rentreesSaisies: copie })
  }

  return (
    <div className="carte rentree-reglages">
      <strong>Dates de la rentrée</strong>
      <p className="info">Pendant ces dates, l'Accueil montre une carte « Rentrée de cette année contre rentrée de l'an passé », au même stade, avec les articles qui se vendent le plus.</p>
      {message && <p className="succes">{message}</p>}
      {erreur && <p className="erreurs">{erreur}</p>}
      <div className="deux dates-rentree">
        <JourMois titre="Début" valeur={debut} onChange={setDebut} />
        <JourMois titre="Fin" valeur={fin} onChange={setFin} />
      </div>
      <div className="boutons gauche"><button className="principal" onClick={enregistrerDates}>Enregistrer les dates</button></div>

      <strong>Rentrée passée saisie à la main</strong>
      <p className="info">L'application compare seulement les rentrées dont elle a les ventes. Pour une rentrée d'avant l'application, tu peux saisir son chiffre d'affaires total (tiré de ton cahier ou de l'ancien classeur Excel) : la carte montrera où tu en es par rapport à elle.</p>
      <div className="deux">
        <label>Année<input inputMode="numeric" value={annee} onChange={(e) => setAnnee(e.target.value)} /></label>
        <label>Chiffre d'affaires de la rentrée<input inputMode="numeric" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="0" /></label>
      </div>
      <div className="boutons gauche"><button onClick={ajouterSaisie}>Enregistrer ce chiffre</button></div>
      {saisies.length > 0 && (
        <table className="tableau-simple">
          <tbody>
            {saisies.map(([a, m]) => (
              <tr key={a}><td>Rentrée {a}</td><td>{fcfa(m)}</td><td><button className="lien-bouton" onClick={() => retirer(a)}>Retirer</button></td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
