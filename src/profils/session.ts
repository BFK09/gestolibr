import { createContext, useContext, useSyncExternalStore } from 'react'
import type { Profil } from '../db/types'

// La personne connectée, gardée en mémoire seulement : fermer l'application la déconnecte.
let courant: Profil | null = null
const abonnes = new Set<() => void>()

export const profilCourant = () => courant

export function ouvrirSession(p: Profil | null) {
  courant = p
  abonnes.forEach((f) => f())
}

export function useProfilCourant() {
  return useSyncExternalStore((f) => { abonnes.add(f); return () => { abonnes.delete(f) } }, () => courant)
}

// Ce qui est copié sur un ticket : qui l'a fait (rien si les profils ne sont pas actifs).
export const signatureVendeur = () => (courant ? { vendeurId: courant.id, vendeurNom: courant.nom } : {})

// Les droits de la personne connectée. Sans profils actifs, tout le monde a les droits du patron :
// l'application marche alors exactement comme avant.
export interface Droits {
  profilsActifs: boolean
  profil: Profil | null
  patron: boolean
}

export const DroitsContexte = createContext<Droits>({ profilsActifs: false, profil: null, patron: true })
export const useDroits = () => useContext(DroitsContexte)
