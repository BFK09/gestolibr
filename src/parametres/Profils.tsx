import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, nouvelId } from '../db/base'
import type { Profil } from '../db/types'
import ChampPin from '../profils/ChampPin'
import { enregistrerCodeSecours, nouveauCodeSecours, nouveauPin } from '../profils/pin'
import { ouvrirSession, useDroits } from '../profils/session'

// Saisir un nouveau PIN deux fois (pour éviter une faute de frappe).
function NouveauPin({ titre, onPin, onAnnuler }: { titre: string; onPin: (pin: string) => void; onAnnuler?: () => void }) {
  const [premier, setPremier] = useState('')
  const [erreur, setErreur] = useState('')
  return (
    <div className="nouveau-pin">
      <strong>{premier ? 'Tape-le une deuxième fois' : titre}</strong>
      {erreur && <p className="erreurs">{erreur}</p>}
      <ChampPin key={premier ? 'deux' : 'un'} onValider={(p) => {
        if (!premier) { setPremier(p); setErreur(''); return }
        if (p !== premier) { setPremier(''); setErreur('Les deux PIN ne sont pas pareils. Recommence.'); return }
        onPin(p)
      }} />
      {onAnnuler && <div className="boutons"><button onClick={onAnnuler}>Annuler</button></div>}
    </div>
  )
}

const VERROUS = [
  { v: 5, nom: '5 minutes' }, { v: 10, nom: '10 minutes' }, { v: 15, nom: '15 minutes' }, { v: 30, nom: '30 minutes' }, { v: 0, nom: 'Jamais' },
]

