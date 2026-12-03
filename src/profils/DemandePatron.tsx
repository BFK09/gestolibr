import { useState } from 'react'
import ChampPin from './ChampPin'
import { patronAvecPin } from './pin'

interface Props {
  raison: string // ex. « Annuler le ticket n° 12 »
  onAccord: () => void
  onFermer: () => void
}

// Quand un caissier fait une opération réservée (annulation, retour), le patron tape son PIN pour l'autoriser.
export default function DemandePatron({ raison, onAccord, onFermer }: Props) {
  const [erreur, setErreur] = useState('')
  async function valider(pin: string) {
    const r = await patronAvecPin(pin)
    if (r.profil) onAccord()
    else setErreur(r.erreur)
  }
  return (
    <div className="fond" onClick={onFermer}>
      <div className="fiche demande-patron" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Accord du patron">
        <h3>Accord du patron</h3>
        <p className="info">{raison} : le patron doit taper son PIN.</p>
        {erreur && <p className="erreurs">{erreur}</p>}
        <ChampPin onValider={valider} />
        <div className="boutons"><button onClick={onFermer}>Fermer</button></div>
      </div>
    </div>
  )
}
