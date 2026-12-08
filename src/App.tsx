import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db/base'
import Configuration from './configuration/Configuration'
import Catalogue from './catalogue/Catalogue'
import Reception from './reception/Reception'
import Vente from './vente/Vente'
import Stock from './stock/Stock'
import Sauvegarde from './sauvegarde/Sauvegarde'
import RappelSauvegarde from './sauvegarde/RappelSauvegarde'
import TableauDeBord from './tableau/TableauDeBord'
import Depenses from './depenses/Depenses'
import Rapports from './rapports/Rapports'
import Clients from './clients/Clients'
import Parametres from './parametres/Parametres'
import ListesScolaires from './listes/ListesScolaires'
import Navigation from './navigation/Navigation'
import { definirPays } from './outils/pays'
import { ECRANS_PATRON, type Ecran } from './navigation/ecrans'
import Connexion from './profils/Connexion'
import { DroitsContexte, ouvrirSession, profilCourant, useProfilCourant } from './profils/session'

// Le composant principal : la navigation, puis l'écran choisi.
function App() {
  const [ecran, setEcran] = useState<Ecran>('vente')
  // Toucher un onglet du menu (même celui déjà ouvert) ramène à la page d'accueil de cet écran.
  const [visite, setVisite] = useState(0)
  // null = pas encore configurée ; undefined = lecture en cours.
  const boutique = useLiveQuery(async () => (await db.boutique.get('principale')) ?? null, [])
  const profils = useLiveQuery(() => db.profils.toArray(), [])
  const profil = useProfilCourant()
  const actifs = !!boutique?.profilsActifs

  // La personne connectée doit toujours exister et être active (sinon : retour à l'écran « Qui es-tu ? »).
  // Cela couvre aussi une restauration de sauvegarde qui change les profils.
  // On ne vérifie que quand la liste des profils change (pas à l'ouverture de session) : juste après
  // l'activation, la liste peut ne pas encore contenir le nouveau patron, et il ne faut pas le déconnecter.
  useEffect(() => {
    const p = profilCourant()
    if (!profils || !p) return
    const a_jour = profils.find((x) => x.id === p.id && x.actif)
    if (!a_jour) ouvrirSession(null)
    else if (a_jour.nom !== p.nom || a_jour.role !== p.role || a_jour.pinHash !== p.pinHash) ouvrirSession(a_jour)
  }, [profils])

  // Si les profils passent d'actifs à inactifs (désactivation, restauration), on ferme la session.
  const avant = useRef<boolean | null>(null)
  useEffect(() => {
    if (boutique === undefined) return
    if (avant.current && !actifs) ouvrirSession(null)
    avant.current = actifs
  }, [boutique, actifs])

  // Verrouillage après quelques minutes sans toucher l'application.
  const minutes = boutique?.verrouMinutes ?? 10
  useEffect(() => {
    if (!actifs || !profil || !minutes) return
    let derniere = Date.now()
    const activite = () => { derniere = Date.now() }
    const verifier = () => { if (Date.now() - derniere > minutes * 60_000) ouvrirSession(null) }
    const evenements = ['pointerdown', 'keydown', 'scroll'] as const
    evenements.forEach((e) => window.addEventListener(e, activite, { passive: true }))
    document.addEventListener('visibilitychange', verifier)
    const t = setInterval(verifier, 15_000)
    return () => {
      evenements.forEach((e) => window.removeEventListener(e, activite))
      document.removeEventListener('visibilitychange', verifier)
      clearInterval(t)
    }
  }, [actifs, profil, minutes])

  const patron = !actifs || profil?.role === 'patron'
  // Un caissier ne voit pas les écrans réservés au patron : s'il y est, on le ramène à la vente.
  useEffect(() => {
    if (!patron && ECRANS_PATRON.includes(ecran)) setEcran('vente')
  }, [patron, ecran])

  if (boutique === undefined || profils === undefined) return null
  // Tant que la librairie n'est pas configurée, on affiche l'assistant de démarrage.
  if (boutique === null) return <Configuration />
  // Le pays et la monnaie de la librairie, utilisés pour afficher les montants et les numéros WhatsApp.
  definirPays(boutique.pays, boutique.monnaie)
  // Profils actifs et personne de connecté : on demande « Qui es-tu ? » et le PIN.
  if (actifs && !profil) return <Connexion nomBoutique={boutique.nom} profils={profils} />
  if (!patron && ECRANS_PATRON.includes(ecran)) return null

  return (
    <DroitsContexte.Provider value={{ profilsActifs: actifs, profil: actifs ? profil : null, patron }}>
      <Navigation
        nomBoutique={boutique.nom} ecran={ecran} patron={patron}
        utilisateur={actifs ? profil?.nom : undefined}
        onVerrouiller={() => { setEcran('vente'); ouvrirSession(null) }}
        onChoisir={(e) => { setEcran(e); setVisite((v) => v + 1); window.scrollTo(0, 0) }}
      />
      <main className="page" key={`${ecran}-${visite}`}>
        {ecran !== 'sauvegarde' && ecran !== 'rapports' && <RappelSauvegarde onOuvrir={() => setEcran('sauvegarde')} />}
        {ecran === 'tableau' && <TableauDeBord onVoirCatalogue={() => setEcran('catalogue')} />}
        {ecran === 'vente' && <Vente />}
        {ecran === 'catalogue' && <Catalogue />}
        {ecran === 'reception' && <Reception />}
        {ecran === 'inventaire' && <Stock />}
        {ecran === 'depenses' && <Depenses />}
        {ecran === 'clients' && <Clients />}
        {ecran === 'listes' && <ListesScolaires />}
        {ecran === 'rapports' && <Rapports />}
        {ecran === 'sauvegarde' && <Sauvegarde />}
        {ecran === 'parametres' && <Parametres />}
      </main>
    </DroitsContexte.Provider>
  )
}

export default App
