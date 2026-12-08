import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { db } from '../db/base'
import { bornesMois, dateDepense, depensesPeriode, enregistrerDepense, propositionsMoisPasse } from '../db/depenses'
import type { Depense } from '../db/types'
import { fcfa, lireEntier } from '../outils/format'
import { jourLocal } from '../rapports/periodes'

interface Saisie { id?: string; jour: string; categorieId: string; montant: string; modePaiementId: string; note: string }
type Proposition = Depense & { dejaSaisie: boolean; garder: boolean; texteMontant: string }

const nomMois = (annee: number, mois: number) => new Date(annee, mois, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

// Écran Dépenses (patron) : loyer, électricité, salaires… Elles sont déduites pour calculer le bénéfice net.
export default function Depenses() {
  const aujourdhui = new Date()
  const [annee, setAnnee] = useState(aujourdhui.getFullYear())
  const [mois, setMois] = useState(aujourdhui.getMonth())
  const vide = (): Saisie => ({ jour: jourLocal(), categorieId: '', montant: '', modePaiementId: '', note: '' })
  const [saisie, setSaisie] = useState<Saisie>(vide)
  const [propositions, setPropositions] = useState<Proposition[] | null>(null)
  const [supprimer, setSupprimer] = useState(false)
  const [message, setMessage] = useState('')
  const [erreur, setErreur] = useState('')

  const depenses = useLiveQuery(() => depensesPeriode(...bornesMois(annee, mois)), [annee, mois])
  const categories = useLiveQuery(() => db.categoriesDepenses.orderBy('nom').toArray(), [])
  const modes = useLiveQuery(() => db.modesPaiement.toCollection().sortBy('ordre'), [])
  if (!depenses || !categories || !modes) return <p>Chargement…</p>

  const nomCat = new Map(categories.map((c) => [c.id, c.nom]))
  const nomMode = new Map(modes.map((m) => [m.id, m.nom]))
  // On paie une dépense en espèces, mobile money… pas « à crédit ».
  const modesDepense = modes.filter((m) => m.actif && m.nature !== 'credit')
  const total = depenses.reduce((s, d) => s + d.montant, 0)
  const parCat = new Map<string, number>()
  for (const d of depenses) parCat.set(d.categorieId, (parCat.get(d.categorieId) ?? 0) + d.montant)
  const moisCourant = annee === aujourdhui.getFullYear() && mois === aujourdhui.getMonth()

  function changerMois(n: number) {
    const d = new Date(annee, mois + n, 1)
    setAnnee(d.getFullYear()); setMois(d.getMonth())
    setPropositions(null); setMessage(''); setErreur('')
  }

  async function enregistrer() {
    setErreur(''); setMessage('')
    const montant = lireEntier(saisie.montant)
    if (!saisie.categorieId) return setErreur('Choisis une catégorie.')
    if (!montant || Number.isNaN(montant)) return setErreur('Indique le montant (un nombre entier).')
    if (!saisie.jour) return setErreur('Indique la date.')
    try {
      await enregistrerDepense({
        id: saisie.id, date: dateDepense(saisie.jour), categorieId: saisie.categorieId, montant,
        modePaiementId: saisie.modePaiementId || undefined, note: saisie.note,
      })
      setMessage(`${saisie.id ? 'Dépense modifiée' : 'Dépense enregistrée'} : ${nomCat.get(saisie.categorieId)}, ${fcfa(montant)}.`)
      // On reste sur le mois de la dépense, pour la voir dans la liste.
      const d = new Date(saisie.jour + 'T12:00:00'); setAnnee(d.getFullYear()); setMois(d.getMonth())
      setSaisie({ ...vide(), jour: saisie.jour })
    } catch (x) {
      setErreur((x as Error).message)
    }
  }

  async function effacer() {
    await db.depenses.delete(saisie.id!)
    setMessage('Dépense supprimée.'); setSupprimer(false); setSaisie(vide())
  }

  async function reprendre() {
    setMessage(''); setErreur('')
    const p = await propositionsMoisPasse(annee, mois)
    if (p.length === 0) return setErreur(`Aucune dépense fixe (${categories!.filter((c) => c.fixe).map((c) => c.nom.toLowerCase()).join(', ') || 'aucune catégorie fixe'}) en ${nomMois(annee, mois - 1)}.`)
    setPropositions(p.map((d) => ({ ...d, garder: !d.dejaSaisie, texteMontant: String(d.montant) })))
  }

  async function ajouterPropositions() {
    const choisies = propositions!.filter((p) => p.garder)
    for (const p of choisies) {
      const m = lireEntier(p.texteMontant)
      if (!m || Number.isNaN(m)) return setErreur(`Montant à corriger pour ${nomCat.get(p.categorieId)}.`)
    }
    for (const p of choisies) await enregistrerDepense({ date: p.date, categorieId: p.categorieId, montant: lireEntier(p.texteMontant)!, modePaiementId: p.modePaiementId, note: p.note })
    setPropositions(null); setErreur('')
    setMessage(`${choisies.length} dépense(s) ajoutée(s) pour ${nomMois(annee, mois)}.`)
  }

  return (
    <section className="depenses">
      <div className="entete-ecran"><h2>Dépenses</h2></div>
      <p className="info">Loyer, électricité, salaires, transport… Les achats de marchandise ne vont pas ici : ils passent par la Réception. Les dépenses sont déduites de la marge pour calculer le bénéfice net.</p>
      {message && <p className="succes">{message}</p>}
      {erreur && <p className="erreurs">{erreur}</p>}

      <div className="carte saisie-depense">
        <strong>{saisie.id ? 'Modifier la dépense' : 'Nouvelle dépense'}</strong>
        <div className="deux">
          <label>Date<input type="date" value={saisie.jour} onChange={(e) => setSaisie({ ...saisie, jour: e.target.value })} /></label>
          <label>Catégorie
            <select value={saisie.categorieId} onChange={(e) => setSaisie({ ...saisie, categorieId: e.target.value })}>
              <option value="">Choisir…</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
            </select>
          </label>
          <label>Montant<input inputMode="numeric" value={saisie.montant} onChange={(e) => setSaisie({ ...saisie, montant: e.target.value })} placeholder="0" /></label>
          <label>Payé en
            <select value={saisie.modePaiementId} onChange={(e) => setSaisie({ ...saisie, modePaiementId: e.target.value })}>
              <option value="">—</option>
              {modesDepense.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            </select>
          </label>
        </div>
        <label>Note<input value={saisie.note} onChange={(e) => setSaisie({ ...saisie, note: e.target.value })} placeholder="Ex. : facture CIE de novembre" /></label>
        {supprimer ? (
          <div className="confirmation">
            <p>Supprimer cette dépense ?</p>
            <div className="boutons"><button onClick={() => setSupprimer(false)}>Non, garder</button><button className="danger" onClick={effacer}>Supprimer</button></div>
          </div>
        ) : (
          <div className="boutons gauche">
            {saisie.id && <button onClick={() => { setSaisie(vide()); setErreur('') }}>Annuler</button>}
            {saisie.id && <button className="danger" onClick={() => setSupprimer(true)}>Supprimer</button>}
            <button className="principal" onClick={enregistrer}>{saisie.id ? 'Enregistrer les changements' : 'Enregistrer la dépense'}</button>
          </div>
        )}
      </div>

      <div className="choix-mois">
        <button onClick={() => changerMois(-1)} aria-label="Mois précédent"><ChevronLeft size={20} /></button>
        <strong>{nomMois(annee, mois)}</strong>
        <button onClick={() => changerMois(1)} aria-label="Mois suivant" disabled={moisCourant}><ChevronRight size={20} /></button>
      </div>

      <div className="tuiles">
        <div className="tuile"><small>Total du mois</small><strong>{fcfa(total)}</strong><small>{depenses.length} dépense(s)</small></div>
        {[...parCat].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, m]) => (
          <div className="tuile" key={id}><small>{nomCat.get(id) ?? '—'}</small><strong>{fcfa(m)}</strong></div>
        ))}
      </div>

      {propositions ? (
        <div className="carte propositions">
          <strong>Dépenses fixes de {nomMois(annee, mois - 1)}</strong>
          <p className="info">Coche celles à recopier sur {nomMois(annee, mois)} et corrige les montants si besoin.</p>
          <ul className="liste-propositions">
            {propositions.map((p, i) => (
              <li key={p.id}>
                <label className="case">
                  <input type="checkbox" checked={p.garder} onChange={(e) => setPropositions(propositions.map((x, j) => (i === j ? { ...x, garder: e.target.checked } : x)))} />
                  <span>{nomCat.get(p.categorieId)}<small>le {new Date(p.date).toLocaleDateString('fr-FR')}{p.note ? ` · ${p.note}` : ''}{p.dejaSaisie ? ' · déjà saisie ce mois' : ''}</small></span>
                </label>
                <input className="petit" inputMode="numeric" value={p.texteMontant} onChange={(e) => setPropositions(propositions.map((x, j) => (i === j ? { ...x, texteMontant: e.target.value } : x)))} />
              </li>
            ))}
          </ul>
          <div className="boutons gauche">
            <button onClick={() => setPropositions(null)}>Annuler</button>
            <button className="principal" disabled={!propositions.some((p) => p.garder)} onClick={ajouterPropositions}>Ajouter {propositions.filter((p) => p.garder).length} dépense(s)</button>
          </div>
        </div>
      ) : (
        <div className="boutons gauche"><button onClick={reprendre}>Reprendre les dépenses fixes de {nomMois(annee, mois - 1)}</button></div>
      )}

      <ul className="liste-articles">
        {depenses.length === 0 && <li className="vide">Aucune dépense en {nomMois(annee, mois)}.</li>}
        {depenses.map((d) => (
          <li key={d.id}>
            <button onClick={() => {
              setSaisie({ id: d.id, jour: jourLocal(new Date(d.date)), categorieId: d.categorieId, montant: String(d.montant), modePaiementId: d.modePaiementId ?? '', note: d.note ?? '' })
              setMessage(''); setErreur(''); setSupprimer(false); window.scrollTo({ top: 0, behavior: 'smooth' })
            }}>
              <span className="nom" style={{ gridColumn: '1 / 3' }}>
                {nomCat.get(d.categorieId) ?? '—'}
                <small>{new Date(d.date).toLocaleDateString('fr-FR')}{d.modePaiementId ? ` · ${nomMode.get(d.modePaiementId) ?? ''}` : ''}{d.note ? ` · ${d.note}` : ''}</small>
              </span>
              <span className="chiffres"><strong>{fcfa(d.montant)}</strong></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
