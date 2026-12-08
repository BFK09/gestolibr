import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, nouvelId } from '../db/base'

// Paramètres > Dépenses : les catégories de dépenses, et celles qui reviennent chaque mois.
export default function CategoriesDepenses() {
  const categories = useLiveQuery(() => db.categoriesDepenses.orderBy('nom').toArray(), [])
  const [edition, setEdition] = useState<{ id: string | null; nom: string; fixe: boolean } | null>(null)
  const [erreur, setErreur] = useState('')
  if (!categories) return <p>Chargement…</p>

  async function valider() {
    setErreur('')
    const nom = edition!.nom.trim()
    if (!nom) return setErreur('Le nom est obligatoire.')
    if (categories!.some((c) => c.nom.toLowerCase() === nom.toLowerCase() && c.id !== edition!.id)) return setErreur(`« ${nom} » existe déjà.`)
    if (edition!.id) await db.categoriesDepenses.update(edition!.id, { nom, fixe: edition!.fixe })
    else await db.categoriesDepenses.add({ id: nouvelId(), nom, fixe: edition!.fixe })
    setEdition(null)
  }

  async function effacer(id: string) {
    const n = await db.depenses.where('categorieId').equals(id).count()
    if (n > 0) return setErreur(`Impossible : ${n} dépense(s) sont dans cette catégorie. Renomme-la plutôt.`)
    await db.categoriesDepenses.delete(id)
    setEdition(null); setErreur('')
  }

  return (
    <div className="carte">
      <p className="info">Les catégories rangent tes dépenses (écran Dépenses, rapport Bénéfice). Une dépense <b>fixe</b> revient chaque mois (loyer, salaires) : le bouton « Reprendre les dépenses fixes » la recopie d'un mois sur l'autre.</p>
      {erreur && <p className="erreurs">{erreur}</p>}
      {edition ? (
        <div className="edition-ligne">
          <input value={edition.nom} onChange={(e) => setEdition({ ...edition, nom: e.target.value })} placeholder="Nom" autoFocus />
          <label className="case"><input type="checkbox" checked={edition.fixe} onChange={(e) => setEdition({ ...edition, fixe: e.target.checked })} /> Dépense fixe (chaque mois)</label>
          <div className="boutons gauche">
            <button onClick={() => { setEdition(null); setErreur('') }}>Annuler</button>
            {edition.id && <button className="danger" onClick={() => effacer(edition.id!)}>Supprimer</button>}
            <button className="principal" onClick={valider}>Enregistrer</button>
          </div>
        </div>
      ) : (
        <div className="boutons gauche"><button className="principal" onClick={() => { setEdition({ id: null, nom: '', fixe: false }); setErreur('') }}>+ Ajouter</button></div>
      )}
      <ul className="liste-articles">
        {categories.map((c) => (
          <li key={c.id}>
            <button onClick={() => { setEdition({ id: c.id, nom: c.nom, fixe: c.fixe }); setErreur('') }}>
              <span className="nom" style={{ gridColumn: '1 / 3' }}>{c.nom}{c.fixe && <small>Fixe, chaque mois</small>}</span>
              <span className="chiffres"><small>Modifier</small></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
