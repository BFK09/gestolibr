import { db } from '../db/base'
import type { Profil } from '../db/types'

// Le PIN n'est jamais enregistré tel quel : on garde seulement son « empreinte » (SHA-256),
// mélangée à un « sel » au hasard propre à chaque profil.
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')

export const nouveauSel = () => hex(crypto.getRandomValues(new Uint8Array(16)))

export async function empreinte(secret: string, sel: string) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${sel}:${secret}`)))
}

export const pinValide = (pin: string) => /^\d{4}$/.test(pin)

export async function pinCorrect(p: Profil, pin: string) {
  return (await empreinte(pin, p.sel)) === p.pinHash
}

export async function nouveauPin(pin: string) {
  const sel = nouveauSel()
  return { sel, pinHash: await empreinte(pin, sel) }
}

// ---------- Trop d'erreurs : une minute d'attente après 5 PIN faux ----------
const CLE = 'gestolibr-essais-pin'
const MAX_ESSAIS = 5
const ATTENTE = 60_000

function lireEssais(): { n: number; jusqua: number } {
  try { return JSON.parse(localStorage.getItem(CLE) ?? '') } catch { return { n: 0, jusqua: 0 } }
}
function ecrireEssais(e: { n: number; jusqua: number }) {
  try { localStorage.setItem(CLE, JSON.stringify(e)) } catch { /* stockage indisponible : on garde seulement le délai en cours */ }
}

// Secondes à attendre avant de pouvoir réessayer (0 = on peut essayer).
export function attenteRestante() {
  const e = lireEssais()
  return Math.max(0, Math.ceil((e.jusqua - Date.now()) / 1000))
}

export function noterEchec() {
  const e = lireEssais()
  const n = (e.jusqua > Date.now() ? 0 : e.n) + 1
  ecrireEssais(n >= MAX_ESSAIS ? { n: 0, jusqua: Date.now() + ATTENTE } : { n, jusqua: 0 })
}

export const noterSucces = () => ecrireEssais({ n: 0, jusqua: 0 })

// Vérifie un PIN pour un profil, en comptant les erreurs. Renvoie un message d'erreur, ou '' si c'est bon.
export async function essayerPin(p: Profil, pin: string): Promise<string> {
  const attente = attenteRestante()
  if (attente) return `Trop d'erreurs. Réessaie dans ${attente} secondes.`
  if (await pinCorrect(p, pin)) { noterSucces(); return '' }
  noterEchec()
  const apres = attenteRestante()
  return apres ? `Trop d'erreurs. Réessaie dans ${apres} secondes.` : 'PIN incorrect.'
}

// Cherche un patron actif dont c'est le PIN (pour autoriser une annulation demandée par un caissier).
export async function patronAvecPin(pin: string): Promise<{ profil?: Profil; erreur: string }> {
  const attente = attenteRestante()
  if (attente) return { erreur: `Trop d'erreurs. Réessaie dans ${attente} secondes.` }
  const patrons = await db.profils.filter((p) => p.role === 'patron' && p.actif).toArray()
  for (const p of patrons) if (await pinCorrect(p, pin)) { noterSucces(); return { profil: p, erreur: '' } }
  noterEchec()
  const apres = attenteRestante()
  return { erreur: apres ? `Trop d'erreurs. Réessaie dans ${apres} secondes.` : 'PIN du patron incorrect.' }
}

// ---------- Code de secours du patron (PIN oublié) ----------
// 8 caractères faciles à recopier (sans O/0, I/1, L).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export function nouveauCodeSecours() {
  const v = crypto.getRandomValues(new Uint8Array(8))
  const c = [...v].map((x) => ALPHABET[x % ALPHABET.length]).join('')
  return `${c.slice(0, 4)}-${c.slice(4)}`
}
export const normaliserCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '')

export async function enregistrerCodeSecours(code: string) {
  const sel = nouveauSel()
  await db.boutique.update('principale', { secoursSel: sel, secoursHash: await empreinte(normaliserCode(code), sel) })
}

export async function codeSecoursCorrect(code: string) {
  const b = await db.boutique.get('principale')
  if (!b?.secoursHash || !b.secoursSel) return false
  return (await empreinte(normaliserCode(code), b.secoursSel)) === b.secoursHash
}
