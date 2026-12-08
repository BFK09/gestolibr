import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/base'
import { beneficePeriode, depensesPeriode, pertesPeriode } from '../db/depenses'
import { fcfa } from '../outils/format'
import { BoutonPdf } from './Rapports'
import { bornesPeriode, jourLocal, libellePeriode, NOMS_PERIODES, type Periode } from './periodes'

const pourcent = (x: number, base: number) => (base ? `${Math.round((x / base) * 1000) / 10} %` : '')

// Rapport du bénéfice : ventes − coût des articles = marge ; marge − pertes − dépenses = bénéfice net.
export default function RapportBenefice({ nomBoutique }: { nomBoutique: string }) {
  const [periode, setPeriode] = useState<Periode>('mois')
  const [du, setDu] = useState(jourLocal())
  const [au, setAu] = useState(jourLocal())
  const [debut, fin] = bornesPeriode(periode, du, au)
  const b = useLiveQuery(() => beneficePeriode(debut, fin), [debut, fin])
  const depenses = useLiveQuery(() => depensesPeriode(debut, fin), [debut, fin])
  const pertes = useLiveQuery(() => pertesPeriode(debut, fin), [debut, fin])
  const categories = useLiveQuery(() => db.categoriesDepenses.toArray(), [])
  const modes = useLiveQuery(() => db.modesPaiement.toArray(), [])
  if (!b || !depenses || !pertes || !categories || !modes) return <p>Chargement…</p>

  const nomCat = new Map(categories.map((c) => [c.id, c.nom]))
  const nomMode = new Map(modes.map((m) => [m.id, m.nom]))
  const cout = b.chiffreAffaires - b.marge
  const libelle = libellePeriode(periode, du, au)

  async function exporterExcel() {
    const { fichierExcel, telechargerFichier } = await import('../outils/excel')
    const entete = [[nomBoutique], [`Bénéfice, ${libelle}`], []]
    const blob = fichierExcel([
      {
        nom: 'Bénéfice', largeurs: [40, 18, 10],
        lignes: [
          ...entete,
          ['', 'Montant', '% des ventes'],
          ["Chiffre d'affaires", b!.chiffreAffaires, 100],
          ['Coût des articles vendus', -cout, null],
          ['Marge', b!.marge, b!.chiffreAffaires ? Math.round((b!.marge / b!.chiffreAffaires) * 1000) / 10 : null],
          ['Pertes et casse', -b!.pertes, null],
          ...b!.parCategorie.map((c) => [`Dépenses : ${c.nom}`, -c.montant, null]),
          ['Total des dépenses', -b!.depenses, null],
          ['BÉNÉFICE NET', b!.beneficeNet, b!.chiffreAffaires ? Math.round((b!.beneficeNet / b!.chiffreAffaires) * 1000) / 10 : null],
        ],
      },
      {
        nom: 'Dépenses', largeurs: [12, 28, 16, 16, 40],
        lignes: [...entete, ['Date', 'Catégorie', 'Montant', 'Payé en', 'Note'],
          ...depenses!.slice().reverse().map((d) => [new Date(d.date).toLocaleDateString('fr-FR'), nomCat.get(d.categorieId) ?? '', d.montant, d.modePaiementId ? nomMode.get(d.modePaiementId) ?? '' : '', d.note ?? '']),
          ['TOTAL', '', b!.depenses, '', '']],
      },
      {
        nom: 'Pertes', largeurs: [12, 10, 34, 10, 30, 16],
        lignes: [...entete, ['Date', 'Code', 'Article', 'Quantité', 'Motif', "Valeur (coût d'achat)"],
          ...pertes!.lignes.map((l) => [new Date(l.date).toLocaleDateString('fr-FR'), l.code, l.designation, l.quantite, l.motif, l.valeur]),
          ['TOTAL', '', '', '', '', pertes!.total]],
      },
    ], 3)
    telechargerFichier(blob, `benefice-${debut.slice(0, 10)}-au-${jourLocal(new Date(new Date(fin).getTime() - 1))}.xlsx`)
  }

  return (
    <div className="rapport rapport-benefice">
      <div className="filtres-rapport sans-impression">
        <div className="onglets">
          {(Object.keys(NOMS_PERIODES) as Periode[]).map((p) => (
            <button key={p} className={periode === p ? 'choisi' : ''} onClick={() => setPeriode(p)}>{NOMS_PERIODES[p]}</button>
          ))}
        </div>
        {periode === 'perso' && (
          <div className="deux">
            <label>Du<input type="date" value={du} max={au} onChange={(e) => setDu(e.target.value)} /></label>
            <label>Au<input type="date" value={au} min={du} onChange={(e) => setAu(e.target.value)} /></label>
          </div>
        )}
      </div>

      <div className="entete-document">
        <div>
          <strong>{nomBoutique}</strong>
          <h3>Bénéfice</h3>
          <p>Période : {libelle}</p>
        </div>
        <p className="edite-le">Édité le {new Date().toLocaleString('fr-FR')}</p>
      </div>

      <div className="resume-ventes">
        <div><small>Chiffre d'affaires</small><strong>{fcfa(b.chiffreAffaires)}</strong></div>
        <div><small>Marge</small><strong>{fcfa(b.marge)}</strong><small>{pourcent(b.marge, b.chiffreAffaires)}</small></div>
        <div><small>Dépenses et pertes</small><strong>{fcfa(b.depenses + b.pertes)}</strong></div>
        <div className={b.beneficeNet < 0 ? 'negatif' : 'positif'}><small>Bénéfice net</small><strong>{fcfa(b.beneficeNet)}</strong><small>{pourcent(b.beneficeNet, b.chiffreAffaires)}</small></div>
      </div>

      <div className="table-defilante">
        <table className="table-rapport">
          <thead><tr><th>Calcul</th><th className="nombre">Montant</th><th className="nombre">% des ventes</th></tr></thead>
          <tbody>
            <tr><td>Chiffre d'affaires</td><td className="nombre">{fcfa(b.chiffreAffaires)}</td><td className="nombre">{b.chiffreAffaires ? '100 %' : ''}</td></tr>
            <tr><td>− Coût des articles vendus</td><td className="nombre">{fcfa(-cout)}</td><td className="nombre">{pourcent(cout, b.chiffreAffaires)}</td></tr>
            <tr className="total"><td>= Marge</td><td className="nombre">{fcfa(b.marge)}</td><td className="nombre">{pourcent(b.marge, b.chiffreAffaires)}</td></tr>
            <tr><td>− Pertes et casse</td><td className="nombre">{fcfa(-b.pertes)}</td><td className="nombre">{pourcent(b.pertes, b.chiffreAffaires)}</td></tr>
            <tr><td>− Dépenses</td><td className="nombre">{fcfa(-b.depenses)}</td><td className="nombre">{pourcent(b.depenses, b.chiffreAffaires)}</td></tr>
            {b.parCategorie.map((c) => (
              <tr className="sous" key={c.id}><td>{c.nom}</td><td className="nombre">{fcfa(-c.montant)}</td><td /></tr>
            ))}
            <tr className={`total ${b.beneficeNet < 0 ? 'negatif' : ''}`}><td>= Bénéfice net</td><td className="nombre">{fcfa(b.beneficeNet)}</td><td className="nombre">{pourcent(b.beneficeNet, b.chiffreAffaires)}</td></tr>
          </tbody>
        </table>
      </div>

      {depenses.length > 0 && (
        <>
          <h4>Détail des dépenses</h4>
          <div className="table-defilante">
            <table className="table-rapport">
              <thead><tr><th>Date</th><th>Catégorie</th><th>Note</th><th className="nombre">Montant</th></tr></thead>
              <tbody>
                {depenses.slice().reverse().map((d) => (
                  <tr key={d.id}><td className="date">{new Date(d.date).toLocaleDateString('fr-FR')}</td><td>{nomCat.get(d.categorieId) ?? '—'}</td><td>{d.note}{d.modePaiementId && <small> ({nomMode.get(d.modePaiementId)})</small>}</td><td className="nombre">{fcfa(d.montant)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {pertes.lignes.length > 0 && (
        <>
          <h4>Détail des pertes et de la casse</h4>
          <div className="table-defilante">
            <table className="table-rapport">
              <thead><tr><th>Date</th><th>Article</th><th className="nombre">Qté</th><th>Motif</th><th className="nombre">Valeur</th></tr></thead>
              <tbody>
                {pertes.lignes.map((l, i) => (
                  <tr key={i}><td className="date">{new Date(l.date).toLocaleDateString('fr-FR')}</td><td><span className="code">{l.code}</span> {l.designation}</td><td className="nombre">{l.quantite}</td><td>{l.motif}</td><td className="nombre">{fcfa(l.valeur)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <p className="info">Bénéfice net = marge − pertes et casse − dépenses. La marge = prix de vente − coût moyen d'achat. Les pertes sont comptées au coût moyen d'achat de l'article. Les achats de marchandise ne sont pas des dépenses : ils entrent dans le coût des articles quand ils sont vendus.</p>
      <div className="boutons gauche">
        <BoutonPdf />
        <button className="sans-impression" onClick={exporterExcel}>Télécharger en Excel</button>
      </div>
    </div>
  )
}