// Réglages > Profils : activer les profils, ajouter des caissiers, changer les PIN.
export default function Profils() {
  const { profil: moi } = useDroits()
  const boutique = useLiveQuery(() => db.boutique.get('principale'), [])
  const profils = useLiveQuery(() => db.profils.toArray(), [])
  const [etape, setEtape] = useState<'nom' | 'pin' | 'secours' | null>(null)
  const [nom, setNom] = useState('')
  const [pinPatron, setPinPatron] = useState('')
  const [code, setCode] = useState('')
  const [note, setNote] = useState(false)
  const [ajout, setAjout] = useState<{ nom: string; role: Profil['role']; pret?: boolean } | null>(null)
  const [pinDe, setPinDe] = useState<string | null>(null) // profil dont on change le PIN
  const [confirmerArret, setConfirmerArret] = useState(false)
  const [message, setMessage] = useState('')
  const [erreur, setErreur] = useState('')
  if (!boutique || !profils) return <p>Chargement…</p>

  // ---------- Profils pas encore activés ----------
  if (!boutique.profilsActifs) {
    async function activer() {
      const patron: Profil = { id: nouvelId(), nom: nom.trim(), role: 'patron', actif: true, ...(await nouveauPin(pinPatron)) }
      await db.transaction('rw', db.profils, db.boutique, async () => {
        await db.profils.clear()
        await db.profils.add(patron)
        await db.boutique.update('principale', { profilsActifs: true, verrouMinutes: boutique!.verrouMinutes ?? 10 })
      })
      await enregistrerCodeSecours(code)
      ouvrirSession(patron)
      setCode('') // le code est noté : il ne doit plus s'afficher
      setEtape(null)
      setMessage('Profils activés. Ajoute maintenant tes caissiers.')
    }
    return (
      <div className="carte profils">
        <strong>Profils patron et caissier</strong>
        <p className="info">
          Avec les profils, chaque personne ouvre l'application avec son code PIN. Le <b>caissier</b> peut vendre, voir le
          catalogue sans les prix d'achat, voir les listes et les clients, encaisser un remboursement et faire une sauvegarde.
          Il ne voit ni la marge ni le bénéfice, et il faut le PIN du patron pour annuler un ticket ou faire un retour.
          Le <b>patron</b> a accès à tout. Chaque ticket garde le nom de la personne qui l'a fait.
        </p>
        {etape === null && <div className="boutons gauche"><button className="principal" onClick={() => { setNom(boutique.responsable); setEtape('nom'); setErreur('') }}>Activer les profils</button></div>}
        {etape === 'nom' && (
          <>
            <label>Ton nom (patron)<input value={nom} onChange={(e) => setNom(e.target.value)} autoFocus /></label>
            {erreur && <p className="erreurs">{erreur}</p>}
            <div className="boutons gauche">
              <button onClick={() => setEtape(null)}>Annuler</button>
              <button className="principal" onClick={() => (nom.trim() ? setEtape('pin') : setErreur('Indique ton nom.'))}>Suivant</button>
            </div>
          </>
        )}
        {etape === 'pin' && <NouveauPin titre="Choisis ton PIN de patron (4 chiffres)" onPin={(p) => { setPinPatron(p); setCode(nouveauCodeSecours()); setNote(false); setEtape('secours') }} onAnnuler={() => setEtape(null)} />}
        {etape === 'secours' && (
          <>
            <p>Voici ton <strong>code de secours</strong>. Il sert si tu oublies ton PIN. Écris-le sur papier et garde-le en lieu sûr : il ne sera plus affiché.</p>
            <p className="code-secours">{code}</p>
            <label className="case"><input type="checkbox" checked={note} onChange={(e) => setNote(e.target.checked)} /> J'ai noté le code de secours</label>
            <div className="boutons gauche">
              <button onClick={() => setEtape(null)}>Annuler</button>
              <button className="principal" disabled={!note} onClick={activer}>Activer les profils</button>
            </div>
          </>
        )}
        {message && <p className="succes">{message}</p>}
      </div>
    )
  }

  // ---------- Profils actifs ----------
  const tries = [...profils].sort((a, b) => (a.role === b.role ? a.nom.localeCompare(b.nom) : a.role === 'patron' ? -1 : 1))
  const patronsActifs = profils.filter((p) => p.role === 'patron' && p.actif).length

  async function ajouter(pin: string) {
    await db.profils.add({ id: nouvelId(), nom: ajout!.nom.trim(), role: ajout!.role, actif: true, ...(await nouveauPin(pin)) })
    setMessage(`${ajout!.nom.trim()} est ajouté(e).`)
    setAjout(null)
  }

  async function basculer(p: Profil) {
    setErreur(''); setMessage('')
    if (p.actif && p.role === 'patron' && patronsActifs <= 1) return setErreur('Il faut garder au moins un patron actif.')
    if (p.id === moi?.id) return setErreur('Tu ne peux pas te désactiver toi-même.')
    await db.profils.update(p.id, { actif: !p.actif })
  }

  async function desactiverTout() {
    await db.transaction('rw', db.profils, db.boutique, async () => {
      await db.profils.clear()
      await db.boutique.update('principale', { profilsActifs: false, secoursHash: undefined, secoursSel: undefined })
    })
    ouvrirSession(null)
    setConfirmerArret(false)
  }

  return (
    <div className="profils">
      <div className="carte">
        <strong>Les personnes</strong>
        {message && <p className="succes">{message}</p>}
        {erreur && <p className="erreurs">{erreur}</p>}
        <ul className="liste-profils">
          {tries.map((p) => (
            <li key={p.id} className={p.actif ? '' : 'inactif'}>
              <div>
                <strong>{p.nom}</strong>
                <small>{p.role === 'patron' ? 'Patron' : 'Caissier'}{p.actif ? '' : ' · désactivé'}{p.id === moi?.id ? ' · toi' : ''}</small>
              </div>
              <div className="boutons">
                <button onClick={() => { setPinDe(p.id); setMessage(''); setErreur('') }}>Changer le PIN</button>
                {p.id !== moi?.id && <button onClick={() => basculer(p)}>{p.actif ? 'Désactiver' : 'Réactiver'}</button>}
              </div>
              {pinDe === p.id && (
                <NouveauPin titre={`Nouveau PIN pour ${p.nom}`} onAnnuler={() => setPinDe(null)} onPin={async (pin) => {
                  await db.profils.update(p.id, await nouveauPin(pin))
                  setPinDe(null)
                  setMessage(`Le PIN de ${p.nom} est changé.`)
                }} />
              )}
            </li>
          ))}
        </ul>
        {ajout ? (
          ajout.pret ? (
            <NouveauPin titre={`PIN de ${ajout.nom.trim()} (4 chiffres)`} onPin={ajouter} onAnnuler={() => setAjout(null)} />
          ) : (
            <div className="ajout-profil">
              <div className="deux">
                <label>Nom<input value={ajout.nom} onChange={(e) => setAjout({ ...ajout, nom: e.target.value })} autoFocus /></label>
                <label>Rôle
                  <select value={ajout.role} onChange={(e) => setAjout({ ...ajout, role: e.target.value as Profil['role'] })}>
                    <option value="caissier">Caissier</option><option value="patron">Patron</option>
                  </select>
                </label>
              </div>
              <div className="boutons gauche">
                <button onClick={() => setAjout(null)}>Annuler</button>
                <button className="principal" disabled={!ajout.nom.trim()} onClick={() => {
                  if (profils.some((p) => p.nom.toLowerCase() === ajout.nom.trim().toLowerCase())) return setErreur('Ce nom existe déjà.')
                  setErreur(''); setAjout({ ...ajout, pret: true })
                }}>Suivant : son PIN</button>
              </div>
            </div>
          )
        ) : (
          <div className="boutons gauche"><button className="principal" onClick={() => { setAjout({ nom: '', role: 'caissier' }); setMessage(''); setErreur('') }}>+ Ajouter une personne</button></div>
        )}
      </div>

      <div className="carte">
        <strong>Sécurité</strong>
        <label>Verrouiller l'application après
          <select value={boutique.verrouMinutes ?? 10} onChange={(e) => db.boutique.update('principale', { verrouMinutes: Number(e.target.value) })}>
            {VERROUS.map((v) => <option key={v.v} value={v.v}>{v.nom} sans utilisation</option>)}
          </select>
        </label>
        {code ? (
          <>
            <p>Ton <strong>nouveau code de secours</strong> (l'ancien ne marche plus). Écris-le sur papier :</p>
            <p className="code-secours">{code}</p>
            <div className="boutons gauche"><button onClick={() => setCode('')}>C'est noté</button></div>
          </>
        ) : (
          <div className="boutons gauche">
            <button onClick={async () => { const c = nouveauCodeSecours(); await enregistrerCodeSecours(c); setCode(c) }}>Nouveau code de secours</button>
          </div>
        )}
      </div>

      <div className="carte">
        <strong>Désactiver les profils</strong>
        {confirmerArret ? (
          <div className="confirmation">
            <p>L'application ne demandera plus de PIN et tout le monde aura accès à tout. Les profils et leurs PIN seront effacés (les tickets gardent le nom de la personne qui les a faits).</p>
            <div className="boutons">
              <button onClick={() => setConfirmerArret(false)}>Non, garder</button>
              <button className="danger" onClick={desactiverTout}>Désactiver les profils</button>
            </div>
          </div>
        ) : (
          <div className="boutons gauche"><button className="danger" onClick={() => setConfirmerArret(true)}>Désactiver les profils…</button></div>
        )}
      </div>
    </div>
  )
}
