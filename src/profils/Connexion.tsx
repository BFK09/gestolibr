import { useEffect, useState } from 'react'
import { db } from '../db/base'
import type { Profil } from '../db/types'
import ChampPin from './ChampPin'
import { attenteRestante, codeSecoursCorrect, enregistrerCodeSecours, essayerPin, noterEchec, noterSucces, nouveauCodeSecours, nouveauPin } from './pin'
import { ouvrirSession } from './session'
import Signature from '../navigation/Signature'
import { UserRound } from 'lucide-react'

const LOGO = `${import.meta.env.BASE_URL}icone.svg`

// L'écran « Qui es-tu ? » : choisir son nom, puis taper son PIN.
export default function Connexion({ nomBoutique, profils }: { nomBoutique: string; profils: Profil[] }) {
  const actifs = profils.filter((p) => p.actif).sort((a, b) => (a.role === b.role ? a.nom.localeCompare(b.nom) : a.role === 'patron' ? -1 : 1))
  const [choisi, setChoisi] = useState<Profil | null>(actifs.length === 1 ? actifs[0] : null)
  const [erreur, setErreur] = useState('')
  const [attente, setAttente] = useState(attenteRestante())
  // PIN oublié du patron : code de secours, puis nouveau PIN (deux fois), puis nouveau code de secours affiché.
  const [oubli, setOubli] = useState<'code' | 'pin1' | 'pin2' | 'fini' | null>(null)
  const [code, setCode] = useState('')
  const [pin1, setPin1] = useState('')
  const [nouveauCode, setNouveauCode] = useState('')

  // Le compte à rebours après trop d'erreurs.
  useEffect(() => {
    if (!attente) return
    const t = setTimeout(() => setAttente(attenteRestante()), 1000)
    return () => clearTimeout(t)
  }, [attente])

  async function valider(pin: string) {
    if (!choisi) return
    const e = await essayerPin(choisi, pin)
    setAttente(attenteRestante())
    if (e) { setErreur(e); return }
    ouvrirSession(choisi)
  }

  async function verifierCode() {
    setErreur('')
    if (attenteRestante()) { setAttente(attenteRestante()); return }
    if (await codeSecoursCorrect(code)) { noterSucces(); setOubli('pin1') }
    else { noterEchec(); setAttente(attenteRestante()); setErreur('Code de secours incorrect.') }
  }

  async function changerPin(pin: string) {
    if (oubli === 'pin1') { setPin1(pin); setOubli('pin2'); setErreur(''); return }
    if (pin !== pin1) { setErreur('Les deux PIN ne sont pas pareils. Recommence.'); setOubli('pin1'); return }
    await db.profils.update(choisi!.id, await nouveauPin(pin))
    // L'ancien code de secours a servi : on en donne un nouveau.
    const c = nouveauCodeSecours()
    await enregistrerCodeSecours(c)
    setNouveauCode(c)
    setOubli('fini')
    setErreur('')
  }

  return (
    <div className="connexion">
      <div className="connexion-boite">
        <img className="connexion-logo" src={LOGO} alt="" />
        <h1>{nomBoutique}</h1>

        {!choisi ? (
          <>
            <p className="connexion-question">Qui es-tu ?</p>
            <div className="connexion-profils">
              {actifs.map((p) => (
                <button key={p.id} onClick={() => { setChoisi(p); setErreur('') }}>
                  <UserRound size={22} />
                  <strong>{p.nom}</strong>
                  <small>{p.role === 'patron' ? 'Patron' : 'Caissier'}</small>
                </button>
              ))}
            </div>
          </>
        ) : oubli === 'fini' ? (
          <>
            <p className="succes">Ton PIN est changé.</p>
            <p>Voici ton <strong>nouveau code de secours</strong>. Écris-le sur papier et garde-le en lieu sûr : l'ancien ne marche plus.</p>
            <p className="code-secours">{nouveauCode}</p>
            <button className="principal" onClick={() => ouvrirSession(choisi)}>C'est noté, continuer</button>
          </>
        ) : oubli === 'code' ? (
          <>
            <p className="connexion-question">PIN oublié</p>
            <p className="info">Tape le code de secours de 8 caractères noté quand tu as créé ton PIN.</p>
            <input className="champ-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX" autoFocus autoCapitalize="characters" />
            {attente > 0
              ? <p className="erreurs">Trop d'erreurs. Réessaie dans {attente} s.</p>
              : erreur && <p className="erreurs">{erreur}</p>}
            <div className="boutons">
              <button onClick={() => { setOubli(null); setErreur('') }}>Retour</button>
              <button className="principal" onClick={verifierCode} disabled={attente > 0}>Vérifier</button>
            </div>
          </>
        ) : oubli ? (
          <>
            <p className="connexion-question">{oubli === 'pin1' ? 'Choisis ton nouveau PIN' : 'Tape-le une deuxième fois'}</p>
            {erreur && <p className="erreurs">{erreur}</p>}
            <ChampPin key={oubli} onValider={changerPin} />
          </>
        ) : (
          <>
            <p className="connexion-question">Bonjour {choisi.nom}, tape ton PIN</p>
            {attente > 0
              ? <p className="erreurs">Trop d'erreurs. Réessaie dans {attente} s.</p>
              : erreur && <p className="erreurs">{erreur}</p>}
            <ChampPin onValider={valider} desactive={attente > 0} />
            <div className="connexion-liens">
              {actifs.length > 1 && <button onClick={() => { setChoisi(null); setErreur('') }}>Changer de personne</button>}
              {choisi.role === 'patron'
                ? <button onClick={() => { setOubli('code'); setErreur('') }}>PIN oublié ?</button>
                : <span className="info">PIN oublié ? Demande au patron.</span>}
            </div>
          </>
        )}
      </div>
      <Signature contact />
    </div>
  )
}
